"""Turn reviewed proposals into confirmed facts.

Every proposal needs an explicit decision. Nothing is confirmed by default.
"""

from __future__ import annotations

import copy

from ..engine.facts import normalize


class ReviewError(ValueError):
    def __init__(self, message, undecided=None):
        super().__init__(message)
        self.undecided = undecided or []


def build_facts(
    extraction: dict,
    decisions: dict,
    *,
    asset_edits: list | None = None,
    people_edits: list | None = None,
    new_assets: list | None = None,
    deceased_id: str | None = None,
    revision: int = 1,
    intake_source: str = "description",
) -> dict:
    ex = copy.deepcopy(extraction)
    undecided = [p["id"] for p in ex.get("proposals", []) if p["id"] not in decisions]
    if undecided:
        raise ReviewError("every proposed fact needs a decision before confirmation", undecided)

    people = {}
    for p in ex.get("people", []):
        people[p["id"]] = {k: p[k] for k in ("id", "relation_to_user", "is_app_user", "is_deceased", "is_minor", "label") if k in p}
    for pe in people_edits or []:
        pid = pe["id"]
        if pe.get("remove"):
            people.pop(pid, None)
            continue
        people.setdefault(pid, {"id": pid})
        people[pid].update({k: v for k, v in pe.items() if k in ("relation_to_user", "is_app_user", "is_deceased", "is_minor", "label")})
    dead = deceased_id or ex.get("deceased_id")
    if dead:
        for p in people.values():
            p["is_deceased"] = p["id"] == dead

    assets = {}
    order = []
    for a in ex.get("assets", []):
        assets[a["id"]] = {k: a[k] for k in ("id", "category", "product", "institution", "lead_status", "label") if k in a}
        order.append(a["id"])
    for a in new_assets or []:
        assets[a["id"]] = copy.deepcopy(a)
        order.append(a["id"])

    for p in ex.get("proposals", []):
        d = decisions[p["id"]]
        action = d.get("action")
        if action == "reject":
            continue
        if action not in ("accept", "edit"):
            raise ReviewError(f"unknown decision for {p['id']}")
        value = p["proposed"] if action == "accept" else d.get("value")
        if p["asset_id"] not in assets:
            continue
        if p["fact"] == "lead_status":
            assets[p["asset_id"]]["lead_status"] = value.get("value", "unresolved") if isinstance(value, dict) else value
            continue
        if action == "accept" and p["proposed"].get("state") == "conflicting":
            raise ReviewError(f"choose one answer for {p['id']} before confirming, or mark it unknown")
        assets[p["asset_id"]][p["fact"]] = value

    for e in asset_edits or []:
        aid = e["asset_id"]
        if e.get("remove"):
            assets.pop(aid, None)
            continue
        if aid not in assets:
            raise ReviewError(f"edit names unknown account {aid}")
        assets[aid].update(copy.deepcopy(e.get("set") or {}))

    facts = {
        "jurisdiction": "IN",
        "revision": revision,
        "intake_source": intake_source,
        "people": list(people.values()),
        "assets": [assets[i] for i in order if i in assets],
    }
    return normalize(facts) | {"intake_source": intake_source}
