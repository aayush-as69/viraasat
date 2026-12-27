"""Gnani.ai (Vachana) speech-to-text adapter.

Synchronous REST endpoint, checked against docs.gnani.ai/api/STT/speech-to-text
on 2026-12-26:

* ``POST https://api.vachana.ai/stt/v3`` as multipart/form-data, key in the
  ``X-API-Key-ID`` header.
* Fields ``audio_file``, ``language_code`` and ``model``. ``prisma-v3.0``
  accepts one to four comma-separated codes (``hi-IN,en-IN`` for mixed
  speech) and the ``format`` options ``codemix`` (English words stay in Latin
  script) and ``transliterate`` (the whole transcript in Latin letters).
* Supported codes: bn-IN, en-IN, gu-IN, hi-IN, kn-IN, ml-IN, mr-IN, pa-IN,
  ta-IN, te-IN. Formats: WAV, MP3, OGG, FLAC, AAC, M4A. WebM is not listed,
  so it is refused here rather than sent. Clips are limited to 30 seconds.
* Success: ``{"success": true, "transcript": ..., "request_id": ...,
  "detected_language_code": ..., "truncated": true?}``. Errors: 400 (for
  example ``MAX_AUDIO_DURATION_EXCEEDED``), 401/403 (gateway, auth), 429
  (one active request at a time), 500/503/504.

Audio is sent only after explicit speech consent, which is separate from
microphone permission in the browser.
"""

from __future__ import annotations

import io
import wave

import httpx

from ..config import Settings
from .base import (
    AuthFailed,
    InputRejected,
    InvalidOutput,
    LiveError,
    MissingCredentials,
    Status,
    UpstreamRateLimited,
    require_consent,
    send_with_retries,
)

NAME = "gnani"
DEFAULT_BASE = "https://api.vachana.ai"
MODEL = "prisma-v3.0"
COST_PER_CALL_PAISE = 5
MAX_SECONDS = 30
MAX_BYTES = 5 * 1024 * 1024

# App language -> (language_code, format). "mr" is the regional pilot; the UI falls back to Hindi text.
LANGUAGES = {
    "en": ("en-IN", "transcribe"),
    "hi": ("hi-IN,en-IN", "codemix"),
    "hi-Latn": ("hi-IN,en-IN", "transliterate"),
    "mr": ("mr-IN,en-IN", "codemix"),
}
LANGUAGE_CODES = {k: v[0] for k, v in LANGUAGES.items()}
SUPPORTED_PROVIDER_CODES = {"bn-IN", "en-IN", "gu-IN", "hi-IN", "kn-IN", "ml-IN", "mr-IN", "pa-IN", "ta-IN", "te-IN"}

ACCEPTED_TYPES = {
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/wave": "wav",
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/ogg": "ogg",
    "audio/flac": "flac",
    "audio/x-flac": "flac",
    "audio/aac": "aac",
    "audio/mp4": "m4a",
    "audio/m4a": "m4a",
    "audio/x-m4a": "m4a",
}


def base_type(mime: str) -> str:
    return (mime or "").split(";", 1)[0].strip().lower()


def sniff_audio(data: bytes) -> str | None:
    """Container from the bytes themselves, so a declared type cannot smuggle another format."""
    if data[:4] == b"RIFF" and data[8:12] == b"WAVE":
        return "wav"
    if data[:4] == b"OggS":
        return "ogg"
    if data[:4] == b"fLaC":
        return "flac"
    if data[:3] == b"ID3" or (len(data) > 1 and data[0] == 0xFF and data[1] & 0xE0 == 0xE0 and data[1] & 0x06 != 0):
        return "mp3"
    if len(data) > 1 and data[0] == 0xFF and data[1] & 0xF6 == 0xF0:
        return "aac"
    if data[4:8] == b"ftyp":
        return "m4a"
    if data[:4] == b"\x1aE\xdf\xa3":
        return "webm"
    return None


def wav_seconds(data: bytes) -> float | None:
    try:
        with wave.open(io.BytesIO(data)) as w:
            return w.getnframes() / float(w.getframerate() or 1)
    except (wave.Error, EOFError, ValueError):
        return None


def check_audio(audio: bytes, mime: str, language: str) -> tuple[str, str]:
    """Raise InputRejected for anything that must not be sent. Returns (language_code, format)."""
    if language not in LANGUAGES:
        raise InputRejected("language is not supported for speech", provider=NAME)
    if not audio:
        raise InputRejected("the recording is empty", provider=NAME)
    if len(audio) > MAX_BYTES:
        raise InputRejected("the recording is too large", provider=NAME)
    declared = ACCEPTED_TYPES.get(base_type(mime))
    actual = sniff_audio(audio)
    if not declared or actual not in set(ACCEPTED_TYPES.values()):
        raise InputRejected("audio type is not supported (use WAV, MP3, OGG, FLAC, AAC or M4A)", provider=NAME)
    if declared != actual:
        raise InputRejected("the recording's content does not match its type", provider=NAME)
    if actual == "wav":
        secs = wav_seconds(audio)
        if secs is None:
            raise InputRejected("the WAV recording could not be read", provider=NAME)
        if secs > MAX_SECONDS:
            raise InputRejected("the recording is longer than 30 seconds", provider=NAME)
    return LANGUAGES[language]


def parse_response(r: httpx.Response) -> dict:
    if r.status_code in (401, 403):
        raise AuthFailed("the provider rejected the server's credentials", provider=NAME)
    if r.status_code == 429:
        raise UpstreamRateLimited("the provider is busy with another request", provider=NAME)
    if r.status_code >= 500:
        raise LiveError(f"provider returned {r.status_code}", provider=NAME)
    try:
        body = r.json()
    except ValueError as exc:
        raise InvalidOutput("response was not JSON", provider=NAME) from exc
    if not isinstance(body, dict):
        raise InvalidOutput("response was not a JSON object", provider=NAME)
    if r.status_code == 400:
        err = body.get("error") if isinstance(body.get("error"), dict) else {}
        if "DURATION" in str(err.get("type", "")).upper() or "DURATION" in str(err.get("message", "")).upper():
            raise InputRejected("the recording is longer than 30 seconds", provider=NAME)
        raise InputRejected("the provider could not accept this recording", provider=NAME)
    if r.status_code != 200:
        e = LiveError(f"provider returned {r.status_code}", provider=NAME)
        e.retryable = False
        raise e
    if body.get("success") is not True or not isinstance(body.get("transcript"), str):
        raise InvalidOutput("no transcript in response", provider=NAME)
    return body


class GnaniAdapter:
    def __init__(self, settings: Settings, transport: httpx.BaseTransport | None = None):
        self.s = settings
        self.transport = transport

    def status(self) -> Status:
        if not self.s.gnani_api_key:
            return Status(NAME, False, "missing_credentials", "VIRAASAT_GNANI_API_KEY is not set", [])
        return Status(NAME, True, "ready", MODEL, sorted(LANGUAGES))

    def transcribe(self, audio: bytes, mime: str, language: str, *, consents: set[str], subject: str) -> dict:
        st = self.status()
        if not st.configured:
            raise MissingCredentials(st.detail, provider=NAME)
        require_consent(NAME, consents)
        code, fmt = check_audio(audio, mime, language)
        kind = sniff_audio(audio)
        base = (self.s.gnani_base_url or DEFAULT_BASE).rstrip("/")

        def send():
            with httpx.Client(timeout=self.s.provider_timeout_seconds, transport=self.transport) as c:
                return c.post(
                    f"{base}/stt/v3",
                    headers={"X-API-Key-ID": self.s.gnani_api_key},
                    files={"audio_file": (f"clip.{kind}", audio, base_type(mime))},
                    data={"language_code": code, "model": MODEL, "format": fmt},
                )

        body = send_with_retries(NAME, "stt/v3", send, parse_response, settings=self.s, subject=subject, cost=COST_PER_CALL_PAISE)
        return {
            "transcript": body["transcript"],
            "language_code": code,
            "detected_language_code": body.get("detected_language_code"),
            "truncated": bool(body.get("truncated")),
            "provider": NAME,
            "note": "Check and correct the transcript before you submit it.",
        }
