"""Reviewer console: policy versions, the change queue and source checks.

Editors draft and submit. A different person with the reviewer role approves.
Nobody can approve their own version, and an automated agent account cannot
approve at all. Reviewers work with synthetic cases only and never open family files.
"""

from __future__ import annotations

import copy
import json
from pathlib import Path

from fastapi import APIRouter, Depends
from pydantic import Field
from sqlalchemy import func
from sqlalchemy.orm import Session as DbSession

from ..config import Settings, get_settings, today
from ..db import models as m
from ..db.session import get_db
from ..engine import diff_plans, evaluate, validate_release
from ..services.releases import store
from ..worker import monitor
from . import schemas as S
from .errors import ApiError
from .security import Principal, require_user

router = APIRouter(prefix="/v1/review", tags=["review"])

ALLOWED = {
    ("draft", "review"): "editor",
    ("review", "draft"): "editor",
    ("review", "approved"): "reviewer",
    ("approved", "suspended"): "either",
    ("suspended", "approved"): "reviewer",
    ("approved", "rolled_back"): "reviewer",
    ("suspended", "rolled_back"): "reviewer",
}


def _editor(p: Principal):
    if not (p.user.is_policy_editor or p.user.is_policy_reviewer):
        raise ApiError(403, "forbidden", "The reviewer console needs a policy editor or reviewer account.")


def synthetic_cases() -> dict:
    for parent in Path(__file__).resolve().parents:
        d = parent / "fixtures" / "synthetic"
        if d.is_dir():
            return {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted(d.glob("*.json"))}
    return {}


def _row(db, release_id, version) -> m.PolicyRelease:
    row = db.query(m.PolicyRelease).filter_by(release_id=release_id, version=version).one_or_none()
    if row:
        return row
    doc = store().version(release_id, version)
    if not doc:
        raise ApiError(404, "not_found", "No such release version.")
    row = m.PolicyRelease(release_id=release_id, version=version, mode=doc["mode"], status=doc["status"], document=doc, created_by="file")
    db.add(row)
    db.flush()
    return row


@router.get("/releases")
def review_releases(p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    _editor(p)
    out = []
    for summary in store().summary():
        versions = []
        for v in store().all_versions(summary["release_id"]):
            row = db.query(m.PolicyRelease).filter_by(release_id=v["release_id"], version=v["version"]).one_or_none()
            events = db.query(m.PolicyReleaseEvent).filter_by(policy_release_id=row.id).order_by(m.PolicyReleaseEvent.created_at).all() if row else []
            versions.append(
                {
                    "version": v["version"],
                    "status": v["status"],
                    "mode": v["mode"],
                    "rules": len(v["rules"]),
                    "approvals": v.get("approvals", []),
                    "history": [
                        {"from": e.from_status, "to": e.to_status, "at": e.created_at.isoformat(), "test_environment": e.test_environment, "note": e.note}
                        for e in events
                    ],
                }
            )
        cases_using = db.query(func.count(m.Case.id)).filter(m.Case.release_id == summary["release_id"]).scalar()
        out.append({**summary, "versions_detail": versions, "cases_using": cases_using})
    return {"releases": out}


class DraftReq(S.Strict):
    document: dict


@router.post("/releases")
def submit_draft(body: DraftReq, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    if not p.user.is_policy_editor:
        raise ApiError(403, "forbidden", "Only a policy editor can add a draft.")
    doc = copy.deepcopy(body.document)
    doc["status"] = "draft"
    doc["approvals"] = [] if doc.get("mode") == "real" else doc.get("approvals", [])
    doc["authors"] = sorted(set(doc.get("authors", [])) | {p.user.id})
    validate_release(doc)
    if store().version(doc["release_id"], doc["version"]):
        raise ApiError(409, "conflict", "That version already exists. Use a new version number.")
    row = m.PolicyRelease(release_id=doc["release_id"], version=doc["version"], mode=doc["mode"], status="draft", document=doc, created_by=p.user.id)
    db.add(row)
    db.flush()
    db.add(m.PolicyReleaseEvent(policy_release_id=row.id, from_status=None, to_status="draft", actor_user_id=p.user.id))
    db.commit()
    store().put(doc)
    return {"release_id": doc["release_id"], "version": doc["version"], "status": "draft"}


class TransitionReq(S.Strict):
    to: str = Field(pattern="^(review|draft|approved|suspended|rolled_back)$")
    note: str = Field("", max_length=400)


@router.post("/releases/{release_id}/{version}/transition")
def transition(
    release_id: str,
    version: str,
    body: TransitionReq,
    p: Principal = Depends(require_user),
    db: DbSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    _editor(p)
    row = _row(db, release_id, version)
    doc = store().version(release_id, version)
    src = row.status
    who = ALLOWED.get((src, body.to))
    if not who:
        raise ApiError(422, "transition_invalid", f"A release cannot move from {src} to {body.to}.")
    if who == "editor" and not p.user.is_policy_editor:
        raise ApiError(403, "forbidden", "This step needs a policy editor.")
    if who == "reviewer" and not p.user.is_policy_reviewer:
        raise ApiError(403, "forbidden", "This step needs a policy reviewer.")
    if body.to == "approved":
        authors = set(doc.get("authors", [])) | {row.created_by}
        submitters = {e.actor_user_id for e in db.query(m.PolicyReleaseEvent).filter_by(policy_release_id=row.id, to_status="review").all()}
        if p.user.id in authors or p.user.id in submitters:
            raise ApiError(403, "forbidden", "A release must be approved by someone who did not write or submit it.")
        if p.user.email.split("@")[0].startswith(("claude", "agent", "ai-")):
            raise ApiError(403, "forbidden", "An automated agent account cannot approve a release.")
        if doc["mode"] == "real":
            unchecked = [c["id"] for c in doc["citations"] if c["check_status"] != "checked"]
            if unchecked:
                raise ApiError(422, "validation_error", "Every citation must be checked at its source before approval.", unchecked=unchecked)
            doc["approvals"] = doc.get("approvals", []) + [{"reviewer_id": p.user.id, "approved_at": m.now().isoformat(), "note": body.note}]
            for c in doc["citations"]:
                c["review_state"] = "approved"
            for r in doc["rules"]:
                if r["review_state"] == "draft":
                    r["review_state"] = "approved"
        # The previously approved version is superseded, not deleted.
        for other in store().all_versions(release_id):
            if other["version"] != version and other["status"] == "approved":
                orow = _row(db, release_id, other["version"])
                orow.status = "superseded"
                other["status"] = "superseded"
                orow.document = {**orow.document, "status": "superseded"}
                store().put(other)
                db.add(
                    m.PolicyReleaseEvent(
                        policy_release_id=orow.id,
                        from_status="approved",
                        to_status="superseded",
                        actor_user_id=p.user.id,
                        note=f"replaced by {version}",
                        test_environment=settings.env == "test",
                    )
                )
    if body.to == "rolled_back":
        # Restore the most recent superseded version as the approved one.
        prior = [v for v in store().all_versions(release_id) if v["status"] == "superseded"]
        if prior:
            back = prior[-1]
            brow = _row(db, release_id, back["version"])
            brow.status, back["status"] = "approved", "approved"
            brow.document = {**brow.document, "status": "approved"}
            store().put(back)
            db.add(
                m.PolicyReleaseEvent(
                    policy_release_id=brow.id,
                    from_status="superseded",
                    to_status="approved",
                    actor_user_id=p.user.id,
                    note=f"restored by rollback of {version}",
                    test_environment=settings.env == "test",
                )
            )
    doc["status"] = body.to
    row.status = body.to
    row.document = doc
    validate_release(copy.deepcopy(doc))
    store().put(doc)
    db.add(
        m.PolicyReleaseEvent(
            policy_release_id=row.id, from_status=src, to_status=body.to, actor_user_id=p.user.id, note=body.note, test_environment=settings.env == "test"
        )
    )
    db.commit()
    return {"release_id": release_id, "version": version, "status": body.to, "active": (store().active(release_id) or {}).get("version")}


@router.get("/queue")
def queue(p: Principal = Depends(require_user), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)):
    """Changed sources with old and new text, the rules they affect, synthetic outcomes and how many cases use the release."""
    _editor(p)
    reg = {s["id"]: s for s in monitor.load_registry()["sources"]}
    items = []
    changed = (
        db.query(m.SourceCheck)
        .filter(m.SourceCheck.outcome.in_(["fetched_changed", "manual_changed"]))
        .order_by(m.SourceCheck.created_at.desc())
        .limit(20)
        .all()
    )
    for chk in changed:
        snaps = db.query(m.SourceSnapshot).filter_by(source_id=chk.source_id).order_by(m.SourceSnapshot.created_at.desc()).limit(2).all()
        url = reg.get(chk.source_id, {}).get("url")
        affected = []
        for summary in store().summary():
            rel = store().active(summary["release_id"])
            cids = {c["id"] for c in rel["citations"] if c.get("url") == url}
            for r in rel["rules"]:
                if cids & set(r["citations"]):
                    affected.append({"release_id": rel["release_id"], "rule_id": r["id"]})
        items.append(
            {
                "source_id": chk.source_id,
                "checked_at": chk.created_at.isoformat(),
                "method": chk.method,
                "outcome": chk.outcome,
                "new_text": snaps[0].text[:4000] if snaps else None,
                "old_text": snaps[1].text[:4000] if len(snaps) > 1 else None,
                "form_references": chk.form_references,
                "affected_rules": affected,
                "impacted_cases": db.query(func.count(m.Case.id)).filter(m.Case.release_id.in_({a["release_id"] for a in affected})).scalar()
                if affected
                else 0,
            }
        )
    errors = (
        db.query(m.SourceCheck)
        .filter(m.SourceCheck.outcome.in_(["fetch_error", "blocked", "not_allowlisted"]))
        .order_by(m.SourceCheck.created_at.desc())
        .limit(20)
        .all()
    )
    return {
        "changes": items,
        "failed_checks": [{"source_id": e.source_id, "outcome": e.outcome, "error": e.error, "at": e.created_at.isoformat()} for e in errors],
        "legend": monitor.load_registry().get("legend"),
    }


class SyntheticReq(S.Strict):
    release_id: str
    version: str
    compare_to_version: str | None = None


@router.post("/synthetic-evaluate")
def synthetic_evaluate(body: SyntheticReq, p: Principal = Depends(require_user), settings: Settings = Depends(get_settings)):
    _editor(p)
    rel = store().version(body.release_id, body.version)
    if not rel:
        raise ApiError(404, "not_found", "No such release version.")
    other = store().version(body.release_id, body.compare_to_version) if body.compare_to_version else None
    # Synthetic cases are evaluated against the candidate as if it were usable, so reviewers can see outcomes before approving.
    preview = copy.deepcopy(rel)
    preview["status"] = "approved"
    preview.setdefault("approvals", [{"reviewer_id": "preview-only"}])
    out = []
    for name, case in synthetic_cases().items():
        new = evaluate(case["facts"], preview, today(settings))
        row = {
            "case": name,
            "description": case.get("description"),
            "results": [{"asset_id": r["asset_id"], "status": r["status"], "rule_id": r["rule_id"]} for r in new["results"]],
        }
        if other:
            o = copy.deepcopy(other)
            o["status"] = "approved"
            o.setdefault("approvals", [{"reviewer_id": "preview-only"}])
            row["diff"] = diff_plans(evaluate(case["facts"], o, today(settings)), new)
        out.append(row)
    return {"release_id": body.release_id, "version": body.version, "preview_only": True, "cases": out}


class ManualReq(S.Strict):
    text: str = Field(min_length=20, max_length=500_000)


@router.post("/sources/{source_id}/manual")
def manual_source(source_id: str, body: ManualReq, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    if not p.user.is_policy_editor:
        raise ApiError(403, "forbidden", "Only a policy editor can record a manual check.")
    monitor.sync_registry(db)
    if not db.get(m.Source, source_id):
        raise ApiError(404, "not_found", "No such source.")
    chk = monitor.manual_check(db, source_id, body.text, p.user.id)
    return {
        "check": {"id": chk.id, "outcome": chk.outcome, "method": chk.method},
        "note": "Recorded as a manual check. It does not change any verification date or approval.",
    }


@router.post("/monitor/run")
def monitor_run(p: Principal = Depends(require_user), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)):
    if not p.user.is_policy_editor:
        raise ApiError(403, "forbidden", "Only a policy editor can start a check.")
    return {"report": monitor.run_once(db, settings)}
