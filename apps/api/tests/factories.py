"""Small builders for synthetic facts used across tests."""

import copy

PEOPLE = [
    {"id": "p_father", "relation_to_user": "father", "is_deceased": True},
    {"id": "p_user", "relation_to_user": "self", "is_app_user": True, "is_minor": False},
    {"id": "p_mother", "relation_to_user": "mother", "is_minor": False},
    {"id": "p_brother", "relation_to_user": "brother", "is_minor": False},
    {"id": "p_child", "relation_to_user": "son", "is_minor": True},
]

U = {"state": "unknown"}
A = {"state": "absent"}


def P(value=True):
    return {"state": "present", "value": value}


def nominees(*ids):
    return P({"nominees": [{"person_id": i} for i in ids]})


def amount(paise=None, lo=None, hi=None):
    if paise is not None:
        return P({"kind": "exact", "paise": paise})
    return P({"kind": "range", "min_paise": lo, "max_paise": hi})


def asset(aid="a1", inst="kaveri", category="bank_savings", product="savings", **facts):
    a = {"id": aid, "category": category, "product": product, "institution": {"id": inst, "name": ""}}
    a.update(facts)
    return a


def case(*assets, people=None):
    return {"people": copy.deepcopy(people or PEOPLE), "assets": list(assets)}
