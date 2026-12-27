"""Shared shape of a category module.

A category module is data plus a few pure hooks. It says which products the
category has, which facts and category details the family can record, which
of them a policy may read, what to ask when no procedure is available, and
whether the category can ever have an automated procedure at all.

Modules never decide a procedure. Procedures live in policy releases.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

DETAIL_TYPES = ("enum", "bool", "date", "text", "text_list", "ref")
# Only these types can be read by a policy predicate. Free text never can.
READABLE_TYPES = ("enum", "bool")

TEXT_MAX = 300
LIST_MAX = 10
# Words that suggest someone is typing a secret into a free-text box.
SECRET_WORDS = re.compile(r"\b(password|passwd|passcode|otp|one[- ]time code|pin|cvv|mpin|upi pin|पासवर्ड|ओटीपी|पिन)\b", re.IGNORECASE)
REF_PATTERN = re.compile(r"^[a-z0-9][a-z0-9_-]{0,63}$")


def T(en: str, hi: str, hl: str | None = None) -> dict:
    return {"en": en, "hi": hi, "hi-Latn": hl or en}


def detail(
    kind: str, label: dict, *, user: dict, institution: dict | None = None, values: dict | None = None, readable: bool | None = None, help: dict | None = None
) -> dict:
    """Describe one category detail. ``values`` maps an allowed value to its label."""
    if kind not in DETAIL_TYPES:
        raise ValueError(kind)
    spec = {
        "type": kind,
        "label": label,
        "question": {"user": user, **({"institution": institution} if institution else {})},
        "readable": kind in READABLE_TYPES if readable is None else (readable and kind in READABLE_TYPES),
    }
    if kind == "enum":
        if not values:
            raise ValueError("enum detail needs values")
        spec["values"] = values
    if help:
        spec["help"] = help
    return spec


NOTE = detail(
    "text",
    T("Your own note", "आपका अपना नोट", "Aapka apna note"),
    user=T(
        "Anything you want to remember about this? Do not write passwords, PINs or OTPs.",
        "इसके बारे में कुछ याद रखना है? पासवर्ड, PIN या OTP न लिखें।",
        "Iske baare mein kuch yaad rakhna hai? Password, PIN ya OTP na likhein.",
    ),
)


@dataclass(frozen=True)
class CategoryModule:
    id: str
    name: dict
    description: dict
    products: dict  # product id -> localised name; the LAST product is the default
    facts: tuple  # shared asset facts that matter for this category, in asking order
    details: dict  # detail key -> spec (see ``detail``)
    safe_facts: tuple  # what to ask when no procedure is shown: fact names or "details.<key>"
    next_step: dict  # a useful next step when no procedure is available
    automated: bool = True  # False: tracking only, never an automated procedure
    product_required: tuple = ()  # products that must be narrowed down before any procedure applies
    product_question: dict | None = None
    tracking_products: tuple = ()  # products that never get a procedure (leads, search notes)
    tracking_note: dict | None = None
    link_targets: tuple = ()  # categories an asset of this category may link to
    counts_as_money: bool = True  # False: never added into a money total or headline count
    institution_kinds: tuple = ()  # lexicon kinds of institution that hold this category
    official_service: dict | None = None  # an official service to guide to (never automated)
    joint_only_facts: tuple = field(default=("operating_mandate", "surviving_holders", "early_closure_requested"))

    def all_details(self) -> dict:
        return {**self.details, "note": NOTE}

    def readable_details(self) -> dict:
        return {k: v for k, v in self.all_details().items() if v["readable"]}
