"""Request and response models. Every request and response is validated."""

from __future__ import annotations

import datetime as dt
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

Loc = dict[str, str]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Open(BaseModel):
    model_config = ConfigDict(extra="allow")


# ----------------------------------------------------------------- facts


class FactValue(Open):
    state: Literal["unknown", "absent", "present", "conflicting"]
    value: Any | None = None
    candidates: list[Any] | None = None
    estimate: bool | None = None


class Person(Open):
    id: str = Field(max_length=40)
    relation_to_user: str = Field("unknown", max_length=24)
    label: str = Field("", max_length=60)
    is_app_user: bool = False
    is_deceased: bool = False
    is_minor: bool | None = None


class Institution(Open):
    id: str = Field(max_length=40)
    name: str = Field("", max_length=120)


class Asset(Open):
    id: str = Field(max_length=40)
    category: str
    product: str
    institution: Institution
    label: str = Field("", max_length=80)
    lead_status: Literal["known", "confirmed", "unresolved", "ruled_out"] = "known"


class Facts(Open):
    people: list[Person] = Field(max_length=40)
    assets: list[Asset] = Field(default_factory=list, max_length=60)
    revision: int | None = None


# ----------------------------------------------------------------- intake


class ExtractRequest(Strict):
    text: str = Field(max_length=4000)
    use_ai: bool = False


class Span(Open):
    start: int
    end: int
    text: str


class Proposal(Open):
    id: str
    asset_id: str
    fact: str
    proposed: dict
    evidence: list[Span]
    kind: str
    interpretation: dict


class ProposalDoc(Open):
    schema_: str = Field(alias="schema")
    language: str | None = None
    people: list[dict]
    assets: list[dict]
    proposals: list[Proposal]
    unassigned: list[dict] = []
    rejected: list[dict] = []


class ExtractResponse(Open):
    extraction: ProposalDoc
    ai: dict


class Decision(Strict):
    action: Literal["accept", "reject", "edit"]
    value: dict | None = None


class ConfirmRequest(Strict):
    text: str = Field(max_length=4000)
    extraction: dict
    decisions: dict[str, Decision]
    asset_edits: list[dict] = []
    people_edits: list[dict] = []
    new_assets: list[dict] = []
    deceased_id: str | None = None
    revision: int = 1


# ----------------------------------------------------------------- plans


class Result(Open):
    asset_id: str
    status: Literal["supported_procedure", "needs_information", "conflicting_evidence", "professional_review", "coverage_unavailable"]
    reason_code: str | None
    next_action: dict
    reason: dict
    matched_conditions: list
    missing_conditions: list
    questions_for_family: list
    questions_for_institution: list
    checklist: list
    forms: list
    figures: list
    sources: list
    evaluated_on: str


class PlanPolicy(Open):
    release_id: str
    version: str
    mode: Literal["sample", "real"]
    status: str
    usable: bool
    sample: bool


class Plan(Open):
    schema_: str = Field(alias="schema")
    engine_version: str
    evaluated_on: str
    hypothetical: bool
    policy: PlanPolicy
    facts_revision: int
    facts_fingerprint: str
    fingerprint: str
    results: list[Result]
    leads: list[dict]
    excluded: list[dict]
    headline: list[dict]


class EvaluateRequest(Strict):
    facts: dict
    release_id: str = "sample-banks-2026.1"
    as_of: dt.date | None = None
    source: Literal["description", "guided", "edit"] = "guided"


class DiffRequest(Strict):
    before: dict
    after: dict


class CompareRequest(Strict):
    facts: dict
    changes: list[dict] = Field(max_length=20)
    release_id: str = "sample-banks-2026.1"
    as_of: dt.date | None = None


class Evaluated(Strict):
    """Endpoints that need a plan re-evaluate it from facts, so every screen uses the one engine path."""

    facts: dict
    release_id: str = "sample-banks-2026.1"
    as_of: dt.date | None = None


class GatheringRequest(Evaluated):
    statuses: dict[str, dict] = {}
    institution_id: str | None = None
    asset_ids: list[str] | None = None
    deadlines: list[dict] = []


class VisitSheetRequest(Evaluated):
    statuses: dict[str, dict] = {}
    institution_id: str
    asset_ids: list[str] | None = None
    lang: Literal["en", "hi"] = "en"
    redacted: bool = True
    include_appendix: bool = True
    receipt_space: bool = True
    format: Literal["pdf", "html"] = "pdf"


class ConsentChange(Strict):
    kind: Literal["external_ai", "speech", "document_processing", "sharing"]
    granted: bool


class LetterAnalyzeRequest(Evaluated):
    text: str = Field(max_length=12000)
    issuer: str = Field(max_length=120)
    asset_id: str | None = None
    received_on: dt.date | None = None
    confirmed: bool = False


class LetterDraftRequest(Strict):
    kind: Literal["acknowledgement", "clarification", "status_follow_up", "missing_paperwork_response", "grievance"]
    lang: Literal["en", "hi"] = "en"
    issuer: str = Field(max_length=120)
    reference: str = Field("", max_length=40)
    chronology: list[dict] = Field(default_factory=list, max_length=30)
    selected_requests: list[dict] = Field(default_factory=list, max_length=20)
    attachments: list[str] = Field(default_factory=list, max_length=20)
    requested_resolution: str = Field("", max_length=400)
    sender_name: str = Field("", max_length=80)


class AskRequest(Evaluated):
    question: str = Field(max_length=600)
    asset_id: str | None = None
    lang: Literal["en", "hi", "hi-Latn"] = "en"
    use_ai: bool = False


class Problem(Open):
    error: dict
