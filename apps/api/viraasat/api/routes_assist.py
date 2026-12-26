"""Letters, reply drafts and the in-claim assistant. None of these send, submit or change facts."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session as DbSession

from ..assistant.assistant import answer
from ..config import Settings, get_settings
from ..db.session import get_db
from ..letters import drafts, reader
from ..providers.base import ProviderError
from . import schemas as S
from .routes_public import providers, run_plan
from .security import Principal, consents_for, principal

router = APIRouter(prefix="/v1")


@router.post("/letters/analyze", tags=["letters"])
def letters_analyze(body: S.LetterAnalyzeRequest, settings: Settings = Depends(get_settings)):
    plan, _ = run_plan(body, settings)
    out = reader.analyze(body.text, body.issuer, plan, body.asset_id)
    out["confirmed_issuer"] = body.confirmed
    out["plan_fingerprint"] = plan["fingerprint"]
    out["sample"] = plan["policy"]["sample"]
    return out


class RedactReq(S.Strict):
    text: str


@router.post("/letters/redaction-preview", tags=["letters"])
def letters_redaction_preview(body: RedactReq):
    return reader.redaction_preview(body.text[:12000])


@router.post("/letters/draft", tags=["letters"])
def letters_draft(body: S.LetterDraftRequest):
    return drafts.build(
        body.kind,
        body.lang,
        body.issuer,
        body.reference,
        body.chronology,
        body.selected_requests,
        body.attachments,
        body.requested_resolution,
        body.sender_name,
    )


@router.post("/assistant/ask", tags=["assistant"])
def assistant_ask(body: S.AskRequest, settings: Settings = Depends(get_settings), p: Principal = Depends(principal), db: DbSession = Depends(get_db)):
    plan, rel = run_plan(body, settings)
    selector = None
    ai = {"used": False, "state": "not_requested"}
    if body.use_ai:
        adapter = providers(settings)["gemini"]
        consents = consents_for(p, db)

        def selector(question, passages):
            nonlocal ai
            try:
                ids = adapter.select_passages(question, passages, consents=consents, subject=p.subject)
                ai = {"used": True, "state": "ok"}
                return ids
            except ProviderError as exc:
                ai = {"used": False, "state": exc.code}
                return []

    out = answer(body.question, plan, rel, body.asset_id, body.lang, selector)
    out["ai"] = ai
    out["tools_available"] = ["lookup_evidence", "explain_rule", "list_missing_facts", "summarise_progress", "check_source_dates", "open_what_if"]
    out["tools_not_available"] = ["change_facts", "publish_policy", "send_message", "submit_claim"]
    return out
