"""Operator commands for local setup, demos and deployment checks.

    python -m viraasat.cli check-config [--as-production] [--check-db]
    python -m viraasat.cli check-policies
    python -m viraasat.cli load-sources
    python -m viraasat.cli seed [--demo-password PASSWORD]
    python -m viraasat.cli reset [--yes]

``seed`` loads the public source registry. Only when
VIRAASAT_DEMO_USERS_ENABLED=true and the environment is not production does it
also create three clearly labelled demo accounts and one fictional sample
case. ``reset`` deletes every saved workspace and file in the configured
database and refuses to run in production.
"""

from __future__ import annotations

import argparse
import json
import os
import secrets
import shutil
import sys
from contextlib import contextmanager
from pathlib import Path

from pydantic import ValidationError

from .config import Settings, UnsafeConfiguration, check_production_safety

API_DIR = Path(__file__).resolve().parents[1]

DEMO_WORKSPACE = "Demo family (fictional sample)"
DEMO_CASE_TITLE = "Sample case: Papa (fictional)"
DEMO_ACCOUNTS = (
    # key, email, display name, role flags
    ("editor", "demo.editor@viraasat.invalid", "Demo policy editor (fictional)", {"is_policy_editor": True}),
    ("reviewer", "demo.reviewer@viraasat.invalid", "Demo policy reviewer (fictional)", {"is_policy_reviewer": True}),
    ("family", "demo.family@viraasat.invalid", "Demo family member (fictional)", {}),
)
SAMPLE_RELEASE = "sample-banks-2026.1"


def out(msg: str = "") -> None:
    print(msg, flush=True)


def safe_url(url: str) -> str:
    """The database address with the password hidden, for messages."""
    try:
        from sqlalchemy.engine import make_url

        return make_url(url).render_as_string(hide_password=True)
    except Exception:  # noqa: BLE001
        return "(unparseable database URL)"


@contextmanager
def session_for(settings: Settings):
    from .db.session import reset_engine, session_scope

    reset_engine(settings.database_url)
    with session_scope() as db:
        yield db


def find_fixture(*parts: str) -> Path:
    for parent in Path(__file__).resolve().parents:
        p = parent.joinpath("fixtures", *parts)
        if p.exists():
            return p
    raise FileNotFoundError("/".join(("fixtures",) + parts))


# --------------------------------------------------------------------------- check-config


def production_problems(settings: Settings) -> list[str]:
    """What the production safety check would refuse if these settings ran in production."""
    probe = settings.model_copy(update={"env": "production"})
    try:
        check_production_safety(probe)
    except UnsafeConfiguration as exc:
        return [p.strip() for p in str(exc).split(";") if p.strip()]
    return []


def provider_summary(settings: Settings) -> list[tuple[str, str]]:
    """Configured or not, never the values."""
    gemini = "not configured (no key)" if not settings.gemini_api_key else ("key set, model missing" if not settings.gemini_model else "configured")
    gnani = "configured" if settings.gnani_api_key else "not configured (no key)"
    if not settings.ocr_server_enabled:
        ocr = "turned off"
    elif shutil.which(settings.tesseract_cmd):
        ocr = "tesseract found"
    else:
        ocr = "tesseract not found on PATH"
    return [("Gemini", gemini), ("Gnani speech", gnani), ("Server OCR", ocr)]


def cmd_check_config(settings: Settings, args) -> int:
    out(f"Environment:        {settings.env}")
    out(f"Database:           {safe_url(settings.database_url)}")
    out(f"Sample mode:        {'on' if settings.sample_mode_enabled else 'off'}")
    out(f"Demo accounts:      {'on' if settings.demo_users_enabled else 'off'}")
    out(f"Fixed date:         {settings.fixed_date or '(real clock)'}")
    for name, state in provider_summary(settings):
        out(f"{name + ':':<20}{state}")
    problems = production_problems(settings)
    code = 0
    if settings.is_production or args.as_production:
        if problems:
            out("\nPRODUCTION SAFETY CHECK FAILED:")
            for p in problems:
                out(f"  - {p}")
            code = 1
        else:
            out("\nProduction safety check passed.")
    else:
        out(f"\nDevelopment settings are acceptable for {settings.env}.")
        if problems:
            out("These settings would be refused in production:")
            for p in problems:
                out(f"  - {p}")
    if args.check_db:
        try:
            from sqlalchemy import text

            with session_for(settings) as db:
                db.execute(text("select 1"))
            out("Database:           reachable")
        except Exception as exc:  # noqa: BLE001
            out(f"Database:           NOT reachable ({type(exc).__name__})")
            code = code or 1
    return code


# --------------------------------------------------------------------------- policies and sources


def cmd_check_policies(settings: Settings, args) -> int:
    from .engine.policy import PolicyError, load_all

    try:
        releases = load_all()
    except PolicyError as exc:
        out(f"Policy validation failed: {exc}")
        return 1
    for rid, rel in sorted(releases.items()):
        out(f"{rid:<28} v{rel['version']:<10} mode={rel['mode']:<6} status={rel['status']:<10} rules={len(rel.get('rules', []))}")
    out(f"{len(releases)} release file(s) valid.")
    return 0


def load_sources(settings: Settings) -> tuple[int, int]:
    from .db import models as m
    from .services.sources import sync_registry

    with session_for(settings) as db:
        added = sync_registry(db)
        total = db.query(m.Source).count()
    return added, total


def cmd_load_sources(settings: Settings, args) -> int:
    added, total = load_sources(settings)
    out(f"Source registry loaded: {added} new, {total} in total. No source was fetched.")
    return 0


# --------------------------------------------------------------------------- seed


def demo_facts() -> dict:
    """The opening family case with fictional banks, confirmed as a person would after review."""
    from .intake.confirm import build_facts
    from .intake.extractor import extract
    from .intake.verify import verify

    text = json.loads(find_fixture("cases", "opening-case.json").read_text(encoding="utf-8"))["sample_banks"]["hi-Latn"]
    ex = verify(text, extract(text))
    decisions = {p["id"]: {"action": "accept"} for p in ex["proposals"]}
    # The daughter later confirms the Kaveri account was in her father's name alone. The FD nomination stays open.
    edits = [{"asset_id": "a1", "set": {"holding": {"state": "present", "value": "sole"}}}]
    return build_facts(ex, decisions, asset_edits=edits)


def _create_demo_case(db, settings: Settings, owner) -> str:
    from .api.routes_workspace import _evaluate_and_snapshot, _project_facts
    from .db import models as m
    from .engine.facts import fingerprint, normalize

    ws = m.Workspace(name=DEMO_WORKSPACE, owner_id=owner.id)
    db.add(ws)
    db.flush()
    db.add(m.Member(workspace_id=ws.id, user_id=owner.id, role="owner"))
    facts = normalize(demo_facts())
    facts["revision"] = 1
    case = m.Case(workspace_id=ws.id, title=DEMO_CASE_TITLE, current_revision=1, release_id=SAMPLE_RELEASE, sample=True)
    db.add(case)
    db.flush()
    db.add(m.FactRevision(case_id=case.id, revision=1, facts=facts, fingerprint=fingerprint(facts), created_by=owner.id, note="demo seed (fictional)"))
    _project_facts(db, case, facts)
    _evaluate_and_snapshot(db, case, facts, settings)
    db.add(m.Task(case_id=case.id, title="Find the Kaveri Gramin Bank passbook (sample)", created_by=owner.id))
    db.add(m.ActivityLog(workspace_id=ws.id, actor_user_id=owner.id, action="demo_seeded", target_type="case", target_id=case.id))
    return case.id


def seed_demo(settings: Settings, password: str | None) -> dict:
    from .api.security import hash_password
    from .db import models as m
    from .services.releases import store

    report = {"created": [], "existing": [], "case_id": None}
    with session_for(settings) as db:
        store().load_db(db)
        users = {}
        for key, email, name, flags in DEMO_ACCOUNTS:
            u = db.query(m.User).filter(m.User.email == email).one_or_none()
            if u is None:
                u = m.User(email=email, password_hash=hash_password(password), display_name=name, is_demo=True, **flags)
                db.add(u)
                db.flush()
                report["created"].append(email)
            else:
                u.is_demo = True
                u.display_name = name
                for flag, value in flags.items():
                    setattr(u, flag, value)
                report["existing"].append(email)
            users[key] = u
        owner = users["family"]
        has_ws = db.query(m.Workspace).filter(m.Workspace.owner_id == owner.id, m.Workspace.deleted_at.is_(None)).first()
        if has_ws is None and settings.sample_mode_enabled and store().active(SAMPLE_RELEASE):
            report["case_id"] = _create_demo_case(db, settings, owner)
    return report


def reset_demo_passwords(settings: Settings, password: str) -> int:
    from .api.security import hash_password
    from .db import models as m

    with session_for(settings) as db:
        n = 0
        for _key, email, _name, _flags in DEMO_ACCOUNTS:
            u = db.query(m.User).filter(m.User.email == email, m.User.is_demo.is_(True)).one_or_none()
            if u is not None:
                u.password_hash = hash_password(password)
                n += 1
    return n


def cmd_seed(settings: Settings, args) -> int:
    added, total = load_sources(settings)
    out(f"Source registry loaded: {added} new, {total} in total. No source was fetched.")
    if not settings.demo_users_enabled:
        out("Demo accounts not created: VIRAASAT_DEMO_USERS_ENABLED is false.")
        return 0
    if settings.is_production:
        out("Refusing to create demo accounts in production.")
        return 2
    if args.demo_password is not None and len(args.demo_password) < 10:
        out("The demo password must be at least 10 characters.")
        return 2
    generated = args.demo_password is None
    password = args.demo_password or secrets.token_urlsafe(12)
    report = seed_demo(settings, password)
    if args.demo_password and report["existing"]:
        reset_demo_passwords(settings, password)
    out("Demo accounts (fictional, for local demos only; refused when demo accounts are off):")
    for _key, email, name, _flags in DEMO_ACCOUNTS:
        state = "created" if email in report["created"] else "already present"
        out(f"  {email:<34} {name} [{state}]")
    if report["created"] or args.demo_password:
        out(f"Demo password: {password}" + ("  (generated; pass --demo-password to choose one)" if generated else ""))
    else:
        out("Existing demo passwords were left unchanged. Run seed --demo-password <new> to set one.")
    if report["case_id"]:
        out(f"Created the fictional sample case in '{DEMO_WORKSPACE}' for the demo family account.")
    elif not settings.sample_mode_enabled:
        out("Sample case not created: sample mode is off.")
    else:
        out("The demo family account already has a workspace; no new sample case was added.")
    return 0


# --------------------------------------------------------------------------- reset


def _storage_root(settings: Settings) -> Path:
    root = Path(settings.storage_dir).resolve()
    if len(root.parts) < 3 or root in (Path.home().resolve(), Path.cwd().resolve(), API_DIR, API_DIR.parents[1]):
        raise RuntimeError(f"refusing to clear {root}: it does not look like a storage directory")
    return root


def clear_storage(settings: Settings) -> int:
    root = _storage_root(settings)
    if not root.exists():
        return 0
    n = 0
    for child in root.iterdir():
        if child.is_dir() and not child.is_symlink():
            n += sum(1 for p in child.rglob("*") if p.is_file())
            shutil.rmtree(child)
        else:
            child.unlink()
            n += 1
    return n


def migrate(settings: Settings, *, down_first: bool) -> None:
    from alembic.config import Config

    from alembic import command

    cfg = Config(str(API_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(API_DIR / "alembic"))
    previous = os.environ.get("VIRAASAT_MIGRATION_URL")
    os.environ["VIRAASAT_MIGRATION_URL"] = settings.database_url
    try:
        if down_first:
            command.downgrade(cfg, "base")
        command.upgrade(cfg, "head")
    finally:
        if previous is None:
            os.environ.pop("VIRAASAT_MIGRATION_URL", None)
        else:
            os.environ["VIRAASAT_MIGRATION_URL"] = previous


def cmd_reset(settings: Settings, args) -> int:
    if settings.is_production:
        out("Refusing to reset: VIRAASAT_ENV is production.")
        return 2
    target = safe_url(settings.database_url)
    storage = _storage_root(settings)
    out(f"This deletes every saved workspace, case, account and shared file in {target}")
    out(f"and every file under {storage}. Data kept only in a browser is not affected.")
    if not args.yes:
        if not sys.stdin.isatty():
            out("Not confirmed. Run again with --yes to confirm without a prompt.")
            return 2
        if input('Type "reset" to continue: ').strip() != "reset":
            out("Cancelled. Nothing was changed.")
            return 1
    migrate(settings, down_first=True)
    removed = clear_storage(settings)
    out(f"Database schema recreated. {removed} stored file(s) removed.")
    out("Run `python -m viraasat.cli seed` to load the source registry again.")
    return 0


# --------------------------------------------------------------------------- entry point


def parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(prog="python -m viraasat.cli", description="Viraasat operator commands.")
    sub = ap.add_subparsers(dest="command", required=True)
    c = sub.add_parser("check-config", help="show settings (never secret values) and run the production safety check")
    c.add_argument("--as-production", action="store_true", help="fail if these settings would be refused in production")
    c.add_argument("--check-db", action="store_true", help="also check that the database answers")
    sub.add_parser("check-policies", help="validate every policy release file")
    sub.add_parser("load-sources", help="load the public source registry into the database (no fetching)")
    s = sub.add_parser("seed", help="load sources and, when allowed, demo accounts with a fictional sample case")
    s.add_argument("--demo-password", help="password for the demo accounts (default: generated and printed)")
    r = sub.add_parser("reset", help="delete and recreate the local database schema and clear stored files")
    r.add_argument("--yes", action="store_true", help="confirm without a prompt")
    return ap


COMMANDS = {
    "check-config": cmd_check_config,
    "check-policies": cmd_check_policies,
    "load-sources": cmd_load_sources,
    "seed": cmd_seed,
    "reset": cmd_reset,
}


def main(argv: list[str] | None = None, settings: Settings | None = None) -> int:
    args = parser().parse_args(argv)
    if settings is None:
        try:
            settings = Settings()
        except ValidationError as exc:
            out(f"Invalid settings: {exc.error_count()} problem(s). Check the VIRAASAT_* variables.")
            return 2
    if args.command not in ("check-config", "check-policies"):
        try:
            check_production_safety(settings)
        except UnsafeConfiguration as exc:
            out(f"Unsafe production settings: {exc}")
            return 2
    try:
        return COMMANDS[args.command](settings, args)
    except Exception as exc:  # noqa: BLE001 - operator-facing message, no data in it
        detail = str(exc).replace(settings.database_url, safe_url(settings.database_url))[:300]
        out(f"{args.command} failed: {type(exc).__name__}: {detail}")
        return 1


if __name__ == "__main__":  # pragma: no cover
    sys.exit(main())
