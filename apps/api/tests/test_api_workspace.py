"""Phase 2 acceptance: family workspace, roles, revocation, claims history, documents and deletion."""

import json

import pytest
from api_helpers import User, make_settings, reset_database
from conftest import ROOT, confirm_all

OPENING = json.loads((ROOT / "fixtures" / "cases" / "opening-case.json").read_text())


@pytest.fixture(scope="module")
def settings():
    reset_database()
    return make_settings()


def sample_facts():
    facts, _ = confirm_all(
        OPENING["sample_banks"]["hi-Latn"],
        asset_edits=[
            {
                "asset_id": "a1",
                "set": {"holding": {"state": "present", "value": "sole"}, "amount": {"state": "present", "value": {"kind": "exact", "paise": 4_00_000_00}}},
            },
            {
                "asset_id": "a2",
                "set": {
                    "holding": {"state": "present", "value": "sole"},
                    "nomination": {"state": "present", "value": {"nominees": [{"person_id": "p_mother"}]}},
                },
            },
        ],
    )
    return facts


@pytest.fixture(scope="module")
def family(settings):
    owner = User(settings, "daughter@example.test", "Daughter")
    brother = User(settings, "brother@example.test", "Brother")
    stranger = User(settings, "stranger@example.test", "Stranger")
    ws = owner.post("/v1/workspaces", json={"name": "Family"}).json()["workspace"]
    case = owner.post(
        f"/v1/workspaces/{ws['id']}/cases",
        json={"title": "Papa", "facts": sample_facts(), "document_statuses": {"death-certificate|p_father": {"state": "missing"}}},
        headers={"Idempotency-Key": "move-1"},
    ).json()["case"]
    return {"owner": owner, "brother": brother, "stranger": stranger, "ws": ws["id"], "case": case["id"]}


def test_idempotent_case_creation(family, settings):
    again = family["owner"].post(f"/v1/workspaces/{family['ws']}/cases", json={"title": "Papa", "facts": sample_facts()}, headers={"Idempotency-Key": "move-1"})
    assert again.json()["case"]["id"] == family["case"]
    assert len(family["owner"].get(f"/v1/workspaces/{family['ws']}/cases").json()["cases"]) == 1


def test_brother_can_do_his_task_without_seeing_more(family):
    o, b, ws, cid = family["owner"], family["brother"], family["ws"], family["case"]
    task = o.post(
        f"/v1/cases/{cid}/tasks",
        json={"title": "Find Papa's death certificate", "detail": "Look in the steel almirah.", "document_key": "death-certificate|p_father"},
    ).json()["task"]
    inv = o.post(f"/v1/workspaces/{ws}/invitations", json={"role": "helper", "task_id": task["id"]}).json()
    token = inv["link"].split("#", 1)[1]
    assert b.post("/v1/invitations/accept", json={"token": token}).status_code == 200
    assert b.post("/v1/invitations/accept", json={"token": token}).status_code == 410, "invitations are single use"

    tasks = b.get(f"/v1/cases/{cid}/tasks").json()["tasks"]
    assert [t["id"] for t in tasks] == [task["id"]] and "claim_id" not in tasks[0]
    case = b.get(f"/v1/cases/{cid}").json()
    assert case["facts"] is None and case["plan"] is None
    for url in (
        f"/v1/cases/{cid}/claims",
        f"/v1/cases/{cid}/documents",
        f"/v1/cases/{cid}/export",
        f"/v1/cases/{cid}/revisions",
        f"/v1/cases/{cid}/gathering",
        f"/v1/workspaces/{ws}/activity",
        f"/v1/workspaces/{ws}/members",
    ):
        r = b.get(url)
        if r.status_code == 200:
            body = r.json()
            assert not body.get("claims") and not body.get("documents"), url
        else:
            assert r.status_code in (403, 404), url
    r = b.patch(f"/v1/tasks/{task['id']}", json={"status": "done", "document_found": True}, headers={"If-Match": str(task["version"])})
    assert r.status_code == 200 and r.json()["task"]["status"] == "done"
    docs = o.get(f"/v1/cases/{cid}/documents").json()["documents"]
    assert any(d["doc_type"] == "death-certificate" and d["status"] == "have_paper" for d in docs)
    assert b.patch(f"/v1/tasks/{task['id']}", json={"title": "rename"}).status_code == 403


def test_revocation_applies_on_next_request(family):
    o, b, ws, cid = family["owner"], family["brother"], family["ws"], family["case"]
    members = o.get(f"/v1/workspaces/{ws}/members").json()["members"]
    bm = next(m for m in members if m["display_name"] == "Brother")
    assert b.get(f"/v1/cases/{cid}/tasks").status_code == 200
    assert o.delete(f"/v1/workspaces/{ws}/members/{bm['id']}").status_code == 200
    assert b.get(f"/v1/cases/{cid}/tasks").status_code == 404
    assert b.get(f"/v1/cases/{cid}").status_code == 404


def test_other_families_are_isolated(family):
    s = family["stranger"]
    for url in (f"/v1/cases/{family['case']}", f"/v1/workspaces/{family['ws']}/cases", f"/v1/cases/{family['case']}/export"):
        assert s.get(url).status_code == 404
    own = s.post("/v1/workspaces", json={"name": "Other"}).json()["workspace"]
    assert s.get(f"/v1/workspaces/{own['id']}/cases").json()["cases"] == []


def test_balances_need_a_separate_grant(family, settings):
    o, ws, cid = family["owner"], family["ws"], family["case"]
    viewer = User(settings, "aunt@example.test", "Aunt")
    tok = o.post(f"/v1/workspaces/{ws}/invitations", json={"role": "viewer"}).json()["link"].split("#")[1]
    viewer.post("/v1/invitations/accept", json={"token": tok})
    facts = viewer.get(f"/v1/cases/{cid}").json()["facts"]
    assert facts["assets"][0]["amount"] == {"state": "hidden"}
    assert viewer.get(f"/v1/cases/{cid}/export").status_code == 403
    vm = next(m for m in o.get(f"/v1/workspaces/{ws}/members").json()["members"] if m["display_name"] == "Aunt")
    g = o.post(f"/v1/workspaces/{ws}/members/{vm['id']}/grants", json={"scope": "balances"}).json()["grant"]
    assert viewer.get(f"/v1/cases/{cid}").json()["facts"]["assets"][0]["amount"]["state"] == "present"
    o.delete(f"/v1/workspaces/{ws}/grants/{g['id']}")
    assert viewer.get(f"/v1/cases/{cid}").json()["facts"]["assets"][0]["amount"] == {"state": "hidden"}
    assert viewer.post(f"/v1/cases/{cid}/facts", json={"facts": facts}).status_code == 403


def test_one_document_serves_two_claims_and_print_one_institution(family):
    o, cid = family["owner"], family["case"]
    r = o.put(f"/v1/cases/{cid}/documents", json={"doc_type": "claimant-photo-id", "concerns_person_key": "p_mother", "status": "have_paper"})
    assert r.status_code == 200
    docs = o.get(f"/v1/cases/{cid}/documents").json()["documents"]
    pid = next(d for d in docs if d["doc_type"] == "claimant-photo-id")
    assert len(pid["links"]) == 2, "the mother's ID is reused by the Kaveri and Neelgiri claims"
    g = o.get(f"/v1/cases/{cid}/gathering?institution_id=neelgiri").json()["gathering"]
    assert {c["asset_id"] for c in g["claims"]} == {"a2"}


def test_claim_workflow_history_and_conflicts(family):
    o, cid = family["owner"], family["case"]
    claims = o.get(f"/v1/cases/{cid}/claims").json()["claims"]
    c = next(x for x in claims if x["asset_id"] == "a1")
    v = c["version"]

    def step(to, **kw):
        nonlocal v
        r = o.post(
            f"/v1/claims/{c['id']}/events",
            json={"to_stage": to, "event_date": "2026-12-20", "verification": "user_reported", **kw},
            headers={"If-Match": str(v)},
        )
        if r.status_code == 200:
            v = r.json()["claim"]["version"]
        return r

    assert step("settled").status_code == 422, "cannot jump from preparing to settled"
    for to in ("submitted", "more_information_requested", "resubmitted", "rejected", "reopened", "submitted", "partially_settled", "settled", "closed"):
        assert step(to).status_code == 200, to
    r = o.post(
        f"/v1/claims/{c['id']}/events", json={"to_stage": "reopened", "event_date": "2026-12-21", "verification": "user_reported"}, headers={"If-Match": "1"}
    )
    assert r.status_code == 409, "stale version is a conflict, not an overwrite"
    assert step("reopened", verification="institution_verified").status_code == 422, "institution-verified needs evidence"
    future = o.post(
        f"/v1/claims/{c['id']}/events", json={"to_stage": "reopened", "event_date": "2030-01-01", "verification": "user_reported"}, headers={"If-Match": str(v)}
    )
    assert future.status_code == 422
    hist = o.get(f"/v1/cases/{cid}/claims").json()["claims"]
    events = next(x for x in hist if x["id"] == c["id"])["events"]
    assert [e["to"] for e in events][-3:] == ["partially_settled", "settled", "closed"]
    assert all(e["verification"] == "user_reported" for e in events)


def test_correction_creates_new_revision_and_keeps_history(family):
    o, cid = family["owner"], family["case"]
    case = o.get(f"/v1/cases/{cid}").json()
    facts = case["facts"]
    facts["assets"][2]["operating_mandate"] = {"state": "present", "value": "either_or_survivor"}
    facts["assets"][2]["surviving_holders"] = {"state": "present", "value": ["p_mother"]}
    r = o.post(f"/v1/cases/{cid}/facts", json={"facts": facts, "note": "joint terms checked"}, headers={"If-Match": str(case["case"]["version"])})
    assert r.status_code == 200
    body = r.json()
    assert body["revision"] == 2
    ch = {c["asset_id"]: c for c in body["diff"]["changes"]}
    assert ch["a3"]["before_status"] == "needs_information" and ch["a3"]["after_status"] == "supported_procedure"
    revs = o.get(f"/v1/cases/{cid}/revisions").json()
    assert [r["revision"] for r in revs["revisions"]] == [1, 2]
    assert revs["plans"][0]["stale_reason"] == "facts_corrected" and revs["plans"][-1]["stale_reason"] is None
    old = o.get(f"/v1/cases/{cid}/plans/{revs['plans'][0]['id']}").json()
    assert old["warning"] and old["plan"]["results"][2]["status"] == "needs_information"
    stale = o.post(f"/v1/cases/{cid}/facts", json={"facts": facts}, headers={"If-Match": "1"})
    assert stale.status_code == 409


def test_fact_revisions_are_append_only(family):
    from sqlalchemy import text

    from viraasat.db.session import engine

    with pytest.raises(Exception):  # noqa: B017 - the database raises its own error type
        with engine().begin() as c:
            c.execute(text("update fact_revisions set note = 'x'"))
    with pytest.raises(Exception):  # noqa: B017 - the database raises its own error type
        with engine().begin() as c:
            c.execute(text("update claim_events set note = 'x'"))


def test_reminders_are_never_deadlines_and_ics_is_private(family):
    o, cid = family["owner"], family["case"]
    r = o.post(f"/v1/cases/{cid}/reminders", json={"title": "Call Kaveri branch about Papa's account", "remind_on": "2027-01-05"}).json()["reminder"]
    assert r["kind"] == "family_reminder" and "not an official deadline" in r["label"]
    ics = o.get(f"/v1/cases/{cid}/reminders.ics").text
    assert "Kaveri" not in ics and "Papa" not in ics and "SUMMARY:Viraasat reminder" in ics
    s = o.patch(f"/v1/reminders/{r['id']}", json={"snooze_days": 3}).json()["reminder"]
    assert s["snoozed_until"] == "2026-12-29"


def test_file_upload_checks_and_private_download(family, settings):
    o, cid, ws = family["owner"], family["case"], family["ws"]
    docs = o.get(f"/v1/cases/{cid}/documents").json()["documents"]
    did = next(d for d in docs if d["doc_type"] == "death-certificate")["id"]
    bad = o.c.post(f"/v1/documents/{did}/file", files={"file": ("x.pdf", b"MZ\x90\x00 not a pdf", "application/pdf")}, headers=o.h())
    assert bad.status_code == 422
    active = o.c.post(f"/v1/documents/{did}/file", files={"file": ("x.pdf", b"%PDF-1.4 /JavaScript (alert)", "application/pdf")}, headers=o.h())
    assert active.status_code == 422
    import io

    from PIL import Image

    buf = io.BytesIO()
    Image.new("RGB", (40, 30), "white").save(buf, "PNG")
    png = buf.getvalue()
    ok = o.c.post(f"/v1/documents/{did}/file", files={"file": ("scan.png", png, "image/png")}, headers=o.h())
    assert ok.status_code == 200
    fid = ok.json()["file"]["id"]
    from pathlib import Path

    stored = list((Path(settings.storage_dir).resolve() / "files").iterdir())
    assert stored and all(png not in p.read_bytes() for p in stored), "stored bytes are encrypted"
    dl = o.get(f"/v1/files/{fid}")
    assert dl.status_code == 200 and dl.content == png and "no-store" in dl.headers["cache-control"]
    coord = User(settings, "uncle@example.test", "Uncle")
    tok = o.post(f"/v1/workspaces/{ws}/invitations", json={"role": "coordinator"}).json()["link"].split("#")[1]
    coord.post("/v1/invitations/accept", json={"token": tok})
    assert coord.get(f"/v1/files/{fid}").status_code == 404, "coordinators need a file grant"
    cm = next(m for m in o.get(f"/v1/workspaces/{ws}/members").json()["members"] if m["display_name"] == "Uncle")
    o.post(f"/v1/workspaces/{ws}/members/{cm['id']}/grants", json={"scope": "file", "resource_id": did})
    assert coord.get(f"/v1/files/{fid}").status_code == 200
    assert coord.delete(f"/v1/files/{fid}").status_code == 403
    assert o.delete(f"/v1/files/{fid}").status_code == 200
    assert o.get(f"/v1/files/{fid}").status_code == 404


def test_export_then_account_closure_deletes_everything(settings):
    u = User(settings, "closer@example.test", "Closer")
    ws = u.post("/v1/workspaces", json={"name": "Temp"}).json()["workspace"]["id"]
    cid = u.post(f"/v1/workspaces/{ws}/cases", json={"facts": sample_facts()}).json()["case"]["id"]
    exp = u.get(f"/v1/cases/{cid}/export").json()["export"]
    assert exp["revisions"] and "Files are not included" in exp["note"]
    assert u.post("/v1/auth/close-account").json()["workspaces_deleted"] == 1
    from viraasat.db import models as m
    from viraasat.db.session import session_scope

    with session_scope() as db:
        assert db.get(m.Case, cid) is None
        assert db.query(m.FactRevision).filter_by(case_id=cid).count() == 0
    assert u.get(f"/v1/workspaces/{ws}/cases").status_code == 401


def test_csrf_required_for_signed_in_writes(family):
    o = family["owner"]
    r = o.c.post("/v1/workspaces", json={"name": "x"})
    assert r.status_code == 403


def test_expired_invitation(family, settings):
    from viraasat.db import models as m
    from viraasat.db.session import session_scope

    o = family["owner"]
    link = o.post(f"/v1/workspaces/{family['ws']}/invitations", json={"role": "viewer"}).json()
    with session_scope() as db:
        inv = db.get(m.Invitation, link["invitation"]["id"])
        inv.expires_at = m.now().replace(year=2020)
    other = User(settings, "late@example.test")
    assert other.post("/v1/invitations/accept", json={"token": link["link"].split("#")[1]}).status_code == 410
