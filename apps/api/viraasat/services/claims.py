"""Claim stages and valid transitions.

Readiness (the family's preparation), authority review (whether a
professional must look at it) and the institution's status are separate.
Only the stage below tracks the institution's status. Every change is an
append-only event recording who reported it, when it happened and whether
the institution itself confirmed it.
"""

from __future__ import annotations

TRANSITIONS = {
    "preparing": {"ready_for_review", "submitted"},
    "ready_for_review": {"preparing", "submitted"},
    "submitted": {"acknowledged", "more_information_requested", "under_review", "rejected", "partially_settled", "settled"},
    "acknowledged": {"more_information_requested", "under_review", "rejected", "partially_settled", "settled"},
    "more_information_requested": {"resubmitted", "escalated", "closed"},
    "resubmitted": {"acknowledged", "under_review", "more_information_requested", "rejected", "partially_settled", "settled"},
    "under_review": {"more_information_requested", "rejected", "partially_settled", "settled", "escalated"},
    "rejected": {"escalated", "reopened", "closed"},
    "escalated": {"under_review", "partially_settled", "settled", "rejected", "closed"},
    "partially_settled": {"settled", "escalated", "closed", "more_information_requested"},
    "settled": {"closed", "reopened"},
    "closed": {"reopened"},
    "reopened": {"preparing", "submitted", "under_review"},
}

READINESS = ("not_ready", "gathering", "ready")
AUTHORITY_REVIEW = ("not_needed", "recommended", "in_progress", "done")
INSTITUTION_STAGES = {"acknowledged", "more_information_requested", "under_review", "rejected", "partially_settled", "settled"}


def can_move(src: str, dst: str) -> bool:
    return dst in TRANSITIONS.get(src, set())


def allowed_next(src: str) -> list[str]:
    return sorted(TRANSITIONS.get(src, set()))
