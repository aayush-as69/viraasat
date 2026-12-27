"""Phase 3 acceptance: one asset in every category, on the fictional sample release.

Shows which assets get a sample procedure, which need information and which are
tracking only; checks that a search note linked to a bank claim is never counted
twice, and that a printed list leaves out ruled-out assets and never borrows
another institution's rules.
"""

import pytest
from conftest import AS_OF
from factories import A, P, amount, asset, case, nominees

from viraasat.engine import build_gathering, evaluate
from viraasat.engine.facts import FactsError, normalize
from viraasat.engine.modules import MODULES
from viraasat.printing.visit_sheet import render_html


def D(**kw):
    return {k: P(v) for k, v in kw.items()}


def mixed_case():
    return case(
        asset("bank", "kaveri", "bank_savings", "savings", holding=P("sole"), nomination=nominees("p_mother"), amount=amount(2_00_000_00)),
        asset(
            "fd",
            "neelgiri",
            "deposit",
            "fixed_deposit",
            holding=P("joint"),
            joint_holders=P(["p_mother"]),
            surviving_holders=P(["p_mother"]),
            operating_mandate=P("either_or_survivor"),
            amount=amount(3_00_000_00),
        ),
        asset(
            "life",
            "suraksha",
            "life_insurance",
            "term",
            nomination=nominees("p_mother"),
            details=D(policy_in_force="in_force", policy_age_band="3_years_or_more", assigned=False),
        ),
        asset("pf", "shramik", "epf_pension", "provident_fund", nomination={"state": "unknown"}),
        asset("pension", "shramik", "epf_pension", "family_pension", details=D(pension_claimant_category="spouse")),
        asset("mf", "ganga-mf", "mutual_fund", "folio", holding=P("sole"), nomination=nominees("p_mother"), details=D(holding_format="statement_account")),
        asset("demat", "narmada", "demat", "demat_account", holding=P("sole"), nomination=A, amount=amount(1_50_000_00)),
        asset(
            "benefit", "sample-welfare", "government_benefit", "state_family_benefit", details=D(breadwinner_death=True, household_card="priority_household")
        ),
        asset("post", "dak-sample", "post_office", "nsc", holding=P("sole"), nomination=nominees("p_mother")),
        asset("post2", "dak-sample", "post_office", "scheme_unspecified", holding=P("sole")),
        asset("udgam", "rbi-udgam", "unclaimed_deposit", "udgam_search_lead", details=D(search_done=True, search_result="match_found"), linked_asset_id="bank"),
        asset("gold", "family", "other", "other"),
        dict(asset("old", "saptarishi", "bank_savings", "savings", holding=P("sole"), nomination=nominees("p_brother")), lead_status="ruled_out"),
    )


@pytest.fixture(scope="module")
def plan(sample):
    return evaluate(mixed_case(), sample, AS_OF)


def by_id(plan):
    return {r["asset_id"]: r for r in plan["results"]}


def test_every_category_is_present(plan):
    cats = {r["category"] for r in plan["results"]}
    assert cats == set(MODULES)


EXPECTED = {
    "bank": ("supported_procedure", "sample"),
    "fd": ("supported_procedure", "sample"),
    "life": ("supported_procedure", "sample"),
    "pf": ("needs_information", "sample"),
    "pension": ("supported_procedure", "sample"),
    "mf": ("supported_procedure", "sample"),
    "demat": ("supported_procedure", "sample"),
    "benefit": ("supported_procedure", "sample"),
    "post": ("supported_procedure", "sample"),
    "post2": ("needs_information", None),
    "udgam": ("coverage_unavailable", "tracking_only"),
    "gold": ("coverage_unavailable", "tracking_only"),
}


@pytest.mark.parametrize("aid", sorted(EXPECTED))
def test_status_and_coverage(plan, aid):
    r = by_id(plan)[aid]
    status, coverage = EXPECTED[aid]
    assert r["status"] == status, (aid, r["status"], r["reason_code"])
    if coverage:
        assert r["coverage"] == coverage


def test_ruled_out_asset_is_excluded(plan):
    assert "old" not in by_id(plan)
    assert {"asset_id": "old", "reason": "ruled_out_by_family"} in plan["excluded"]


def test_each_procedure_uses_only_its_own_institution(plan, sample):
    rules = {r["id"]: r for r in sample["rules"]}
    cites = {c["id"]: c for c in sample["citations"]}
    for r in plan["results"]:
        if r["rule_id"]:
            rule = rules[r["rule_id"]]
            assert rule["institution"] == r["institution_id"]
            assert rule["category"] == r["category"]
            assert r["product"] in rule["products"]
        for f in r["forms"]:
            assert f["form_id"].startswith(r["institution_id"] + ":"), (r["asset_id"], f["form_id"])
        for s in r["sources"]:
            c = cites[s["id"]]
            assert c["publisher"].split(" (")[0] in (
                next(i["name"]["en"] for i in sample["institutions"] if i["id"] == r["institution_id"]).split(" (")[0],
                "Sample Regulator",
            ), (r["asset_id"], s["id"])


def test_unidentified_product_gets_no_checklist(plan):
    r = by_id(plan)["post2"]
    assert r["reason_code"] == "product_unspecified" and r["checklist"] == [] and r["forms"] == []


def test_tracking_only_assets_get_a_useful_next_step(plan):
    for aid in ("udgam", "gold"):
        r = by_id(plan)[aid]
        assert r["checklist"] == [] and r["forms"] == []
        assert r["next_action"] and r["next_action"]["en"]


def test_search_note_links_to_bank_and_is_not_counted(plan, sample):
    r = by_id(plan)
    assert {"asset_id": "udgam", "relation": "search_note", "category": "unclaimed_deposit"} in r["bank"]["linked_records"]
    assert r["udgam"]["linked_records"] == [{"asset_id": "bank", "relation": "points_to", "category": "bank_savings"}]
    # The headline counts each holding once; the note is never money.
    gathering = build_gathering(plan)
    assert all(u["asset_id"] != "udgam" for item in gathering["items"] for u in item["uses"])


def test_search_note_cannot_carry_an_amount():
    c = case(asset("udgam", "rbi-udgam", "unclaimed_deposit", "udgam_search_lead", amount=amount(1_00_000_00)))
    with pytest.raises(FactsError):
        normalize(c)


def test_converting_a_note_into_a_holding_never_duplicates(sample):
    # The family adds the bank claim the search pointed to and links the note to it.
    before = mixed_case()
    before["assets"] = [a for a in before["assets"] if a["id"] in ("udgam",)]
    before["assets"][0].pop("linked_asset_id")
    p1 = evaluate(before, sample, AS_OF)
    after = mixed_case()
    after["assets"] = [a for a in after["assets"] if a["id"] in ("bank", "udgam")]
    p2 = evaluate(after, sample, AS_OF)
    assert len(p1["results"]) == 1 and len(p2["results"]) == 2
    money = [r for r in p2["results"] if MODULES[r["category"]].counts_as_money]
    assert [r["asset_id"] for r in money] == ["bank"]


def test_a_note_cannot_link_to_another_note():
    c = case(
        asset("n1", "rbi-udgam", "unclaimed_deposit", "udgam_search_lead"),
        asset("n2", "rbi-udgam", "unclaimed_deposit", "udgam_search_lead", linked_asset_id="n1"),
    )
    with pytest.raises(FactsError):
        normalize(c)


def test_consolidated_print_leaves_out_excluded_and_other_institutions(plan):
    gathering = build_gathering(plan, institution_id="kaveri")
    html = render_html(plan, gathering, "kaveri", printed_on="2026-12-26")
    assert "Kaveri" in html
    for other in ("Neelgiri", "Saptarishi", "Suraksha", "Shramik", "Ganga", "Narmada", "Dak"):
        assert other not in html, other
    assert "SAMPLE" in html


def test_gathering_shares_the_death_certificate_across_claims(plan):
    g = build_gathering(plan)
    death = [i for i in g["items"] if i["document_id"] == "death-certificate"]
    assert death and death[0]["claim_count"] >= 8


@pytest.mark.parametrize(
    "aid,cat,product,facts,status,rule",
    [
        (
            "l1",
            "life_insurance",
            "endowment",
            dict(nomination=nominees("p_mother"), details=D(policy_in_force="in_force", policy_age_band="under_3_years", assigned=False)),
            "supported_procedure",
            "suraksha-nominee-early",
        ),
        (
            "l2",
            "life_insurance",
            "term",
            dict(nomination=A, details=D(policy_in_force="in_force", assigned=False)),
            "supported_procedure",
            "suraksha-no-nominee",
        ),
        ("l3", "life_insurance", "term", dict(nomination=nominees("p_mother"), details=D(assigned=True)), "professional_review", "suraksha-assigned"),
        (
            "l4",
            "life_insurance",
            "term",
            dict(nomination=nominees("p_mother"), details=D(assigned=False, policy_in_force="lapsed")),
            "needs_information",
            "suraksha-lapsed",
        ),
        ("e1", "epf_pension", "provident_fund", dict(nomination=A), "supported_procedure", "shramik-pf-family"),
        ("e2", "epf_pension", "family_pension", dict(details=D(pension_claimant_category="child")), "supported_procedure", "shramik-pension-child"),
        ("e3", "epf_pension", "linked_insurance", dict(nomination=nominees("p_mother")), "supported_procedure", "shramik-edli"),
        (
            "m1",
            "mutual_fund",
            "folio",
            dict(holding=P("sole"), nomination=A, amount=amount(9_00_000_00), details=D(holding_format="statement_account")),
            "supported_procedure",
            "ganga-mf-heirs-court",
        ),
        (
            "m2",
            "mutual_fund",
            "folio",
            dict(holding=P("sole"), nomination=nominees("p_mother"), details=D(holding_format="demat")),
            "needs_information",
            "ganga-mf-in-demat",
        ),
        (
            "d1",
            "demat",
            "demat_account",
            dict(holding=P("joint"), joint_holders=P(["p_mother"]), surviving_holders=P(["p_mother"])),
            "supported_procedure",
            "narmada-survivor",
        ),
        ("g1", "government_benefit", "state_family_benefit", dict(details=D(breadwinner_death=False)), "needs_information", "welfare-not-breadwinner"),
        (
            "g2",
            "government_benefit",
            "state_family_benefit",
            dict(details=D(breadwinner_death=True, household_card="no_card")),
            "needs_information",
            "welfare-other-card",
        ),
        ("p1", "post_office", "ppf", dict(holding=P("sole"), nomination=A, amount=amount(7_00_000_00)), "supported_procedure", "dak-heirs-court"),
    ],
)
def test_category_scenarios(sample, aid, cat, product, facts, status, rule):
    inst = {
        "life_insurance": "suraksha",
        "epf_pension": "shramik",
        "mutual_fund": "ganga-mf",
        "demat": "narmada",
        "government_benefit": "sample-welfare",
        "post_office": "dak-sample",
    }[cat]
    r = evaluate(case(asset(aid, inst, cat, product, **facts)), sample, AS_OF)["results"][0]
    assert (r["status"], r["rule_id"]) == (status, rule), r["reason_code"]


def test_unlisted_institution_stays_tracking_only_in_every_category(sample):
    for cat, product in (
        ("life_insurance", "term"),
        ("epf_pension", "provident_fund"),
        ("mutual_fund", "folio"),
        ("demat", "demat_account"),
        ("government_benefit", "nfbs"),
        ("post_office", "nsc"),
    ):
        r = evaluate(case(asset("x", "someone-else", cat, product, holding=P("sole"), nomination=nominees("p_mother"))), sample, AS_OF)["results"][0]
        assert r["status"] == "coverage_unavailable" and r["checklist"] == [] and r["forms"] == [], cat


@pytest.mark.parametrize(
    "text,expected",
    [
        ("Post office mein NSC hai, nominee mummy.", ("post_office", "nsc", "indiapost", "known")),
        ("पापा का डाकघर में बचत खाता था।", ("post_office", "posb", "indiapost", "known")),
        ("Ganga mutual fund ka folio bhi hai.", ("mutual_fund", "folio", "ganga-mf", "known")),
        ("Ek demat account bhi tha.", ("demat", "demat_account", "unknown", "known")),
        ("NFBS ke baare mein poochna hai.", ("government_benefit", "nfbs", "unknown", "unresolved")),
        ("Papa ka LIC policy tha.", ("life_insurance", "policy_unspecified", "lic", "known")),
    ],
)
def test_extractor_recognises_each_category(text, expected):
    from viraasat.intake.extractor import extract

    a = extract(text)["assets"][0]
    assert (a["category"], a["product"], a["institution"]["id"], a["lead_status"]) == expected


def test_ppf_alone_is_not_assumed_to_be_post_office():
    from viraasat.intake.extractor import extract

    assert all(a["category"] != "post_office" for a in extract("Unka PPF bhi tha.")["assets"])


@pytest.mark.parametrize(
    "inst,cat,product,coverage",
    [
        ("lic", "life_insurance", "term", "research_pending"),
        ("epfo", "epf_pension", "provident_fund", "research_pending"),
        ("cdsl-dp", "demat", "demat_account", "research_pending"),
        ("amc-statement", "mutual_fund", "folio", "research_pending"),
        ("indiapost", "post_office", "nsc", "research_pending"),
        ("nfbs", "government_benefit", "nfbs", "research_pending"),
    ],
)
def test_real_research_drafts_never_show_a_procedure(draft, inst, cat, product, coverage):
    r = evaluate(case(asset("x", inst, cat, product, holding=P("sole"), nomination=nominees("p_mother"))), draft, AS_OF)["results"][0]
    assert r["status"] != "supported_procedure"
    assert r["checklist"] == [] and r["forms"] == []
    assert r["coverage"] == coverage, r["coverage"]


def test_research_draft_records_inaccessible_sources_without_check_dates(draft):
    for c in draft["citations"]:
        if c["check_status"] == "inaccessible":
            assert c["last_checked"] is None
        assert c["review_state"] == "unreviewed"
    assert not draft.get("approvals")
