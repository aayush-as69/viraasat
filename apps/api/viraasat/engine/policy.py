"""Policy releases: loading and validation.

A release is a versioned JSON file. Validation is strict: an unknown
operator, a dangling reference or an assertion without a citation stops the
release from loading. Sample releases must use fictional institutions only.
"""

from __future__ import annotations

import datetime as dt
import json
from pathlib import Path

from . import predicates
from .facts import CATEGORIES, PRODUCTS
from .modules import MODULES

RELEASE_STATUSES = ("draft", "review", "approved", "suspended", "superseded", "rolled_back")
OUTCOME_STATUSES = (
    "supported_procedure",
    "needs_information",
    "conflicting_evidence",
    "professional_review",
    "coverage_unavailable",
)
GROUP_TYPES = ("all_of", "any_one_of", "alternative_sets", "conditional", "optional")
DOC_FORMS = ("original", "copy", "self_attested_copy", "original_and_copy", "not_specified")
DOC_CONCERNS = ("deceased", "claimant", "nominee", "surviving_holder", "account", "other_heirs", "guardian", "other")
FIGURE_KINDS = ("regulatory_minimum", "institution_threshold", "fee", "time_limit_days")
LOCALES = ("en", "hi")

# Real institution names that must never appear in a sample release. A sample
# release is for demonstrating procedures with invented banks only.
REAL_NAME_MARKERS = (
    "state bank",
    "sbi",
    "hdfc",
    "icici",
    "axis",
    "kotak",
    "punjab national",
    "bank of baroda",
    "canara",
    "union bank",
    "life insurance corporation",
    "lic ",
    "epfo",
    "india post",
    "reserve bank",
    "rbi",
    "udgam",
    "nsdl",
    "cdsl",
    "cams",
    "kfintech",
    "amfi",
    "sebi",
    "irdai",
    "employees' provident",
    "provident fund organisation",
    "national family benefit",
    "nsap",
)


class PolicyError(ValueError):
    pass


def item_doc(item) -> str | None:
    """A document group item is a document id or {"doc": id, "form": ..., "note": ...}."""
    if isinstance(item, str):
        return item
    if isinstance(item, dict):
        return item.get("doc")
    return None


def _loc(obj, path):
    if not isinstance(obj, dict) or "en" not in obj or not isinstance(obj["en"], str) or not obj["en"].strip():
        raise PolicyError(f"{path} must be a localised object with English text")
    for k, v in obj.items():
        if not isinstance(v, str):
            raise PolicyError(f"{path}.{k} must be text")


def _date(v, path, allow_none=True):
    if v is None and allow_none:
        return None
    try:
        return dt.date.fromisoformat(v)
    except (TypeError, ValueError) as exc:
        raise PolicyError(f"{path} must be a YYYY-MM-DD date") from exc


def validate_release(rel: dict) -> dict:
    if not isinstance(rel, dict) or rel.get("schema") != "viraasat.policy-release/1":
        raise PolicyError("not a viraasat.policy-release/1 document")
    for key in ("release_id", "version", "mode", "status", "jurisdiction"):
        if not isinstance(rel.get(key), str) or not rel[key]:
            raise PolicyError(f"release needs {key}")
    if rel["mode"] not in ("sample", "real"):
        raise PolicyError("mode must be sample or real")
    if rel["status"] not in RELEASE_STATUSES:
        raise PolicyError("unknown release status")
    _loc(rel.get("title"), "title")

    institutions = {i["id"]: i for i in rel.get("institutions", [])}
    if not institutions:
        raise PolicyError("release lists no institutions")
    for iid, inst in institutions.items():
        _loc(inst.get("name"), f"institutions.{iid}.name")
        if rel["mode"] == "sample":
            if inst.get("fictional") is not True:
                raise PolicyError(f"sample release institution {iid} must be marked fictional")
            lowered = " " + " ".join(inst["name"].values()).lower() + " "
            for marker in REAL_NAME_MARKERS:
                if f" {marker.strip()} " in lowered or f" {marker.strip()}," in lowered:
                    raise PolicyError(f"sample institution {iid} uses a real institution name ({marker.strip()})")
        elif inst.get("fictional"):
            raise PolicyError(f"real release cannot contain fictional institution {iid}")
        if inst.get("research_status") not in (None, "source_inaccessible", "draft_awaiting_review", "reviewed", "research_pending"):
            raise PolicyError(f"institution {iid} has an unknown research_status")
        cats = inst.get("categories")
        if cats is not None and (not isinstance(cats, list) or any(c not in CATEGORIES for c in cats)):
            raise PolicyError(f"institution {iid} lists unknown categories")
        if inst.get("role") not in (None, "holder", "registrar", "administrator"):
            raise PolicyError(f"institution {iid} has an unknown role")

    citations = {}
    for c in rel.get("citations", []):
        cid = c.get("id")
        if not cid or cid in citations:
            raise PolicyError(f"citation id missing or duplicated: {cid}")
        for key in ("publisher", "title"):
            if not isinstance(c.get(key), str) or not c[key]:
                raise PolicyError(f"citation {cid} needs {key}")
        if c.get("check_status") not in ("pending", "checked", "inaccessible", "sample"):
            raise PolicyError(f"citation {cid} has an unknown check_status")
        if c.get("review_state") not in ("unreviewed", "approved", "sample"):
            raise PolicyError(f"citation {cid} has an unknown review_state")
        if rel["mode"] == "real":
            if c.get("sample") or c["check_status"] == "sample" or c["review_state"] == "sample":
                raise PolicyError(f"real release citation {cid} is marked as sample")
            if not isinstance(c.get("url"), str) or not c["url"].startswith("https://"):
                raise PolicyError(f"real citation {cid} needs an https official link")
            if c["check_status"] == "checked" and not c.get("last_checked"):
                raise PolicyError(f"citation {cid} is marked checked without a check date")
            if c["check_status"] != "checked" and c.get("last_checked"):
                raise PolicyError(f"citation {cid} has a check date but was not successfully checked")
            if c["review_state"] == "approved" and c["check_status"] != "checked":
                raise PolicyError(f"citation {cid} cannot be approved before it is checked")
        else:
            if not c.get("sample"):
                raise PolicyError(f"sample release citation {cid} must be marked sample")
        _date(c.get("last_checked"), f"citations.{cid}.last_checked")
        _date(c.get("effective_date"), f"citations.{cid}.effective_date")
        if c.get("explanation") is not None:
            _loc(c["explanation"], f"citations.{cid}.explanation")
        if c.get("passage") is not None and c.get("passage_permission") != "quoted":
            raise PolicyError(f"citation {cid} carries a passage without quotation permission")
        citations[cid] = c

    def need_cites(obj, path):
        cites = obj.get("citations")
        if not isinstance(cites, list) or not cites:
            raise PolicyError(f"{path} has no citation")
        for cid in cites:
            if cid not in citations:
                raise PolicyError(f"{path} cites unknown citation {cid}")

    figures = rel.get("figures", {})
    for fid, fig in figures.items():
        if not isinstance(fig.get("paise"), int) or isinstance(fig.get("paise"), bool) or fig["paise"] < 0:
            if fig.get("kind") != "time_limit_days":
                raise PolicyError(f"figure {fid} needs integer paise")
        if fig.get("kind") not in FIGURE_KINDS:
            raise PolicyError(f"figure {fid} has an unknown kind")
        _loc(fig.get("label"), f"figures.{fid}.label")
        need_cites(fig, f"figures.{fid}")
        if fig.get("institution") and fig["institution"] not in institutions:
            raise PolicyError(f"figure {fid} names an unknown institution")

    aggregates = rel.get("aggregates", {})
    for aid, agg in aggregates.items():
        if agg.get("group_by") != "institution":
            raise PolicyError(f"aggregate {aid} must group by institution")
        cats = agg.get("categories")
        if not cats or any(c not in CATEGORIES for c in cats):
            raise PolicyError(f"aggregate {aid} has unknown categories")
        if any(not MODULES[c].counts_as_money for c in cats):
            raise PolicyError(f"aggregate {aid} would count search notes or tracking entries as money")
        if any(p in MODULES[c].tracking_products for c in cats for p in agg.get("products") or []):
            raise PolicyError(f"aggregate {aid} would count a lead as money")
        if agg.get("date_basis") not in ("date_of_death", "date_of_claim"):
            raise PolicyError(f"aggregate {aid} must state its date basis")
        need_cites(agg, f"aggregates.{aid}")

    documents = rel.get("documents", {})
    for did, d in documents.items():
        _loc(d.get("name"), f"documents.{did}.name")
        if d.get("form") not in DOC_FORMS:
            raise PolicyError(f"document {did} has an unknown form")
        if d.get("concerns") not in DOC_CONCERNS:
            raise PolicyError(f"document {did} has an unknown concerns value")

    forms = rel.get("forms", {})
    for fid, f in forms.items():
        _loc(f.get("name"), f"forms.{fid}.name")
        need_cites(f, f"forms.{fid}")
        if rel["mode"] == "real" and f.get("url") and not f["url"].startswith("https://"):
            raise PolicyError(f"form {fid} link must be https")

    for iid, inst in institutions.items():
        for cid in inst.get("citations", []):
            if cid not in citations:
                raise PolicyError(f"institution {iid} cites unknown citation {cid}")

    fig_ids, agg_ids = set(figures), set(aggregates)
    rule_ids = set()
    for r in rel.get("rules", []):
        rid = r.get("id")
        path = f"rules.{rid}"
        if not rid or rid in rule_ids:
            raise PolicyError(f"rule id missing or duplicated: {rid}")
        rule_ids.add(rid)
        if r.get("institution") not in institutions:
            raise PolicyError(f"{path} names an unknown institution")
        cat = r.get("category")
        if cat not in CATEGORIES:
            raise PolicyError(f"{path} has an unknown category")
        prods = r.get("products")
        if not prods or any(p not in PRODUCTS[cat] for p in prods):
            raise PolicyError(f"{path} lists products outside {cat}")
        mod = MODULES[cat]
        if not mod.automated:
            raise PolicyError(f"{path}: {cat} is tracking only and cannot have an automated procedure")
        blocked = [p for p in prods if p in mod.tracking_products or p in mod.product_required]
        if blocked:
            raise PolicyError(f"{path}: {', '.join(blocked)} must be identified or confirmed before any procedure applies")
        _date(r.get("applies_from"), f"{path}.applies_from", allow_none=False)
        _date(r.get("applies_to"), f"{path}.applies_to")
        if not isinstance(r.get("priority"), int):
            raise PolicyError(f"{path} needs an integer priority")
        try:
            predicates.validate_condition(r.get("conditions"), fig_ids, agg_ids, category=cat)
        except predicates.PredicateError as exc:
            raise PolicyError(f"{path}: {exc}") from exc
        out = r.get("outcome") or {}
        if out.get("status") not in OUTCOME_STATUSES:
            raise PolicyError(f"{path} has an unknown outcome status")
        _loc(out.get("next_action"), f"{path}.outcome.next_action")
        _loc(out.get("reason"), f"{path}.outcome.reason")
        for i, q in enumerate(out.get("questions", [])):
            _loc(q, f"{path}.outcome.questions[{i}]")
        for i, a in enumerate(out.get("alternatives", [])):
            _loc(a, f"{path}.outcome.alternatives[{i}]")
        for g in r.get("document_groups", []):
            if g.get("type") not in GROUP_TYPES:
                raise PolicyError(f"{path} has an unknown document group type")
            items = g.get("items") or []
            sets = g.get("sets") or []
            if g["type"] == "alternative_sets":
                if len(sets) < 2:
                    raise PolicyError(f"{path} alternative_sets needs two or more sets")
                items = [i for s in sets for i in s]
            elif not items:
                raise PolicyError(f"{path} document group has no items")
            for item in items:
                did = item_doc(item)
                if did not in documents:
                    raise PolicyError(f"{path} uses unknown document {did}")
                if isinstance(item, dict):
                    if set(item) - {"doc", "form", "note"}:
                        raise PolicyError(f"{path} document item has unexpected keys")
                    if item.get("form") is not None and item["form"] not in DOC_FORMS:
                        raise PolicyError(f"{path} document item has an unknown form")
            if g.get("citations"):
                need_cites(g, f"{path}.document_group")
            if g["type"] == "conditional":
                try:
                    predicates.validate_condition(g.get("when"), fig_ids, agg_ids, category=cat)
                except predicates.PredicateError as exc:
                    raise PolicyError(f"{path} conditional group: {exc}") from exc
        for fid in r.get("forms", []):
            if fid not in forms:
                raise PolicyError(f"{path} uses unknown form {fid}")
        for fid in r.get("figures", []):
            if fid not in figures:
                raise PolicyError(f"{path} uses unknown figure {fid}")
        need_cites(r, path)
        if r.get("review_state") not in ("draft", "approved", "sample", "suspended"):
            raise PolicyError(f"{path} has an unknown review_state")
        if rel["mode"] == "sample" and r["review_state"] not in ("sample", "suspended"):
            raise PolicyError(f"{path} in a sample release must be marked sample")
        if rel["mode"] == "real" and r["review_state"] == "sample":
            raise PolicyError(f"{path} in a real release cannot be marked sample")
    if rel["status"] == "approved" and rel["mode"] == "real":
        approvals = rel.get("approvals") or []
        authors = set(rel.get("authors") or [])
        if not approvals:
            raise PolicyError("an approved real release needs a recorded human approval")
        for ap in approvals:
            if not ap.get("reviewer_id") or ap["reviewer_id"] in authors:
                raise PolicyError("a release must be approved by someone other than its author")
            if ap.get("reviewer_id", "").startswith(("claude", "agent", "ai-")):
                raise PolicyError("an automated agent cannot approve a real release")
    return rel


def load_release(path: str | Path) -> dict:
    with open(path, encoding="utf-8") as fh:
        rel = json.load(fh)
    return validate_release(rel)


def releases_dir() -> Path:
    here = Path(__file__).resolve()
    for parent in here.parents:
        cand = parent / "policies" / "releases"
        if cand.is_dir():
            return cand
    raise PolicyError("policies/releases directory not found")


def load_all(directory: str | Path | None = None) -> dict[str, dict]:
    d = Path(directory) if directory else releases_dir()
    out = {}
    for p in sorted(d.glob("*.json")):
        rel = load_release(p)
        out[rel["release_id"]] = rel
    return out


def usability(rel: dict, as_of: dt.date) -> tuple[bool, str | None]:
    """Can this release produce fresh recommendations on ``as_of``?"""
    if rel["status"] == "suspended":
        return False, "policy_suspended"
    if rel["status"] in ("superseded", "rolled_back"):
        return False, "policy_superseded"
    if rel["status"] != "approved":
        return False, "policy_not_approved"
    ver = rel.get("verification") or {}
    last = _date(ver.get("last_full_review"), "verification.last_full_review")
    max_age = ver.get("max_age_days")
    if last and isinstance(max_age, int) and (as_of - last).days > max_age:
        return False, "policy_stale"
    if rel["mode"] == "real" and not rel.get("approvals"):
        return False, "policy_not_approved"
    return True, None
