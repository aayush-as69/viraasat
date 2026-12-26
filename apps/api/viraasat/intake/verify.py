"""Verification of proposals from any extractor (local or model).

A proposal survives only if:
* every cited span matches the input text exactly,
* the value is one the schema allows,
* the words in its spans support the value (an institution name must be in
  the span, a nominee's relation word must be in the span, an amount's digits
  must be in the span), and
* it refers to an asset and people that the same proposal set defines.

Rejected proposals are returned with a reason so the reviewer can see them.
"""

from __future__ import annotations

from ..engine import money
from . import lexicon as L
from .spans import find_all, norm, verify_span

ALLOWED_FACTS = {
    "nomination",
    "holding",
    "joint_holders",
    "surviving_holders",
    "operating_mandate",
    "will",
    "dispute",
    "court_restriction",
    "amount",
    "lead_status",
    "maturity_date",
    "early_closure_requested",
    "minor_involved",
}


def _relation_words(relation: str) -> list[str]:
    return L.RELATIONS.get(relation, [])


def _span_text(text, spans):
    return " ".join(norm(text[int(s["start"]) : int(s["end"])]) for s in spans)


def verify(text: str, doc: dict) -> dict:
    people = {p["id"]: p for p in doc.get("people", [])}
    assets = {a["id"]: a for a in doc.get("assets", [])}
    accepted, rejected = [], []

    for a in list(assets.values()):
        iid = a.get("institution", {}).get("id")
        ev = a.get("evidence") or []
        if not ev or not all(verify_span(text, s) for s in ev):
            rejected.append({"asset_id": a["id"], "reason": "asset evidence does not match the text"})
            assets.pop(a["id"])
            continue
        if iid and iid != "unknown":
            inst = L.INSTITUTIONS.get(iid)
            if not inst or not find_all(_span_text(text, ev), inst["aliases"]):
                rejected.append({"asset_id": a["id"], "reason": "institution is not named in the cited words"})
                assets.pop(a["id"])

    for p in doc.get("proposals", []):
        reason = _check(text, p, people, assets)
        if reason:
            rejected.append({"proposal_id": p.get("id"), "reason": reason})
        else:
            accepted.append(p)
    out = dict(doc)
    out["assets"] = list(assets.values())
    out["proposals"] = accepted
    out["rejected"] = rejected
    return out


def _check(text, p, people, assets) -> str | None:
    if p.get("fact") not in ALLOWED_FACTS:
        return "fact type is not allowed"
    if p.get("asset_id") not in assets:
        return "refers to an account that is not in the description"
    ev = p.get("evidence") or []
    if not ev:
        return "no supporting words cited"
    if not all(verify_span(text, s) for s in ev):
        return "cited words do not match the description"
    words = _span_text(text, ev)
    proposed = p.get("proposed") or {}
    state = proposed.get("state")
    if state not in ("unknown", "absent", "present", "conflicting"):
        return "invalid state"
    fact = p["fact"]
    if fact == "nomination" and state == "present":
        nominees = (proposed.get("value") or {}).get("nominees") or []
        for n in nominees:
            person = people.get(n.get("person_id"))
            if not person:
                return "nominee is not a person in the description"
            if not find_all(words, _relation_words(person.get("relation_to_user", ""))):
                return "nominee's relation is not in the cited words"
        if not find_all(words, L.NOMINEE):
            return "the word nominee is not in the cited words"
    if fact == "nomination" and state == "absent" and not find_all(words, L.NEGATIVE):
        return "no words saying there is no nominee"
    if fact in ("nomination", "will") and state == "unknown" and not find_all(words, L.UNKNOWN + L.NOMINEE):
        return "no words expressing uncertainty"
    if fact == "holding" and state == "present":
        value = proposed.get("value")
        if value == "joint" and not find_all(words, L.JOINT):
            return "the word joint is not in the cited words"
        if value == "sole" and not find_all(words, L.SOLE):
            return "no words saying the account was in one name"
    if fact == "joint_holders" and state == "present":
        for pid in proposed.get("value") or []:
            person = people.get(pid)
            if not person or not find_all(words, _relation_words(person.get("relation_to_user", ""))):
                return "joint holder's relation is not in the cited words"
    if fact == "amount" and state == "present":
        value = proposed.get("value") or {}
        try:
            money.validate(value)
        except money.MoneyError:
            return "amount is not valid"
        parsed = money.parse_amount(words)
        if parsed != value and not (value.get("kind") == "range" and parsed.get("kind") == "range"):
            return "amount is not stated in the cited words"
    if fact == "lead_status" and not find_all(words, L.EMPLOYMENT + L.INSURANCE + L.EMPLOYER):
        return "lead is not supported by the cited words"
    return None
