"""Phase 4 acceptance for policy updates: source changes, failed fetches, suspension, independent approval and rollback.

Everything here runs in the test environment with synthetic users. No real
policy is approved by these tests; the approved copy exists only in the test database.
"""

import copy

import httpx
import pytest
from api_helpers import User, make_settings, reset_database

from viraasat.db import models as m
from viraasat.db.session import session_scope
from viraasat.services.releases import STORE, store
from viraasat.worker import monitor

ICICI_URL = "https://www.icici.bank.in/deceased-claim-policy-and-forms"


@pytest.fixture(scope="module")
def settings():
    reset_database()
    return make_settings()


@pytest.fixture(scope="module")
def people(settings):
    return {
        "editor": User(settings, "editor@example.test", "Editor", editor=True),
        "reviewer": User(settings, "reviewer@example.test", "Reviewer", reviewer=True),
        "family": User(settings, "family@example.test", "Family"),
    }


@pytest.fixture(autouse=True, scope="module")
def restore_store():
    yield
    STORE._versions.clear()
    STORE.loaded = False


def candidate():
    rel = copy.deepcopy(store().version("in-banks-2026.0-draft", "2026.0.0-draft"))
    rel["version"] = "2026.0.1-test"
    rel["citations"] = [c for c in rel["citations"] if c["id"] in ("c-icici-claims-page",)]
    rel["institutions"] = [i for i in rel["institutions"] if i["id"] == "icici"]
    rel["rules"] = [r for r in rel["rules"] if r["institution"] == "icici"]
    rel["figures"] = {k: v for k, v in rel["figures"].items() if v.get("institution") == "icici"}
    for i in rel["institutions"]:
        i["citations"] = ["c-icici-claims-page"]
    return rel


FACTS = {
    "people": [{"id": "p_father", "relation_to_user": "father", "is_deceased": True}, {"id": "p_mother", "relation_to_user": "mother", "is_minor": False}],
    "assets": [
        {
            "id": "a1",
            "category": "bank_savings",
            "product": "savings",
            "institution": {"id": "icici"},
            "holding": {"state": "present", "value": "sole"},
            "nomination": {"state": "present", "value": {"nominees": [{"person_id": "p_mother"}]}},
        }
    ],
}


def test_independent_approval_suspension_and_rollback(people):
    ed, rv, fam = people["editor"], people["reviewer"], people["family"]
    assert fam.get("/v1/review/releases").status_code == 403

    ws = fam.post("/v1/workspaces", json={"name": "F"}).json()["workspace"]["id"]
    cid = fam.post(f"/v1/workspaces/{ws}/cases", json={"facts": FACTS, "release_id": "in-banks-2026.0-draft"}).json()["case"]["id"]
    first = fam.get(f"/v1/cases/{cid}").json()["plan"]
    assert first["results"][0]["reason_code"] == "policy_not_approved"

    r = ed.post("/v1/review/releases", json={"document": candidate()})
    assert r.status_code == 200 and r.json()["status"] == "draft"
    base = "/v1/review/releases/in-banks-2026.0-draft/2026.0.1-test/transition"
    assert rv.post(base, json={"to": "review"}).status_code == 403, "only an editor submits"
    assert ed.post(base, json={"to": "review"}).status_code == 200
    assert ed.post(base, json={"to": "approved"}).status_code == 403, "the author cannot approve"
    r = rv.post(base, json={"to": "approved", "note": "test environment approval"})
    assert r.status_code == 200 and r.json()["active"] == "2026.0.1-test"

    # Synthetic preview for reviewers, without opening any family file.
    syn = rv.post("/v1/review/synthetic-evaluate", json={"release_id": "in-banks-2026.0-draft", "version": "2026.0.1-test"}).json()
    assert syn["preview_only"] and any(c["case"] == "named-banks-icici" for c in syn["cases"])

    re1 = fam.post(f"/v1/cases/{cid}/re-evaluate").json()
    assert re1["original"]["results"][0]["status"] == "coverage_unavailable"
    assert re1["current"]["results"][0]["status"] == "supported_procedure", "original and new results are shown side by side"

    assert ed.post(base, json={"to": "suspended", "note": "source changed"}).status_code == 200
    re2 = fam.post(f"/v1/cases/{cid}/re-evaluate").json()
    assert re2["current"]["results"][0]["reason_code"] in ("policy_suspended", "policy_not_approved")

    assert rv.post(base, json={"to": "rolled_back"}).status_code == 200
    active = store().active("in-banks-2026.0-draft")
    assert active["version"] == "2026.0.0-draft" and active["status"] == "draft"
    hist = rv.get("/v1/review/releases").json()["releases"]
    rel = next(x for x in hist if x["release_id"] == "in-banks-2026.0-draft")
    tested = next(v for v in rel["versions_detail"] if v["version"] == "2026.0.1-test")
    assert [h["to"] for h in tested["history"]] == ["draft", "review", "approved", "suspended", "rolled_back"]
    assert all(h["test_environment"] for h in tested["history"][1:])
    # The earlier snapshot is still readable exactly as it was.
    plans = fam.get(f"/v1/cases/{cid}/revisions").json()["plans"]
    assert len(plans) >= 3


def test_real_release_with_unchecked_citations_cannot_be_approved(people):
    ed, rv = people["editor"], people["reviewer"]
    rel = copy.deepcopy(store().version("in-banks-2026.0-draft", "2026.0.0-draft"))
    rel["version"] = "2026.0.2-test"
    assert ed.post("/v1/review/releases", json={"document": rel}).status_code == 200
    base = "/v1/review/releases/in-banks-2026.0-draft/2026.0.2-test/transition"
    ed.post(base, json={"to": "review"})
    r = rv.post(base, json={"to": "approved"})
    assert r.status_code == 422 and "c-sbi-claim-forms" in r.json()["error"]["unchecked"]


def page(version_text):
    return f"<html><body><h1>Deceased Claim Forms</h1><p>{version_text}</p><a href='/forms/annex-1.pdf'>Annexure 1</a></body></html>"


def test_monitor_changed_source_failed_fetch_and_manual_check(settings, people):
    state = {"n": 0, "fail": False}

    def handler(request: httpx.Request):  # labelled synthetic transport
        if request.url.path == "/robots.txt":
            return httpx.Response(200, text="User-agent: *\nDisallow: /private/\n")
        if state["fail"]:
            return httpx.Response(500)
        state["n"] += 1
        return httpx.Response(
            200, text=page("Annexure 1 claim form" if state["n"] == 1 else "Annexure 1 and Annexure 16 now required"), headers={"content-type": "text/html"}
        )

    t = httpx.MockTransport(handler)
    with session_scope() as db:
        r1 = monitor.run_once(db, settings, transport=t, only=["icici-claims"])
        r2 = monitor.run_once(db, settings, transport=t, only=["icici-claims"])
        src = db.get(m.Source, "icici-claims")
        ok_time = src.last_success_at
        state["fail"] = True
        r3 = monitor.run_once(db, settings, transport=t, only=["icici-claims"])
        assert db.get(m.Source, "icici-claims").last_success_at == ok_time, "a failed fetch never refreshes a date"
    assert [r1[0]["outcome"], r2[0]["outcome"], r3[0]["outcome"]] == ["fetched_unchanged", "fetched_changed", "fetch_error"]
    draft = store().version("in-banks-2026.0-draft", "2026.0.0-draft")
    assert next(c for c in draft["citations"] if c["id"] == "c-icici-claims-page")["last_checked"] == "2026-12-26", "verification dates are untouched"

    q = people["editor"].get("/v1/review/queue").json()
    change = next(c for c in q["changes"] if c["source_id"] == "icici-claims")
    assert "Annexure 16" in change["new_text"] and "Annexure 16" not in change["old_text"]
    assert any(a["rule_id"].startswith("icici-") for a in change["affected_rules"])
    assert any(f["source_id"] == "icici-claims" and f["outcome"] == "fetch_error" for f in q["failed_checks"])

    man = people["editor"].post("/v1/review/sources/sbi-claim-forms/manual", json={"text": "Manually uploaded copy of the SBI forms booklet for review."})
    assert man.status_code == 200 and man.json()["check"]["method"] == "manual_upload"


def test_monitor_refuses_off_allowlist_redirects(settings):
    def handler(request):
        if request.url.path == "/robots.txt":
            return httpx.Response(404)
        return httpx.Response(302, headers={"location": "https://evil.example.com/x"})

    with session_scope() as db:
        r = monitor.run_once(db, settings, transport=httpx.MockTransport(handler), only=["lic-claims"])
    assert r[0]["outcome"] == "not_allowlisted"
