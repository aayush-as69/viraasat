"""Plan differences and isolated what-if comparisons."""

from __future__ import annotations

import copy

from .evaluate import evaluate
from .facts import normalize

COMPARED_FIELDS = (
    "status",
    "reason_code",
    "rule_id",
    "next_action",
    "missing_conditions",
    "questions_for_institution",
    "forms",
    "figures",
)


def _doc_keys(result: dict) -> set[str]:
    return {it["document_id"] for g in result.get("checklist", []) if g["state"] != "not_needed" for s in g["sets"] for it in s}


def _source_ids(result: dict) -> set[str]:
    return {s["id"] for s in result.get("sources", [])}


def diff_plans(before: dict, after: dict) -> dict:
    """Describe what changed between two plans, asset by asset."""
    b = {r["asset_id"]: r for r in before["results"]}
    a = {r["asset_id"]: r for r in after["results"]}
    changes = []
    for aid in sorted(set(b) | set(a)):
        if aid not in b:
            changes.append({"asset_id": aid, "change": "added", "after_status": a[aid]["status"]})
            continue
        if aid not in a:
            changes.append({"asset_id": aid, "change": "removed", "before_status": b[aid]["status"]})
            continue
        fields = [f for f in COMPARED_FIELDS if b[aid].get(f) != a[aid].get(f)]
        docs_added = sorted(_doc_keys(a[aid]) - _doc_keys(b[aid]))
        docs_removed = sorted(_doc_keys(b[aid]) - _doc_keys(a[aid]))
        src_added = sorted(_source_ids(a[aid]) - _source_ids(b[aid]))
        src_removed = sorted(_source_ids(b[aid]) - _source_ids(a[aid]))
        if fields or docs_added or docs_removed or src_added or src_removed:
            changes.append(
                {
                    "asset_id": aid,
                    "change": "changed",
                    "fields": fields,
                    "before_status": b[aid]["status"],
                    "after_status": a[aid]["status"],
                    "documents_added": docs_added,
                    "documents_removed": docs_removed,
                    "sources_added": src_added,
                    "sources_removed": src_removed,
                }
            )
    lead_b = {lead["asset_id"] for lead in before.get("leads", [])}
    lead_a = {lead["asset_id"] for lead in after.get("leads", [])}
    return {
        "before": {
            "fingerprint": before["fingerprint"],
            "facts_revision": before["facts_revision"],
            "policy": before["policy"]["release_id"] + "@" + before["policy"]["version"],
        },
        "after": {
            "fingerprint": after["fingerprint"],
            "facts_revision": after["facts_revision"],
            "policy": after["policy"]["release_id"] + "@" + after["policy"]["version"],
        },
        "identical": before["fingerprint"] == after["fingerprint"],
        "changes": changes,
        "leads_added": sorted(lead_a - lead_b),
        "leads_removed": sorted(lead_b - lead_a),
    }


def apply_changes(facts: dict, changes: list[dict]) -> dict:
    """Apply what-if changes to a disposable copy. The original is never modified."""
    copy_ = copy.deepcopy(facts)
    assets = {a["id"]: a for a in copy_.get("assets", [])}
    for ch in changes:
        aid, field, value = ch.get("asset_id"), ch.get("fact"), ch.get("value")
        if aid not in assets:
            raise ValueError(f"what-if change names unknown asset {aid!r}")
        if field in ("lead_status", "product"):
            assets[aid][field] = value
        else:
            assets[aid][field] = value
    return normalize(copy_)


def compare(facts: dict, changes: list[dict], release: dict, as_of) -> dict:
    """Evaluate the real facts and a hypothetical copy side by side."""
    original_snapshot = copy.deepcopy(facts)
    real = evaluate(facts, release, as_of)
    hypo_facts = apply_changes(facts, changes)
    hypo = evaluate(hypo_facts, release, as_of, hypothetical=True)
    assert facts == original_snapshot, "what-if must not modify confirmed facts"
    return {
        "real": real,
        "hypothetical": hypo,
        "diff": diff_plans(real, hypo),
        "changes": changes,
        "label": {"en": "Hypothetical · not your confirmed facts", "hi": "काल्पनिक · आपके पक्के तथ्य नहीं", "hi-Latn": "Hypothetical · aapke confirmed facts nahi"},
    }
