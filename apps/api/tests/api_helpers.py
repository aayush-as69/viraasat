"""Test client set-up against the PostgreSQL test database."""

import os
import subprocess
import sys
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

API = Path(__file__).resolve().parents[1]
TEST_DB = os.environ.get("VIRAASAT_TEST_DATABASE_URL", "postgresql+psycopg://viraasat:viraasat@localhost:5432/viraasat_test")


def reset_database():
    """Downgrade to an empty schema and migrate up again, which also exercises the migrations."""
    env = {**os.environ, "VIRAASAT_MIGRATION_URL": TEST_DB}
    subprocess.run([sys.executable, "-m", "alembic", "downgrade", "base"], cwd=API, env=env, check=False, capture_output=True)
    eng = create_engine(TEST_DB)
    with eng.begin() as c:
        left = c.execute(text("select count(*) from pg_tables where schemaname='public' and tablename <> 'alembic_version'")).scalar()
    eng.dispose()
    assert left == 0, "downgrade did not remove every table"
    subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=API, env=env, check=True, capture_output=True)


def make_settings(**over):
    from viraasat.config import Settings

    base = dict(
        env="test",
        database_url=TEST_DB,
        secret_key="test-secret-key-that-is-long-enough-123",
        storage_dir="/tmp/viraasat-test-storage",
        fixed_date="2026-12-26",
        rate_limit_per_minute=100000,
        allowed_origins="http://localhost:3000",
    )
    base.update(over)
    return Settings(**base)


def make_client(settings):
    from viraasat.api.app import create_app
    from viraasat.config import get_settings
    from viraasat.db.session import reset_engine

    reset_engine(settings.database_url)
    app = create_app(settings)
    app.dependency_overrides[get_settings] = lambda: settings
    return TestClient(app)


class User:
    """A signed-in browser: its own cookie jar and CSRF token."""

    def __init__(self, settings, email, name="", editor=False, reviewer=False):
        self.c = make_client(settings)
        r = self.c.post("/v1/auth/register", json={"email": email, "password": "correct horse battery", "display_name": name})
        assert r.status_code == 200, r.text
        self.id = r.json()["user"]["id"]
        self.csrf = r.json()["csrf_token"]
        if editor or reviewer:
            from viraasat.db import models as m
            from viraasat.db.session import session_scope

            with session_scope() as db:
                u = db.get(m.User, self.id)
                u.is_policy_editor, u.is_policy_reviewer = editor, reviewer

    def h(self, **extra):
        return {"x-csrf-token": self.csrf, **extra}

    def get(self, url, **kw):
        return self.c.get(url, **kw)

    def post(self, url, json=None, headers=None, **kw):
        return self.c.post(url, json=json, headers=self.h(**(headers or {})), **kw)

    def patch(self, url, json=None, headers=None):
        return self.c.patch(url, json=json, headers=self.h(**(headers or {})))

    def put(self, url, json=None, headers=None):
        return self.c.put(url, json=json, headers=self.h(**(headers or {})))

    def delete(self, url, headers=None):
        return self.c.delete(url, headers=self.h(**(headers or {})))
