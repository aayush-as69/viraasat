"""Stateless endpoints. Nothing a guest sends here is written to the database or logs."""

from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Depends, File, Form, Request, Response, UploadFile
from fastapi.responses import HTMLResponse
from sqlalchemy.orm import Session as DbSession

from ..config import Settings, get_settings, today
from ..db import models as m
from ..db.session import get_db
from ..engine import build_gathering, compare, diff_plans, evaluate, prioritize
from ..intake.confirm import build_facts
from ..intake.extractor import extract
from ..intake.verify import verify
from ..printing import visit_sheet
from ..providers.base import ProviderError
from ..providers.documents import TesseractAdapter, check_upload, extract_pdf_text
from ..providers.gemini import GeminiAdapter
from ..providers.gnani import GnaniAdapter
from ..services.releases import store
from . import schemas as S
from .errors import ApiError
from .security import GUEST_CONSENTS, Principal, _guest_csrf, consents_for, ensure_guest, principal

router = APIRouter(prefix="/v1")

PROVIDERS = {}


def providers(settings: Settings):
    key = id(settings)
    if key not in PROVIDERS:
        PROVIDERS[key] = {"gemini": GeminiAdapter(settings), "gnani": GnaniAdapter(settings), "ocr_server": TesseractAdapter(settings)}
    return PROVIDERS[key]


def release_or_404(release_id: str, settings: Settings) -> dict:
    rel = store().active(release_id)
    if not rel:
        raise ApiError(404, "not_found", "No such policy release.")
    if rel["mode"] == "sample" and not settings.sample_mode_enabled:
        raise ApiError(403, "forbidden", "Sample mode is turned off on this server.")
    return rel


def run_plan(body, settings: Settings, source: str = "guided") -> tuple[dict, dict]:
    rel = release_or_404(body.release_id, settings)
    as_of = body.as_of or today(settings)
    return evaluate(body.facts, rel, as_of, source=source), rel


@router.get("/health", tags=["meta"])
def health():
    return {"status": "ok"}


@router.get("/health/ready", tags=["meta"])
def ready(db: DbSession = Depends(get_db)):
    from sqlalchemy import text

    db.execute(text("select 1"))
    return {"status": "ready", "releases": len(store().summary())}


@router.get("/session", tags=["meta"])
def guest_session(request: Request, response: Response, settings: Settings = Depends(get_settings), p: Principal = Depends(principal)):
    """Issues an opaque guest cookie used only for consents and quotas. No case data is stored."""
    gid = p.guest_id or ensure_guest(request, response, settings)
    response.headers["Cache-Control"] = "no-store"
    return {
        "guest": p.user is None,
        "csrf_token": p.session.csrf_token if p.session else _guest_csrf(settings, gid),
        "user": {
            "id": p.user.id,
            "display_name": p.user.display_name,
            "is_policy_editor": p.user.is_policy_editor,
            "is_policy_reviewer": p.user.is_policy_reviewer,
        }
        if p.user
        else None,
        "retention": {
            "guest": "Your answers stay in this browser tab's memory. Viraasat's server evaluates them and keeps nothing. Closing the tab or clearing the session removes them.",
        },
    }


@router.get("/capabilities", tags=["meta"])
def capabilities(settings: Settings = Depends(get_settings), p: Principal = Depends(principal), db: DbSession = Depends(get_db)):
    pv = providers(settings)
    return {
        "api_version": "1",
        "languages": [
            {"code": "en", "name": "English", "ui": True, "speech_input": pv["gnani"].status().configured, "translation_review": "pending"},
            {"code": "hi", "name": "हिन्दी", "ui": True, "speech_input": pv["gnani"].status().configured, "translation_review": "pending"},
            {"code": "hi-Latn", "name": "Hinglish", "ui": True, "speech_input": pv["gnani"].status().configured, "translation_review": "pending"},
            {
                "code": "mr",
                "name": "मराठी (pilot)",
                "ui": "partial",
                "speech_input": pv["gnani"].status().configured,
                "fallback": "hi",
                "translation_review": "pending",
            },
        ],
        "providers": {k: v.status().as_dict() for k, v in pv.items()},
        "consents": sorted(consents_for(p, db)),
        "sample_mode": settings.sample_mode_enabled,
        "releases": store().summary(),
        "today": today(settings).isoformat(),
        "limits": {"max_upload_bytes": settings.max_upload_bytes, "max_pdf_pages": settings.max_pdf_pages},
    }


@router.post("/consents", tags=["privacy"])
def change_consent(
    body: S.ConsentChange,
    request: Request,
    response: Response,
    settings: Settings = Depends(get_settings),
    p: Principal = Depends(principal),
    db: DbSession = Depends(get_db),
):
    if p.user:
        rows = db.query(m.Consent).filter(m.Consent.user_id == p.user.id, m.Consent.kind == body.kind, m.Consent.revoked_at.is_(None)).all()
        if body.granted and not rows:
            db.add(m.Consent(user_id=p.user.id, kind=body.kind))
        if not body.granted:
            for r in rows:
                r.revoked_at = m.now()
        db.add(m.ActivityLog(actor_user_id=p.user.id, action=f"consent_{'granted' if body.granted else 'revoked'}", target_type="consent", target_id=body.kind))
        db.commit()
    else:
        if not p.guest_id:
            raise ApiError(403, "csrf_failed", "Open the app again to start a session.")
        GUEST_CONSENTS.set(p.guest_id, body.kind, body.granted)
    return {"consents": sorted(consents_for(p, db))}


@router.post("/session/clear", tags=["privacy"])
def clear_guest(response: Response, p: Principal = Depends(principal)):
    if p.guest_id:
        GUEST_CONSENTS.clear(p.guest_id)
    response.delete_cookie("vr_guest", path="/")
    return {"cleared": True}


# ------------------------------------------------------------------ intake


@router.post("/intake/extract", response_model=S.ExtractResponse, tags=["intake"])
def intake_extract(body: S.ExtractRequest, settings: Settings = Depends(get_settings), p: Principal = Depends(principal), db: DbSession = Depends(get_db)):
    local = verify(body.text, extract(body.text))
    ai = {"used": False, "state": "not_requested"}
    if body.use_ai:
        adapter = providers(settings)["gemini"]
        try:
            proposed = adapter.propose_facts(body.text, consents=consents_for(p, db), subject=p.subject)
            checked = verify(body.text, proposed)
            ai = {"used": True, "state": "ok", "proposals": checked["proposals"], "assets": checked["assets"], "rejected": checked["rejected"]}
        except ProviderError as exc:
            ai = {"used": False, "state": exc.code, "message": str(exc)}
    return {"extraction": local, "ai": ai}


@router.post("/intake/confirm", tags=["intake"])
def intake_confirm(body: S.ConfirmRequest):
    # Re-verify spans against the text so a tampered extraction cannot slip through.
    checked = verify(body.text, body.extraction)
    if checked["rejected"]:
        raise ApiError(422, "validation_error", "Some proposed facts are not supported by the description.", rejected=checked["rejected"])
    decisions = {k: v.model_dump() for k, v in body.decisions.items()}
    return {
        "facts": build_facts(
            checked,
            decisions,
            asset_edits=body.asset_edits,
            people_edits=body.people_edits,
            new_assets=body.new_assets,
            deceased_id=body.deceased_id,
            revision=body.revision,
        )
    }


@router.post("/facts/validate", tags=["facts"])
def facts_validate(body: dict):
    from ..engine.facts import normalize

    return {"facts": normalize(body.get("facts") or body)}


# ------------------------------------------------------------------ plans


@router.post("/plans/evaluate", response_model=S.Plan, response_model_by_alias=True, tags=["plans"])
def plans_evaluate(body: S.EvaluateRequest, settings: Settings = Depends(get_settings)):
    plan, _ = run_plan(body, settings, body.source)
    return plan


@router.post("/plans/diff", tags=["plans"])
def plans_diff(body: S.DiffRequest):
    S.Plan.model_validate(body.before)
    S.Plan.model_validate(body.after)
    return diff_plans(body.before, body.after)


@router.post("/plans/compare", tags=["plans"])
def plans_compare(body: S.CompareRequest, settings: Settings = Depends(get_settings)):
    rel = release_or_404(body.release_id, settings)
    try:
        return compare(body.facts, body.changes, rel, body.as_of or today(settings))
    except ValueError as exc:
        raise ApiError(422, "validation_error", str(exc)) from exc


@router.post("/plans/gathering", tags=["plans"])
def plans_gathering(body: S.GatheringRequest, settings: Settings = Depends(get_settings)):
    plan, _ = run_plan(body, settings)
    g = build_gathering(plan, body.statuses, body.institution_id, body.asset_ids)
    return {"plan_fingerprint": plan["fingerprint"], "gathering": g, "today": prioritize(plan, g, body.deadlines)}


@router.post("/print/visit-sheet", tags=["print"])
def print_visit_sheet(body: S.VisitSheetRequest, settings: Settings = Depends(get_settings)):
    plan, _ = run_plan(body, settings)
    g = build_gathering(plan, body.statuses, body.institution_id, body.asset_ids)
    if not any(r["institution_id"] == body.institution_id for r in plan["results"]):
        raise ApiError(404, "not_found", "No claim for that institution in this plan.")
    html_text = visit_sheet.render_html(
        plan,
        g,
        body.institution_id,
        body.lang,
        body.redacted,
        body.include_appendix,
        body.receipt_space,
        printed_on=today(settings).isoformat(),
        asset_ids=body.asset_ids,
    )
    headers = {"Cache-Control": "no-store", "Content-Disposition": f"inline; filename=viraasat-{body.institution_id}-{body.lang}.pdf"}
    if body.format == "html":
        return HTMLResponse(html_text, headers={"Cache-Control": "no-store"})
    return Response(visit_sheet.render_pdf(html_text), media_type="application/pdf", headers=headers)


# ------------------------------------------------------------------ evidence and sources


@router.get("/policies/releases", tags=["policies"])
def list_releases():
    return {"releases": store().summary()}


@router.get("/policies/releases/{release_id}", tags=["policies"])
def get_release(release_id: str, version: str | None = None, settings: Settings = Depends(get_settings)):
    rel = store().version(release_id, version) if version else release_or_404(release_id, settings)
    if not rel:
        raise ApiError(404, "not_found", "No such release version.")
    return rel


@router.get("/evidence/{release_id}/{citation_id}", tags=["policies"])
def get_evidence(release_id: str, citation_id: str, version: str | None = None, settings: Settings = Depends(get_settings)):
    rel = store().version(release_id, version) if version else release_or_404(release_id, settings)
    if not rel:
        raise ApiError(404, "not_found", "No such release version.")
    for c in rel["citations"]:
        if c["id"] == citation_id:
            used_by = [r["id"] for r in rel["rules"] if citation_id in r["citations"]]
            return {
                "citation": c,
                "release": {"id": rel["release_id"], "version": rel["version"], "status": rel["status"], "mode": rel["mode"]},
                "used_by_rules": used_by,
            }
    raise ApiError(404, "not_found", "No such citation.")


@router.get("/categories", tags=["policies"])
def list_categories():
    """What each category records and asks. Wording and form layout only: procedures come from policy releases."""
    from ..engine.modules import MODULES

    out = []
    for cid, mod in MODULES.items():
        out.append(
            {
                "id": cid,
                "name": mod.name,
                "description": mod.description,
                "products": [{"id": k, "name": v} for k, v in mod.products.items()],
                "default_product": list(mod.products)[-1],
                "facts": list(mod.facts),
                "joint_only_facts": list(mod.joint_only_facts),
                "details": {
                    k: {kk: vv for kk, vv in spec.items() if kk in ("type", "label", "question", "values", "help")} for k, spec in mod.all_details().items()
                },
                "automated": mod.automated,
                "tracking_products": list(mod.tracking_products),
                "tracking_note": mod.tracking_note,
                "product_required": list(mod.product_required),
                "product_question": mod.product_question,
                "link_targets": list(mod.link_targets),
                "counts_as_money": mod.counts_as_money,
                "official_service": mod.official_service,
                "next_step": mod.next_step,
            }
        )
    return {"categories": out}


@router.get("/sources", tags=["policies"])
def list_sources(db: DbSession = Depends(get_db)):
    from ..services.sources import registry_with_checks

    return registry_with_checks(db)


# ------------------------------------------------------------------ providers


@router.post("/speech/transcribe", tags=["providers"])
async def speech_transcribe(
    language: str = Form(...),
    audio: UploadFile = File(...),
    settings: Settings = Depends(get_settings),
    p: Principal = Depends(principal),
    db: DbSession = Depends(get_db),
):
    data = await audio.read(5 * 1024 * 1024 + 1)
    return providers(settings)["gnani"].transcribe(data, audio.content_type or "", language, consents=consents_for(p, db), subject=p.subject)


@router.post("/documents/extract-text", tags=["providers"])
async def documents_extract_text(
    file: UploadFile = File(...), settings: Settings = Depends(get_settings), p: Principal = Depends(principal), db: DbSession = Depends(get_db)
):
    """Server-side text extraction: a separately consented alternative to on-device extraction."""
    data = await file.read(settings.max_upload_bytes + 1)
    consents = consents_for(p, db)
    if "document_processing" not in consents:
        raise ApiError(403, "consent_required", "Document processing on Viraasat's server needs your permission.")
    checked = check_upload(data, settings, file.content_type)
    if checked.mime == "application/pdf":
        out = extract_pdf_text(data, settings)
        return {
            "kind": "pdf_text",
            "pages": out["pages"],
            "text": out["text"],
            "page_texts": out["page_texts"],
            "sha256": checked.sha256,
            "note": "Text extraction cannot confirm that a document is genuine.",
        }
    out = providers(settings)["ocr_server"].ocr_image(data, consents=consents, subject=p.subject)
    return {"kind": "ocr", **out, "sha256": checked.sha256, "note": "OCR cannot confirm that a document is genuine."}


@router.get("/claims/transitions", tags=["claims"])
def claim_transitions():
    """The one table of claim stages and valid moves, used by guest tracking and saved workspaces alike."""
    from ..services.claims import AUTHORITY_REVIEW, INSTITUTION_STAGES, READINESS, TRANSITIONS

    return {
        "stages": list(TRANSITIONS),
        "transitions": {k: sorted(v) for k, v in TRANSITIONS.items()},
        "readiness": list(READINESS),
        "authority_review": list(AUTHORITY_REVIEW),
        "institution_stages": sorted(INSTITUTION_STAGES),
    }


@router.get("/time", tags=["meta"])
def server_date(settings: Settings = Depends(get_settings)):
    return {"today": today(settings).isoformat(), "utc": dt.datetime.now(dt.timezone.utc).isoformat()}
