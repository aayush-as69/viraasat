import copy
import datetime as dt

import pytest
from conftest import AS_OF
from factories import P, asset, case, nominees

from viraasat.engine import evaluate, usability, validate_release
from viraasat.engine.policy import PolicyError


def mutate(rel, fn):
    r = copy.deepcopy(rel)
    fn(r)
    return r


def test_releases_validate(sample, draft):
    assert validate_release(copy.deepcopy(sample))
    assert validate_release(copy.deepcopy(draft))


@pytest.mark.parametrize(
    "bad",
    [
        {"op": "python", "code": "__import__('os').system('true')"},
        {"op": "eval", "expr": "amount < 1"},
        {"op": "eq", "fact": "__class__", "value": "x"},
        {"op": "eq", "fact": "holding", "value": {"$gt": 1}},
        {"op": "amount_lte", "figure": "not-defined"},
        {"op": "all", "of": []},
        {"op": "present", "fact": "nomination", "extra": 1},
    ],
)
def test_unknown_or_unsafe_conditions_rejected(sample, bad):
    rel = mutate(sample, lambda r: r["rules"][0].__setitem__("conditions", bad))
    with pytest.raises(PolicyError):
        validate_release(rel)


def test_assertion_without_citation_rejected(sample):
    with pytest.raises(PolicyError):
        validate_release(mutate(sample, lambda r: r["rules"][0].__setitem__("citations", [])))
    with pytest.raises(PolicyError):
        validate_release(mutate(sample, lambda r: next(iter(r["figures"].values())).__setitem__("citations", ["c-made-up"])))


def test_sample_release_cannot_name_a_real_bank(sample):
    rel = mutate(sample, lambda r: r["institutions"][0]["name"].__setitem__("en", "State Bank of India (fictional)"))
    with pytest.raises(PolicyError):
        validate_release(rel)


def test_sample_rule_cannot_pose_as_real(sample):
    with pytest.raises(PolicyError):
        validate_release(mutate(sample, lambda r: r["rules"][0].__setitem__("review_state", "approved")))
    with pytest.raises(PolicyError):
        validate_release(mutate(sample, lambda r: r.__setitem__("mode", "real")))


def test_real_release_rules(draft):
    # Approval needs a human who is not the author, never an agent.
    with pytest.raises(PolicyError):
        validate_release(mutate(draft, lambda r: r.__setitem__("status", "approved")))
    with pytest.raises(PolicyError):
        validate_release(mutate(draft, lambda r: (r.__setitem__("status", "approved"), r.__setitem__("approvals", [{"reviewer_id": "viraasat-build-agent"}]))))
    with pytest.raises(PolicyError):
        validate_release(mutate(draft, lambda r: (r.__setitem__("status", "approved"), r.__setitem__("approvals", [{"reviewer_id": "claude-reviewer"}]))))
    # A check date requires a successful check; an approval requires a check.
    with pytest.raises(PolicyError):
        validate_release(mutate(draft, lambda r: r["citations"][3].__setitem__("last_checked", "2026-12-26")))
    with pytest.raises(PolicyError):
        validate_release(mutate(draft, lambda r: r["citations"][3].__setitem__("review_state", "approved")))
    with pytest.raises(PolicyError):
        validate_release(mutate(draft, lambda r: r["citations"][0].__setitem__("url", "http://example.com")))
    with pytest.raises(PolicyError):
        validate_release(mutate(draft, lambda r: r["citations"][0].__setitem__("passage", "quoted text")))


def test_suspended_and_stale_releases_block_fresh_recommendations(sample):
    facts = case(asset("a1", "kaveri", holding=P("sole"), nomination=nominees("p_mother")))
    suspended = mutate(sample, lambda r: r.__setitem__("status", "suspended"))
    r = evaluate(facts, suspended, AS_OF)["results"][0]
    assert r["status"] == "coverage_unavailable" and r["reason_code"] == "policy_suspended"
    stale = mutate(sample, lambda r: r.__setitem__("verification", {"last_full_review": "2020-01-01", "max_age_days": 30}))
    assert usability(stale, dt.date(2026, 12, 26)) == (False, "policy_stale")
    assert evaluate(facts, stale, AS_OF)["results"][0]["reason_code"] == "policy_stale"


def test_suspended_rule_is_skipped_not_replaced(sample):
    def suspend(r):
        for rule in r["rules"]:
            if rule["id"] == "kaveri-bank_savings-savings-nominee":
                rule["review_state"] = "suspended"

    rel = mutate(sample, suspend)
    facts = case(asset("a1", "kaveri", holding=P("sole"), nomination=nominees("p_mother")))
    r = evaluate(facts, rel, AS_OF)["results"][0]
    assert r["status"] == "coverage_unavailable" and r["reason_code"] == "no_matching_rule"
