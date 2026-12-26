"""Actionable errors that never echo personal data."""

from __future__ import annotations

from fastapi import HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from ..engine.facts import FactsError
from ..engine.policy import PolicyError
from ..intake.confirm import ReviewError
from ..providers.base import ProviderError

HINTS = {
    "validation_error": "Check the highlighted fields and try again.",
    "facts_invalid": "Correct the confirmed facts and confirm again.",
    "review_incomplete": "Decide on every proposed fact before confirming.",
    "not_authenticated": "Sign in to use a saved workspace.",
    "forbidden": "Ask the workspace owner for access.",
    "not_found": "The item may have been deleted or you may not have access.",
    "conflict": "Someone else changed this. Reload, check their change and try again.",
    "csrf_failed": "Reload the page and try again.",
    "rate_limited": "Wait a minute and try again.",
    "missing_credentials": "This feature is not set up on this server. Everything else keeps working.",
    "consent_required": "Turn on the matching permission in Privacy settings, or continue without it.",
    "quota_exceeded": "The daily limit was reached. You can continue without this feature.",
    "provider_unavailable": "The service did not respond. Your text is kept. Try again or continue manually.",
    "provider_invalid_output": "The service returned something unusable. Continue manually.",
    "upload_rejected": "Try a different file, or record that you have the paper copy instead.",
    "invite_expired": "Ask for a new invitation.",
    "policy_invalid": "The policy file failed validation.",
    "transition_invalid": "That change of stage is not allowed from the current stage.",
}


class ApiError(HTTPException):
    def __init__(self, status: int, code: str, message: str, **extra):
        super().__init__(status_code=status, detail={"code": code, "message": message, "hint": HINTS.get(code, ""), **extra})


def install(app):
    @app.exception_handler(ApiError)
    async def _api(_: Request, exc: ApiError):
        return JSONResponse(status_code=exc.status_code, content={"error": exc.detail}, headers={"Cache-Control": "no-store"})

    @app.exception_handler(RequestValidationError)
    async def _val(_: Request, exc: RequestValidationError):
        # Report where the problem is, never the submitted values.
        fields = [{"loc": [str(x) for x in e.get("loc", [])], "type": e.get("type")} for e in exc.errors()][:20]
        return JSONResponse(
            status_code=422,
            content={"error": {"code": "validation_error", "message": "Some fields are not valid.", "hint": HINTS["validation_error"], "fields": fields}},
        )

    @app.exception_handler(FactsError)
    async def _facts(_: Request, exc: FactsError):
        return JSONResponse(
            status_code=422, content={"error": {"code": "facts_invalid", "message": str(exc), "path": exc.path, "hint": HINTS["facts_invalid"]}}
        )

    @app.exception_handler(ReviewError)
    async def _review(_: Request, exc: ReviewError):
        return JSONResponse(
            status_code=422,
            content={"error": {"code": "review_incomplete", "message": str(exc), "undecided": exc.undecided, "hint": HINTS["review_incomplete"]}},
        )

    @app.exception_handler(PolicyError)
    async def _policy(_: Request, exc: PolicyError):
        return JSONResponse(status_code=422, content={"error": {"code": "policy_invalid", "message": str(exc), "hint": HINTS["policy_invalid"]}})

    @app.exception_handler(ProviderError)
    async def _provider(_: Request, exc: ProviderError):
        return JSONResponse(
            status_code=exc.http_status, content={"error": {"code": exc.code, "provider": exc.provider, "message": str(exc), "hint": HINTS.get(exc.code, "")}}
        )

    @app.exception_handler(Exception)
    async def _unexpected(_: Request, exc: Exception):  # pragma: no cover
        return JSONResponse(
            status_code=500,
            content={"error": {"code": "internal_error", "message": "Something went wrong on our side.", "hint": "Try again. Your saved work is not lost."}},
        )
