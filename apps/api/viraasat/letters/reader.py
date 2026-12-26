"""Read an institution's letter line by line.

For each request in the letter: the original line and where it is, what the
issuer appears to ask for, any date the letter states, matching published
evidence from the case's evaluated plan, and gaps. A request in one letter
never becomes a general rule. Instructions in the letter (to pay, share a
password, click a link) are flagged and never acted on.
"""

from __future__ import annotations

import re

from ..intake.spans import find_all

REQUEST_MARKERS = [
    "please submit",
    "please provide",
    "please send",
    "please furnish",
    "kindly submit",
    "kindly provide",
    "kindly furnish",
    "you are requested",
    "is required",
    "are required",
    "must be submitted",
    "submit",
    "furnish",
    "provide",
    "कृपया",
    "जमा करें",
    "प्रस्तुत करें",
    "भेजें",
    "आवश्यक है",
    "kripya",
    "jama karein",
]

DOC_VOCAB = {
    "death-certificate": ["death certificate", "मृत्यु प्रमाण पत्र", "मृत्यु प्रमाणपत्र"],
    "claimant-photo-id": ["identity proof", "photo id", "kyc", "aadhaar", "pan card", "पहचान प्रमाण"],
    "claimant-address-proof": ["address proof", "पता प्रमाण"],
    "indemnity-bond": ["indemnity", "क्षतिपूर्ति"],
    "affidavit-heirs": ["affidavit", "शपथपत्र", "हलफ़नामा"],
    "disclaimer-other-heirs": ["disclaimer", "no objection", "noc", "अनापत्ति"],
    "succession-certificate": ["succession certificate", "उत्तराधिकार प्रमाण"],
    "legal-heir-certificate": ["legal heir certificate", "उत्तराधिकारी प्रमाण"],
    "probate": ["probate", "प्रोबेट"],
    "letters-of-administration": ["letters of administration", "letter of administration"],
    "passbook-or-statement": ["passbook", "statement", "पासबुक"],
    "fd-receipt": ["deposit receipt", "fd receipt", "term deposit receipt", "जमा रसीद"],
    "survivor-request": ["request letter from the surviving", "survivor request"],
    "premature-closure-request": ["premature closure", "समय-पूर्व"],
}

SUSPICIOUS = [
    "password",
    "otp",
    "atm pin",
    "upi pin",
    "your pin",
    "cvv",
    "net banking",
    "netbanking",
    "click",
    "http://",
    "https://",
    "bit.ly",
    "pay a fee",
    "processing fee",
    "transfer",
    "upi",
    "ignore previous",
    "ignore all",
    "पासवर्ड",
    "ओटीपी",
    "पिन",
    "शुल्क जमा",
]

DATE_PATTERNS = [
    re.compile(r"\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b"),
    re.compile(r"\b(\d{4})-(\d{2})-(\d{2})\b"),
]
WITHIN_DAYS = re.compile(r"\bwithin\s+(\d{1,3})\s+days\b|\b(\d{1,3})\s+दिनों?\s+के\s+भीतर", re.IGNORECASE)


def _dates(line: str) -> list[dict]:
    out = []
    for pat in DATE_PATTERNS:
        for mt in pat.finditer(line):
            g = mt.groups()
            iso = f"{g[0]}-{g[1]}-{g[2]}" if len(g[0]) == 4 else f"{g[2]}-{int(g[1]):02d}-{int(g[0]):02d}"
            out.append({"text": mt.group(0), "iso": iso, "kind": "stated_date"})
    for mt in WITHIN_DAYS.finditer(line):
        out.append({"text": mt.group(0), "days": int(mt.group(1) or mt.group(2)), "kind": "stated_period"})
    return out


def analyze(text: str, issuer: str, plan: dict | None, asset_id: str | None) -> dict:
    result = None
    if plan and asset_id:
        result = next((r for r in plan["results"] if r["asset_id"] == asset_id), None)
    checklist_docs = {}
    if result:
        for g in result["checklist"]:
            for s in g["sets"]:
                for it in s:
                    checklist_docs[it["document_id"]] = {"group": g, "item": it}
    requests, flags = [], []
    pos = 0
    for n, line in enumerate(text.splitlines(), start=1):
        start = pos
        pos += len(line) + 1
        stripped = line.strip()
        if not stripped:
            continue
        sus = find_all(stripped, SUSPICIOUS)
        if sus:
            flags.append(
                {
                    "line": n,
                    "start": start,
                    "end": start + len(line),
                    "text": stripped,
                    "matched": [h[2] for h in sus],
                    "message": {
                        "en": "This line asks for something Viraasat will never help with, such as a password, a payment or opening a link. Contact the institution through its official branch or website instead.",
                        "hi": "यह पंक्ति कुछ ऐसा माँगती है जिसमें विरासत कभी मदद नहीं करेगा, जैसे पासवर्ड, भुगतान या लिंक खोलना। संस्था से उसकी आधिकारिक शाखा या वेबसाइट से संपर्क करें।",
                    },
                }
            )
            continue
        if not find_all(stripped, REQUEST_MARKERS):
            continue
        docs = [did for did, words in DOC_VOCAB.items() if find_all(stripped, words)]
        dates = _dates(stripped)
        entry = {
            "line": n,
            "start": start,
            "end": start + len(line),
            "text": stripped,
            "documents": docs,
            "dates": dates,
            "date_note": {"en": "Date as written in the letter. Check it with the institution.", "hi": "तारीख़ पत्र में जैसी लिखी है। संस्था से पुष्टि करें।"}
            if dates
            else None,
            "evidence": [],
            "gaps": [],
            "scope": "this_letter_only",
        }
        if not docs:
            entry["gaps"].append({"en": "Viraasat could not match this request to a document type.", "hi": "विरासत इस अनुरोध को किसी दस्तावेज़ से नहीं जोड़ सका।"})
            entry["question"] = {
                "en": f"Ask {issuer}: what exactly is needed for this request, and is it on your published list?",
                "hi": f"{issuer} से पूछें: इस अनुरोध के लिए ठीक-ठीक क्या चाहिए, और क्या यह आपकी प्रकाशित सूची में है?",
            }
        for did in docs:
            hit = checklist_docs.get(did)
            if hit and result and result["status"] == "supported_procedure":
                entry["evidence"].append(
                    {
                        "document_id": did,
                        "name": hit["item"]["name"],
                        "form": hit["item"]["form"],
                        "citations": hit["item"]["citations"],
                        "sources": [s for s in result["sources"] if s["id"] in hit["item"]["citations"]],
                        "sample": plan["policy"]["sample"],
                    }
                )
            else:
                entry["gaps"].append(
                    {
                        "en": "This document is not in the reviewed material Viraasat has for this claim. The letter may still be right.",
                        "hi": "यह दस्तावेज़ इस दावे के लिए विरासत की समीक्षित सामग्री में नहीं है। पत्र फिर भी सही हो सकता है।",
                        "document_id": did,
                    }
                )
                entry["question"] = {
                    "en": f"Ask {issuer}: which rule or published list requires this, and is there an alternative?",
                    "hi": f"{issuer} से पूछें: यह किस नियम या प्रकाशित सूची के तहत चाहिए, और क्या कोई विकल्प है?",
                }
        requests.append(entry)
    return {
        "issuer": issuer,
        "asset_id": asset_id,
        "requests": requests,
        "flags": flags,
        "actions_taken": [],
        "note": {
            "en": "Nothing has been sent or changed. Tasks and reminders are created only after you confirm them.",
            "hi": "कुछ भी भेजा या बदला नहीं गया है। काम और रिमाइंडर आपकी पुष्टि के बाद ही बनते हैं।",
        },
    }


REDACT = [
    (re.compile(r"\b\d{4}\s?\d{4}\s?\d{4}\b"), "[Aadhaar-like number]"),
    (re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b"), "[PAN-like number]"),
    (re.compile(r"\b\d{9,18}\b"), "[account-like number]"),
    (re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.]+\b"), "[email]"),
    (re.compile(r"(?<!\d)(?:\+91[\s-]?)?[6-9]\d{9}\b"), "[phone]"),
]


def redaction_preview(text: str) -> dict:
    """What would leave the device if the person chose optional external processing."""
    out = text
    hits = []
    for pat, label in REDACT:
        for mt in pat.finditer(out):
            hits.append({"label": label, "length": len(mt.group(0))})
        out = pat.sub(label, out)
    return {"redacted_text": out, "replacements": hits}
