"""Workspace permissions, applied on the server for every route.

Roles
* owner        everything
* coordinator  claims, tasks and document metadata; balances, files and exports need grants
* helper       only the tasks assigned to them; anything else needs a grant
* viewer       read-only claim stages; balances, files and exports need grants

Grants are separate and revocable: balances, claims, files, exports, plus a
single claim ("claim" with a resource id) or a single file ("file").
"""

from __future__ import annotations

import copy

from sqlalchemy.orm import Session as DbSession

from ..api.errors import ApiError
from ..db import models as m


class Access:
    def __init__(self, member: m.Member, grants: list[m.Grant]):
        self.member = member
        self.role = member.role
        self.grants = [g for g in grants if g.revoked_at is None]

    def has_grant(self, scope: str, resource_id: str | None = None) -> bool:
        return any(g.scope == scope and (resource_id is None or g.resource_id in (None, resource_id)) for g in self.grants)

    @property
    def is_owner(self):
        return self.role == "owner"

    def can(self, action: str, resource_id: str | None = None) -> bool:
        r = self.role
        if r == "owner":
            return True
        if action == "see_balances":
            return self.has_grant("balances")
        if action == "export":
            return self.has_grant("exports")
        if action == "download_file":
            return self.has_grant("files") or self.has_grant("file", resource_id)
        if action == "see_claims":
            return r in ("coordinator", "viewer") or self.has_grant("claims")
        if action == "see_claim":
            return r in ("coordinator", "viewer") or self.has_grant("claims") or self.has_grant("claim", resource_id)
        if action == "edit_claims":
            return r == "coordinator"
        if action == "see_all_tasks":
            return r in ("coordinator", "viewer")
        if action == "manage_tasks":
            return r == "coordinator"
        if action == "see_documents":
            return r in ("coordinator", "viewer") or self.has_grant("claims")
        if action == "edit_documents":
            return r == "coordinator"
        if action == "edit_facts":
            return r == "coordinator"
        if action in ("manage_members", "delete_workspace", "share_file"):
            return False
        if action == "see_activity":
            return r == "coordinator"
        return False


def access_for(db: DbSession, workspace_id: str, user_id: str) -> Access:
    ws = db.get(m.Workspace, workspace_id)
    if not ws or ws.deleted_at:
        raise ApiError(404, "not_found", "Workspace not found.")
    member = db.query(m.Member).filter(m.Member.workspace_id == workspace_id, m.Member.user_id == user_id, m.Member.revoked_at.is_(None)).one_or_none()
    if not member:
        # Same answer as a missing workspace, so nobody can probe for other families' workspaces.
        raise ApiError(404, "not_found", "Workspace not found.")
    return Access(member, list(member.grants))


def require(access: Access, action: str, resource_id: str | None = None):
    if not access.can(action, resource_id):
        raise ApiError(403, "forbidden", "Your access does not include this.")


def redact_facts(facts: dict, access: Access) -> dict:
    f = copy.deepcopy(facts)
    if not access.can("see_balances"):
        for a in f.get("assets", []):
            if a.get("amount", {}).get("state") in ("present", "conflicting"):
                a["amount"] = {"state": "hidden"}
    return f


def redact_plan(plan: dict, access: Access) -> dict:
    p = copy.deepcopy(plan)
    if not access.can("see_balances"):
        for r in p.get("results", []):
            for f in r.get("figures", []):
                f["paise"] = None
                f["hidden"] = True
    if not access.can("see_claims"):
        allowed = {g.resource_id for g in access.grants if g.scope == "claim"}
        p["results"] = [r for r in p.get("results", []) if r["asset_id"] in allowed]
        p["leads"] = []
        p["headline"] = []
    return p
