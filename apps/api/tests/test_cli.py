"""Operator CLI: seed, reset, check-config, check-policies and load-sources.

Runs against the PostgreSQL test database named by VIRAASAT_TEST_DATABASE_URL.
Every storage directory used here is a pytest temporary directory.
"""

import pytest
from api_helpers import make_client, make_settings, reset_database
from cryptography.fernet import Fernet
from sqlalchemy import create_engine, text

from viraasat import cli

PASSWORD = "demo-password-for-tests"


@pytest.fixture(scope="module", autouse=True)
def fresh_db():
    reset_database()


@pytest.fixture
def storage(tmp_path):
    return tmp_path / "var" / "storage"


def dev(storage, **over):
    return make_settings(storage_dir=str(storage), **over)


def production(storage, **over):
    base = dict(
        env="production",
        storage_dir=str(storage),
        fixed_date="",
        secret_key="p" * 48,
        cookie_secure=True,
        file_encryption_key=Fernet.generate_key().decode(),
        allowed_origins="https://viraasat.example",
        demo_users_enabled=False,
    )
    base.update(over)
    return make_settings(**base)


def count(settings, sql):
    eng = create_engine(settings.database_url)
    with eng.connect() as c:
        n = c.execute(text(sql)).scalar()
    eng.dispose()
    return n


# ------------------------------------------------------------------ check-config


def test_check_config_development_lists_what_production_would_refuse(storage, capsys):
    assert cli.main(["check-config"], dev(storage)) == 0
    shown = capsys.readouterr().out
    assert "would be refused in production" in shown
    assert "VIRAASAT_COOKIE_SECURE must be true" in shown
    assert "test-secret-key" not in shown  # secret values are never printed
    assert ":viraasat@" not in shown  # nor the database password


def test_check_config_as_production_fails_on_development_defaults(storage, capsys):
    assert cli.main(["check-config", "--as-production"], dev(storage)) == 1
    assert "PRODUCTION SAFETY CHECK FAILED" in capsys.readouterr().out


def test_check_config_production_rejects_demo_settings(storage, capsys):
    unsafe = production(storage, demo_users_enabled=True, test_review_bypass=True, fixed_date="2026-12-26")
    assert cli.main(["check-config"], unsafe) == 1
    shown = capsys.readouterr().out
    for problem in ("VIRAASAT_DEMO_USERS_ENABLED must be false", "VIRAASAT_TEST_REVIEW_BYPASS must be false", "VIRAASAT_FIXED_DATE must be empty"):
        assert problem in shown


def test_check_config_production_passes_with_safe_settings(storage, capsys):
    assert cli.main(["check-config", "--check-db"], production(storage)) == 0
    shown = capsys.readouterr().out
    assert "Production safety check passed" in shown
    assert "reachable" in shown


def test_other_commands_refuse_unsafe_production_settings(storage, capsys):
    unsafe = production(storage, cookie_secure=False)
    for argv in (["seed"], ["load-sources"], ["reset", "--yes"]):
        assert cli.main(argv, unsafe) == 2
    assert "Unsafe production settings" in capsys.readouterr().out


# ------------------------------------------------------------------ policies and sources


def test_check_policies_validates_every_release(storage, capsys):
    assert cli.main(["check-policies"], dev(storage)) == 0
    shown = capsys.readouterr().out
    assert "sample-banks-2026.1" in shown and "in-banks-2026.0-draft" in shown


def test_load_sources_is_idempotent_and_fetches_nothing(storage, capsys):
    s = dev(storage)
    assert cli.main(["load-sources"], s) == 0
    first = count(s, "select count(*) from sources")
    assert first >= 10
    assert cli.main(["load-sources"], s) == 0
    assert count(s, "select count(*) from sources") == first
    assert count(s, "select count(*) from source_checks") == 0
    assert "0 new" in capsys.readouterr().out


# ------------------------------------------------------------------ seed


def test_seed_without_demo_flag_creates_no_accounts(storage, capsys):
    s = dev(storage, demo_users_enabled=False)
    assert cli.main(["seed"], s) == 0
    assert count(s, "select count(*) from users where is_demo") == 0
    assert "Demo accounts not created" in capsys.readouterr().out


def test_seed_refuses_demo_accounts_in_production(storage):
    s = production(storage, demo_users_enabled=True)
    assert cli.main(["seed"], s) == 2
    assert count(s, "select count(*) from users where is_demo") == 0


def test_seed_creates_labelled_demo_accounts_and_one_fictional_case(storage, capsys):
    s = dev(storage, demo_users_enabled=True)
    assert cli.main(["seed", "--demo-password", PASSWORD], s) == 0
    shown = capsys.readouterr().out
    assert "fictional" in shown
    assert count(s, "select count(*) from users where is_demo") == 3
    assert count(s, "select count(*) from users where is_demo and is_policy_editor and not is_policy_reviewer") == 1
    assert count(s, "select count(*) from users where is_demo and is_policy_reviewer and not is_policy_editor") == 1
    assert count(s, "select count(*) from users where is_demo and display_name not like '%(fictional)'") == 0
    assert count(s, "select count(*) from cases where sample and release_id = 'sample-banks-2026.1'") == 1
    # Running it again adds nothing.
    assert cli.main(["seed"], s) == 0
    assert count(s, "select count(*) from users where is_demo") == 3
    assert count(s, "select count(*) from cases") == 1
    assert count(s, "select count(*) from workspaces") == 1


def test_demo_case_keeps_the_opening_case_boundaries(storage):
    s = dev(storage, demo_users_enabled=True)
    cli.main(["seed", "--demo-password", PASSWORD], s)
    c = make_client(s)
    r = c.post("/v1/auth/login", json={"email": "demo.family@viraasat.invalid", "password": PASSWORD})
    assert r.status_code == 200, r.text
    ws = c.get("/v1/workspaces").json()["workspaces"]
    assert [w["name"] for w in ws] == [cli.DEMO_WORKSPACE]
    case_id = c.get(f"/v1/workspaces/{ws[0]['id']}/cases").json()["cases"][0]["id"]
    body = c.get(f"/v1/cases/{case_id}").json()
    assert body["case"]["sample"] is True
    assets = {a["id"]: a for a in body["facts"]["assets"]}
    # The mother's nomination belongs to the first account only, the FD nomination stays open, the PF lead stays unconfirmed.
    assert assets["a1"]["nomination"]["state"] == "present"
    assert assets["a2"]["nomination"]["state"] == "unknown"
    assert assets["a4"]["lead_status"] == "unresolved"
    statuses = {r["asset_id"]: r["status"] for r in body["plan"]["results"]}
    assert statuses["a1"] == "supported_procedure"
    assert statuses["a2"] == "needs_information"
    assert statuses.get("a4") != "supported_procedure"


def test_demo_accounts_are_refused_when_demo_mode_is_off(storage):
    on = dev(storage, demo_users_enabled=True)
    cli.main(["seed", "--demo-password", PASSWORD], on)
    off = dev(storage, demo_users_enabled=False)
    r = make_client(off).post("/v1/auth/login", json={"email": "demo.reviewer@viraasat.invalid", "password": PASSWORD})
    assert r.status_code == 403


def test_seed_rejects_a_short_demo_password(storage):
    assert cli.main(["seed", "--demo-password", "short"], dev(storage, demo_users_enabled=True)) == 2


# ------------------------------------------------------------------ reset


def test_reset_needs_confirmation(storage, monkeypatch, capsys):
    s = dev(storage)
    cli.main(["load-sources"], s)
    monkeypatch.setattr("sys.stdin.isatty", lambda: False)
    assert cli.main(["reset"], s) == 2
    assert "--yes" in capsys.readouterr().out
    assert count(s, "select count(*) from sources") > 0


def test_reset_prompt_cancels_unless_reset_is_typed(storage, monkeypatch):
    s = dev(storage)
    cli.main(["load-sources"], s)
    monkeypatch.setattr("sys.stdin.isatty", lambda: True)
    monkeypatch.setattr("builtins.input", lambda _prompt: "no")
    assert cli.main(["reset"], s) == 1
    assert count(s, "select count(*) from sources") > 0


def test_reset_refuses_in_production(storage, capsys):
    s = production(storage)
    cli.main(["load-sources"], s)
    assert cli.main(["reset", "--yes"], s) == 2
    assert "Refusing to reset" in capsys.readouterr().out
    assert count(s, "select count(*) from sources") > 0


def test_reset_recreates_schema_and_clears_stored_files(storage):
    s = dev(storage, demo_users_enabled=True)
    cli.main(["seed", "--demo-password", PASSWORD], s)
    (storage / "files").mkdir(parents=True, exist_ok=True)
    (storage / "files" / "abc123").write_bytes(b"ciphertext")
    key_file = storage.parent / "dev-file-key"
    key_file.write_text("kept")
    assert cli.main(["reset", "--yes"], s) == 0
    assert count(s, "select count(*) from users") == 0
    assert count(s, "select count(*) from sources") == 0
    assert count(s, "select version_num from alembic_version") is not None
    assert list(storage.iterdir()) == []
    assert key_file.read_text() == "kept"  # the key lives outside the storage directory and is left alone


def test_storage_guard_rejects_project_directories():
    # Only the path check runs here; nothing is deleted.
    for path in (cli.API_DIR, cli.API_DIR.parents[1]):
        with pytest.raises(RuntimeError, match="refusing to clear"):
            cli._storage_root(make_settings(storage_dir=str(path)))
