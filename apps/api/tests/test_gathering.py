from conftest import AS_OF
from factories import A, P, amount, asset, case, nominees

from viraasat.engine import build_gathering, evaluate, prioritize


def plan_two_claims(sample):
    return evaluate(
        case(
            asset("a1", "kaveri", holding=P("sole"), nomination=nominees("p_mother")),
            asset("a2", "neelgiri", "deposit", "fixed_deposit", holding=P("sole"), nomination=nominees("p_mother")),
        ),
        sample,
        AS_OF,
    )


def test_one_document_counts_for_several_claims(sample):
    g = build_gathering(plan_two_claims(sample))
    death = next(i for i in g["items"] if i["document_id"] == "death-certificate")
    assert death["claim_count"] == 2 and death["key"] == "death-certificate|p_father"
    assert g["items"][0]["claim_count"] == 2, "shared items are listed first"


def test_any_one_of_counts_once_and_optional_never_counts(sample):
    plan = plan_two_claims(sample)
    g0 = build_gathering(plan)
    kaveri = next(c for c in g0["claims"] if c["asset_id"] == "a1")
    # death certificate (1) + any one ID (1) ; address proof and passbook are optional
    assert kaveri["required"] == 2
    g1 = build_gathering(plan, {"claimant-photo-id|p_mother": {"state": "have_paper"}, "claimant-kyc-letter|p_mother": {"state": "attached"}})
    assert next(c for c in g1["claims"] if c["asset_id"] == "a1")["prepared"] == 1
    g2 = build_gathering(plan, {"claimant-address-proof|p_mother": {"state": "have_paper"}, "passbook-or-statement|asset:a1": {"state": "have_paper"}})
    assert next(c for c in g2["claims"] if c["asset_id"] == "a1")["prepared"] == 0, "optional items do not inflate progress"


def test_alternative_sets_count_once(sample):
    plan = evaluate(case(asset("a1", "saptarishi", holding=P("sole"), nomination=A, will=A, amount=amount(9_00_000_00))), sample, AS_OF)
    r = plan["results"][0]
    court = next(g for g in r["checklist"] if g["type"] == "alternative_sets")
    assert len(court["sets"]) == 3
    g = build_gathering(plan, {"probate|legal_representative:a1": {"state": "have_paper"}})
    before = build_gathering(plan)["claims"][0]
    # The court group counts as one requirement whichever set is used.
    assert before["required"] == 3  # death certificate, court document, any-one ID
    keys = [it["key"] for s in court["sets"] for it in s]
    statuses = {keys[1]: {"state": "have_paper"}}
    assert build_gathering(plan, statuses)["claims"][0]["prepared"] == 1
    assert g["claims"][0]["required"] == 3


def test_needs_checking_and_expired_do_not_count(sample):
    plan = plan_two_claims(sample)
    g = build_gathering(plan, {"death-certificate|p_father": {"state": "needs_checking"}})
    assert g["totals"]["prepared"] == 0
    g = build_gathering(plan, {"death-certificate|p_father": {"state": "expired"}})
    assert g["totals"]["prepared"] == 0


def test_print_for_one_institution_only(sample):
    plan = plan_two_claims(sample)
    g = build_gathering(plan, institution_id="neelgiri")
    assert {c["asset_id"] for c in g["claims"]} == {"a2"}
    assert all(u["institution_id"] == "neelgiri" for i in g["items"] for u in i["uses"])


def test_today_ordering_explains_itself(sample):
    plan = plan_two_claims(sample)
    g = build_gathering(plan)
    actions = prioritize(
        plan,
        g,
        deadlines=[
            {"asset_id": "a2", "date": "2027-01-10", "label": {"en": "Reply to bank letter"}, "verified": True},
            {"asset_id": "a1", "date": "2027-01-02", "label": {"en": "Family reminder"}, "verified": False},
        ],
    )
    assert actions[0]["kind"] == "deadline" and actions[0]["asset_id"] == "a2"
    assert all(a.get("label", {}).get("en") != "Family reminder" for a in actions), "family reminders are never deadlines"
    assert actions[1]["kind"] == "document" and "2 claims" in actions[1]["why"]["en"]
