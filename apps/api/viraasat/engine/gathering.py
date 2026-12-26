"""Combined document gathering list across claims.

Progress counts only required groups. An ``any_one_of`` or
``alternative_sets`` group counts once however many items it lists. Optional
items never count. Ticks record what the family has prepared; they say
nothing about whether an institution will accept a document.
"""

from __future__ import annotations

HAVE_STATES = {"have_paper", "attached", "checked"}
DOC_STATES = ("missing", "have_paper", "attached", "needs_checking", "replaced", "expired", "not_applicable")


def _has(statuses: dict, key: str) -> bool:
    return (statuses.get(key) or {}).get("state") in HAVE_STATES


def group_progress(group: dict, statuses: dict) -> dict:
    gtype = group["type"]
    if group["state"] in ("optional", "not_needed"):
        return {"counted": 0, "done": 0}
    if group["state"] == "may_be_needed":
        return {"counted": 0, "done": 0, "pending_condition": True}
    if gtype in ("all_of", "conditional"):
        items = group["sets"][0]
        return {"counted": len(items), "done": sum(1 for i in items if _has(statuses, i["key"]))}
    if gtype == "any_one_of":
        items = group["sets"][0]
        return {"counted": 1, "done": 1 if any(_has(statuses, i["key"]) for i in items) else 0}
    if gtype == "alternative_sets":
        done = any(all(_has(statuses, i["key"]) for i in s) for s in group["sets"])
        return {"counted": 1, "done": 1 if done else 0}
    return {"counted": 0, "done": 0}


def claim_progress(result: dict, statuses: dict) -> dict:
    counted = done = 0
    pending = False
    for g in result.get("checklist", []):
        p = group_progress(g, statuses)
        counted += p["counted"]
        done += p["done"]
        pending = pending or p.get("pending_condition", False)
    return {"required": counted, "prepared": done, "has_pending_conditions": pending}


def build(plan: dict, statuses: dict | None = None, institution_id: str | None = None, asset_ids: list[str] | None = None) -> dict:
    """Merge checklists from every result into one list keyed by document and person."""
    statuses = statuses or {}
    items: dict[str, dict] = {}
    per_claim = []
    for r in plan["results"]:
        if institution_id and r["institution_id"] != institution_id:
            continue
        if asset_ids is not None and r["asset_id"] not in asset_ids:
            continue
        per_claim.append({"asset_id": r["asset_id"], "title": r["title"], **claim_progress(r, statuses)})
        for g in r.get("checklist", []):
            for s_index, s in enumerate(g["sets"]):
                for it in s:
                    entry = items.setdefault(
                        it["key"],
                        {
                            "key": it["key"],
                            "document_id": it["document_id"],
                            "name": it["name"],
                            "concerns": it["concerns"],
                            "concerns_person": it["concerns_person"],
                            "uses": [],
                            "status": (statuses.get(it["key"]) or {}).get("state", "missing"),
                        },
                    )
                    entry["uses"].append(
                        {
                            "asset_id": r["asset_id"],
                            "institution_id": r["institution_id"],
                            "group_id": g["group_id"],
                            "group_type": g["type"],
                            "group_state": g["state"],
                            "alternative_set": s_index if g["type"] == "alternative_sets" else None,
                            "form": it["form"],
                        }
                    )
    ordered = sorted(items.values(), key=lambda e: (-len({u["asset_id"] for u in e["uses"]}), e["document_id"], e["key"]))
    for e in ordered:
        e["claim_count"] = len({u["asset_id"] for u in e["uses"]})
        e["required_somewhere"] = any(u["group_state"] == "required" and u["group_type"] != "optional" for u in e["uses"])
        e["optional_everywhere"] = all(u["group_state"] in ("optional", "not_needed") for u in e["uses"])
    total_required = sum(c["required"] for c in per_claim)
    total_prepared = sum(c["prepared"] for c in per_claim)
    return {
        "items": ordered,
        "claims": per_claim,
        "totals": {"required": total_required, "prepared": total_prepared},
        "note": {
            "en": "Ticks record what your family has prepared. Only the institution can accept a document.",
            "hi": "टिक केवल यह दर्ज करते हैं कि आपके परिवार ने क्या तैयार किया है। किसी दस्तावेज़ को केवल संस्था ही स्वीकार कर सकती है।",
            "hi-Latn": "Tick sirf yeh record karte hain ki aapki family ne kya taiyaar kiya hai. Document ko sirf institution hi accept kar sakti hai.",
        },
    }
