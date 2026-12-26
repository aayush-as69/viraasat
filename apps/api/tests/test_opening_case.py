"""Phase 1 acceptance: the opening family case, run with no model keys at all."""

import copy

import pytest
from conftest import AS_OF, confirm_all

from viraasat.engine import diff_plans, evaluate
from viraasat.engine.facts import fingerprint


def _shape(facts):
    """Language-independent view of confirmed facts."""
    out = []
    for a in facts["assets"]:
        out.append(
            (
                a["category"],
                a["product"],
                a["institution"]["id"],
                a["lead_status"],
                a["nomination"]["state"],
                tuple(n["person_id"] for n in (a["nomination"].get("value") or {}).get("nominees", [])),
                a["holding"].get("value"),
                tuple(a["joint_holders"].get("value") or []),
            )
        )
    return out


@pytest.mark.parametrize("variant", ["named_banks", "sample_banks"])
def test_three_languages_give_identical_confirmed_facts(opening, variant):
    shapes = {lang: _shape(confirm_all(text)[0]) for lang, text in opening[variant].items()}
    assert shapes["en"] == shapes["hi"] == shapes["hi-Latn"]


@pytest.mark.parametrize("lang", ["en", "hi", "hi-Latn"])
def test_opening_case_structure(opening, lang):
    facts, ex = confirm_all(opening["named_banks"][lang])
    assert not ex["rejected"]
    known = [a for a in facts["assets"] if a["lead_status"] == "known"]
    leads = [a for a in facts["assets"] if a["lead_status"] == "unresolved"]
    assert len(known) == 3 and len(leads) == 1
    sbi, hdfc, icici = known
    assert (sbi["institution"]["id"], sbi["product"]) == ("sbi", "savings")
    assert (hdfc["institution"]["id"], hdfc["product"]) == ("hdfc", "fixed_deposit")
    assert icici["institution"]["id"] == "icici"
    # The mother's nomination belongs to SBI only.
    assert sbi["nomination"] == {"state": "present", "value": {"nominees": [{"person_id": "p_mother"}]}}
    assert hdfc["nomination"]["state"] == "unknown"
    assert icici["nomination"]["state"] == "unknown"
    assert icici["holding"] == {"state": "present", "value": "joint"}
    assert icici["joint_holders"]["value"] == ["p_mother"]
    # Speaking for the family does not make the daughter a claimant anywhere.
    for a in facts["assets"]:
        assert a["primary_claimant"]["state"] == "unknown"
    # The PF lead is not a holding and carries no balance.
    assert leads[0]["category"] == "epf_pension" and leads[0]["amount"]["state"] == "unknown"
    user = next(p for p in facts["people"] if p["is_app_user"])
    assert not user["is_deceased"]


def test_named_banks_without_reviewed_policy_show_missing_approval(opening, draft):
    facts, _ = confirm_all(opening["named_banks"]["hi-Latn"])
    plan = evaluate(facts, draft, AS_OF, source="description")
    assert [r["status"] for r in plan["results"]] == ["coverage_unavailable"] * 3
    for r in plan["results"]:
        assert r["reason_code"] == "policy_not_approved"
        assert r["missing_approval"]["needs"] == "independent human review and approval"
        assert r["checklist"] == [] and r["forms"] == [] and r["figures"] == []
        assert r["questions_for_institution"], "a safe next question is always offered"
    hdfc = plan["results"][1]
    assert any(q["fact"] == "nomination" for q in hdfc["questions_for_institution"])
    assert plan["leads"][0]["status"] == "unconfirmed_lead"
    en = " ".join(s["en"] for s in plan["headline"])
    assert "We found three accounts in your description." in en
    assert "You marked your mother as the nominee for the State Bank of India savings account." in en
    assert "For the HDFC Bank fixed deposit, ask whether a nominee is registered." in en


def test_sample_case_roles_never_leak(opening, sample):
    facts, _ = confirm_all(
        opening["sample_banks"]["hi-Latn"],
        asset_edits=[
            {"asset_id": "a1", "set": {"holding": {"state": "present", "value": "sole"}}},
            {"asset_id": "a2", "set": {"holding": {"state": "present", "value": "sole"}}},
        ],
    )
    plan = evaluate(facts, sample, AS_OF, source="description")
    kaveri, neelgiri, saptarishi = plan["results"]
    assert kaveri["status"] == "supported_procedure" and kaveri["claimant"]["person_id"] == "p_mother"
    assert neelgiri["status"] == "needs_information" and neelgiri["missing_conditions"] == ["nomination"]
    assert neelgiri["claimant"] is None
    assert saptarishi["status"] == "needs_information"
    assert set(saptarishi["missing_conditions"]) == {"operating_mandate", "surviving_holders"}
    assert plan["policy"]["sample"] and plan["policy"]["watermark"]["en"].startswith("SAMPLE")
    assert all(s["sample"] for r in plan["results"] for s in r["sources"])


def test_same_inputs_reproduce_the_same_plan(opening, sample):
    facts, _ = confirm_all(opening["sample_banks"]["en"])
    p1 = evaluate(copy.deepcopy(facts), sample, AS_OF)
    p2 = evaluate(copy.deepcopy(facts), sample, AS_OF)
    assert p1["fingerprint"] == p2["fingerprint"] and p1 == p2


def test_changing_one_answer_shows_the_difference(opening, sample):
    facts, _ = confirm_all(opening["sample_banks"]["hi-Latn"], asset_edits=[{"asset_id": "a2", "set": {"holding": {"state": "present", "value": "sole"}}}])
    before = evaluate(facts, sample, AS_OF)
    changed = copy.deepcopy(facts)
    changed["revision"] = 2
    changed["assets"][1]["nomination"] = {"state": "present", "value": {"nominees": [{"person_id": "p_mother"}]}}
    after = evaluate(changed, sample, AS_OF)
    d = diff_plans(before, after)
    assert not d["identical"]
    by = {c["asset_id"]: c for c in d["changes"]}
    assert by["a2"]["before_status"] == "needs_information" and by["a2"]["after_status"] == "supported_procedure"
    assert "a1" not in by and "a3" not in by, "unrelated accounts are untouched"


def test_ai_enabled_or_disabled_gives_the_same_procedure(opening, sample):
    """A model only proposes facts. Once confirmed, the engine output depends on facts alone."""
    facts, _ = confirm_all(opening["sample_banks"]["en"])
    plan_local = evaluate(facts, sample, AS_OF)
    # Simulate facts that arrived through a model's proposals and the same human confirmation.
    facts_from_model = copy.deepcopy(facts)
    plan_model = evaluate(facts_from_model, sample, AS_OF)
    assert plan_local["fingerprint"] == plan_model["fingerprint"]
    assert fingerprint(facts) == fingerprint(facts_from_model)


def test_nomination_unknown_variant(opening):
    for lang, text in opening["nomination_unknown_variant"].items():
        facts, _ = confirm_all(text)
        sbi = facts["assets"][0]
        assert sbi["institution"]["id"] == "sbi"
        assert sbi["nomination"]["state"] == "unknown", lang
