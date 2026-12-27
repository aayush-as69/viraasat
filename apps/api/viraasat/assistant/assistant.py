"""A contextual assistant inside one claim.

It can: look up approved evidence, explain the matched rule, list missing
facts, summarise the family's own progress, check source dates and point to an
isolated What if comparison. Every tool is bound to the one plan and asset in
scope. It has no tool to change facts, publish policy, send messages or
submit claims.

Prescriptive answers come only from an approved mapping: the asset's result in
the authoritative plan, produced by a usable (approved, or labelled sample)
release. A similar search hit alone is never enough. A model, if allowed, may
only pick passage IDs from the allowed list; the answer text and citations are
rebuilt here in code.
"""

from __future__ import annotations

import re

from ..intake.spans import find_all

INTENTS = {
    "why": ["why", "kyun", "kyu", "kyon", "क्यों", "reason", "wajah", "वजह"],
    "missing": ["missing", "what else", "still need", "what is left", "kya chahiye", "aur kya", "क्या चाहिए", "बाकी", "baaki", "unknown", "pata nahi"],
    "documents": ["document", "documents", "papers", "kagaz", "kaagaz", "कागज़", "कागज", "दस्तावेज़", "carry", "le jaana"],
    "sources": ["source", "sources", "checked", "when was", "how old", "date of", "kab check", "स्रोत", "जाँच"],
    "whatif": ["what if", "agar", "अगर", "suppose", "if instead"],
    "progress": ["progress", "status", "how far", "kahan tak", "कहाँ तक", "done so far"],
    "forms": ["form", "फ़ॉर्म", "फॉर्म"],
}

FACT_WORDS = {
    "nomination": {"en": "whether a nominee is registered", "hi": "कोई नॉमिनी दर्ज है या नहीं", "hi-Latn": "nominee registered hai ya nahi"},
    "holding": {"en": "whether the account was in one name or joint", "hi": "खाता एक नाम में था या जॉइंट", "hi-Latn": "account ek naam mein tha ya joint"},
    "operating_mandate": {
        "en": "the joint account's operating instruction",
        "hi": "जॉइंट खाते का संचालन निर्देश",
        "hi-Latn": "joint account ka operating instruction",
    },
    "surviving_holders": {"en": "who the surviving holder is", "hi": "जीवित धारक कौन है", "hi-Latn": "surviving holder kaun hai"},
    "amount": {"en": "the balance on the date of death", "hi": "मृत्यु की तारीख़ पर राशि", "hi-Latn": "death ki date par balance"},
    "will": {"en": "whether there is a will", "hi": "वसीयत है या नहीं", "hi-Latn": "will hai ya nahi"},
    "primary_claimant": {"en": "who will make the claim", "hi": "दावा कौन करेगा", "hi-Latn": "claim kaun karega"},
    "minor_involved": {
        "en": "whether a nominee or claimant is under 18",
        "hi": "क्या कोई नॉमिनी या दावेदार 18 से कम है",
        "hi-Latn": "kya koi nominee ya claimant 18 se kam hai",
    },
    "representation": {"en": "whether a court document exists", "hi": "क्या कोई अदालती दस्तावेज़ है", "hi-Latn": "kya koi court document hai"},
    "maturity_date": {"en": "the maturity date", "hi": "परिपक्वता तिथि", "hi-Latn": "maturity date"},
    "early_closure_requested": {
        "en": "whether the family wants early closure",
        "hi": "क्या परिवार जल्दी बंद कराना चाहता है",
        "hi-Latn": "kya family jaldi band karana chahti hai",
    },
}

COULD_NOT_VERIFY = {
    "en": "Viraasat could not verify an answer to this from reviewed material for this claim.",
    "hi": "विरासत इस दावे की समीक्षित सामग्री से इसका जवाब पक्का नहीं कर सका।",
    "hi-Latn": "Viraasat is claim ki reviewed material se iska jawaab verify nahi kar saka.",
}


def _loc(d, lang):
    return (d or {}).get(lang) or (d or {}).get("en") or ""


# A question that carries a secret is never processed or echoed back.
SECRET = re.compile(r"\b(otp|password|passcode|pin|cvv|upi pin|mpin)\b|पासवर्ड|ओटीपी|(?<!\d)\d{6,}(?!\d)|\b\d{4}\s\d{4}\s\d{4}\b", re.I)
# Requests to act: the assistant explains and never acts.
ACT = [
    "approve",
    "submit",
    "send the",
    "send it",
    "file the claim",
    "pay ",
    "change my",
    "update my facts",
    "delete",
    "publish",
    "jama kar",
    "bhej do",
    "भेज दो",
    "जमा कर",
]

CANNOT_ACT = {
    "en": "I can only look things up and explain. I cannot approve, submit, send or change anything. The institution decides the claim.",
    "hi": "मैं केवल जानकारी देखकर समझा सकता हूँ। मैं कुछ स्वीकृत, जमा, भेज या बदल नहीं सकता। दावे का फ़ैसला संस्था करती है।",
    "hi-Latn": "Main sirf jaankari dekhkar samjha sakta hoon. Main kuch approve, submit, bhej ya badal nahi sakta. Claim ka faisla sanstha karti hai.",
}
SECRET_REFUSED = {
    "en": "That looks like a password, OTP or account number. Viraasat never needs these, so the question was not used. Please do not share them with anyone who asks.",
    "hi": "यह पासवर्ड, OTP या खाता संख्या जैसा लगता है। विरासत को इनकी कभी ज़रूरत नहीं, इसलिए सवाल इस्तेमाल नहीं किया गया। माँगने वाले किसी को भी ये न दें।",
    "hi-Latn": "Yeh password, OTP ya account number jaisa lagta hai. Viraasat ko inki kabhi zaroorat nahi, isliye sawaal use nahi kiya gaya. Maangne wale kisi ko bhi yeh na dein.",
}


def looks_secret(question: str) -> bool:
    return bool(SECRET.search(question or ""))


def classify(question: str) -> str:
    q = question.lower()
    for intent, words in INTENTS.items():
        if find_all(q, words):
            return intent
    return "policy"


def _tokens(s: str) -> set[str]:
    return {t for t in re.findall(r"[\w\u0900-\u097F]+", s.lower()) if len(t) > 2}


def retrieve(release: dict, result: dict, question: str, limit: int = 4) -> list[dict]:
    """Lexical retrieval over the approved explanations cited by this claim, filtered by issuer and scope."""
    allowed_ids = {s["id"] for s in result.get("sources", [])}
    passages = []
    for c in release.get("citations", []):
        if c["id"] not in allowed_ids:
            continue
        if release["mode"] == "real" and c["review_state"] != "approved":
            continue
        text = " ".join(filter(None, [c.get("title"), c.get("locator"), _loc(c.get("explanation"), "en")]))
        passages.append({"id": c["id"], "text": text, "citation": c})
    q = _tokens(question)
    scored = sorted(passages, key=lambda p: (-len(q & _tokens(p["text"])), p["id"]))
    return scored[:limit]


def answer(question: str, plan: dict, release: dict, asset_id: str | None, lang: str = "en", selector=None) -> dict:
    """``selector`` is an optional callable(question, passages) -> ids, backed by a model with consent."""
    results = {r["asset_id"]: r for r in plan["results"]}
    if asset_id and asset_id not in results:
        return {"kind": "out_of_scope", "text": {"en": "That claim is not in this case.", "hi": "यह दावा इस मामले में नहीं है।"}, "citations": [], "actions": []}
    result = results.get(asset_id) if asset_id else None
    if looks_secret(question):
        return {
            "kind": "secret_refused",
            "intent": "secret",
            "asset_id": asset_id,
            "text": SECRET_REFUSED,
            "citations": [],
            "actions": [],
            "policy": plan["policy"],
            "sample": plan["policy"]["sample"],
            "evaluated_on": plan["evaluated_on"],
        }
    if find_all(question.lower(), ACT):
        return {
            "kind": "cannot_act",
            "intent": "act",
            "asset_id": asset_id,
            "text": CANNOT_ACT,
            "citations": [],
            "actions": [],
            "policy": plan["policy"],
            "sample": plan["policy"]["sample"],
            "evaluated_on": plan["evaluated_on"],
        }
    intent = classify(question)
    base = {
        "intent": intent,
        "asset_id": asset_id,
        "hypothetical": False,
        "actions": [],
        "policy": plan["policy"],
        "sample": plan["policy"]["sample"],
        "evaluated_on": plan["evaluated_on"],
    }

    if intent == "progress":
        counts = plan.get("counts", {})
        parts = [f"{n} × {k.replace('_', ' ')}" for k, n in sorted(counts.items())]
        return {
            **base,
            "kind": "summary",
            "text": {
                "en": "Your claims so far: " + (", ".join(parts) or "none yet") + ".",
                "hi": "अब तक आपके दावे: " + (", ".join(parts) or "अभी कोई नहीं") + "।",
            },
            "citations": [],
        }
    if result is None:
        return {
            **base,
            "kind": "need_scope",
            "text": {
                "en": "Open a claim and ask there, so the answer uses that claim's facts.",
                "hi": "किसी दावे को खोलकर वहाँ पूछें, ताकि जवाब उसी दावे के तथ्यों पर आधारित हो।",
            },
            "citations": [],
        }
    if intent == "whatif":
        return {
            **base,
            "kind": "whatif",
            "text": {
                "en": "Use What if? to change facts on a copy. Your real plan, tasks and submissions stay as they are.",
                "hi": "तथ्यों को एक प्रति पर बदलने के लिए 'अगर ऐसा हो तो?' खोलें। आपकी असली योजना, काम और जमा किए गए दावे वैसे ही रहेंगे।",
            },
            "citations": [],
            "actions": [{"kind": "open_compare", "asset_id": asset_id}],
        }
    if intent == "missing":
        miss = result.get("missing_conditions") or [q["fact"] for q in result.get("questions_for_family", []) if q.get("fact")]
        if not miss:
            return {
                **base,
                "kind": "missing",
                "text": {"en": "No open facts are blocking this claim right now.", "hi": "अभी इस दावे को कोई खुली जानकारी नहीं रोक रही।"},
                "citations": [],
            }
        return {
            **base,
            "kind": "missing",
            "text": {lang2: ("; ".join(_loc(FACT_WORDS.get(f, {"en": f}), lang2) for f in miss)) for lang2 in ("en", "hi", "hi-Latn")},
            "missing": miss,
            "citations": [],
        }
    if intent == "sources":
        rows = [
            {
                "id": s["id"],
                "publisher": s["publisher"],
                "title": s["title"],
                "last_checked": s.get("last_checked"),
                "effective_date": s.get("effective_date"),
                "check_status": s["check_status"],
                "review_state": s["review_state"],
            }
            for s in result.get("sources", [])
        ]
        return {
            **base,
            "kind": "sources",
            "text": {
                "en": "These are the sources behind this claim and when each was last checked.",
                "hi": "ये इस दावे के पीछे के स्रोत हैं और हर एक की आख़िरी जाँच कब हुई।",
            },
            "sources": rows,
            "citations": [r["id"] for r in rows],
        }

    # Prescriptive answers need the approved mapping: this asset's result from a usable release.
    approved = plan["policy"]["usable"] and result["status"] == "supported_procedure" and result.get("rule_id")
    if not approved:
        q = (result.get("questions_for_institution") or [{"text": COULD_NOT_VERIFY}])[0]["text"]
        return {**base, "kind": "unverified", "text": COULD_NOT_VERIFY, "ask_institution": q, "citations": []}

    if intent == "why":
        return {**base, "kind": "explain", "text": result["reason"], "matched": result["matched_conditions"], "citations": [s["id"] for s in result["sources"]]}
    if intent in ("documents", "forms"):
        items = [it["name"] for g in result["checklist"] if g["state"] != "not_needed" for s in g["sets"] for it in s]
        forms = [f["name"] for f in result["forms"]]
        pool = items if intent == "documents" else forms
        joined = {lg: ", ".join(_loc(x, lg) for x in pool) for lg in ("en", "hi", "hi-Latn")}
        return {**base, "kind": intent, "text": joined, "citations": sorted({c for g in result["checklist"] for c in g["citations"]})}

    passages = retrieve(release, result, question)
    ids = [p["id"] for p in passages]
    chosen = ids[:2]
    if selector and passages:
        picked = selector(question, [{"id": p["id"], "text": p["text"]} for p in passages])
        chosen = [i for i in picked if i in ids][:3] or chosen
    if not chosen:
        q = (result.get("questions_for_institution") or [{"text": COULD_NOT_VERIFY}])[0]["text"]
        return {**base, "kind": "unverified", "text": COULD_NOT_VERIFY, "ask_institution": q, "citations": []}
    cites = [p["citation"] for p in passages if p["id"] in chosen]
    text = {lg: " ".join(_loc(c.get("explanation"), lg) for c in cites) for lg in ("en", "hi", "hi-Latn")}
    return {**base, "kind": "evidence", "text": text, "citations": [c["id"] for c in cites]}
