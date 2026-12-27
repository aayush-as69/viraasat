"""The single authoritative evaluation path.

``evaluate(confirmed_facts, policy_release, as_of_date)`` is pure: no network,
no model, no clock. Identical inputs produce identical output, including the
fingerprint.
"""

from __future__ import annotations

import datetime as dt

from . import predicates, questions
from .facts import canonical_json, fingerprint, normalize
from .modules import MODULES, is_tracking_only
from .policy import item_doc, usability

ENGINE_VERSION = "1.0.0"

RELATION_LABELS = {
    "mother": {"en": "your mother", "hi": "आपकी माँ", "hi-Latn": "aapki mummy"},
    "father": {"en": "your father", "hi": "आपके पिता", "hi-Latn": "aapke papa"},
    "brother": {"en": "your brother", "hi": "आपका भाई", "hi-Latn": "aapka bhai"},
    "sister": {"en": "your sister", "hi": "आपकी बहन", "hi-Latn": "aapki behen"},
    "spouse": {"en": "your spouse", "hi": "आपके जीवनसाथी", "hi-Latn": "aapke spouse"},
    "son": {"en": "your son", "hi": "आपका बेटा", "hi-Latn": "aapka beta"},
    "daughter": {"en": "your daughter", "hi": "आपकी बेटी", "hi-Latn": "aapki beti"},
    "grandmother": {"en": "your grandmother", "hi": "आपकी दादी/नानी", "hi-Latn": "aapki dadi/nani"},
    "self": {"en": "you", "hi": "आप", "hi-Latn": "aap"},
}

# Facts and details worth asking about when no reviewed procedure is available, per category.
SAFE_FACTS = {cid: list(m.safe_facts) for cid, m in MODULES.items()}

STATUS_ORDER = {
    "professional_review": 0,
    "conflicting_evidence": 1,
    "needs_information": 2,
    "supported_procedure": 3,
    "coverage_unavailable": 4,
}


def person_label(facts: dict, pid: str) -> dict:
    for p in facts["people"]:
        if p["id"] == pid:
            if p["is_app_user"]:
                return RELATION_LABELS["self"]
            if p.get("label"):
                return {"en": p["label"], "hi": p["label"], "hi-Latn": p["label"]}
            return RELATION_LABELS.get(p["relation_to_user"], {"en": "a family member", "hi": "परिवार के एक सदस्य", "hi-Latn": "family ke ek member"})
    return {"en": "a family member", "hi": "परिवार के एक सदस्य", "hi-Latn": "family ke ek member"}


def institution_name(release: dict, asset: dict) -> dict:
    for inst in release.get("institutions", []):
        if inst["id"] == asset["institution"]["id"]:
            return inst["name"]
    name = asset["institution"]["name"] or asset["institution"]["id"]
    if not name or name == "unknown":
        return {"en": "the institution", "hi": "संस्था", "hi-Latn": "institution"}
    return {"en": name, "hi": name, "hi-Latn": name}


def asset_title(release: dict, asset: dict) -> dict:
    inst = institution_name(release, asset)
    prod = questions.product_name(asset["product"], asset["category"])
    return {lang: f"{inst.get(lang) or inst['en']} {prod.get(lang) or prod['en']}" for lang in ("en", "hi", "hi-Latn")}


def _citation_view(release: dict, cid: str, why: dict | None = None) -> dict:
    for c in release.get("citations", []):
        if c["id"] == cid:
            view = {
                "id": c["id"],
                "publisher": c["publisher"],
                "title": c["title"],
                "url": c.get("url"),
                "locator": c.get("locator"),
                "passage": c.get("passage") if c.get("passage_permission") == "quoted" else None,
                "explanation": c.get("explanation"),
                "translation_note": c.get("translation_note"),
                "effective_date": c.get("effective_date"),
                "last_checked": c.get("last_checked"),
                "check_status": c["check_status"],
                "review_state": c["review_state"],
                "sample": bool(c.get("sample")),
            }
            if why:
                view["why"] = why
            return view
    raise KeyError(cid)  # validated releases cannot reach this


def _rules_in_scope(release: dict, asset: dict, as_of: dt.date) -> list[dict]:
    out = []
    for r in release.get("rules", []):
        if r["institution"] != asset["institution"]["id"]:
            continue
        if r["category"] != asset["category"] or asset["product"] not in r["products"]:
            continue
        start = dt.date.fromisoformat(r["applies_from"])
        end = dt.date.fromisoformat(r["applies_to"]) if r.get("applies_to") else None
        if as_of < start or (end and as_of > end):
            continue
        out.append(r)
    return sorted(out, key=lambda r: (r["priority"], r["id"]))


def _covered(release: dict, asset: dict) -> bool:
    return any(
        r["institution"] == asset["institution"]["id"] and r["category"] == asset["category"] and asset["product"] in r["products"]
        for r in release.get("rules", [])
    )


def _resolve_concerned(facts: dict, asset: dict, concerns: str, claimant_pid: str | None) -> str:
    if concerns == "deceased":
        return facts["deceased_id"]
    if concerns == "account":
        return f"asset:{asset['id']}"
    if concerns in ("claimant", "nominee", "surviving_holder", "guardian") and claimant_pid:
        return claimant_pid
    return f"{concerns}:{asset['id']}"


def _checklist(release, rule, ctx, facts, asset, claimant_pid):
    groups = []
    for i, g in enumerate(rule.get("document_groups", [])):
        gtype = g["type"]
        state = "required"
        if gtype == "optional":
            state = "optional"
        elif gtype == "conditional":
            tr = predicates.Trace()
            r = predicates.evaluate(g["when"], ctx, tr)
            state = "required" if r is True else ("not_needed" if r is False else "may_be_needed")
        sets = g.get("sets") if gtype == "alternative_sets" else [g["items"]]
        view_sets = []
        for s in sets:
            items = []
            for raw in s:
                did = item_doc(raw)
                d = release["documents"][did]
                override = raw if isinstance(raw, dict) else {}
                who = _resolve_concerned(facts, asset, d["concerns"], claimant_pid)
                items.append(
                    {
                        "document_id": did,
                        "key": f"{did}|{who}",
                        "name": d["name"],
                        "form": override.get("form") or d["form"],
                        "concerns": d["concerns"],
                        "concerns_person": who,
                        "note": override.get("note") or d.get("note"),
                        "citations": g.get("citations") or rule["citations"],
                    }
                )
            view_sets.append(items)
        groups.append(
            {
                "group_id": g.get("id") or f"g{i + 1}",
                "type": gtype,
                "state": state,
                "label": g.get("label"),
                "sets": view_sets,
                "citations": g.get("citations") or rule["citations"],
            }
        )
    return groups


def _blank_result(facts, release, asset, as_of):
    return {
        "asset_id": asset["id"],
        "category": asset["category"],
        "product": asset["product"],
        "institution_id": asset["institution"]["id"],
        "title": asset_title(release, asset),
        "status": None,
        "reason_code": None,
        "next_action": None,
        "reason": None,
        "rule_id": None,
        "matched_conditions": [],
        "missing_conditions": [],
        "conflicts": [],
        "alternatives": [],
        "questions_for_family": [],
        "questions_for_institution": [],
        "checklist": [],
        "forms": [],
        "figures": [],
        "sources": [],
        "handoff": None,
        "claimant": None,
        "coverage": "reviewed" if release["mode"] == "real" else "sample",
        "linked_records": [],
        "evaluated_on": as_of.isoformat(),
    }


REASONS = {
    "dispute_reported": {
        "en": "You reported a disagreement about this account. Viraasat does not work out who should receive it.",
        "hi": "आपने इस खाते को लेकर असहमति बताई है। यह किसे मिलना चाहिए, यह विरासत तय नहीं करता।",
        "hi-Latn": "Aapne is account ko lekar disagreement bataya hai. Yeh kise milna chahiye, Viraasat tay nahi karta.",
    },
    "court_restriction": {
        "en": "You reported a court or authority hold on this account. Viraasat cannot guide a claim around it.",
        "hi": "आपने इस खाते पर अदालत या प्राधिकरण की रोक बताई है। विरासत इसके आसपास दावे की राह नहीं बताता।",
        "hi-Latn": "Aapne is account par court ya authority ki rok batayi hai. Viraasat iske aas-paas claim ka raasta nahi batata.",
    },
    "policy_not_approved": {
        "en": "Viraasat's research on this institution's procedure has not been approved by a human reviewer yet, so no procedure is shown.",
        "hi": "इस संस्था की प्रक्रिया पर विरासत का शोध अभी किसी मानव समीक्षक ने स्वीकृत नहीं किया है, इसलिए कोई प्रक्रिया नहीं दिखाई जा रही।",
        "hi-Latn": "Is institution ki process par Viraasat ki research abhi kisi human reviewer ne approve nahi ki hai, isliye koi process nahi dikhayi ja rahi.",
    },
    "policy_suspended": {
        "en": "The procedure for this institution is suspended while a change in its official source is checked.",
        "hi": "इस संस्था के आधिकारिक स्रोत में बदलाव की जाँच चल रही है, इसलिए इसकी प्रक्रिया रोकी गई है।",
        "hi-Latn": "Is institution ke official source mein badlaav ki jaanch chal rahi hai, isliye iski process roki gayi hai.",
    },
    "policy_superseded": {
        "en": "This policy version has been replaced. Re-check the plan against the current version.",
        "hi": "यह नीति संस्करण बदल दिया गया है। योजना को मौजूदा संस्करण से फिर जाँचें।",
        "hi-Latn": "Yeh policy version badal diya gaya hai. Plan ko current version se phir check karein.",
    },
    "policy_stale": {
        "en": "Viraasat's review of this procedure is older than its allowed age, so it is not shown as current guidance.",
        "hi": "इस प्रक्रिया की विरासत समीक्षा अपनी तय अवधि से पुरानी है, इसलिए इसे मौजूदा मार्गदर्शन के रूप में नहीं दिखाया जा रहा।",
        "hi-Latn": "Is process ka Viraasat review apni tay avadhi se purana hai, isliye ise current guidance ki tarah nahi dikhaya ja raha.",
    },
    "research_pending": {
        "en": "Viraasat is still researching this institution's official procedure for this product, so no procedure is shown yet.",
        "hi": "विरासत अभी इस उत्पाद के लिए इस संस्था की आधिकारिक प्रक्रिया पर शोध कर रहा है, इसलिए अभी कोई प्रक्रिया नहीं दिखाई जा रही।",
        "hi-Latn": "Viraasat abhi is product ke liye is institution ki official process par research kar raha hai, isliye abhi koi process nahi dikhayi ja rahi.",
    },
    "not_covered": {
        "en": "Viraasat has no reviewed procedure for this institution and product yet. You can still track it and prepare questions.",
        "hi": "इस संस्था और उत्पाद के लिए विरासत के पास अभी कोई समीक्षित प्रक्रिया नहीं है। आप इसे ट्रैक कर सकते हैं और सवाल तैयार कर सकते हैं।",
        "hi-Latn": "Is institution aur product ke liye Viraasat ke paas abhi koi reviewed process nahi hai. Aap ise track kar sakte hain aur sawaal taiyaar kar sakte hain.",
    },
    "no_matching_rule": {
        "en": "None of the reviewed procedures for this account fits the facts you confirmed. Ask the institution how to proceed.",
        "hi": "आपके पक्के किए तथ्यों पर इस खाते की कोई समीक्षित प्रक्रिया लागू नहीं होती। संस्था से आगे का तरीका पूछें।",
        "hi-Latn": "Aapke confirm kiye facts par is account ki koi reviewed process fit nahi hoti. Institution se aage ka tareeka poochhein.",
    },
    "product_unspecified": {
        "en": "The exact product or scheme is not known yet. Each one has its own procedure, so none is shown until it is identified.",
        "hi": "सही उत्पाद या योजना अभी पता नहीं है। हर एक की अपनी प्रक्रिया होती है, इसलिए पहचान होने तक कोई प्रक्रिया नहीं दिखाई जाती।",
        "hi-Latn": "Sahi product ya scheme abhi pata nahi hai. Har ek ki apni process hoti hai, isliye pehchaan hone tak koi process nahi dikhayi jati.",
    },
    "manual_tracker": {
        "en": "Viraasat has no automated procedure for this kind of asset. You can track it here with your own tasks, documents and questions.",
        "hi": "इस तरह की संपत्ति के लिए विरासत के पास कोई स्वचालित प्रक्रिया नहीं है। आप इसे यहाँ अपने कामों, दस्तावेज़ों और सवालों के साथ ट्रैक कर सकते हैं।",
        "hi-Latn": "Is tarah ki asset ke liye Viraasat ke paas koi automated process nahi hai. Aap ise yahan apne tasks, documents aur sawaalon ke saath track kar sakte hain.",
    },
    "employment_lead": {
        "en": "This is a possible employment benefit to ask about. It is not a confirmed holding and has no balance until the employer or fund confirms something.",
        "hi": "यह नौकरी से जुड़ा एक संभावित लाभ है जिसके बारे में पूछना है। जब तक नियोक्ता या फ़ंड पुष्टि न करे, यह पक्की संपत्ति नहीं है और इसकी कोई राशि नहीं।",
        "hi-Latn": "Yeh naukri se juda ek possible benefit hai jiske baare mein poochna hai. Jab tak employer ya fund confirm na kare, yeh confirmed holding nahi hai aur iska koi balance nahi.",
    },
    "search_note": {
        "en": "This is a note of your own search on the official UDGAM service. It is not money. A claim, if any, is made to the bank the search points to.",
        "hi": "यह आधिकारिक UDGAM सेवा पर आपकी अपनी खोज का नोट है। यह रकम नहीं है। दावा, अगर हो, तो उस बैंक में होता है जिसकी ओर खोज इशारा करे।",
        "hi-Latn": "Yeh official UDGAM service par aapki apni search ka note hai. Yeh rakam nahi hai. Claim, agar ho, to us bank mein hota hai jiski taraf search ishara kare.",
    },
    "missing_information": {
        "en": "Viraasat needs a few more facts before it can show a procedure for this account.",
        "hi": "इस खाते की प्रक्रिया दिखाने से पहले विरासत को कुछ और जानकारी चाहिए।",
        "hi-Latn": "Is account ki process dikhane se pehle Viraasat ko kuch aur jaankari chahiye.",
    },
    "conflicting_facts": {
        "en": "Two things you confirmed disagree with each other. The procedure is held back until you settle which is right.",
        "hi": "आपकी पक्की की गई दो बातें आपस में मेल नहीं खातीं। सही बात तय होने तक प्रक्रिया रोकी गई है।",
        "hi-Latn": "Aapki confirm ki gayi do baatein aapas mein match nahi karti. Sahi baat tay hone tak process roki gayi hai.",
    },
}

NEXT_ACTIONS = {
    "product_unspecified": {
        "en": "Find out which product or scheme this is first. The passbook, certificate or a letter usually says.",
        "hi": "पहले पता करें कि यह कौन सा उत्पाद या योजना है। पासबुक, प्रमाणपत्र या किसी पत्र पर अक्सर लिखा होता है।",
        "hi-Latn": "Pehle pata karein ki yeh kaunsa product ya scheme hai. Passbook, certificate ya kisi letter par aksar likha hota hai.",
    },
    "missing_information": {
        "en": "Answer the open questions below, or ask the institution.",
        "hi": "नीचे खुले सवालों के जवाब दें, या संस्था से पूछें।",
        "hi-Latn": "Neeche ke khule sawaalon ke jawaab dein, ya institution se poochhein.",
    },
    "conflicting_facts": {
        "en": "Check which answer is right, then correct it in your confirmed facts.",
        "hi": "देखें कौन सा जवाब सही है, फिर अपने पक्के तथ्यों में उसे सुधारें।",
        "hi-Latn": "Dekhein kaunsa jawaab sahi hai, phir apne confirmed facts mein use sudhaarein.",
    },
    "handoff": {
        "en": "Speak to the institution, and consider a qualified lawyer, before preparing documents.",
        "hi": "कागज़ तैयार करने से पहले संस्था से बात करें, और किसी योग्य वकील से सलाह पर विचार करें।",
        "hi-Latn": "Documents taiyaar karne se pehle institution se baat karein, aur kisi qualified lawyer se salah par vichaar karein.",
    },
    "ask_institution": {
        "en": "Ask the institution the questions below and note what they say.",
        "hi": "संस्था से नीचे दिए सवाल पूछें और उनका जवाब लिख लें।",
        "hi-Latn": "Institution se neeche diye sawaal poochhein aur unka jawaab likh lein.",
    },
}


def _fact_state(asset: dict, name: str) -> dict:
    if name.startswith("details."):
        return (asset.get("details") or {}).get(name[len("details.") :]) or {"state": "unknown"}
    return asset.get(name) or {"state": "unknown"}


def _safe_questions(result, facts, release, asset, inst_name):
    module = MODULES[asset["category"]]
    missing = []
    for name in module.safe_facts:
        f = _fact_state(asset, name)
        if f["state"] in ("unknown", "conflicting"):
            if name in module.joint_only_facts:
                h = asset.get("holding") or {}
                if not (h.get("state") == "present" and h.get("value") == "joint"):
                    continue
            missing.append(name)
    u, i = questions.questions_for(missing, inst_name, asset["product"], asset["category"])
    custom = _custom_questions(asset)
    result["questions_for_family"] = u
    result["questions_for_institution"] = i + custom + [questions.generic_institution_question(inst_name, asset["product"], asset["category"])]


def _custom_questions(asset):
    """The family's own questions (manual tracker). Shown as written, never interpreted."""
    f = (asset.get("details") or {}).get("custom_questions") or {}
    if f.get("state") != "present":
        return []
    return [{"fact": "details.custom_questions", "own_question": True, "text": {"en": q, "hi": q, "hi-Latn": q}} for q in f["value"]]


PENDING_RESEARCH = ("research_pending", "source_inaccessible", "draft_awaiting_review")


def _scope_coverage(release: dict, asset: dict, usable: bool, listed: dict | None, product_level: bool = True) -> str:
    """Filter-friendly coverage: reviewed | sample | research_pending | tracking_only."""
    if is_tracking_only(asset):
        return "tracking_only"
    has_rules = any(
        r["institution"] == asset["institution"]["id"] and r["category"] == asset["category"] and (not product_level or asset["product"] in r["products"])
        for r in release.get("rules", [])
    )
    if has_rules:
        if usable:
            return "sample" if release["mode"] == "sample" else "reviewed"
        return "research_pending"
    if listed and (listed.get("research_status") in PENDING_RESEARCH or (not usable and release["mode"] == "real")):
        if asset["category"] in (listed.get("categories") or [asset["category"]]):
            return "research_pending"
    return "tracking_only"


def _tracking_result(result, facts, release, asset, inst_name):
    module = MODULES[asset["category"]]
    code = (
        "manual_tracker"
        if not module.automated and not module.tracking_products
        else ("employment_lead" if asset["product"] == "employment_lead" else "search_note")
    )
    result.update(
        status="coverage_unavailable",
        reason_code=code,
        reason=REASONS[code],
        next_action=questions.next_step(asset["category"], inst_name),
        coverage="tracking_only",
        tracking_note=module.tracking_note,
    )
    if module.official_service:
        result["official_service"] = dict(module.official_service)
    if code == "search_note":
        # Nothing to ask an institution about a note; the family's next step is their own search.
        u, _ = questions.questions_for(
            [n for n in module.safe_facts if _fact_state(asset, n)["state"] in ("unknown", "conflicting")], inst_name, asset["product"], asset["category"]
        )
        result["questions_for_family"] = u
        return result
    _safe_questions(result, facts, release, asset, inst_name)
    if code == "manual_tracker":
        result["questions_for_institution"] = [q for q in result["questions_for_institution"] if q.get("own_question") or q["fact"]]
    return result


def evaluate_asset(facts: dict, release: dict, asset: dict, as_of: dt.date) -> dict:
    result = _blank_result(facts, release, asset, as_of)
    inst_name = institution_name(release, asset)
    people = {p["id"]: p for p in facts["people"]}
    module = MODULES[asset["category"]]
    usable, why = usability(release, as_of)
    listed = next((i for i in release.get("institutions", []) if i["id"] == asset["institution"]["id"]), None)
    result["coverage"] = _scope_coverage(release, asset, usable, listed, product_level=asset["product"] not in module.product_required)

    # 1. Safety handoffs come before any policy.
    for name, code in (("court_restriction", "court_restriction"), ("dispute", "dispute_reported")):
        if (asset.get(name) or {}).get("state") == "present":
            result.update(
                status="professional_review",
                reason_code=code,
                reason=REASONS[code],
                next_action=NEXT_ACTIONS["handoff"],
                handoff="institution_and_professional",
            )
            result["questions_for_institution"] = [questions.handoff_question(inst_name, asset["product"], asset["category"])]
            return result

    # 2. Categories and products that never get an automated procedure.
    if is_tracking_only(asset):
        return _tracking_result(result, facts, release, asset, inst_name)

    # 3. A product that has not been identified gets no procedure, and never another product's checklist.
    if asset["product"] in module.product_required:
        result.update(
            status="needs_information",
            reason_code="product_unspecified",
            reason=REASONS["product_unspecified"],
            next_action=NEXT_ACTIONS["product_unspecified"],
            missing_conditions=["product"],
        )
        _safe_questions(result, facts, release, asset, inst_name)
        pq = questions.product_question(asset["category"], inst_name)
        if pq:
            result["questions_for_family"] = [pq] + result["questions_for_family"]
        result["questions_for_institution"] = [{"fact": "product", "text": questions.product_question_for_institution(inst_name, asset["category"])}] + result[
            "questions_for_institution"
        ]
        return result

    # 4. The release must be usable and must cover this scope.
    covered = _covered(release, asset)
    if not usable or not covered:
        if not usable and (listed or covered):
            code = why
        elif listed and listed.get("research_status") in PENDING_RESEARCH:
            code = "research_pending"
        else:
            code = "not_covered"
        result.update(status="coverage_unavailable", reason_code=code, reason=REASONS[code], next_action=NEXT_ACTIONS["ask_institution"])
        if code != "not_covered":
            result["missing_approval"] = {
                "release_id": release["release_id"],
                "release_status": release["status"],
                "institution_research": (listed or {}).get("research_status"),
                "needs": "independent human review and approval" if code == "policy_not_approved" else code,
            }
            result["sources"] = [_citation_view(release, c) for c in (listed or {}).get("citations", [])]
        _safe_questions(result, facts, release, asset, inst_name)
        return result

    rules = _rules_in_scope(release, asset, as_of)
    if not rules:
        result.update(
            status="coverage_unavailable",
            reason_code="not_covered",
            reason=REASONS["not_covered"],
            next_action=NEXT_ACTIONS["ask_institution"],
        )
        _safe_questions(result, facts, release, asset, inst_name)
        return result

    ctx = predicates.Context(
        facts=facts,
        asset=asset,
        figures=release.get("figures", {}),
        aggregates=release.get("aggregates", {}),
        people=people,
    )
    chosen = None
    chosen_trace = None
    for rule in rules:
        if rule.get("review_state") == "suspended":
            continue
        if release["mode"] == "real" and rule.get("review_state") != "approved":
            continue
        trace = predicates.Trace()
        r = predicates.evaluate(rule["conditions"], ctx, trace)
        if r is False:
            continue
        chosen, chosen_trace = (rule, trace) if r is True else (None, trace)
        if r is None:
            # A higher-priority rule might still apply: do not fall through to a lower one.
            result["rule_id"] = rule["id"]
            if trace.conflicts:
                result.update(
                    status="conflicting_evidence",
                    reason_code="conflicting_facts",
                    reason=REASONS["conflicting_facts"],
                    next_action=NEXT_ACTIONS["conflicting_facts"],
                )
                result["conflicts"] = [{"fact": c, "candidates": _fact_state(asset, c).get("candidates")} for c in trace.conflicts]
                u, i = questions.questions_for(trace.conflicts, inst_name, asset["product"], asset["category"])
            else:
                result.update(
                    status="needs_information",
                    reason_code="missing_information",
                    reason=REASONS["missing_information"],
                    next_action=NEXT_ACTIONS["missing_information"],
                )
                u, i = questions.questions_for(trace.missing, inst_name, asset["product"], asset["category"])
            result["matched_conditions"] = trace.matched
            result["missing_conditions"] = trace.missing
            result["questions_for_family"] = u
            result["questions_for_institution"] = i
            result["sources"] = [_citation_view(release, c) for c in rule["citations"]]
            return result
        break

    if chosen is None:
        result.update(
            status="coverage_unavailable",
            reason_code="no_matching_rule",
            reason=REASONS["no_matching_rule"],
            next_action=NEXT_ACTIONS["ask_institution"],
        )
        _safe_questions(result, facts, release, asset, inst_name)
        return result

    out = chosen["outcome"]
    claimant_pid = None
    claimant_kind = out.get("claimant")
    if claimant_kind == "nominee":
        nom = asset.get("nomination") or {}
        if nom.get("state") == "present":
            claimant_pid = nom["value"]["nominees"][0]["person_id"] if len(nom["value"]["nominees"]) == 1 else None
    elif claimant_kind == "surviving_holder":
        sh = asset.get("surviving_holders") or {}
        if sh.get("state") == "present" and len(sh["value"]) == 1:
            claimant_pid = sh["value"][0]
    pc = asset.get("primary_claimant") or {}
    if claimant_pid is None and pc.get("state") == "present":
        claimant_pid = pc["value"]["person_id"]

    def fill(text: dict) -> dict:
        who = person_label(facts, claimant_pid) if claimant_pid else {"en": "the claimant", "hi": "दावेदार", "hi-Latn": "claimant"}
        out = {}
        for lang, t in text.items():
            v = t.replace("{claimant}", who.get(lang) or who["en"]).replace("{institution}", inst_name.get(lang) or inst_name["en"])
            out[lang] = v[:1].upper() + v[1:] if lang != "hi" else v
        return out

    result.update(
        status=out["status"],
        reason_code=out.get("reason_code") or chosen["id"],
        next_action=fill(out["next_action"]),
        reason=fill(out["reason"]),
        rule_id=chosen["id"],
        matched_conditions=chosen_trace.matched,
        missing_conditions=[],
        alternatives=[fill(a) for a in out.get("alternatives", [])],
        handoff=out.get("handoff"),
        claimant={"kind": claimant_kind, "person_id": claimant_pid, "label": person_label(facts, claimant_pid) if claimant_pid else None},
    )
    result["questions_for_institution"] = [{"fact": None, "text": fill(q)} for q in out.get("questions", [])]
    result["checklist"] = _checklist(release, chosen, ctx, facts, asset, claimant_pid)
    result["forms"] = [
        {
            "form_id": fid,
            "name": release["forms"][fid]["name"],
            "url": release["forms"][fid].get("url"),
            "version": release["forms"][fid].get("version"),
            "citations": release["forms"][fid]["citations"],
        }
        for fid in chosen.get("forms", [])
    ]
    figs = []
    for fid in chosen.get("figures", []):
        fig = release["figures"][fid]
        figs.append({"figure_id": fid, "kind": fig["kind"], "paise": fig.get("paise"), "label": fig["label"], "citations": fig["citations"]})
    result["figures"] = figs
    cited = list(
        dict.fromkeys(
            chosen["citations"]
            + [c for g in chosen.get("document_groups", []) for c in (g.get("citations") or [])]
            + [c for f in figs for c in f["citations"]]
            + [c for f in result["forms"] for c in f["citations"]]
        )
    )
    result["sources"] = [_citation_view(release, c) for c in cited]
    return result


def _lead_view(facts, release, asset):
    desc = asset.get("label") or asset_title(release, asset)["en"]
    return {
        "asset_id": asset["id"],
        "category": asset["category"],
        "product": asset["product"],
        "institution_id": asset["institution"]["id"],
        "title": asset_title(release, asset)
        if asset["product"] != "employment_lead"
        else {
            "en": "Possible employment benefit (PF / pension)",
            "hi": "संभावित नौकरी से जुड़ा लाभ (PF / पेंशन)",
            "hi-Latn": "Possible naukri se juda benefit (PF / pension)",
        },
        "label": asset.get("label"),
        "lead_status": asset["lead_status"],
        "status": "unconfirmed_lead",
        "next_action": questions.lead_question(desc)["text"],
        "note": {
            "en": "This is a lead, not a confirmed holding. Viraasat has not checked any record and does not know whether a balance exists.",
            "hi": "यह एक सुराग है, पक्की संपत्ति नहीं। विरासत ने कोई रिकॉर्ड नहीं देखा है और नहीं जानता कि कोई राशि है या नहीं।",
            "hi-Latn": "Yeh ek lead hai, confirmed holding nahi. Viraasat ne koi record check nahi kiya hai aur nahi jaanta ki koi balance hai ya nahi.",
        },
    }


def _headline(facts, release, results, leads, source):
    accounts = [r for r in results if r["category"] in ("bank_savings", "deposit")]
    n = len(accounts)
    words = {1: ("one", "एक"), 2: ("two", "दो"), 3: ("three", "तीन"), 4: ("four", "चार"), 5: ("five", "पाँच")}
    en_n, hi_n = words.get(n, (str(n), str(n)))
    sentences = []
    if n:
        where_en = "in your description" if source == "description" else "in your answers"
        where_hi = "आपके विवरण में" if source == "description" else "आपके जवाबों में"
        where_hl = "aapke description mein" if source == "description" else "aapke jawaabon mein"
        noun = "account" if n == 1 else "accounts"
        sentences.append(
            {
                "en": f"We found {en_n} {noun} {where_en}.",
                "hi": f"हमें {where_hi} {hi_n} खाते मिले।",
                "hi-Latn": f"Humein {where_hl} {en_n if n > 5 else hi_n_latn(n)} account mile.",
            }
        )
    assets = {a["id"]: a for a in facts["assets"]}
    for r in results:
        a = assets[r["asset_id"]]
        nom = a.get("nomination") or {}
        title = asset_title(release, a)
        if nom.get("state") == "present":
            names = [person_label(facts, x["person_id"]) for x in nom["value"]["nominees"]]
            joined = {lang: " / ".join(nm.get(lang) or nm["en"] for nm in names) for lang in ("en", "hi", "hi-Latn")}
            sentences.append(
                {
                    "en": f"You marked {joined['en']} as the nominee for the {title['en']}.",
                    "hi": f"आपने {title['hi']} के लिए {joined['hi']} को नॉमिनी बताया है।",
                    "hi-Latn": f"Aapne {title['hi-Latn']} ke liye {joined['hi-Latn']} ko nominee bataya hai.",
                }
            )
    for r in results:
        a = assets[r["asset_id"]]
        nom = a.get("nomination") or {}
        joint = (a.get("holding") or {}).get("value") == "joint"
        if nom.get("state") == "unknown" and a["category"] in ("bank_savings", "deposit") and not joint:
            title = asset_title(release, a)
            sentences.append(
                {
                    "en": f"For the {title['en']}, ask whether a nominee is registered.",
                    "hi": f"{title['hi']} के लिए पूछें कि क्या कोई नॉमिनी दर्ज है।",
                    "hi-Latn": f"{title['hi-Latn']} ke liye poochhein ki kya koi nominee registered hai.",
                }
            )
    for r in results:
        a = assets[r["asset_id"]]
        h = a.get("holding") or {}
        if h.get("state") == "present" and h.get("value") == "joint" and (a.get("operating_mandate") or {}).get("state") != "present":
            title = asset_title(release, a)
            sentences.append(
                {
                    "en": f"For the joint {title['en']}, check the joint account terms with the bank.",
                    "hi": f"जॉइंट {title['hi']} के लिए बैंक से जॉइंट खाते की शर्तें पूछें।",
                    "hi-Latn": f"Joint {title['hi-Latn']} ke liye bank se joint account ki shartein poochhein.",
                }
            )
    if leads:
        sentences.append(
            {
                "en": "The PF question is kept as a lead until someone confirms it."
                if any(lead["product"] == "employment_lead" for lead in leads)
                else "Leads stay separate until someone confirms them.",
                "hi": "PF वाला सवाल तब तक सुराग की तरह रखा गया है जब तक कोई इसकी पुष्टि न करे।"
                if any(lead["product"] == "employment_lead" for lead in leads)
                else "सुराग तब तक अलग रहते हैं जब तक कोई उनकी पुष्टि न करे।",
                "hi-Latn": "PF wala sawaal tab tak lead ki tarah rakha gaya hai jab tak koi confirm na kare."
                if any(lead["product"] == "employment_lead" for lead in leads)
                else "Leads tab tak alag rehte hain jab tak koi confirm na kare.",
            }
        )
    return sentences


def hi_n_latn(n):
    return {1: "ek", 2: "do", 3: "teen", 4: "chaar", 5: "paanch"}.get(n, str(n))


def evaluate(confirmed_facts: dict, policy_release: dict, as_of_date: dt.date | str, *, source: str = "guided", hypothetical: bool = False) -> dict:
    """Evaluate confirmed facts against one policy release on one date."""
    as_of = dt.date.fromisoformat(as_of_date) if isinstance(as_of_date, str) else as_of_date
    facts = normalize(confirmed_facts)
    usable, why = usability(policy_release, as_of)
    results, leads, excluded = [], [], []
    for asset in facts["assets"]:
        if asset["lead_status"] == "ruled_out":
            excluded.append({"asset_id": asset["id"], "reason": "ruled_out_by_family"})
            continue
        if asset["lead_status"] == "unresolved":
            leads.append(_lead_view(facts, policy_release, asset))
            continue
        results.append(evaluate_asset(facts, policy_release, asset, as_of))
    # Search notes linked to a holding: the holding lists its notes, and each note
    # names the holding it points to. Only the holding is ever counted as money.
    by_id = {r["asset_id"]: r for r in results}
    for a in facts["assets"]:
        link = a.get("linked_asset_id")
        if not link or a["id"] not in by_id:
            continue
        note, target = by_id[a["id"]], by_id.get(link)
        note["linked_records"].append({"asset_id": link, "relation": "points_to", "category": target["category"] if target else None})
        if target is not None:
            target["linked_records"].append({"asset_id": a["id"], "relation": "search_note", "category": a["category"]})
    counts = {}
    for r in results:
        counts[r["status"]] = counts.get(r["status"], 0) + 1
    plan = {
        "schema": "viraasat.plan/1",
        "engine_version": ENGINE_VERSION,
        "evaluated_on": as_of.isoformat(),
        "hypothetical": hypothetical,
        "policy": {
            "release_id": policy_release["release_id"],
            "version": policy_release["version"],
            "mode": policy_release["mode"],
            "status": policy_release["status"],
            "usable": usable,
            "unusable_reason": why,
            "sample": policy_release["mode"] == "sample",
            "watermark": (
                {
                    "en": "SAMPLE · fictional institutions and procedures · not real guidance",
                    "hi": "नमूना · काल्पनिक संस्थाएँ और प्रक्रियाएँ · वास्तविक मार्गदर्शन नहीं",
                    "hi-Latn": "SAMPLE · kaalpanik sansthayein aur process · asli guidance nahi",
                }
                if policy_release["mode"] == "sample"
                else None
            ),
        },
        "facts_revision": facts["revision"],
        "facts_fingerprint": fingerprint(facts),
        "results": results,
        "leads": leads,
        "excluded": excluded,
        "counts": counts,
        "headline": _headline(facts, policy_release, results, leads, source),
    }
    plan["fingerprint"] = fingerprint({k: v for k, v in plan.items() if k != "fingerprint"})
    return plan


def plan_json(plan: dict) -> str:
    return canonical_json(plan)
