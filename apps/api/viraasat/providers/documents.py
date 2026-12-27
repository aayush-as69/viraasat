"""Upload checks, local PDF text extraction and Tesseract OCR.

Follows the OWASP file upload guidance: allowlisted types decided from the
file's actual bytes (not its name or declared type), a size limit, a page
limit, parsing in a separate process with CPU, memory and time limits, a
private temporary directory that is always removed, and quarantine for
anything that fails a check. Nothing is sent to a public scanning service.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
from dataclasses import dataclass

from ..config import Settings
from .base import MissingCredentials, ProviderError, Status, meter, record_dispatch, require_consent

MAGIC = (
    (b"%PDF-", "application/pdf"),
    (b"\x89PNG\r\n\x1a\n", "image/png"),
    (b"\xff\xd8\xff", "image/jpeg"),
)


class UploadRejected(ProviderError):
    code = "upload_rejected"
    http_status = 422


class Quarantined(UploadRejected):
    """Refused because it may be unsafe. Nothing is kept: the bytes are dropped, only this outcome is reported."""

    quarantined = True


@dataclass
class Checked:
    mime: str
    size: int
    sha256: str


def sniff(data: bytes) -> str | None:
    for magic, mime in MAGIC:
        if data.startswith(magic):
            return mime
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


_PDF_NAME_ESCAPE = re.compile(rb"#([0-9A-Fa-f]{2})")
PDF_ACTIVE_MARKERS = (b"/JavaScript", b"/JS", b"/Launch", b"/EmbeddedFile", b"/XFA", b"/RichMedia", b"/SubmitForm", b"/ImportData")
MAX_IMAGE_PIXELS = 40_000_000  # about 6300 x 6300; larger images are refused before any decoder runs


def _pdf_active_markers(data: bytes) -> list[str]:
    """Byte scan for active content, with ``#xx`` name escapes decoded (``/J#61vaScript``)."""
    decoded = _PDF_NAME_ESCAPE.sub(lambda m: bytes([int(m.group(1), 16)]), data)
    found = []
    for marker in PDF_ACTIVE_MARKERS:
        if re.search(re.escape(marker) + rb"(?![A-Za-z0-9])", decoded):
            found.append(marker.decode())
    return found


def image_size(data: bytes, mime: str) -> tuple[int, int] | None:
    """Width and height read from the header bytes only (no decoder)."""
    try:
        if mime == "image/png" and data[12:16] == b"IHDR":
            return struct.unpack(">II", data[16:24])
        if mime == "image/jpeg":
            i = 2
            while i + 9 < len(data):
                if data[i] != 0xFF:
                    i += 1
                    continue
                marker = data[i + 1]
                if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7:
                    i += 2
                    continue
                seg = struct.unpack(">H", data[i + 2 : i + 4])[0]
                if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
                    h, w = struct.unpack(">HH", data[i + 5 : i + 9])
                    return w, h
                i += 2 + seg
            return None
        if mime == "image/webp":
            chunk = data[12:16]
            if chunk == b"VP8X":
                w = int.from_bytes(data[24:27], "little") + 1
                h = int.from_bytes(data[27:30], "little") + 1
                return w, h
            if chunk == b"VP8 ":
                w, h = struct.unpack("<HH", data[26:30])
                return w & 0x3FFF, h & 0x3FFF
            if chunk == b"VP8L":
                b = data[21:25]
                w = 1 + (((b[1] & 0x3F) << 8) | b[0])
                h = 1 + (((b[3] & 0xF) << 10) | (b[2] << 2) | ((b[1] & 0xC0) >> 6))
                return w, h
    except (struct.error, IndexError):
        return None
    return None


def check_upload(data: bytes, settings: Settings, declared: str | None = None) -> Checked:
    if not data:
        raise UploadRejected("the file is empty", provider="upload")
    if len(data) > settings.max_upload_bytes:
        raise UploadRejected("the file is larger than the allowed size", provider="upload")
    mime = sniff(data)
    if not mime:
        raise UploadRejected("only PDF, PNG, JPEG and WebP files are accepted", provider="upload")
    declared = (declared or "").split(";", 1)[0].strip().lower() or None
    if declared and declared not in (mime, "application/octet-stream") and not (declared == "image/jpg" and mime == "image/jpeg"):
        raise UploadRejected("the file's content does not match its type", provider="upload")
    if mime == "application/pdf" and _pdf_active_markers(data):
        raise Quarantined("the PDF contains active content and was quarantined", provider="upload")
    if mime.startswith("image/"):
        size = image_size(data, mime)
        if not size or size[0] <= 0 or size[1] <= 0:
            raise UploadRejected("the image header could not be read", provider="upload")
        if size[0] * size[1] > MAX_IMAGE_PIXELS:
            raise UploadRejected("the image has too many pixels", provider="upload")
    return Checked(mime=mime, size=len(data), sha256=hashlib.sha256(data).hexdigest())


def _limits():  # pragma: no cover - runs in the child process
    import resource

    resource.setrlimit(resource.RLIMIT_AS, (768 * 1024 * 1024, 768 * 1024 * 1024))
    resource.setrlimit(resource.RLIMIT_CPU, (30, 30))
    resource.setrlimit(resource.RLIMIT_NOFILE, (64, 64))


def _run_isolated(args: list[str], timeout: int) -> subprocess.CompletedProcess:
    kwargs = {"capture_output": True, "timeout": timeout, "env": {"PATH": os.environ.get("PATH", ""), "OMP_THREAD_LIMIT": "1", "LANG": "C.UTF-8"}}
    if os.name == "posix":
        kwargs["preexec_fn"] = _limits
    return subprocess.run(args, check=False, **kwargs)


def extract_pdf_text(data: bytes, settings: Settings, *, max_pages: int | None = None, refuse_active: bool = True) -> dict:
    """Text from a PDF's own text layer, parsed in a child process with limits. No network.

    The temporary directory is removed whatever happens, including a timeout.
    ``refuse_active`` quarantines PDFs whose object tree holds active content.
    """
    tmp = tempfile.mkdtemp(prefix="vr-pdf-")
    try:
        path = os.path.join(tmp, "in.pdf")
        with open(path, "wb") as fh:
            fh.write(data)
        worker = os.path.join(os.path.dirname(__file__), "pdf_worker.py")
        pages = max_pages or settings.max_pdf_pages
        proc = _run_isolated([sys.executable, "-I", worker, path, str(pages)], settings.ocr_timeout_seconds)
        if proc.returncode != 0:
            raise UploadRejected("the PDF could not be read safely", provider="pdf_text")
        try:
            out = json.loads(proc.stdout.decode("utf-8"))
        except ValueError as exc:
            raise UploadRejected("the PDF could not be read safely", provider="pdf_text") from exc
        if out.get("error"):
            raise UploadRejected(out["error"], provider="pdf_text")
        if refuse_active and out.get("active_content"):
            raise Quarantined("the PDF contains active content and was quarantined", provider="pdf_text")
        return out
    except subprocess.TimeoutExpired as exc:
        raise UploadRejected("reading the PDF took too long", provider="pdf_text") from exc
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


class TesseractAdapter:
    """Server-side OCR. Runs on Viraasat's own server only after document-processing consent.

    The file is processed in a temporary directory and deleted; nothing is stored.
    """

    NAME = "ocr_server"

    def __init__(self, settings: Settings):
        self.s = settings
        self._langs: list[str] | None = None

    def _installed_langs(self) -> list[str]:
        if self._langs is None:
            try:
                out = _run_isolated([self.s.tesseract_cmd, "--list-langs"], 10).stdout.decode("utf-8", "replace")
                self._langs = [ln.strip() for ln in out.splitlines()[1:] if ln.strip()]
            except Exception:  # noqa: BLE001
                return []
        return self._langs

    def status(self) -> Status:
        if not self.s.ocr_server_enabled:
            return Status(self.NAME, False, "disabled", "server OCR is turned off", [])
        if not shutil.which(self.s.tesseract_cmd):
            return Status(self.NAME, False, "missing_credentials", "tesseract is not installed on the server", [])
        langs = [lang for lang in ("eng", "hin", "mar") if lang in self._installed_langs()]
        if not langs:
            return Status(self.NAME, False, "unavailable", "tesseract has no English or Hindi language data", [])
        return Status(self.NAME, True, "ready", "tesseract", langs)

    def ocr_image(self, data: bytes, *, consents: set[str], subject: str, languages: str = "eng+hin") -> dict:
        st = self.status()
        if not st.configured:
            raise MissingCredentials(st.detail, provider=self.NAME)
        require_consent(self.NAME, consents)
        checked = check_upload(data, self.s)
        if not checked.mime.startswith("image/"):
            raise UploadRejected("OCR accepts images; PDFs use text extraction", provider=self.NAME)
        langs = "+".join(lang for lang in languages.split("+") if lang in st.languages) or "eng"
        meter(self.NAME, subject, self.s, 0)
        tmp = tempfile.mkdtemp(prefix="vr-ocr-")
        try:
            path = os.path.join(tmp, "in")
            with open(path, "wb") as fh:
                fh.write(data)
            record_dispatch(self.NAME, "local-tesseract")
            proc = _run_isolated([self.s.tesseract_cmd, path, "stdout", "-l", langs, "tsv"], self.s.ocr_timeout_seconds)
            if proc.returncode != 0:
                raise UploadRejected("the image could not be read", provider=self.NAME)
            out = parse_tsv(proc.stdout.decode("utf-8", "replace"))
            out["languages"] = langs.split("+")
            return out
        except subprocess.TimeoutExpired as exc:
            raise UploadRejected("reading the image took too long", provider=self.NAME) from exc
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


def parse_tsv(tsv: str) -> dict:
    """Tesseract TSV -> text plus word boxes, so the UI can highlight what a suggestion came from."""
    words, lines = [], {}
    rows = tsv.splitlines()
    for row in rows[1:]:
        cols = row.split("\t")
        if len(cols) < 12 or not cols[11].strip():
            continue
        try:
            conf = float(cols[10])
        except ValueError:
            conf = -1
        w = {
            "text": cols[11],
            "left": int(cols[6]),
            "top": int(cols[7]),
            "width": int(cols[8]),
            "height": int(cols[9]),
            "conf": conf,
            "line": f"{cols[2]}.{cols[3]}.{cols[4]}",
        }
        words.append(w)
        lines.setdefault(w["line"], []).append(w["text"])
    text = "\n".join(" ".join(v) for v in lines.values())
    low = [w for w in words if 0 <= w["conf"] < 60]
    return {"text": text, "words": words, "pages": 1, "legibility": {"low_confidence_words": len(low), "total_words": len(words)}}
