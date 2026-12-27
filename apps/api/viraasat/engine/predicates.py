"""A small, closed set of predicates that policy files may use.

Nothing in a policy file is executed. Each condition is a JSON object whose
``op`` must be one of ``OPS``; anything else is rejected when the release is
loaded. Evaluation is three-valued (True, False, None for "cannot tell yet")
and records which facts were missing or conflicting.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from . import money
from .modules import counts_as_money, readable_detail

FACT_OPS = {"present", "absent", "eq", "in", "count_gte"}
AMOUNT_OPS = {"amount_lte", "amount_gt", "aggregate_lte", "aggregate_gt"}
SPECIAL_OPS = {"claimant_is", "nominee_is_minor", "claimant_is_minor"}
# Category details. Only details a category module marks readable (enums and
# yes/no answers) can be referenced, and only by rules of that category.
DETAIL_OPS = {"detail_present", "detail_absent", "detail_eq", "detail_in"}
LOGIC_OPS = {"all", "any", "not"}
OPS = FACT_OPS | AMOUNT_OPS | SPECIAL_OPS | DETAIL_OPS | LOGIC_OPS

FACT_NAMES = {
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
}

MAX_DEPTH = 6


class PredicateError(ValueError):
    pass


def validate_condition(cond, figures: set[str], aggregates: set[str], depth: int = 0, category: str | None = None) -> None:
    if depth > MAX_DEPTH:
        raise PredicateError("condition is nested too deeply")
    if not isinstance(cond, dict):
        raise PredicateError("condition must be an object")
    op = cond.get("op")
    if op not in OPS:
        raise PredicateError(f"operator {op!r} is not allowed")
    allowed_keys = {"op", "label"}
    if op in LOGIC_OPS:
        if op == "not":
            allowed_keys |= {"of"}
            validate_condition(cond.get("of"), figures, aggregates, depth + 1, category)
        else:
            allowed_keys |= {"of"}
            items = cond.get("of")
            if not isinstance(items, list) or not items:
                raise PredicateError(f"{op} needs a non-empty list")
            for c in items:
                validate_condition(c, figures, aggregates, depth + 1, category)
    elif op in FACT_OPS:
        allowed_keys |= {"fact", "value", "values"}
        if cond.get("fact") not in FACT_NAMES:
            raise PredicateError(f"fact {cond.get('fact')!r} is not allowed")
        if op == "eq" and "value" not in cond:
            raise PredicateError("eq needs a value")
        if op == "in" and not isinstance(cond.get("values"), list):
            raise PredicateError("in needs values")
        if op == "count_gte" and (not isinstance(cond.get("value"), int) or cond["value"] < 1):
            raise PredicateError("count_gte needs a positive integer")
        for v in [cond.get("value")] + list(cond.get("values") or []):
            if v is not None and not isinstance(v, (str, int, bool)):
                raise PredicateError("values must be plain strings, numbers or booleans")
    elif op in ("amount_lte", "amount_gt"):
        allowed_keys |= {"figure"}
        if cond.get("figure") not in figures:
            raise PredicateError(f"figure {cond.get('figure')!r} is not defined in the release")
    elif op in ("aggregate_lte", "aggregate_gt"):
        allowed_keys |= {"figure", "aggregate"}
        if cond.get("figure") not in figures:
            raise PredicateError(f"figure {cond.get('figure')!r} is not defined in the release")
        if cond.get("aggregate") not in aggregates:
            raise PredicateError(f"aggregate {cond.get('aggregate')!r} is not defined in the release")
    elif op in DETAIL_OPS:
        allowed_keys |= {"detail", "value", "values"}
        key = cond.get("detail")
        if category is None:
            raise PredicateError("detail conditions can only be used inside a rule of one category")
        spec = readable_detail(category, key) if isinstance(key, str) else None
        if not spec:
            raise PredicateError(f"detail {key!r} cannot be read by {category} rules")
        allowed = list(spec["values"]) if spec["type"] == "enum" else [True, False]
        if op == "detail_eq":
            if "value" not in cond or cond["value"] not in allowed or (spec["type"] == "enum" and not isinstance(cond["value"], str)):
                raise PredicateError(f"detail_eq on {key} needs one of {allowed}")
        if op == "detail_in":
            vals = cond.get("values")
            if not isinstance(vals, list) or not vals or any(v not in allowed for v in vals):
                raise PredicateError(f"detail_in on {key} needs values from {allowed}")
        if op in ("detail_present", "detail_absent") and ("value" in cond or "values" in cond):
            raise PredicateError(f"{op} takes no value")
    elif op == "claimant_is":
        allowed_keys |= {"role"}
        if not isinstance(cond.get("role"), str):
            raise PredicateError("claimant_is needs a role")
    extra = set(cond) - allowed_keys
    if extra:
        raise PredicateError(f"unexpected keys in condition: {sorted(extra)}")


@dataclass
class Trace:
    matched: list = field(default_factory=list)
    failed: list = field(default_factory=list)
    missing: list = field(default_factory=list)
    conflicts: list = field(default_factory=list)

    def add_missing(self, fact_name: str):
        if fact_name not in self.missing:
            self.missing.append(fact_name)

    def add_conflict(self, fact_name: str):
        if fact_name not in self.conflicts:
            self.conflicts.append(fact_name)


@dataclass
class Context:
    facts: dict
    asset: dict
    figures: dict
    aggregates: dict
    people: dict


def _merge(into: Trace, src: Trace, decided: bool) -> None:
    into.matched.extend(src.matched)
    into.failed.extend(src.failed)
    if not decided:
        for m in src.missing:
            into.add_missing(m)
        for c in src.conflicts:
            into.add_conflict(c)


def _fact(ctx: Context, name: str) -> dict:
    return ctx.asset.get(name) or {"state": "unknown"}


def _value_check(ctx, cond, trace, check):
    name = cond["fact"]
    f = _fact(ctx, name)
    st = f["state"]
    if st == "unknown":
        trace.add_missing(name)
        return None
    if st == "conflicting":
        trace.add_conflict(name)
        return None
    if st == "absent":
        return check(None, absent=True)
    return check(f.get("value"), absent=False)


def _detail_check(ctx, cond, trace, check):
    name = "details." + cond["detail"]
    f = (ctx.asset.get("details") or {}).get(cond["detail"]) or {"state": "unknown"}
    st = f["state"]
    if st == "unknown":
        trace.add_missing(name)
        return None
    if st == "conflicting":
        trace.add_conflict(name)
        return None
    if st == "absent":
        return check(None, absent=True)
    return check(f.get("value"), absent=False)


def evaluate(cond: dict, ctx: Context, trace: Trace) -> bool | None:
    op = cond["op"]
    if op in ("all", "any"):
        subs = []
        for c in cond["of"]:
            t = Trace()
            subs.append((evaluate(c, ctx, t), t))
        decisive = False if op == "all" else True
        hits = [(r, t) for r, t in subs if r is decisive]
        if hits:
            for _, t in hits:
                _merge(trace, t, decided=True)
            return decisive
        undecided = [(r, t) for r, t in subs if r is None]
        for r, t in subs:
            _merge(trace, t, decided=r is not None)
        return None if undecided else (not decisive)
    if op == "not":
        t = Trace()
        r = evaluate(cond["of"], ctx, t)
        # A negated condition's matched and failed lists swap.
        trace.matched.extend(t.failed)
        trace.failed.extend(t.matched)
        for m in t.missing:
            trace.add_missing(m)
        for c in t.conflicts:
            trace.add_conflict(c)
        return None if r is None else not r

    result = _evaluate_leaf(cond, ctx, trace)
    desc = describe(cond)
    if result is True:
        trace.matched.append(desc)
    elif result is False:
        trace.failed.append(desc)
    return result


def _evaluate_leaf(cond, ctx: Context, trace: Trace) -> bool | None:
    op = cond["op"]
    if op == "present":
        return _value_check(ctx, cond, trace, lambda v, absent: not absent)
    if op == "absent":
        return _value_check(ctx, cond, trace, lambda v, absent: absent)
    if op == "eq":
        return _value_check(ctx, cond, trace, lambda v, absent: (not absent) and v == cond["value"])
    if op == "in":
        return _value_check(ctx, cond, trace, lambda v, absent: (not absent) and v in cond["values"])
    if op == "count_gte":

        def count(v, absent):
            if absent:
                return False
            if isinstance(v, dict) and "nominees" in v:
                return len(v["nominees"]) >= cond["value"]
            if isinstance(v, list):
                return len(v) >= cond["value"]
            return False

        return _value_check(ctx, cond, trace, count)
    if op == "detail_present":
        return _detail_check(ctx, cond, trace, lambda v, absent: not absent)
    if op == "detail_absent":
        return _detail_check(ctx, cond, trace, lambda v, absent: absent)
    if op == "detail_eq":
        return _detail_check(ctx, cond, trace, lambda v, absent: (not absent) and v == cond["value"])
    if op == "detail_in":
        return _detail_check(ctx, cond, trace, lambda v, absent: (not absent) and v in cond["values"])
    if op in ("amount_lte", "amount_gt"):
        f = _fact(ctx, "amount")
        if f["state"] == "conflicting":
            trace.add_conflict("amount")
            return None
        if f["state"] != "present":
            trace.add_missing("amount")
            return None
        limit = ctx.figures[cond["figure"]]["paise"]
        r = money.lte(f["value"], limit)
        if r is None:
            trace.add_missing("amount")
            return None
        return r if op == "amount_lte" else not r
    if op in ("aggregate_lte", "aggregate_gt"):
        total, missing, conflict = aggregate_amount(ctx, cond["aggregate"])
        if conflict:
            trace.add_conflict("amount")
            return None
        limit = ctx.figures[cond["figure"]]["paise"]
        r = money.lte(total, limit)
        if r is None:
            trace.add_missing("amount")
            return None
        return r if op == "aggregate_lte" else not r
    if op == "claimant_is":
        f = _fact(ctx, "primary_claimant")
        if f["state"] == "conflicting":
            trace.add_conflict("primary_claimant")
            return None
        if f["state"] != "present":
            trace.add_missing("primary_claimant")
            return None
        v = f["value"]
        role = cond["role"]
        if role == "nominee":
            nom = _fact(ctx, "nomination")
            if nom["state"] == "present":
                return any(n["person_id"] == v["person_id"] for n in nom["value"]["nominees"])
            if nom["state"] == "absent":
                return False
            trace.add_missing("nomination")
            return None
        if role == "surviving_holder":
            sh = _fact(ctx, "surviving_holders")
            if sh["state"] == "present":
                return v["person_id"] in sh["value"]
            if sh["state"] == "absent":
                return False
            trace.add_missing("surviving_holders")
            return None
        if "role" not in v:
            trace.add_missing("primary_claimant")
            return None
        return v["role"] == role
    if op == "nominee_is_minor":
        nom = _fact(ctx, "nomination")
        if nom["state"] != "present":
            if nom["state"] == "absent":
                return False
            trace.add_missing("nomination")
            return None
        flags = [ctx.people.get(n["person_id"], {}).get("is_minor") for n in nom["value"]["nominees"]]
        if any(x is True for x in flags):
            return True
        if all(x is False for x in flags):
            return False
        trace.add_missing("minor_involved")
        return None
    if op == "claimant_is_minor":
        f = _fact(ctx, "primary_claimant")
        if f["state"] != "present":
            trace.add_missing("primary_claimant")
            return None
        flag = ctx.people.get(f["value"]["person_id"], {}).get("is_minor")
        if flag is None:
            trace.add_missing("minor_involved")
            return None
        return flag
    raise PredicateError(f"operator {op!r} is not allowed")  # pragma: no cover


def aggregate_amount(ctx: Context, agg_id: str):
    """Total amount over the deceased's assets that the aggregate's definition groups together.

    Only reviewed aggregate definitions in the release decide the grouping.
    Returns (amount, missing, conflict).
    """
    agg = ctx.aggregates[agg_id]
    inst = ctx.asset["institution"]["id"]
    members = []
    for a in ctx.facts["assets"]:
        if a.get("lead_status") == "ruled_out" or not counts_as_money(a):
            continue
        if agg.get("group_by") == "institution" and a["institution"]["id"] != inst:
            continue
        if a["category"] not in agg.get("categories", []):
            continue
        if agg.get("products") and a["product"] not in agg["products"]:
            continue
        members.append(a)
    amounts = []
    missing = False
    for a in members:
        f = a.get("amount") or {"state": "unknown"}
        if f["state"] == "conflicting":
            return money.unknown(), True, True
        if f["state"] == "present":
            amounts.append(f["value"])
        else:
            amounts.append(money.unknown())
            missing = True
    return money.add(amounts), missing, False


def describe(cond: dict) -> dict:
    """A structured, language-neutral description used by the UI to explain a condition."""
    if cond.get("label"):
        return {"label": cond["label"], "op": cond["op"]}
    d = {"op": cond["op"]}
    for k in ("fact", "detail", "value", "values", "figure", "aggregate", "role"):
        if k in cond:
            d[k] = cond[k]
    return d


def referenced_facts(cond: dict) -> set[str]:
    op = cond["op"]
    if op in LOGIC_OPS:
        items = [cond["of"]] if op == "not" else cond["of"]
        out: set[str] = set()
        for c in items:
            out |= referenced_facts(c)
        return out
    if op in FACT_OPS:
        return {cond["fact"]}
    if op in AMOUNT_OPS:
        return {"amount"}
    if op in DETAIL_OPS:
        return {"details." + cond["detail"]}
    if op == "claimant_is":
        return {"primary_claimant", "nomination", "surviving_holders"}
    if op == "nominee_is_minor":
        return {"nomination", "minor_involved"}
    if op == "claimant_is_minor":
        return {"primary_claimant", "minor_involved"}
    return set()
