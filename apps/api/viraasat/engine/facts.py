"""Confirmed facts: structure, validation and normalisation.

Every fact is an object with a ``state``:

* ``unknown``     – nobody has said anything yet, or the person said "I'm not sure"
* ``absent``      – the person confirmed it does not exist (for example no nominee)
* ``present``     – the person confirmed it, with a ``value``
* ``conflicting`` – two sources disagree; ``candidates`` lists them

The engine never upgrades ``unknown`` to anything else and never infers a
claimant role from kinship.
"""

from __future__ import annotations

import copy
import hashlib
import json
import re

from . import money
from .modules import MODULES

FACT_STATES = ("unknown", "absent", "present", "conflicting")

CATEGORIES = tuple(MODULES)

# The last product of each category is its default when none is given.
PRODUCTS = {cid: tuple(m.products) for cid, m in MODULES.items()}

HOLDING_VALUES = ("sole", "joint")
MANDATE_VALUES = ("either_or_survivor", "former_or_survivor", "latter_or_survivor", "jointly", "anyone_or_survivor")
CLAIMANT_ROLES = ("nominee", "surviving_holder", "legal_heir", "will_executor", "guardian_of_minor", "legal_representative", "helper")
REPRESENTATION_VALUES = ("probate", "letters_of_administration", "succession_certificate", "legal_heir_certificate")
LEAD_STATUSES = ("known", "confirmed", "unresolved", "ruled_out")

# Fields every asset carries. Missing fields are filled as unknown.
ASSET_FACT_FIELDS = (
    "holding",
    "joint_holders",
    "surviving_holders",
    "operating_mandate",
    "nomination",
    "primary_claimant",
    "minor_involved",
    "will",
    "representation",
    "dispute",
    "court_restriction",
    "amount",
    "maturity_date",
    "early_closure_requested",
)


class FactsError(ValueError):
    def __init__(self, message: str, path: str = ""):
        super().__init__(message)
        self.path = path


def fact(state: str = "unknown", value=None, candidates=None, estimate: bool = False) -> dict:
    out = {"state": state}
    if value is not None:
        out["value"] = value
    if candidates is not None:
        out["candidates"] = candidates
    if estimate:
        out["estimate"] = True
    return out


def unknown_fact() -> dict:
    return {"state": "unknown"}


def _validate_fact(name: str, f, path: str, person_ids: set[str]) -> dict:
    if f is None:
        return unknown_fact()
    if not isinstance(f, dict) or f.get("state") not in FACT_STATES:
        raise FactsError(f"{name} must have a state of {', '.join(FACT_STATES)}", path)
    state = f["state"]
    out = {"state": state}
    if f.get("estimate"):
        out["estimate"] = True
    if state == "conflicting":
        cands = f.get("candidates")
        if not isinstance(cands, list) or len(cands) < 2:
            raise FactsError(f"{name} is conflicting but lists fewer than two candidates", path)
        out["candidates"] = [
            _validate_fact(name, c, path, person_ids) if isinstance(c, dict) and "state" in c else _validate_value(name, c, path, person_ids) for c in cands
        ]
        return out
    if state == "present":
        if "value" not in f:
            raise FactsError(f"{name} is present but has no value", path)
        out["value"] = _validate_value(name, f["value"], path, person_ids)
    elif "value" in f and f["value"] not in (None, False):
        raise FactsError(f"{name} is {state} and must not carry a value", path)
    return out


def _check_people(ids, path, person_ids):
    if not isinstance(ids, list) or not ids:
        raise FactsError("expected a non-empty list of people", path)
    for pid in ids:
        if pid not in person_ids:
            raise FactsError(f"unknown person {pid!r}", path)
    if len(set(ids)) != len(ids):
        raise FactsError("the same person is listed twice", path)
    return list(ids)


def _validate_value(name: str, v, path: str, person_ids: set[str]):
    if name == "holding":
        if v not in HOLDING_VALUES:
            raise FactsError("holding must be sole or joint", path)
        return v
    if name == "operating_mandate":
        if v not in MANDATE_VALUES:
            raise FactsError("unrecognised operating mandate", path)
        return v
    if name in ("joint_holders", "surviving_holders"):
        return _check_people(v, path, person_ids)
    if name == "nomination":
        if not isinstance(v, dict):
            raise FactsError("nomination value must list nominees", path)
        nominees = v.get("nominees")
        if not isinstance(nominees, list) or not nominees:
            raise FactsError("a present nomination needs at least one nominee", path)
        out = []
        seen = set()
        for n in nominees:
            pid = n.get("person_id") if isinstance(n, dict) else None
            if pid not in person_ids:
                raise FactsError(f"nominee {pid!r} is not a known person", path)
            if pid in seen:
                raise FactsError("the same nominee is listed twice", path)
            seen.add(pid)
            share = n.get("share_percent")
            if share is not None and (not isinstance(share, int) or not 0 < share <= 100):
                raise FactsError("nominee share must be a whole percentage", path)
            item = {"person_id": pid}
            if share is not None:
                item["share_percent"] = share
            out.append(item)
        return {"nominees": out}
    if name == "primary_claimant":
        if not isinstance(v, dict) or v.get("person_id") not in person_ids:
            raise FactsError("primary claimant must name a known person", path)
        role = v.get("role")
        if role is not None and role not in CLAIMANT_ROLES:
            raise FactsError("unrecognised claimant role", path)
        return {"person_id": v["person_id"], **({"role": role} if role else {})}
    if name == "representation":
        if v not in REPRESENTATION_VALUES:
            raise FactsError("unrecognised representation document", path)
        return v
    if name == "amount":
        try:
            return money.validate(v)
        except money.MoneyError as exc:
            raise FactsError(str(exc), path) from exc
    if name == "maturity_date":
        if not isinstance(v, str) or len(v) != 10:
            raise FactsError("dates use YYYY-MM-DD", path)
        return v
    if name in ("minor_involved", "will", "dispute", "court_restriction", "early_closure_requested"):
        # "present" with value True; detail is free text kept out of rules.
        if v is True:
            return True
        if isinstance(v, dict):
            return {k: v[k] for k in ("person_id", "note") if k in v}
        raise FactsError(f"{name} value must be true or a detail object", path)
    return v


def _validate_details(category: str, details, path: str) -> dict:
    """Category details are allowlisted per category. Unknown keys are rejected."""
    if details is None:
        return {}
    if not isinstance(details, dict):
        raise FactsError("details must be an object", path)
    specs = MODULES[category].all_details()
    out = {}
    for key in sorted(details):
        if key not in specs:
            raise FactsError(f"{key!r} is not a detail recorded for {category}", f"{path}.{key}")
        spec = specs[key]
        raw = details[key]
        f = raw if isinstance(raw, dict) and "state" in raw else {"state": "present", "value": raw}
        if f.get("state") not in FACT_STATES:
            raise FactsError(f"{key} must have a state of {', '.join(FACT_STATES)}", f"{path}.{key}")
        nf = {"state": f["state"]}
        if f["state"] == "present":
            if "value" not in f:
                raise FactsError(f"{key} is present but has no value", f"{path}.{key}")
            nf["value"] = _detail_value(spec, key, f["value"], f"{path}.{key}")
        elif f["state"] == "conflicting":
            cands = f.get("candidates")
            if not isinstance(cands, list) or len(cands) < 2:
                raise FactsError(f"{key} is conflicting but lists fewer than two candidates", f"{path}.{key}")
            nf["candidates"] = [_detail_value(spec, key, c, f"{path}.{key}") for c in cands]
        elif f.get("value") not in (None, False):
            raise FactsError(f"{key} is {f['state']} and must not carry a value", f"{path}.{key}")
        out[key] = nf
    return out


def _clean_text(v, path: str) -> str:
    from .modules.base import SECRET_WORDS, TEXT_MAX

    if not isinstance(v, str):
        raise FactsError("expected text", path)
    v = v.strip()[:TEXT_MAX]
    if SECRET_WORDS.search(v):
        raise FactsError("do not record passwords, PINs or one-time codes here", path)
    return v


def _detail_value(spec: dict, key: str, v, path: str):
    from .modules.base import LIST_MAX, REF_PATTERN

    kind = spec["type"]
    if kind == "enum":
        if v not in spec["values"]:
            raise FactsError(f"{key} must be one of {', '.join(spec['values'])}", path)
        return v
    if kind == "bool":
        if not isinstance(v, bool):
            raise FactsError(f"{key} must be true or false", path)
        return v
    if kind == "date":
        if not isinstance(v, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
            raise FactsError("dates use YYYY-MM-DD", path)
        return v
    if kind == "ref":
        if not isinstance(v, str) or not REF_PATTERN.match(v):
            raise FactsError(f"{key} must be an institution id", path)
        return v
    if kind == "text_list":
        if not isinstance(v, list) or len(v) > LIST_MAX:
            raise FactsError(f"{key} must be a list of at most {LIST_MAX} items", path)
        return [_clean_text(x, path) for x in v if isinstance(x, str) and x.strip()]
    return _clean_text(v, path)


def normalize(facts: dict) -> dict:
    """Validate confirmed facts and return a normalised deep copy."""
    if not isinstance(facts, dict):
        raise FactsError("facts must be an object")
    f = copy.deepcopy(facts)
    out: dict = {
        "schema": "viraasat.facts/1",
        "jurisdiction": f.get("jurisdiction") or "IN",
        "revision": int(f.get("revision") or 1),
    }
    people = f.get("people") or []
    if not isinstance(people, list):
        raise FactsError("people must be a list", "people")
    person_ids: set[str] = set()
    norm_people = []
    for i, p in enumerate(people):
        pid = p.get("id") if isinstance(p, dict) else None
        if not pid or not isinstance(pid, str):
            raise FactsError("every person needs an id", f"people[{i}]")
        if pid in person_ids:
            raise FactsError(f"duplicate person {pid}", f"people[{i}]")
        person_ids.add(pid)
        norm_people.append(
            {
                "id": pid,
                "label": str(p.get("label") or "")[:60],
                "relation_to_user": p.get("relation_to_user") or "unknown",
                "is_app_user": bool(p.get("is_app_user")),
                "is_deceased": bool(p.get("is_deceased")),
                **({"is_minor": p["is_minor"]} if isinstance(p.get("is_minor"), bool) else {}),
            }
        )
    deceased = [p for p in norm_people if p["is_deceased"]]
    if len(deceased) != 1:
        raise FactsError("exactly one person must be marked as the person who died", "people")
    users = [p for p in norm_people if p["is_app_user"]]
    if len(users) > 1:
        raise FactsError("only one person can be the person using the app", "people")
    if users and users[0]["is_deceased"]:
        raise FactsError("the person using the app cannot be the person who died", "people")
    out["people"] = norm_people
    out["deceased_id"] = deceased[0]["id"]
    out["date_of_death"] = _validate_fact("maturity_date", f.get("date_of_death"), "date_of_death", person_ids)

    assets = f.get("assets") or []
    seen_assets = set()
    norm_assets = []
    for i, a in enumerate(assets):
        path = f"assets[{i}]"
        if not isinstance(a, dict) or not a.get("id"):
            raise FactsError("every asset needs an id", path)
        if a["id"] in seen_assets:
            raise FactsError(f"duplicate asset {a['id']}", path)
        seen_assets.add(a["id"])
        cat = a.get("category")
        if cat not in CATEGORIES:
            raise FactsError(f"unknown category {cat!r}", path)
        product = a.get("product") or PRODUCTS[cat][-1]
        if product not in PRODUCTS[cat]:
            raise FactsError(f"product {product!r} does not belong to {cat}", path)
        inst = a.get("institution") or {}
        na = {
            "id": a["id"],
            "category": cat,
            "product": product,
            "institution": {
                "id": str(inst.get("id") or "unknown"),
                "name": str(inst.get("name") or "")[:120],
            },
            "label": str(a.get("label") or "")[:80],
            "lead_status": a.get("lead_status") or "known",
        }
        if na["lead_status"] not in LEAD_STATUSES:
            raise FactsError("unrecognised lead status", path)
        if a.get("linked_asset_id"):
            na["linked_asset_id"] = str(a["linked_asset_id"])
        for field in ASSET_FACT_FIELDS:
            na[field] = _validate_fact(field, a.get(field), f"{path}.{field}", person_ids)
        # A deceased person cannot be a nominee, survivor or claimant.
        dead = out["deceased_id"]
        nom = na["nomination"]
        if nom["state"] == "present" and any(n["person_id"] == dead for n in nom["value"]["nominees"]):
            raise FactsError("the person who died cannot be their own nominee", f"{path}.nomination")
        if na["surviving_holders"]["state"] == "present" and dead in na["surviving_holders"]["value"]:
            raise FactsError("the person who died cannot be a surviving holder", f"{path}.surviving_holders")
        pc = na["primary_claimant"]
        if pc["state"] == "present" and pc["value"]["person_id"] == dead:
            raise FactsError("the person who died cannot be the claimant", f"{path}.primary_claimant")
        if na["holding"]["state"] == "present" and na["holding"]["value"] == "sole":
            if na["joint_holders"]["state"] == "present":
                raise FactsError("a sole account cannot list joint holders", f"{path}.joint_holders")
        na["details"] = _validate_details(cat, a.get("details"), f"{path}.details")
        module = MODULES[cat]
        if product in module.tracking_products or not module.counts_as_money:
            if na["amount"]["state"] in ("present", "conflicting"):
                raise FactsError(
                    "a lead or search note cannot carry an amount; record the amount on the confirmed holding instead",
                    f"{path}.amount",
                )
        norm_assets.append(na)
    by_id = {na["id"]: na for na in norm_assets}
    for na in norm_assets:
        link = na.get("linked_asset_id")
        if not link:
            continue
        lpath = f"assets.{na['id']}.linked_asset_id"
        if link not in seen_assets:
            raise FactsError(f"linked asset {link!r} does not exist", lpath)
        if link == na["id"]:
            raise FactsError("an asset cannot link to itself", lpath)
        module = MODULES[na["category"]]
        target = by_id[link]
        if not module.link_targets or (module.tracking_products and na["product"] not in module.tracking_products):
            raise FactsError("only a lead or search note can be linked to a holding", lpath)
        if target["category"] not in module.link_targets:
            raise FactsError(f"a {na['category']} note can only be linked to {' or '.join(module.link_targets)}", lpath)
        if target.get("linked_asset_id") or target["product"] in MODULES[target["category"]].tracking_products:
            raise FactsError("a note must be linked to a holding, not to another note", lpath)
    out["assets"] = norm_assets
    return out


def canonical_json(obj) -> str:
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def fingerprint(obj) -> str:
    return hashlib.sha256(canonical_json(obj).encode("utf-8")).hexdigest()


def get_fact(asset: dict, path: str) -> dict:
    return asset.get(path) or unknown_fact()


def person(facts: dict, pid: str) -> dict | None:
    for p in facts["people"]:
        if p["id"] == pid:
            return p
    return None
