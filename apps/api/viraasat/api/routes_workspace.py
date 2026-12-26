"""Saved, shared workspaces. Every route checks membership, role and grants on the server."""

from __future__ import annotations

import datetime as dt
import hashlib
import secrets

from fastapi import APIRouter, Depends, File, Header, Response, UploadFile
from pydantic import Field
from sqlalchemy.orm import Session as DbSession

from ..config import Settings, get_settings, today
from ..db import models as m
from ..db.session import get_db
from ..engine import build_gathering, diff_plans, evaluate
from ..engine.facts import fingerprint, normalize
from ..providers.documents import check_upload
from ..services import claims as claim_rules
from ..services.files import FileVault
from ..services.permissions import Access, access_for, redact_facts, redact_plan, require
from ..services.releases import store
from . import schemas as S
from .errors import ApiError
from .security import Principal, hash_password, new_session, principal, require_user, token_hash, verify_password

router = APIRouter(prefix="/v1")


def log(db, ws_id, user_id, action, target_type=None, target_id=None):
    db.add(m.ActivityLog(workspace_id=ws_id, actor_user_id=user_id, action=action, target_type=target_type, target_id=target_id))


def idempotent(db: DbSession, key: str | None, user_id: str, endpoint: str):
    if not key:
        return None
    row = db.get(m.IdempotencyKey, f"{user_id}:{key}")
    if row:
        if row.endpoint != endpoint:
            raise ApiError(409, "conflict", "This idempotency key was used for a different action.")
        return row.response
    return None


def remember(db: DbSession, key: str | None, user_id: str, endpoint: str, response: dict, status: int = 200):
    if key:
        db.add(m.IdempotencyKey(key=f"{user_id}:{key}", user_id=user_id, endpoint=endpoint, status_code=status, response=response))


def check_version(current: int, if_match: str | None):
    if if_match is not None and if_match.strip('"') != str(current):
        raise ApiError(409, "conflict", "This item changed since you loaded it.", current_version=current)


# ------------------------------------------------------------------ auth


class Register(S.Strict):
    email: str = Field(min_length=3, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=10, max_length=200)
    display_name: str = Field("", max_length=80)


class Login(S.Strict):
    email: str = Field(max_length=254)
    password: str = Field(max_length=200)


@router.post("/auth/register", tags=["auth"])
def register(body: Register, response: Response, db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)):
    email = body.email.strip().lower()
    if db.query(m.User).filter(m.User.email == email).first():
        raise ApiError(409, "conflict", "An account with this email already exists. Sign in instead.")
    u = m.User(email=email, password_hash=hash_password(body.password), display_name=body.display_name.strip())
    db.add(u)
    db.commit()
    sess = new_session(db, u, settings, response)
    return {"user": {"id": u.id, "display_name": u.display_name}, "csrf_token": sess.csrf_token}


@router.post("/auth/login", tags=["auth"])
def login(body: Login, response: Response, db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)):
    u = db.query(m.User).filter(m.User.email == body.email.strip().lower()).first()
    if not u or u.closed_at or not verify_password(u.password_hash, body.password):
        raise ApiError(401, "not_authenticated", "The email or password is not right.")
    if u.is_demo and not settings.demo_users_enabled:
        raise ApiError(403, "forbidden", "Demo accounts are turned off on this server.")
    sess = new_session(db, u, settings, response)
    return {
        "user": {"id": u.id, "display_name": u.display_name, "is_policy_editor": u.is_policy_editor, "is_policy_reviewer": u.is_policy_reviewer},
        "csrf_token": sess.csrf_token,
    }


@router.post("/auth/logout", tags=["auth"])
def logout(response: Response, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    p.session.revoked_at = m.now()
    db.add(p.session)
    db.commit()
    response.delete_cookie("vr_session", path="/")
    return {"signed_out": True}


@router.post("/auth/close-account", tags=["auth"])
def close_account(response: Response, p: Principal = Depends(require_user), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)):
    """Deletes workspaces the person owns (with every case and file) and ends their memberships."""
    vault = FileVault(settings)
    owned = db.query(m.Workspace).filter(m.Workspace.owner_id == p.user.id, m.Workspace.deleted_at.is_(None)).all()
    for ws in owned:
        _delete_workspace(db, ws, vault)
    for mem in db.query(m.Member).filter(m.Member.user_id == p.user.id).all():
        mem.revoked_at = m.now()
    for s in db.query(m.Session).filter(m.Session.user_id == p.user.id).all():
        s.revoked_at = m.now()
    db.query(m.Consent).filter(m.Consent.user_id == p.user.id).delete()
    p.user.closed_at = m.now()
    p.user.email = f"closed-{p.user.id}@invalid"
    p.user.password_hash = "!"
    p.user.display_name = ""
    log(db, None, p.user.id, "account_closed")
    db.commit()
    response.delete_cookie("vr_session", path="/")
    return {"closed": True, "workspaces_deleted": len(owned)}


# ------------------------------------------------------------------ workspaces


class NewWorkspace(S.Strict):
    name: str = Field(max_length=80)


def _ws_view(ws, acc: Access):
    return {"id": ws.id, "name": ws.name, "role": acc.role, "grants": [{"scope": g.scope, "resource_id": g.resource_id} for g in acc.grants]}


@router.post("/workspaces", tags=["workspaces"])
def create_workspace(body: NewWorkspace, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    ws = m.Workspace(name=body.name.strip() or "Family workspace", owner_id=p.user.id)
    db.add(ws)
    db.flush()
    db.add(m.Member(workspace_id=ws.id, user_id=p.user.id, role="owner"))
    log(db, ws.id, p.user.id, "workspace_created", "workspace", ws.id)
    db.commit()
    return {"workspace": {"id": ws.id, "name": ws.name, "role": "owner"}}


@router.get("/workspaces", tags=["workspaces"])
def list_workspaces(p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    rows = db.query(m.Member).filter(m.Member.user_id == p.user.id, m.Member.revoked_at.is_(None)).all()
    out = []
    for mem in rows:
        ws = db.get(m.Workspace, mem.workspace_id)
        if ws and not ws.deleted_at:
            out.append(_ws_view(ws, Access(mem, list(mem.grants))))
    return {"workspaces": out}


def _delete_workspace(db, ws, vault):
    for case in db.query(m.Case).filter(m.Case.workspace_id == ws.id).all():
        _delete_case(db, case, vault)
    ws.deleted_at = m.now()
    ws.name = ""
    for mem in db.query(m.Member).filter(m.Member.workspace_id == ws.id).all():
        mem.revoked_at = m.now()
    for inv in db.query(m.Invitation).filter(m.Invitation.workspace_id == ws.id).all():
        inv.revoked_at = m.now()


def _delete_case(db, case, vault):
    for d in db.query(m.Document).filter(m.Document.case_id == case.id).all():
        for f in db.query(m.DocumentFile).filter(m.DocumentFile.document_id == d.id).all():
            vault.delete(f.storage_key)
    db.execute(m.FactRevision.__table__.delete().where(m.FactRevision.case_id == case.id).execution_options(synchronize_session=False))
    db.delete(case)


@router.delete("/workspaces/{wid}", tags=["workspaces"])
def delete_workspace(wid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)):
    acc = access_for(db, wid, p.user.id)
    if not acc.is_owner:
        raise ApiError(403, "forbidden", "Only the owner can delete the workspace.")
    _delete_workspace(db, db.get(m.Workspace, wid), FileVault(settings))
    log(db, wid, p.user.id, "workspace_deleted", "workspace", wid)
    db.commit()
    return {"deleted": True, "note": "Copies that members already downloaded or printed cannot be recalled."}


@router.get("/workspaces/{wid}/members", tags=["sharing"])
def members(wid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    acc = access_for(db, wid, p.user.id)
    if acc.role not in ("owner", "coordinator"):
        raise ApiError(403, "forbidden", "Your access does not include the member list.")
    rows = db.query(m.Member).filter(m.Member.workspace_id == wid).all()
    out = []
    for r in rows:
        u = db.get(m.User, r.user_id)
        out.append(
            {
                "id": r.id,
                "display_name": u.display_name if u else "",
                "role": r.role,
                "revoked": r.revoked_at is not None,
                "grants": [{"id": g.id, "scope": g.scope, "resource_id": g.resource_id} for g in r.grants if g.revoked_at is None],
            }
        )
    return {"members": out}


class GrantReq(S.Strict):
    scope: str = Field(pattern="^(balances|claims|files|exports|file|claim)$")
    resource_id: str | None = Field(None, max_length=40)


@router.post("/workspaces/{wid}/members/{mid}/grants", tags=["sharing"])
def add_grant(wid: str, mid: str, body: GrantReq, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    acc = access_for(db, wid, p.user.id)
    if not acc.is_owner:
        raise ApiError(403, "forbidden", "Only the owner can grant access.")
    mem = db.get(m.Member, mid)
    if not mem or mem.workspace_id != wid or mem.revoked_at:
        raise ApiError(404, "not_found", "Member not found.")
    if body.scope in ("file", "claim") and not body.resource_id:
        raise ApiError(422, "validation_error", "Name the file or claim this grant covers.")
    g = m.Grant(member_id=mid, scope=body.scope, resource_id=body.resource_id, granted_by=p.user.id)
    db.add(g)
    log(db, wid, p.user.id, f"grant_{body.scope}", "member", mid)
    db.commit()
    return {"grant": {"id": g.id, "scope": g.scope, "resource_id": g.resource_id}}


@router.delete("/workspaces/{wid}/grants/{gid}", tags=["sharing"])
def revoke_grant(wid: str, gid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    acc = access_for(db, wid, p.user.id)
    if not acc.is_owner:
        raise ApiError(403, "forbidden", "Only the owner can revoke access.")
    g = db.get(m.Grant, gid)
    if not g or db.get(m.Member, g.member_id).workspace_id != wid:
        raise ApiError(404, "not_found", "Grant not found.")
    g.revoked_at = m.now()
    log(db, wid, p.user.id, "grant_revoked", "grant", gid)
    db.commit()
    return {"revoked": True, "note": "This takes effect on the next request. Copies already downloaded cannot be recalled."}


@router.delete("/workspaces/{wid}/members/{mid}", tags=["sharing"])
def revoke_member(wid: str, mid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    acc = access_for(db, wid, p.user.id)
    if not acc.is_owner:
        raise ApiError(403, "forbidden", "Only the owner can remove members.")
    mem = db.get(m.Member, mid)
    if not mem or mem.workspace_id != wid:
        raise ApiError(404, "not_found", "Member not found.")
    if mem.role == "owner":
        raise ApiError(422, "validation_error", "The owner cannot be removed.")
    mem.revoked_at = m.now()
    for t in db.query(m.Task).filter(m.Task.assignee_member_id == mid, m.Task.status == "open").all():
        t.assignee_member_id = None
    log(db, wid, p.user.id, "member_revoked", "member", mid)
    db.commit()
    return {"revoked": True, "note": "Their access ends on their next request. Anything they already downloaded or printed stays with them."}


class InviteReq(S.Strict):
    role: str = Field(pattern="^(coordinator|helper|viewer)$")
    task_id: str | None = None


@router.post("/workspaces/{wid}/invitations", tags=["sharing"])
def invite(wid: str, body: InviteReq, p: Principal = Depends(require_user), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)):
    acc = access_for(db, wid, p.user.id)
    if acc.role not in ("owner", "coordinator") or (acc.role == "coordinator" and body.role != "helper"):
        raise ApiError(403, "forbidden", "Your access does not include inviting this role.")
    if body.task_id:
        t = db.get(m.Task, body.task_id)
        if not t or db.get(m.Case, t.case_id).workspace_id != wid:
            raise ApiError(404, "not_found", "Task not found.")
    token = secrets.token_urlsafe(24)
    inv = m.Invitation(
        workspace_id=wid,
        token_hash=token_hash(token),
        role=body.role,
        task_id=body.task_id,
        created_by=p.user.id,
        expires_at=m.now() + dt.timedelta(hours=settings.invite_hours),
    )
    db.add(inv)
    log(db, wid, p.user.id, "invitation_created", "invitation", inv.id)
    db.commit()
    return {
        "invitation": {"id": inv.id, "role": inv.role, "expires_at": inv.expires_at.isoformat(), "single_use": True},
        "link": f"{settings.public_base_url}/join#{token}",
        "note": "Share this link yourself. It works once and expires. Viraasat does not send it.",
    }


@router.delete("/workspaces/{wid}/invitations/{iid}", tags=["sharing"])
def revoke_invite(wid: str, iid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    acc = access_for(db, wid, p.user.id)
    if acc.role not in ("owner", "coordinator"):
        raise ApiError(403, "forbidden", "Your access does not include this.")
    inv = db.get(m.Invitation, iid)
    if not inv or inv.workspace_id != wid:
        raise ApiError(404, "not_found", "Invitation not found.")
    inv.revoked_at = m.now()
    db.commit()
    return {"revoked": True}


class AcceptReq(S.Strict):
    token: str = Field(max_length=100)


@router.post("/invitations/accept", tags=["sharing"])
def accept_invite(body: AcceptReq, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    inv = db.query(m.Invitation).filter(m.Invitation.token_hash == token_hash(body.token)).with_for_update().one_or_none()
    if not inv or inv.revoked_at or inv.used_at or inv.expires_at < m.now():
        raise ApiError(410, "invite_expired", "This invitation has expired or was already used.")
    existing = db.query(m.Member).filter(m.Member.workspace_id == inv.workspace_id, m.Member.user_id == p.user.id).one_or_none()
    if existing and existing.revoked_at is None:
        mem = existing
    elif existing:
        existing.revoked_at, existing.role = None, inv.role
        for g in existing.grants:
            g.revoked_at = g.revoked_at or m.now()
        mem = existing
    else:
        mem = m.Member(workspace_id=inv.workspace_id, user_id=p.user.id, role=inv.role)
        db.add(mem)
        db.flush()
    inv.used_at, inv.used_by = m.now(), p.user.id
    if inv.task_id:
        t = db.get(m.Task, inv.task_id)
        if t:
            t.assignee_member_id = mem.id
    log(db, inv.workspace_id, p.user.id, "invitation_accepted", "member", mem.id)
    db.commit()
    return {"workspace_id": inv.workspace_id, "role": mem.role, "member_id": mem.id}


@router.get("/workspaces/{wid}/activity", tags=["sharing"])
def activity(wid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    acc = access_for(db, wid, p.user.id)
    require(acc, "see_activity")
    rows = db.query(m.ActivityLog).filter(m.ActivityLog.workspace_id == wid).order_by(m.ActivityLog.id.desc()).limit(200).all()
    names = {u.id: u.display_name for u in db.query(m.User).filter(m.User.id.in_({r.actor_user_id for r in rows if r.actor_user_id})).all()} if rows else {}
    return {
        "activity": [{"at": r.created_at.isoformat(), "actor": names.get(r.actor_user_id, ""), "action": r.action, "target_type": r.target_type} for r in rows]
    }


# ------------------------------------------------------------------ cases


class NewCase(S.Strict):
    title: str = Field("", max_length=80)
    facts: dict
    release_id: str = "sample-banks-2026.1"
    document_statuses: dict[str, dict] = {}


def _case_access(db, cid, user_id) -> tuple[m.Case, Access]:
    case = db.get(m.Case, cid)
    if not case:
        raise ApiError(404, "not_found", "Case not found.")
    return case, access_for(db, case.workspace_id, user_id)


def _project_facts(db, case: m.Case, facts: dict):
    """Keep people, asset and claim-role tables in step with the current revision."""
    db.query(m.CasePerson).filter(m.CasePerson.case_id == case.id).delete()
    db.query(m.ClaimRole).filter(m.ClaimRole.case_id == case.id).delete()
    keys = {a["id"] for a in facts["assets"]}
    for a in db.query(m.CaseAsset).filter(m.CaseAsset.case_id == case.id).all():
        if a.key not in keys:
            db.delete(a)
    for pr in facts["people"]:
        db.add(
            m.CasePerson(
                case_id=case.id,
                key=pr["id"],
                relation_to_user=pr["relation_to_user"],
                label=pr["label"],
                is_deceased=pr["is_deceased"],
                is_app_user=pr["is_app_user"],
            )
        )
    for a in facts["assets"]:
        row = db.query(m.CaseAsset).filter(m.CaseAsset.case_id == case.id, m.CaseAsset.key == a["id"]).one_or_none() or m.CaseAsset(
            case_id=case.id, key=a["id"]
        )
        row.category, row.product = a["category"], a["product"]
        row.institution_id, row.institution_name = a["institution"]["id"], a["institution"]["name"]
        row.lead_status, row.linked_asset_key = a["lead_status"], a.get("linked_asset_id")
        db.add(row)
        nom = a["nomination"]
        if nom["state"] == "present":
            for n in nom["value"]["nominees"]:
                db.add(m.ClaimRole(case_id=case.id, asset_key=a["id"], person_key=n["person_id"], role="nominee"))
        sh = a["surviving_holders"]
        if sh["state"] == "present":
            for pid in sh["value"]:
                db.add(m.ClaimRole(case_id=case.id, asset_key=a["id"], person_key=pid, role="surviving_holder"))
        pc = a["primary_claimant"]
        if pc["state"] == "present" and pc["value"].get("role"):
            db.add(m.ClaimRole(case_id=case.id, asset_key=a["id"], person_key=pc["value"]["person_id"], role=pc["value"]["role"]))


def _evaluate_and_snapshot(db, case: m.Case, facts: dict, settings: Settings) -> m.PlanSnapshot:
    rel = store().active(case.release_id)
    as_of = today(settings)
    plan = evaluate(facts, rel, as_of)
    snap = m.PlanSnapshot(
        case_id=case.id,
        revision=facts["revision"],
        release_id=rel["release_id"],
        release_version=rel["version"],
        as_of=as_of,
        plan=plan,
        fingerprint=plan["fingerprint"],
    )
    db.add(snap)
    db.flush()
    # Older snapshots are kept unchanged but marked, so they are never shown as current.
    for old in db.query(m.PlanSnapshot).filter(m.PlanSnapshot.case_id == case.id, m.PlanSnapshot.id != snap.id, m.PlanSnapshot.stale_reason.is_(None)).all():
        old.stale_reason = "facts_corrected" if old.revision != facts["revision"] else "re_evaluated"
    # Claims for confirmed assets; existing claims are never silently reset.
    existing = {c.asset_key: c for c in db.query(m.Claim).filter(m.Claim.case_id == case.id).all()}
    for r in plan["results"]:
        if r["asset_id"] not in existing:
            db.add(
                m.Claim(
                    case_id=case.id,
                    asset_key=r["asset_id"],
                    plan_snapshot_id=snap.id,
                    authority_review="recommended" if r["status"] == "professional_review" else "not_needed",
                )
            )
    return snap


@router.post("/workspaces/{wid}/cases", tags=["cases"])
def create_case(
    wid: str,
    body: NewCase,
    p: Principal = Depends(require_user),
    db: DbSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
    idem: str | None = Header(None, alias="Idempotency-Key"),
):
    """Moves a guest case into a saved workspace. The client shows exactly what will move first."""
    acc = access_for(db, wid, p.user.id)
    if acc.role not in ("owner", "coordinator"):
        raise ApiError(403, "forbidden", "Your access does not include creating cases.")
    if (done := idempotent(db, idem, p.user.id, "create_case")) is not None:
        return done
    rel = store().active(body.release_id)
    if not rel:
        raise ApiError(404, "not_found", "No such policy release.")
    facts = normalize(body.facts)
    facts["revision"] = 1
    case = m.Case(workspace_id=wid, title=body.title, current_revision=1, release_id=body.release_id, sample=rel["mode"] == "sample")
    db.add(case)
    db.flush()
    db.add(m.FactRevision(case_id=case.id, revision=1, facts=facts, fingerprint=fingerprint(facts), created_by=p.user.id, note="moved from this device"))
    _project_facts(db, case, facts)
    snap = _evaluate_and_snapshot(db, case, facts, settings)
    for key, st in body.document_statuses.items():
        doc_type, _, who = key.partition("|")
        if st.get("state") in ("have_paper", "missing", "needs_checking", "expired", "not_applicable"):
            db.add(
                m.Document(
                    case_id=case.id,
                    doc_type=doc_type[:64],
                    concerns_person_key=who[:64],
                    status=st["state"],
                    file_location="device" if st.get("on_device") else "none",
                )
            )
    log(db, wid, p.user.id, "case_created", "case", case.id)
    out = {"case": {"id": case.id, "revision": 1, "plan_snapshot_id": snap.id}}
    remember(db, idem, p.user.id, "create_case", out)
    db.commit()
    return out


@router.get("/workspaces/{wid}/cases", tags=["cases"])
def list_cases(wid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    acc = access_for(db, wid, p.user.id)
    rows = db.query(m.Case).filter(m.Case.workspace_id == wid).all()
    if acc.role == "helper" and not acc.has_grant("claims"):
        return {"cases": [{"id": c.id, "title": c.title} for c in rows]}
    return {"cases": [{"id": c.id, "title": c.title, "revision": c.current_revision, "sample": c.sample, "release_id": c.release_id} for c in rows]}


@router.get("/cases/{cid}", tags=["cases"])
def get_case(cid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    case, acc = _case_access(db, cid, p.user.id)
    rev = db.query(m.FactRevision).filter(m.FactRevision.case_id == cid, m.FactRevision.revision == case.current_revision).one()
    snap = db.query(m.PlanSnapshot).filter(m.PlanSnapshot.case_id == cid).order_by(m.PlanSnapshot.created_at.desc()).first()
    if acc.role == "helper" and not acc.has_grant("claims"):
        return {"case": {"id": case.id, "title": case.title}, "facts": None, "plan": None, "note": "Your access covers the tasks assigned to you."}
    return {
        "case": {
            "id": case.id,
            "title": case.title,
            "revision": case.current_revision,
            "version": case.version,
            "sample": case.sample,
            "release_id": case.release_id,
        },
        "facts": redact_facts(rev.facts, acc),
        "plan": redact_plan(snap.plan, acc) if snap else None,
        "plan_snapshot": {"id": snap.id, "as_of": snap.as_of.isoformat(), "stale_reason": snap.stale_reason} if snap else None,
        "can": {k: acc.can(k) for k in ("see_balances", "export", "edit_facts", "edit_claims", "manage_tasks", "edit_documents")},
    }


class FactsUpdate(S.Strict):
    facts: dict
    note: str = Field("", max_length=200)


@router.post("/cases/{cid}/facts", tags=["cases"])
def update_facts(
    cid: str,
    body: FactsUpdate,
    p: Principal = Depends(require_user),
    db: DbSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
    if_match: str | None = Header(None, alias="If-Match"),
):
    """A correction makes a new revision and a new plan. Earlier plans and submissions are kept as they were."""
    case, acc = _case_access(db, cid, p.user.id)
    require(acc, "edit_facts")
    check_version(case.version, if_match)
    prev = db.query(m.FactRevision).filter(m.FactRevision.case_id == cid, m.FactRevision.revision == case.current_revision).one()
    incoming = body.facts
    if not acc.can("see_balances"):
        # Someone who cannot see balances cannot overwrite them either.
        prev_assets = {a["id"]: a for a in prev.facts["assets"]}
        for a in incoming.get("assets", []):
            if (a.get("amount") or {}).get("state") == "hidden" and a["id"] in prev_assets:
                a["amount"] = prev_assets[a["id"]]["amount"]
    facts = normalize(incoming)
    facts["revision"] = case.current_revision + 1
    before = db.query(m.PlanSnapshot).filter(m.PlanSnapshot.case_id == cid).order_by(m.PlanSnapshot.created_at.desc()).first()
    db.add(m.FactRevision(case_id=cid, revision=facts["revision"], facts=facts, fingerprint=fingerprint(facts), created_by=p.user.id, note=body.note))
    case.current_revision = facts["revision"]
    case.version += 1
    _project_facts(db, case, facts)
    snap = _evaluate_and_snapshot(db, case, facts, settings)
    log(db, case.workspace_id, p.user.id, "facts_corrected", "case", cid)
    db.commit()
    diff = diff_plans(before.plan, snap.plan) if before else None
    return {"revision": facts["revision"], "version": case.version, "plan_snapshot_id": snap.id, "diff": diff, "plan": redact_plan(snap.plan, acc)}


@router.get("/cases/{cid}/revisions", tags=["cases"])
def revisions(cid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    case, acc = _case_access(db, cid, p.user.id)
    require(acc, "see_claims")
    revs = db.query(m.FactRevision).filter(m.FactRevision.case_id == cid).order_by(m.FactRevision.revision).all()
    snaps = db.query(m.PlanSnapshot).filter(m.PlanSnapshot.case_id == cid).order_by(m.PlanSnapshot.created_at).all()
    return {
        "revisions": [{"revision": r.revision, "at": r.created_at.isoformat(), "note": r.note, "fingerprint": r.fingerprint} for r in revs],
        "plans": [
            {"id": s.id, "revision": s.revision, "release": f"{s.release_id}@{s.release_version}", "as_of": s.as_of.isoformat(), "stale_reason": s.stale_reason}
            for s in snaps
        ],
    }


@router.get("/cases/{cid}/plans/{sid}", tags=["cases"])
def plan_snapshot(cid: str, sid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    case, acc = _case_access(db, cid, p.user.id)
    require(acc, "see_claims")
    s = db.get(m.PlanSnapshot, sid)
    if not s or s.case_id != cid:
        raise ApiError(404, "not_found", "Plan not found.")
    return {
        "plan": redact_plan(s.plan, acc),
        "as_of": s.as_of.isoformat(),
        "stale_reason": s.stale_reason,
        "warning": None
        if not s.stale_reason
        else {"en": f"This is the plan as it was on {s.as_of.isoformat()}. It is kept for your records and is not current guidance."},
    }


@router.post("/cases/{cid}/re-evaluate", tags=["cases"])
def re_evaluate(cid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)):
    """Offered after a policy change. Shows the original plan beside the new one; nothing earlier is altered."""
    case, acc = _case_access(db, cid, p.user.id)
    require(acc, "edit_facts")
    rev = db.query(m.FactRevision).filter(m.FactRevision.case_id == cid, m.FactRevision.revision == case.current_revision).one()
    before = db.query(m.PlanSnapshot).filter(m.PlanSnapshot.case_id == cid).order_by(m.PlanSnapshot.created_at.desc()).first()
    snap = _evaluate_and_snapshot(db, case, rev.facts, settings)
    db.commit()
    return {
        "original": redact_plan(before.plan, acc) if before else None,
        "current": redact_plan(snap.plan, acc),
        "diff": diff_plans(before.plan, snap.plan) if before else None,
    }


@router.get("/cases/{cid}/export", tags=["cases"])
def export_case(cid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    case, acc = _case_access(db, cid, p.user.id)
    require(acc, "export")
    revs = db.query(m.FactRevision).filter(m.FactRevision.case_id == cid).order_by(m.FactRevision.revision).all()
    claims = db.query(m.Claim).filter(m.Claim.case_id == cid).all()
    events = db.query(m.ClaimEvent).filter(m.ClaimEvent.claim_id.in_([c.id for c in claims])).order_by(m.ClaimEvent.seq).all() if claims else []
    docs = db.query(m.Document).filter(m.Document.case_id == cid).all()
    log(db, case.workspace_id, p.user.id, "case_exported", "case", cid)
    db.commit()
    return {
        "export": {
            "schema": "viraasat.export/1",
            "case": {"title": case.title, "sample": case.sample, "release_id": case.release_id},
            "revisions": [r.facts for r in revs],
            "claims": [{"asset": c.asset_key, "stage": c.stage, "notes": c.private_notes, "reference": c.redacted_reference} for c in claims],
            "events": [
                {"claim": e.claim_id, "seq": e.seq, "to": e.to_stage, "date": e.event_date.isoformat(), "verification": e.verification, "note": e.note}
                for e in events
            ],
            "documents": [{"type": d.doc_type, "concerns": d.concerns_person_key, "status": d.status, "file_location": d.file_location} for d in docs],
            "note": "Files are not included. Files on your device stay there.",
        }
    }


@router.delete("/cases/{cid}", tags=["cases"])
def delete_case(cid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)):
    case, acc = _case_access(db, cid, p.user.id)
    if not acc.is_owner:
        raise ApiError(403, "forbidden", "Only the owner can delete a case.")
    wid = case.workspace_id
    _delete_case(db, case, FileVault(settings))
    log(db, wid, p.user.id, "case_deleted", "case", cid)
    db.commit()
    return {"deleted": True}


# ------------------------------------------------------------------ claims


def _claim_access(db, claim_id, user_id) -> tuple[m.Claim, m.Case, Access]:
    c = db.get(m.Claim, claim_id)
    if not c:
        raise ApiError(404, "not_found", "Claim not found.")
    case, acc = _case_access(db, c.case_id, user_id)
    if not acc.can("see_claim", c.asset_key):
        raise ApiError(404, "not_found", "Claim not found.")
    return c, case, acc


def _claim_view(db, c: m.Claim):
    events = db.query(m.ClaimEvent).filter(m.ClaimEvent.claim_id == c.id).order_by(m.ClaimEvent.seq).all()
    return {
        "id": c.id,
        "asset_id": c.asset_key,
        "stage": c.stage,
        "readiness": c.readiness,
        "authority_review": c.authority_review,
        "responsible_member_id": c.responsible_member_id,
        "private_notes": c.private_notes,
        "redacted_reference": c.redacted_reference,
        "plan_snapshot_id": c.plan_snapshot_id,
        "version": c.version,
        "allowed_next": claim_rules.allowed_next(c.stage),
        "events": [
            {
                "id": e.id,
                "seq": e.seq,
                "from": e.from_stage,
                "to": e.to_stage,
                "event_date": e.event_date.isoformat(),
                "verification": e.verification,
                "note": e.note,
                "corrects_event_id": e.corrects_event_id,
                "recorded_at": e.created_at.isoformat(),
            }
            for e in events
        ],
    }


@router.get("/cases/{cid}/claims", tags=["claims"])
def list_claims(cid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    case, acc = _case_access(db, cid, p.user.id)
    rows = db.query(m.Claim).filter(m.Claim.case_id == cid).all()
    return {"claims": [_claim_view(db, c) for c in rows if acc.can("see_claim", c.asset_key)]}


class ClaimPatch(S.Strict):
    private_notes: str | None = Field(None, max_length=4000)
    redacted_reference: str | None = Field(None, max_length=40, pattern=r"^[A-Za-z0-9 \-/xX*•.]*$")
    responsible_member_id: str | None = None
    readiness: str | None = Field(None, pattern="^(not_ready|gathering|ready)$")
    authority_review: str | None = Field(None, pattern="^(not_needed|recommended|in_progress|done)$")


@router.patch("/claims/{claim_id}", tags=["claims"])
def patch_claim(
    claim_id: str,
    body: ClaimPatch,
    p: Principal = Depends(require_user),
    db: DbSession = Depends(get_db),
    if_match: str | None = Header(None, alias="If-Match"),
):
    c, case, acc = _claim_access(db, claim_id, p.user.id)
    require(acc, "edit_claims")
    check_version(c.version, if_match)
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(c, k, v)
    c.version += 1
    log(db, case.workspace_id, p.user.id, "claim_updated", "claim", c.id)
    db.commit()
    return {"claim": _claim_view(db, c)}


class EventReq(S.Strict):
    to_stage: str
    event_date: dt.date
    verification: str = Field(pattern="^(user_reported|institution_verified)$")
    evidence_document_id: str | None = None
    note: str = Field("", max_length=400)
    corrects_event_id: str | None = None


@router.post("/claims/{claim_id}/events", tags=["claims"])
def add_event(
    claim_id: str,
    body: EventReq,
    p: Principal = Depends(require_user),
    db: DbSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
    idem: str | None = Header(None, alias="Idempotency-Key"),
    if_match: str | None = Header(None, alias="If-Match"),
):
    c, case, acc = _claim_access(db, claim_id, p.user.id)
    require(acc, "edit_claims")
    if (done := idempotent(db, idem, p.user.id, f"event:{claim_id}")) is not None:
        return done
    check_version(c.version, if_match)
    if body.event_date > today(settings):
        raise ApiError(422, "validation_error", "An event date cannot be in the future. Use a reminder for a planned date.")
    if body.verification == "institution_verified" and not body.evidence_document_id:
        raise ApiError(422, "validation_error", "Link the institution's letter or receipt to mark an event as institution-verified.")
    if body.evidence_document_id:
        d = db.get(m.Document, body.evidence_document_id)
        if not d or d.case_id != case.id:
            raise ApiError(404, "not_found", "Evidence document not found.")
    src = c.stage
    if body.corrects_event_id:
        prev = db.get(m.ClaimEvent, body.corrects_event_id)
        if not prev or prev.claim_id != c.id:
            raise ApiError(404, "not_found", "Event to correct not found.")
        last = db.query(m.ClaimEvent).filter(m.ClaimEvent.claim_id == c.id).order_by(m.ClaimEvent.seq.desc()).first()
        if last.id != prev.id:
            raise ApiError(422, "transition_invalid", "Only the latest event can be corrected. Record a new event instead.")
        src = prev.from_stage or "preparing"
        if body.to_stage != src and not claim_rules.can_move(src, body.to_stage):
            raise ApiError(422, "transition_invalid", "That correction is not a valid stage.", allowed=claim_rules.allowed_next(src))
    elif not claim_rules.can_move(src, body.to_stage):
        raise ApiError(422, "transition_invalid", "That change of stage is not allowed from the current stage.", allowed=claim_rules.allowed_next(src))
    seq = (db.query(m.ClaimEvent).filter(m.ClaimEvent.claim_id == c.id).count()) + 1
    ev = m.ClaimEvent(
        claim_id=c.id,
        seq=seq,
        from_stage=c.stage,
        to_stage=body.to_stage,
        event_date=body.event_date,
        reported_by=p.user.id,
        verification=body.verification,
        evidence_document_id=body.evidence_document_id,
        note=body.note,
        corrects_event_id=body.corrects_event_id,
    )
    db.add(ev)
    c.stage = body.to_stage
    c.version += 1
    if body.to_stage == "submitted":
        latest = db.query(m.PlanSnapshot).filter(m.PlanSnapshot.case_id == case.id).order_by(m.PlanSnapshot.created_at.desc()).first()
        c.plan_snapshot_id = latest.id if latest else c.plan_snapshot_id  # the submission is tied to the plan used for it
    log(db, case.workspace_id, p.user.id, "claim_stage_changed", "claim", c.id)
    out = {"claim": _claim_view(db, c)}
    db.flush()
    out = {"claim": _claim_view(db, c)}
    remember(db, idem, p.user.id, f"event:{claim_id}", out)
    db.commit()
    return out


# ------------------------------------------------------------------ tasks and comments


class TaskReq(S.Strict):
    title: str = Field(max_length=160)
    detail: str = Field("", max_length=2000)
    claim_id: str | None = None
    assignee_member_id: str | None = None
    document_key: str | None = Field(None, max_length=120)
    due_on: dt.date | None = None


def _task_view(t: m.Task, acc: Access):
    v = {
        "id": t.id,
        "title": t.title,
        "detail": t.detail,
        "status": t.status,
        "due_on": t.due_on.isoformat() if t.due_on else None,
        "assignee_member_id": t.assignee_member_id,
        "document_key": t.document_key,
        "version": t.version,
        "due_note": "A date your family chose, not an official deadline." if t.due_on else None,
    }
    if acc.can("see_claims"):
        v["claim_id"] = t.claim_id
    return v


@router.post("/cases/{cid}/tasks", tags=["tasks"])
def create_task(cid: str, body: TaskReq, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    case, acc = _case_access(db, cid, p.user.id)
    require(acc, "manage_tasks")
    if body.assignee_member_id:
        mem = db.get(m.Member, body.assignee_member_id)
        if not mem or mem.workspace_id != case.workspace_id or mem.revoked_at:
            raise ApiError(404, "not_found", "Member not found.")
    if body.claim_id and (not db.get(m.Claim, body.claim_id) or db.get(m.Claim, body.claim_id).case_id != cid):
        raise ApiError(404, "not_found", "Claim not found.")
    t = m.Task(case_id=cid, created_by=p.user.id, **body.model_dump())
    db.add(t)
    log(db, case.workspace_id, p.user.id, "task_created", "task", None)
    db.commit()
    return {"task": _task_view(t, acc)}


@router.get("/cases/{cid}/tasks", tags=["tasks"])
def list_tasks(cid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    case, acc = _case_access(db, cid, p.user.id)
    q = db.query(m.Task).filter(m.Task.case_id == cid)
    if not acc.can("see_all_tasks"):
        q = q.filter(m.Task.assignee_member_id == acc.member.id)
    return {"tasks": [_task_view(t, acc) for t in q.all()]}


def _task_access(db, tid, user_id) -> tuple[m.Task, m.Case, Access]:
    t = db.get(m.Task, tid)
    if not t:
        raise ApiError(404, "not_found", "Task not found.")
    case, acc = _case_access(db, t.case_id, user_id)
    if not acc.can("see_all_tasks") and t.assignee_member_id != acc.member.id:
        raise ApiError(404, "not_found", "Task not found.")
    return t, case, acc


@router.get("/tasks/{tid}", tags=["tasks"])
def get_task(tid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    t, case, acc = _task_access(db, tid, p.user.id)
    view = _task_view(t, acc)
    if t.document_key:
        doc_type, _, who = t.document_key.partition("|")
        view["document"] = {
            "type": doc_type,
            "about": "the person who died"
            if who and db.query(m.CasePerson).filter(m.CasePerson.case_id == case.id, m.CasePerson.key == who, m.CasePerson.is_deceased.is_(True)).first()
            else "family member",
        }
    return {"task": view}


class TaskPatch(S.Strict):
    status: str | None = Field(None, pattern="^(open|done)$")
    assignee_member_id: str | None = None
    due_on: dt.date | None = None
    title: str | None = Field(None, max_length=160)
    document_found: bool | None = None


@router.patch("/tasks/{tid}", tags=["tasks"])
def patch_task(
    tid: str, body: TaskPatch, p: Principal = Depends(require_user), db: DbSession = Depends(get_db), if_match: str | None = Header(None, alias="If-Match")
):
    t, case, acc = _task_access(db, tid, p.user.id)
    is_assignee = t.assignee_member_id == acc.member.id
    data = body.model_dump(exclude_none=True)
    manager_fields = {"assignee_member_id", "due_on", "title"}
    if (manager_fields & set(data)) and not acc.can("manage_tasks"):
        raise ApiError(403, "forbidden", "Your access does not include changing this task.")
    if ({"status", "document_found"} & set(data)) and not (is_assignee or acc.can("manage_tasks")):
        raise ApiError(403, "forbidden", "Only the person assigned can complete this task.")
    check_version(t.version, if_match)
    if data.get("status") == "done":
        t.status, t.completed_at = "done", m.now()
    elif data.get("status") == "open":
        t.status, t.completed_at = "open", None
    for k in manager_fields & set(data):
        setattr(t, k, data[k])
    if data.get("document_found") and t.document_key:
        doc_type, _, who = t.document_key.partition("|")
        d = db.query(m.Document).filter(m.Document.case_id == case.id, m.Document.doc_type == doc_type, m.Document.concerns_person_key == who).one_or_none()
        if not d:
            d = m.Document(case_id=case.id, doc_type=doc_type, concerns_person_key=who)
            db.add(d)
        d.status = "have_paper"
        d.version = (d.version or 1) + 1
    t.version += 1
    log(db, case.workspace_id, p.user.id, "task_updated", "task", t.id)
    db.commit()
    return {"task": _task_view(t, acc)}


class CommentReq(S.Strict):
    body: str = Field(min_length=1, max_length=2000)


@router.post("/tasks/{tid}/comments", tags=["tasks"])
def add_comment(tid: str, body: CommentReq, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    t, case, acc = _task_access(db, tid, p.user.id)
    if acc.role == "viewer":
        raise ApiError(403, "forbidden", "Viewers cannot comment.")
    c = m.Comment(task_id=t.id, author_user_id=p.user.id, body=body.body)
    db.add(c)
    db.commit()
    return {"comment": {"id": c.id, "body": c.body, "at": c.created_at.isoformat() if c.created_at else None}}


@router.get("/tasks/{tid}/comments", tags=["tasks"])
def list_comments(tid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    t, case, acc = _task_access(db, tid, p.user.id)
    rows = db.query(m.Comment).filter(m.Comment.task_id == t.id).order_by(m.Comment.created_at).all()
    names = {u.id: u.display_name for u in db.query(m.User).filter(m.User.id.in_({r.author_user_id for r in rows})).all()} if rows else {}
    return {"comments": [{"id": r.id, "body": r.body, "author": names.get(r.author_user_id, ""), "at": r.created_at.isoformat()} for r in rows]}


# ------------------------------------------------------------------ documents (metadata) and shared files


class DocStatus(S.Strict):
    doc_type: str = Field(max_length=64)
    concerns_person_key: str = Field(max_length=64)
    status: str = Field(pattern="^(missing|have_paper|attached|needs_checking|replaced|expired|not_applicable|checked)$")
    label: str = Field("", max_length=120)
    file_location: str = Field("none", pattern="^(none|device)$")


@router.get("/cases/{cid}/documents", tags=["documents"])
def list_documents(cid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    case, acc = _case_access(db, cid, p.user.id)
    require(acc, "see_documents")
    docs = db.query(m.Document).filter(m.Document.case_id == cid).all()
    out = []
    for d in docs:
        files = db.query(m.DocumentFile).filter(m.DocumentFile.document_id == d.id, m.DocumentFile.deleted_at.is_(None)).all()
        links = db.query(m.DocumentRequirementLink).filter(m.DocumentRequirementLink.document_id == d.id).all()
        out.append(
            {
                "id": d.id,
                "doc_type": d.doc_type,
                "concerns_person_key": d.concerns_person_key,
                "status": d.status,
                "label": d.label,
                "file_location": d.file_location,
                "version": d.version,
                "server_files": [{"id": f.id, "mime": f.mime, "size": f.size, "downloadable": acc.can("download_file", d.id)} for f in files],
                "links": [{"claim_id": link.claim_id, "requirement_key": link.requirement_key} for link in links],
            }
        )
    return {"documents": out}


@router.put("/cases/{cid}/documents", tags=["documents"])
def put_document(
    cid: str, body: DocStatus, p: Principal = Depends(require_user), db: DbSession = Depends(get_db), if_match: str | None = Header(None, alias="If-Match")
):
    case, acc = _case_access(db, cid, p.user.id)
    require(acc, "edit_documents")
    d = (
        db.query(m.Document)
        .filter(m.Document.case_id == cid, m.Document.doc_type == body.doc_type, m.Document.concerns_person_key == body.concerns_person_key)
        .one_or_none()
    )
    if d:
        check_version(d.version, if_match)
    else:
        d = m.Document(case_id=cid, doc_type=body.doc_type, concerns_person_key=body.concerns_person_key)
        db.add(d)
    d.status, d.label = body.status, body.label
    if d.file_location != "server":
        d.file_location = body.file_location
    d.version = (d.version or 0) + 1
    db.flush()
    # Link this one document to every claim requirement it satisfies, across institutions.
    snap = db.query(m.PlanSnapshot).filter(m.PlanSnapshot.case_id == cid).order_by(m.PlanSnapshot.created_at.desc()).first()
    claims = {c.asset_key: c for c in db.query(m.Claim).filter(m.Claim.case_id == cid).all()}
    key = f"{body.doc_type}|{body.concerns_person_key}"
    if snap:
        for r in snap.plan["results"]:
            for g in r["checklist"]:
                for s in g["sets"]:
                    for it in s:
                        if it["key"] == key and r["asset_id"] in claims:
                            exists = (
                                db.query(m.DocumentRequirementLink).filter_by(document_id=d.id, claim_id=claims[r["asset_id"]].id, requirement_key=key).first()
                            )
                            if not exists:
                                db.add(
                                    m.DocumentRequirementLink(document_id=d.id, claim_id=claims[r["asset_id"]].id, requirement_key=key, group_id=g["group_id"])
                                )
    log(db, case.workspace_id, p.user.id, "document_status", "document", d.id)
    db.commit()
    return {"document": {"id": d.id, "status": d.status, "version": d.version}}


@router.post("/documents/{did}/file", tags=["documents"])
async def share_file(
    did: str, file: UploadFile = File(...), p: Principal = Depends(require_user), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)
):
    """Only the owner can put a file on the server, for a specific document, to share it. Files otherwise stay on the device."""
    d = db.get(m.Document, did)
    if not d:
        raise ApiError(404, "not_found", "Document not found.")
    case, acc = _case_access(db, d.case_id, p.user.id)
    if not acc.is_owner:
        raise ApiError(403, "forbidden", "Only the owner can share a file.")
    data = await file.read(settings.max_upload_bytes + 1)
    checked = check_upload(data, settings, file.content_type)
    vault = FileVault(settings)
    key = vault.put(data)
    f = m.DocumentFile(document_id=d.id, storage_key=key, mime=checked.mime, size=checked.size, sha256=checked.sha256, shared_by=p.user.id)
    db.add(f)
    d.file_location = "server"
    log(db, case.workspace_id, p.user.id, "file_shared", "document", d.id)
    db.commit()
    return {"file": {"id": f.id, "mime": f.mime, "size": f.size}, "note": "Shared members still need a file grant to open it."}


@router.get("/files/{fid}", tags=["documents"])
def download_file(fid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)):
    f = db.get(m.DocumentFile, fid)
    if not f or f.deleted_at or f.quarantined:
        raise ApiError(404, "not_found", "File not found.")
    d = db.get(m.Document, f.document_id)
    case, acc = _case_access(db, d.case_id, p.user.id)
    if not acc.can("download_file", d.id):
        raise ApiError(404, "not_found", "File not found.")
    data = FileVault(settings).get(f.storage_key)
    log(db, case.workspace_id, p.user.id, "file_downloaded", "document", d.id)
    db.commit()
    return Response(
        data,
        media_type=f.mime,
        headers={"Cache-Control": "private, no-store", "Content-Disposition": "attachment; filename=document", "X-Content-Type-Options": "nosniff"},
    )


@router.delete("/files/{fid}", tags=["documents"])
def delete_file(fid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)):
    f = db.get(m.DocumentFile, fid)
    if not f or f.deleted_at:
        raise ApiError(404, "not_found", "File not found.")
    d = db.get(m.Document, f.document_id)
    case, acc = _case_access(db, d.case_id, p.user.id)
    if not acc.is_owner:
        raise ApiError(403, "forbidden", "Only the owner can delete a shared file.")
    FileVault(settings).delete(f.storage_key)
    f.deleted_at = m.now()
    if not db.query(m.DocumentFile).filter(m.DocumentFile.document_id == d.id, m.DocumentFile.deleted_at.is_(None), m.DocumentFile.id != f.id).count():
        d.file_location = "none"
    log(db, case.workspace_id, p.user.id, "file_deleted", "document", d.id)
    db.commit()
    return {"deleted": True}


@router.get("/cases/{cid}/gathering", tags=["documents"])
def case_gathering(cid: str, institution_id: str | None = None, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    case, acc = _case_access(db, cid, p.user.id)
    require(acc, "see_documents")
    snap = db.query(m.PlanSnapshot).filter(m.PlanSnapshot.case_id == cid).order_by(m.PlanSnapshot.created_at.desc()).first()
    statuses = {f"{d.doc_type}|{d.concerns_person_key}": {"state": d.status} for d in db.query(m.Document).filter(m.Document.case_id == cid).all()}
    plan = redact_plan(snap.plan, acc)
    return {"gathering": build_gathering(plan, statuses, institution_id)}


# ------------------------------------------------------------------ reminders


class ReminderReq(S.Strict):
    title: str = Field(max_length=160)
    remind_on: dt.date
    claim_id: str | None = None


@router.post("/cases/{cid}/reminders", tags=["reminders"])
def add_reminder(cid: str, body: ReminderReq, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    case, acc = _case_access(db, cid, p.user.id)
    require(acc, "manage_tasks")
    r = m.Reminder(case_id=cid, claim_id=body.claim_id, title=body.title, remind_on=body.remind_on, kind="family_reminder", created_by=p.user.id)
    db.add(r)
    db.commit()
    return {"reminder": _rem_view(r)}


def _rem_view(r):
    return {
        "id": r.id,
        "title": r.title,
        "remind_on": r.remind_on.isoformat(),
        "kind": r.kind,
        "snoozed_until": r.snoozed_until.isoformat() if r.snoozed_until else None,
        "done": r.done_at is not None,
        "label": "Family reminder (not an official deadline)" if r.kind == "family_reminder" else "Date stated in an institution's letter",
    }


@router.get("/cases/{cid}/reminders", tags=["reminders"])
def list_reminders(cid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    case, acc = _case_access(db, cid, p.user.id)
    if not acc.can("see_all_tasks"):
        return {"reminders": []}
    return {"reminders": [_rem_view(r) for r in db.query(m.Reminder).filter(m.Reminder.case_id == cid).order_by(m.Reminder.remind_on).all()]}


class ReminderPatch(S.Strict):
    snooze_days: int | None = Field(None, ge=1, le=60)
    done: bool | None = None


@router.patch("/reminders/{rid}", tags=["reminders"])
def patch_reminder(
    rid: str, body: ReminderPatch, p: Principal = Depends(require_user), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)
):
    r = db.get(m.Reminder, rid)
    if not r:
        raise ApiError(404, "not_found", "Reminder not found.")
    case, acc = _case_access(db, r.case_id, p.user.id)
    require(acc, "manage_tasks")
    if body.snooze_days:
        r.snoozed_until = today(settings) + dt.timedelta(days=body.snooze_days)
    if body.done is not None:
        r.done_at = m.now() if body.done else None
    db.commit()
    return {"reminder": _rem_view(r)}


@router.get("/cases/{cid}/reminders.ics", tags=["reminders"])
def reminders_ics(cid: str, p: Principal = Depends(require_user), db: DbSession = Depends(get_db)):
    """Privacy-safe calendar export: generic titles, no names, institutions or amounts."""
    case, acc = _case_access(db, cid, p.user.id)
    require(acc, "manage_tasks")
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Viraasat//Reminders//EN"]
    for r in db.query(m.Reminder).filter(m.Reminder.case_id == cid, m.Reminder.done_at.is_(None)).all():
        day = (r.snoozed_until or r.remind_on).strftime("%Y%m%d")
        lines += [
            "BEGIN:VEVENT",
            f"UID:{hashlib.sha256(r.id.encode()).hexdigest()[:24]}@viraasat",
            f"DTSTAMP:{dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%SZ')}",
            f"DTSTART;VALUE=DATE:{day}",
            "SUMMARY:Viraasat reminder",
            "DESCRIPTION:Open Viraasat to see this reminder.",
            "END:VEVENT",
        ]
    lines.append("END:VCALENDAR")
    return Response(
        "\r\n".join(lines) + "\r\n",
        media_type="text/calendar",
        headers={"Cache-Control": "no-store", "Content-Disposition": "attachment; filename=viraasat.ics"},
    )


# ------------------------------------------------------------------ consented helpers for saved cases


@router.get("/me", tags=["auth"])
def me(p: Principal = Depends(principal)):
    if not p.user:
        return {"user": None}
    return {
        "user": {
            "id": p.user.id,
            "display_name": p.user.display_name,
            "is_policy_editor": p.user.is_policy_editor,
            "is_policy_reviewer": p.user.is_policy_reviewer,
        },
        "csrf_token": p.session.csrf_token,
    }
