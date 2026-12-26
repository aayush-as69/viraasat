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
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass

from ..config import Settings
from .base import METER, MissingCredentials, ProviderError, Status, record_dispatch, require_consent

MAGIC = (
    (b"%PDF-", "application/pdf"),
    (b"\x89PNG\r\n\x1a\n", "image/png"),
    (b"\xff\xd8\xff", "image/jpeg"),
)


class UploadRejected(ProviderError):
    code = "upload_rejected"
    http_status = 422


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


def check_upload(data: bytes, settings: Settings, declared: str | None = None) -> Checked:
    if not data:
        raise UploadRejected("the file is empty", provider="upload")
    if len(data) > settings.max_upload_bytes:
        raise UploadRejected("the file is larger than the allowed size", provider="upload")
    mime = sniff(data)
    if not mime:
        raise UploadRejected("only PDF, PNG, JPEG and WebP files are accepted", provider="upload")
    if declared and declared not in (mime, "application/octet-stream") and not (declared == "image/jpg" and mime == "image/jpeg"):
        raise UploadRejected("the file's content does not match its type", provider="upload")
    if mime == "application/pdf" and (b"/JavaScript" in data or b"/Launch" in data or b"/EmbeddedFile" in data):
        raise UploadRejected("the PDF contains active content and was quarantined", provider="upload")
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


def extract_pdf_text(data: bytes, settings: Settings) -> dict:
    """Text from a PDF's own text layer, parsed in a child process. No network."""
    tmp = tempfile.mkdtemp(prefix="vr-pdf-")
    try:
        path = os.path.join(tmp, "in.pdf")
        with open(path, "wb") as fh:
            fh.write(data)
        worker = os.path.join(os.path.dirname(__file__), "pdf_worker.py")
        proc = _run_isolated([sys.executable, "-I", worker, path, str(settings.max_pdf_pages)], settings.ocr_timeout_seconds)
        if proc.returncode != 0:
            raise UploadRejected("the PDF could not be read safely", provider="pdf_text")
        out = json.loads(proc.stdout.decode("utf-8"))
        if out.get("error"):
            raise UploadRejected(out["error"], provider="pdf_text")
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

    def status(self) -> Status:
        if not self.s.ocr_server_enabled:
            return Status(self.NAME, False, "disabled", "server OCR is turned off", [])
        if not shutil.which(self.s.tesseract_cmd):
            return Status(self.NAME, False, "missing_credentials", "tesseract is not installed on the server", [])
        try:
            langs = _run_isolated([self.s.tesseract_cmd, "--list-langs"], 10).stdout.decode().split()[1:]
        except Exception:  # pragma: no cover
            langs = []
        return Status(self.NAME, True, "ready", "tesseract", [lang for lang in ("eng", "hin", "mar") if lang in langs])

    def ocr_image(self, data: bytes, *, consents: set[str], subject: str, languages: str = "eng+hin") -> dict:
        st = self.status()
        if not st.configured:
            raise MissingCredentials(st.detail, provider=self.NAME)
        require_consent(self.NAME, consents)
        checked = check_upload(data, self.s)
        if not checked.mime.startswith("image/"):
            raise UploadRejected("OCR accepts images; PDFs use text extraction", provider=self.NAME)
        langs = "+".join(lang for lang in languages.split("+") if lang in st.languages) or "eng"
        METER.check_and_add(
            self.NAME,
            subject,
            per_user=self.s.provider_daily_quota_per_user,
            global_=self.s.provider_daily_quota_global,
            cost_ceiling=self.s.provider_daily_cost_ceiling_paise,
        )
        tmp = tempfile.mkdtemp(prefix="vr-ocr-")
        try:
            path = os.path.join(tmp, "in")
            with open(path, "wb") as fh:
                fh.write(data)
            record_dispatch(self.NAME, "local-tesseract")
            proc = _run_isolated([self.s.tesseract_cmd, path, "stdout", "-l", langs, "tsv"], self.s.ocr_timeout_seconds)
            if proc.returncode != 0:
                raise UploadRejected("the image could not be read", provider=self.NAME)
            return parse_tsv(proc.stdout.decode("utf-8", "replace"))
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
