"""Gnani.ai (Vachana) speech-to-text adapter.

Synchronous REST endpoint, checked against docs.gnani.ai on 2026-12-26:
POST https://api.vachana.ai/stt/v3, header X-API-Key-ID, multipart fields
audio_file, language_code (for example hi-IN, en-IN, or "hi-IN,en-IN" for
mixed speech with prisma-v3.0) and model. Clips are limited to 30 seconds.

Audio is sent only after explicit speech consent, which is separate from
microphone permission in the browser.
"""

from __future__ import annotations

import httpx

from ..config import Settings
from .base import METER, InvalidOutput, LiveError, MissingCredentials, Status, record_dispatch, require_consent

NAME = "gnani"
DEFAULT_BASE = "https://api.vachana.ai"
LANGUAGE_CODES = {"en": "en-IN", "hi": "hi-IN", "hi-Latn": "hi-IN,en-IN", "mr": "mr-IN"}
ACCEPTED_TYPES = {"audio/wav", "audio/x-wav", "audio/mpeg", "audio/ogg", "audio/flac", "audio/aac", "audio/mp4", "audio/m4a", "audio/webm"}
MAX_BYTES = 5 * 1024 * 1024


class GnaniAdapter:
    def __init__(self, settings: Settings, transport: httpx.BaseTransport | None = None):
        self.s = settings
        self.transport = transport

    def status(self) -> Status:
        if not self.s.gnani_api_key:
            return Status(NAME, False, "missing_credentials", "VIRAASAT_GNANI_API_KEY is not set", [])
        return Status(NAME, True, "ready", "prisma-v3.0", sorted(LANGUAGE_CODES))

    def transcribe(self, audio: bytes, mime: str, language: str, *, consents: set[str], subject: str) -> dict:
        st = self.status()
        if not st.configured:
            raise MissingCredentials(st.detail, provider=NAME)
        require_consent(NAME, consents)
        if mime not in ACCEPTED_TYPES:
            raise InvalidOutput("audio type is not supported", provider=NAME)
        if not audio or len(audio) > MAX_BYTES:
            raise InvalidOutput("audio is empty or too large", provider=NAME)
        code = LANGUAGE_CODES.get(language)
        if not code:
            raise InvalidOutput("language is not supported for speech", provider=NAME)
        METER.check_and_add(
            NAME,
            subject,
            per_user=self.s.provider_daily_quota_per_user,
            global_=self.s.provider_daily_quota_global,
            cost_ceiling=self.s.provider_daily_cost_ceiling_paise,
            cost=5,
        )
        base = self.s.gnani_base_url or DEFAULT_BASE
        record_dispatch(NAME, "stt/v3")
        try:
            with httpx.Client(timeout=self.s.provider_timeout_seconds, transport=self.transport) as c:
                r = c.post(
                    f"{base}/stt/v3",
                    headers={"X-API-Key-ID": self.s.gnani_api_key},
                    files={"audio_file": ("clip", audio, mime)},
                    data={"language_code": code, "model": "prisma-v3.0"},
                )
        except httpx.HTTPError as exc:
            raise LiveError(f"network error: {type(exc).__name__}", provider=NAME) from exc
        if r.status_code != 200:
            raise LiveError(f"provider returned {r.status_code}", provider=NAME)
        try:
            body = r.json()
        except ValueError as exc:
            raise InvalidOutput("response was not JSON", provider=NAME) from exc
        if not body.get("success") or not isinstance(body.get("transcript"), str):
            raise InvalidOutput("no transcript in response", provider=NAME)
        return {"transcript": body["transcript"], "language_code": code, "provider": NAME}
