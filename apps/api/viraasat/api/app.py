"""FastAPI application."""

from __future__ import annotations

import logging
import time

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from ..config import Settings, get_settings
from ..services.releases import store
from . import errors
from .security import LIMITER

log = logging.getLogger("viraasat.access")

MAX_BODY = 12 * 1024 * 1024


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    app = FastAPI(
        title="Viraasat API",
        version="1.0.0",
        description="Procedural guidance for families preparing financial claims after a death. "
        "The institution decides every claim. This API never determines ownership, allocates shares, submits filings or moves money.",
        openapi_url="/v1/openapi.json",
        docs_url="/v1/docs",
        redoc_url=None,
    )
    errors.install(app)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.origins(),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE"],
        allow_headers=["content-type", "x-csrf-token", "idempotency-key", "if-match"],
    )

    @app.middleware("http")
    async def guard(request: Request, call_next):
        started = time.monotonic()
        length = request.headers.get("content-length")
        if length and length.isdigit() and int(length) > MAX_BODY:
            return JSONResponse(status_code=413, content={"error": {"code": "too_large", "message": "The request is too large."}})
        client = request.client.host if request.client else "unknown"
        group = request.url.path.split("/")[2] if request.url.path.count("/") >= 2 else "root"
        if not LIMITER.allow(f"{client}:{group}", settings.rate_limit_per_minute):
            return JSONResponse(
                status_code=429, content={"error": {"code": "rate_limited", "message": "Too many requests.", "hint": errors.HINTS["rate_limited"]}}
            )
        response = await call_next(request)
        # Private data must never sit in a shared cache.
        if request.url.path.startswith("/v1/") and not request.url.path.startswith(("/v1/openapi", "/v1/docs", "/v1/health")):
            response.headers.setdefault("Cache-Control", "no-store")
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Permissions-Policy"] = "camera=(self), microphone=(self), geolocation=()"
        # Access log: route shape and status only. No query strings, bodies or identifiers.
        route = request.scope.get("route")
        log.info("%s %s %s %dms", request.method, getattr(route, "path", "?"), response.status_code, int((time.monotonic() - started) * 1000))
        return response

    from . import routes_assist, routes_public, routes_review, routes_workspace

    app.include_router(routes_public.router)
    app.include_router(routes_workspace.router)
    app.include_router(routes_review.router)
    app.include_router(routes_assist.router)

    @app.on_event("startup")
    def _load():
        store()
        try:
            from ..db.session import session_scope

            with session_scope() as db:
                store().load_db(db)
        except Exception:  # noqa: BLE001 - the stateless API works without a database
            log.warning("database not available at startup; stateless endpoints still work")

    return app


app = None


def get_app():
    global app
    if app is None:
        app = create_app()
    return app
