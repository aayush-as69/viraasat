"""Sessions, CSRF, password hashing, guest identity and rate limiting."""

from __future__ import annotations

import datetime as dt
import hashlib
import hmac
import secrets
import threading
import time
from collections import defaultdict, deque

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, Request, Response
from sqlalchemy.orm import Session as DbSession

from ..config import Settings, get_settings
from ..db import models as m
from ..db.session import get_db
from .errors import ApiError

SESSION_COOKIE = "vr_session"
GUEST_COOKIE = "vr_guest"
_ph = PasswordHasher()


def hash_password(pw: str) -> str:
    return _ph.hash(pw)


def verify_password(h: str, pw: str) -> bool:
    try:
        return _ph.verify(h, pw)
    except VerifyMismatchError:
        return False
    except Exception:  # noqa: BLE001
        return False


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def new_session(db: DbSession, user: m.User, settings: Settings, response: Response) -> m.Session:
    token = secrets.token_urlsafe(32)
    sess = m.Session(id=token_hash(token), user_id=user.id, csrf_token=secrets.token_urlsafe(24),
                     expires_at=m.now() + dt.timedelta(days=settings.session_days))
    db.add(sess)
    db.commit()
    response.set_cookie(SESSION_COOKIE, token, httponly=True, secure=settings.cookie_secure, samesite="lax", max_age=settings.session_days * 86400, path="/")
    return sess


class Principal:
    def __init__(self, user: m.User | None, session: m.Session | None, guest_id: str | None):
        self.user = user
        self.session = session
        self.guest_id = guest_id

    @property
    def subject(self) -> str:
        if self.user:
            return self.user.id
        return "guest:" + hashlib.sha256((self.guest_id or "anon").encode()).hexdigest()[:16]


def _guest_csrf(settings: Settings, guest_id: str) -> str:
    return hmac.new(settings.secret_key.encode(), guest_id.encode(), hashlib.sha256).hexdigest()[:32]


def principal(request: Request, db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)) -> Principal:
    token = request.cookies.get(SESSION_COOKIE)
    user = sess = None
    if token:
        sess = db.get(m.Session, token_hash(token))
        if sess and sess.revoked_at is None and sess.expires_at > m.now():
            user = db.get(m.User, sess.user_id)
            if user and user.closed_at:
                user, sess = None, None
        else:
            sess = None
    p = Principal(user, sess, request.cookies.get(GUEST_COOKIE))
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        sent = request.headers.get("x-csrf-token", "")
        if user:
            if not hmac.compare_digest(sent, sess.csrf_token):
                raise ApiError(403, "csrf_failed", "The request could not be verified.")
        elif p.guest_id and request.url.path.startswith(("/v1/consents",)):
            if not hmac.compare_digest(sent, _guest_csrf(settings, p.guest_id)):
                raise ApiError(403, "csrf_failed", "The request could not be verified.")
    return p


def require_user(p: Principal = Depends(principal)) -> Principal:
    if not p.user:
        raise ApiError(401, "not_authenticated", "Sign in to use a saved workspace.")
    return p


def ensure_guest(request: Request, response: Response, settings: Settings) -> str:
    gid = request.cookies.get(GUEST_COOKIE)
    if not gid or len(gid) < 20:
        gid = secrets.token_urlsafe(24)
        response.set_cookie(GUEST_COOKIE, gid, httponly=True, secure=settings.cookie_secure, samesite="lax", path="/")
    return gid


class RateLimiter:
    def __init__(self):
        self._hits: dict[str, deque] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, key: str, limit: int, window: float = 60.0) -> bool:
        t = time.monotonic()
        with self._lock:
            q = self._hits[key]
            while q and q[0] < t - window:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(t)
            return True

    def reset(self):
        with self._lock:
            self._hits.clear()


LIMITER = RateLimiter()


class GuestConsents:
    """Consents for guests, kept in server memory only and keyed by an opaque cookie.

    No case data is stored here, only which permissions were switched on.
    """

    def __init__(self):
        self._d: dict[str, set[str]] = {}
        self._lock = threading.Lock()

    def get(self, gid: str | None) -> set[str]:
        if not gid:
            return set()
        with self._lock:
            return set(self._d.get(gid, set()))

    def set(self, gid: str, kind: str, on: bool):
        with self._lock:
            s = self._d.setdefault(gid, set())
            (s.add if on else s.discard)(kind)

    def clear(self, gid: str):
        with self._lock:
            self._d.pop(gid, None)


GUEST_CONSENTS = GuestConsents()


def consents_for(p: Principal, db: DbSession) -> set[str]:
    if p.user:
        rows = db.query(m.Consent).filter(m.Consent.user_id == p.user.id, m.Consent.revoked_at.is_(None)).all()
        return {r.kind for r in rows}
    return GUEST_CONSENTS.get(p.guest_id)
