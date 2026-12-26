"""'What can I do today?' ordering.

Order, and the reason shown for it:
1. a confirmed time-sensitive action (a deadline the institution itself gave),
2. a task that unblocks several claims,
3. a simple step the family can complete.

Family-chosen reminder dates are never treated as official deadlines, and
nothing here scores the family's chances or predicts a payout.
"""

from __future__ import annotations

import datetime as dt

WHY = {
    "deadline": {
        "en": "The institution gave this date in writing.",
        "hi": "यह तारीख संस्था ने लिखित में दी है।",
        "hi-Latn": "Yeh date institution ne likhit mein di hai.",
    },
    "unblocks": {
        "en": "One document helps {n} claims.",
        "hi": "एक दस्तावेज़ से {n} दावों में मदद मिलती है।",
        "hi-Latn": "Ek document se {n} claims mein madad milti hai.",
    },
    "question": {
        "en": "One answer moves this claim forward.",
        "hi": "एक जवाब से यह दावा आगे बढ़ेगा।",
        "hi-Latn": "Ek jawaab se yeh claim aage badhega.",
    },
    "simple": {
        "en": "A small step you can finish today.",
        "hi": "एक छोटा कदम जो आप आज पूरा कर सकते हैं।",
        "hi-Latn": "Ek chhota kadam jo aap aaj poora kar sakte hain.",
    },
}


def _fill(tpl, **kw):
    return {k: v.format(**kw) for k, v in tpl.items()}


def prioritize(plan: dict, gathering: dict, deadlines: list[dict] | None = None, today: dt.date | None = None) -> list[dict]:
    """``deadlines`` are institution-verified dates: {asset_id, date, label, verified: True}."""
    actions = []
    for d in deadlines or []:
        if not d.get("verified"):
            continue  # family reminders are shown separately, never as deadlines
        actions.append({"kind": "deadline", "rank": 1, "asset_id": d["asset_id"], "date": d["date"], "label": d["label"], "why": WHY["deadline"]})
    for item in gathering["items"]:
        if item["status"] in ("have_paper", "attached", "checked"):
            continue
        if item["claim_count"] >= 2 and item["required_somewhere"]:
            actions.append(
                {
                    "kind": "document",
                    "rank": 2,
                    "key": item["key"],
                    "label": item["name"],
                    "assets": sorted({u["asset_id"] for u in item["uses"]}),
                    "why": _fill(WHY["unblocks"], n=item["claim_count"]),
                }
            )
    for r in plan["results"]:
        if r["status"] in ("needs_information", "coverage_unavailable", "conflicting_evidence") and r.get("questions_for_family"):
            actions.append({"kind": "question", "rank": 3, "asset_id": r["asset_id"], "label": r["questions_for_family"][0]["text"], "why": WHY["question"]})
    for item in gathering["items"]:
        if item["status"] in ("have_paper", "attached", "checked"):
            continue
        if item["claim_count"] == 1 and item["required_somewhere"]:
            actions.append(
                {
                    "kind": "document",
                    "rank": 4,
                    "key": item["key"],
                    "label": item["name"],
                    "assets": sorted({u["asset_id"] for u in item["uses"]}),
                    "why": WHY["simple"],
                }
            )
    for lead in plan.get("leads", []):
        actions.append({"kind": "lead", "rank": 5, "asset_id": lead["asset_id"], "label": lead["next_action"], "why": WHY["simple"]})
    actions.sort(key=lambda a: (a["rank"], a.get("date") or "", str(a.get("asset_id") or a.get("key"))))
    return actions
