"""Shared provider plumbing: status, consent gate, quotas, timeouts and errors.

A provider call happens only after the server has checked:
1. the provider is configured (otherwise ``missing_credentials``),
2. the person gave the matching consent (otherwise ``consent_required``),
3. per-user and global quotas and the daily cost ceiling allow it.

Missing credentials and live errors are reported differently, and nothing
here ever returns a simulated answer outside a labelled test transport.
"""

from __future__ import annotations

import datetime as dt
import threading
from dataclasses import dataclass

CONSENT_FOR = {
    "gemini": "external_ai",
    "gnani": "speech",
    "ocr_server": "document_processing",
}


class ProviderError(Exception):
    code = "provider_error"
    http_status = 502

    def __init__(self, message: str, *, provider: str):
        super().__init__(message)
        self.provider = provider


class MissingCredentials(ProviderError):
    code = "missing_credentials"
    http_status = 503


class ConsentRequired(ProviderError):
    code = "consent_required"
    http_status = 403


class QuotaExceeded(ProviderError):
    code = "quota_exceeded"
    http_status = 429


class LiveError(ProviderError):
    """The provider was reached (or tried) and failed. Subclasses keep the reason distinct."""

    code = "provider_unavailable"
    http_status = 502
    retryable = True


class AuthFailed(LiveError):
    """The provider rejected the server's key. Never retried; an operator must fix the key."""

    code = "provider_auth_failed"
    http_status = 502
    retryable = False


class ProviderTimeout(LiveError):
    code = "provider_timeout"
    http_status = 504


class UpstreamRateLimited(LiveError):
    code = "provider_rate_limited"
    http_status = 503


class InvalidOutput(ProviderError):
    code = "provider_invalid_output"
    http_status = 502


class Blocked(InvalidOutput):
    """The provider refused or cut off the answer (safety block, length limit)."""

    code = "provider_blocked"


class InputRejected(ProviderError):
    """The input cannot be sent: unsupported type, language, size or duration. Nothing was dispatched."""

    code = "provider_input_rejected"
    http_status = 422


@dataclass
class Status:
    provider: str
    configured: bool
    state: str  # ready | missing_credentials | disabled | unavailable
    detail: str
    languages: list[str]

    def as_dict(self):
        return {"provider": self.provider, "configured": self.configured, "state": self.state, "detail": self.detail, "languages": self.languages}


class Meter:
    """In-process call counter. The workspace API also records usage in the database."""

    def __init__(self):
        self._lock = threading.Lock()
        self._day = None
        self._calls: dict[tuple[str, str], int] = {}
        self._cost = 0

    def check_and_add(self, provider: str, subject: str, *, per_user: int, global_: int, cost_ceiling: int, cost: int = 0):
        """Count one external request. Raises before counting when any limit would be passed."""
        with self._lock:
            today = dt.date.today()
            if self._day != today:
                self._day, self._calls, self._cost = today, {}, 0
            u = self._calls.get((provider, subject), 0)
            g = self._calls.get((provider, "*"), 0)
            if u >= per_user:
                raise QuotaExceeded("daily limit for this person reached", provider=provider)
            if g >= global_:
                raise QuotaExceeded("daily service limit reached", provider=provider)
            if self._cost + cost > cost_ceiling:
                raise QuotaExceeded("daily cost ceiling reached", provider=provider)
            self._calls[(provider, subject)] = u + 1
            self._calls[(provider, "*")] = g + 1
            self._cost += cost

    def reset(self):
        with self._lock:
            self._day, self._calls, self._cost = None, {}, 0

    def snapshot(self) -> dict:
        with self._lock:
            return {"calls": {f"{p}:{s}": n for (p, s), n in self._calls.items()}, "cost_paise": self._cost}


METER = Meter()
# Every external request is counted here so tests can prove that declining consent sends nothing.
DISPATCH_LOG: list[dict] = []


def require_consent(provider: str, consents: set[str]):
    need = CONSENT_FOR[provider]
    if need not in consents:
        raise ConsentRequired(f"{need} consent has not been given", provider=provider)


def record_dispatch(provider: str, endpoint: str):
    DISPATCH_LOG.append({"provider": provider, "endpoint": endpoint, "at": dt.datetime.now(dt.timezone.utc).isoformat()})


def meter(provider: str, subject: str, settings, cost: int) -> None:
    METER.check_and_add(
        provider,
        subject,
        per_user=settings.provider_daily_quota_per_user,
        global_=settings.provider_daily_quota_global,
        cost_ceiling=settings.provider_daily_cost_ceiling_paise,
        cost=cost,
    )


def send_with_retries(provider: str, endpoint: str, send, classify, *, settings, subject: str, cost: int):
    """Run ``send()`` with bounded retries.

    Each attempt is a real external request, so each one is metered and logged
    before it goes out. ``classify(response)`` returns a result or raises a
    ProviderError; retryable LiveErrors are retried up to
    ``settings.provider_max_retries`` times, anything else is raised at once.
    """
    import httpx

    attempts = max(0, int(settings.provider_max_retries)) + 1
    last: ProviderError | None = None
    for _ in range(attempts):
        meter(provider, subject, settings, cost)
        record_dispatch(provider, endpoint)
        try:
            response = send()
        except httpx.TimeoutException:
            last = ProviderTimeout("the provider did not answer in time", provider=provider)
            continue
        except httpx.HTTPError as exc:
            last = LiveError(f"network error: {type(exc).__name__}", provider=provider)
            continue
        try:
            return classify(response)
        except LiveError as exc:
            if not exc.retryable:
                raise
            last = exc
    raise last or LiveError("provider unavailable", provider=provider)
