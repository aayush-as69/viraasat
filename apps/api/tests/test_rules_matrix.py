"""Bank × product × claimant matrix on the fictional sample release."""

import pytest
from conftest import AS_OF
from factories import A, P, U, amount, asset, case, nominees

from viraasat.engine import evaluate

BANKS = ["kaveri", "neelgiri", "saptarishi"]
PRODUCTS = [("bank_savings", "savings"), ("bank_savings", "account_unspecified"), ("deposit", "fixed_deposit"), ("deposit", "recurring_deposit")]
THRESHOLD = {"kaveri": 15_00_000_00, "neelgiri": 10_00_000_00, "saptarishi": 5_00_000_00}

SOLE = P("sole")
JOINT = P("joint")


def run(sample, *assets):
    return evaluate(case(*assets), sample, AS_OF)


SCENARIOS = {
    "nominated": (dict(holding=SOLE, nomination=nominees("p_mother")), "supported_procedure", "nominee"),
    "multiple_nominees": (dict(holding=SOLE, nomination=nominees("p_mother", "p_brother")), "supported_procedure", "multiple-nominees"),
    "minor_nominee": (dict(holding=SOLE, nomination=nominees("p_child")), "supported_procedure", "minor-nominee"),
    "joint_survivor": (
        dict(holding=JOINT, joint_holders=P(["p_mother"]), surviving_holders=P(["p_mother"]), operating_mandate=P("either_or_survivor")),
        "supported_procedure",
        "joint-survivor",
    ),
    "joint_jointly": (dict(holding=JOINT, joint_holders=P(["p_mother"]), operating_mandate=P("jointly")), "supported_procedure", "joint-jointly"),
    "joint_mandate_unknown": (dict(holding=JOINT, joint_holders=P(["p_mother"])), "needs_information", None),
    "will_no_nominee": (dict(holding=SOLE, nomination=A, will=P()), "professional_review", "will"),
    "no_nominee_unknown_amount": (dict(holding=SOLE, nomination=A, will=A), "needs_information", None),
    "uncertain_nomination": (dict(holding=SOLE, nomination=U), "needs_information", None),
    "holding_unknown": (dict(nomination=nominees("p_mother")), "needs_information", None),
    "disputed": (dict(holding=SOLE, nomination=nominees("p_mother"), dispute=P()), "professional_review", None),
    "restrained": (dict(holding=SOLE, nomination=nominees("p_mother"), court_restriction=P()), "professional_review", None),
    "conflicting_nomination": (
        dict(
            holding=SOLE,
            nomination={"state": "conflicting", "candidates": [{"nominees": [{"person_id": "p_mother"}]}, {"nominees": [{"person_id": "p_brother"}]}]},
        ),
        "conflicting_evidence",
        None,
    ),
}


@pytest.mark.parametrize("bank", BANKS)
@pytest.mark.parametrize("cat,product", PRODUCTS)
@pytest.mark.parametrize("name", sorted(SCENARIOS))
def test_matrix(sample, bank, cat, product, name):
    facts_kw, status, rule_suffix = SCENARIOS[name]
    plan = run(sample, asset("a1", bank, cat, product, **facts_kw))
    r = plan["results"][0]
    assert r["status"] == status, (name, r["reason_code"], r["missing_conditions"])
    if rule_suffix:
        assert r["rule_id"].endswith(rule_suffix)
    if status == "supported_procedure":
        assert r["sources"], "every supported procedure carries sources"
        ids = {c["id"] for c in sample["citations"]}
        for s in r["sources"]:
            assert s["id"] in ids and s["sample"]
        for g in r["checklist"]:
            assert g["citations"]
        for f in r["forms"]:
            assert f["citations"]
    if status in ("needs_information", "conflicting_evidence"):
        assert r["checklist"] == [] and r["forms"] == []
        assert r["questions_for_family"] or r["questions_for_institution"]
    if name in ("disputed", "restrained"):
        assert r["handoff"] == "institution_and_professional" and r["checklist"] == []


@pytest.mark.parametrize("bank", BANKS)
def test_threshold_boundary_both_sides(sample, bank):
    limit = THRESHOLD[bank]
    base = dict(holding=SOLE, nomination=A, will=A)
    at = run(sample, asset("a1", bank, amount=amount(limit), **base))["results"][0]
    above = run(sample, asset("a1", bank, amount=amount(limit + 1), **base))["results"][0]
    below = run(sample, asset("a1", bank, amount=amount(limit - 1), **base))["results"][0]
    straddle = run(sample, asset("a1", bank, amount=amount(lo=limit - 100, hi=limit + 100), **base))["results"][0]
    assert at["rule_id"].endswith("no-nominee-simplified")
    assert below["rule_id"].endswith("no-nominee-simplified")
    assert above["rule_id"].endswith("no-nominee-court-document")
    assert straddle["status"] == "needs_information" and straddle["missing_conditions"] == ["amount"]
    kinds = {f["kind"] for f in at["figures"]}
    assert kinds == {"institution_threshold", "regulatory_minimum"}


def test_aggregate_across_multiple_deposits_at_one_bank(sample):
    """Two deposits each under the threshold but together above it."""
    half = THRESHOLD["kaveri"] // 2 + 1
    base = dict(holding=SOLE, nomination=A, will=A)
    plan = run(
        sample,
        asset("a1", "kaveri", amount=amount(half), **base),
        asset("a2", "kaveri", "deposit", "fixed_deposit", amount=amount(half), **base),
        asset("a3", "neelgiri", amount=amount(1_00_000_00), **base),
    )
    r1, r2, r3 = plan["results"]
    assert r1["rule_id"].endswith("court-document") and r2["rule_id"].endswith("court-document")
    assert r3["rule_id"].endswith("simplified"), "another bank's deposits are not counted"


def test_aggregate_with_unknown_member_stays_open(sample):
    base = dict(holding=SOLE, nomination=A, will=A)
    plan = run(sample, asset("a1", "kaveri", amount=amount(1_00_000_00), **base), asset("a2", "kaveri", "deposit", "fixed_deposit", **base))
    assert plan["results"][0]["status"] == "needs_information"
    assert plan["results"][0]["missing_conditions"] == ["amount"]


def test_ruled_out_lead_is_excluded_from_aggregate(sample):
    half = THRESHOLD["kaveri"] // 2 + 1
    base = dict(holding=SOLE, nomination=A, will=A)
    plan = run(
        sample,
        asset("a1", "kaveri", amount=amount(half), **base),
        asset("a2", "kaveri", "deposit", "fixed_deposit", amount=amount(half), lead_status="ruled_out", **base),
    )
    assert plan["results"][0]["rule_id"].endswith("simplified")
    assert plan["excluded"] == [{"asset_id": "a2", "reason": "ruled_out_by_family"}]


def test_blocked_account_leaves_others_usable(sample):
    plan = run(
        sample,
        asset("a1", "kaveri", holding=SOLE, nomination=nominees("p_mother"), dispute=P()),
        asset("a2", "neelgiri", holding=SOLE, nomination=nominees("p_mother")),
    )
    assert plan["results"][0]["status"] == "professional_review"
    assert plan["results"][1]["status"] == "supported_procedure"


def test_joint_deposit_early_closure_documents(sample):
    kw = dict(holding=JOINT, joint_holders=P(["p_mother"]), surviving_holders=P(["p_mother"]), operating_mandate=P("former_or_survivor"))
    plain = run(sample, asset("a1", "saptarishi", "deposit", "fixed_deposit", **kw))["results"][0]
    early = run(sample, asset("a1", "saptarishi", "deposit", "fixed_deposit", early_closure_requested=P(), **kw))["results"][0]
    unknown = run(sample, asset("a1", "saptarishi", "deposit", "fixed_deposit", **kw))["results"][0]
    g = {x["group_id"]: x for x in plain["checklist"]}
    assert g["early-closure"]["state"] == "may_be_needed"
    assert {x["group_id"]: x for x in early["checklist"]}["early-closure"]["state"] == "required"
    assert unknown["questions_for_institution"], "early closure question is offered for joint deposits"


def test_claimant_status_is_not_inferred_from_kinship(sample):
    """A son of the deceased is not treated as a nominee or heir by relation alone."""
    plan = run(sample, asset("a1", "kaveri", holding=SOLE, nomination=U))
    r = plan["results"][0]
    assert r["status"] == "needs_information" and r["claimant"] is None


def test_unsupported_institution_is_tracking_only(sample):
    plan = run(sample, asset("a1", "unknownbank", holding=SOLE, nomination=nominees("p_mother")))
    r = plan["results"][0]
    assert r["status"] == "coverage_unavailable" and r["coverage"] == "tracking_only"
    assert r["checklist"] == [] and r["forms"] == []


def test_product_without_rules_never_borrows_another_checklist(sample):
    plan = run(sample, asset("a1", "kaveri", "bank_savings", "current", holding=SOLE, nomination=nominees("p_mother")))
    assert plan["results"][0]["status"] == "supported_procedure"  # current accounts are covered by the savings rules list
    plan2 = run(sample, asset("a2", "kaveri", "post_office", "nsc", holding=SOLE))
    assert plan2["results"][0]["status"] == "coverage_unavailable" and plan2["results"][0]["checklist"] == []


def test_dates_outside_applicability(sample):
    plan = evaluate(case(asset("a1", "kaveri", holding=SOLE, nomination=nominees("p_mother"))), sample, "2025-06-01")
    assert plan["results"][0]["status"] == "coverage_unavailable"
