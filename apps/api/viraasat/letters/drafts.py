"""Restrained reply templates. Placeholders stay visible until the family fills them in.

Drafts are for the family to preview, copy, print or download. Viraasat never
sends them. A grievance draft never names an escalation channel or a time
limit, because those must be checked on the institution's current pages first.
"""

from __future__ import annotations

TEMPLATES = {
    "en": {
        "acknowledgement": ("Acknowledging your letter", "I acknowledge your letter{ref}. I am gathering the items you listed and will reply with them."),
        "clarification": (
            "Request for clarification",
            "Thank you for your letter{ref}. Before I prepare the documents, could you please clarify the points below?",
        ),
        "status_follow_up": ("Status of the claim", "I am writing to ask about the status of the claim{ref}. The dates so far are listed below."),
        "missing_paperwork_response": ("Documents you requested", "As requested in your letter{ref}, I am enclosing the items listed below."),
        "grievance": (
            "Request for review of the claim",
            "I request a review of how the claim{ref} has been handled so far. The dates and items are listed below. I would be grateful for a written reply.",
        ),
    },
    "hi": {
        "acknowledgement": ("आपके पत्र की पावती", "मैं आपके पत्र{ref} की पावती देता/देती हूँ। मैं आपकी बताई चीज़ें जुटा रहा/रही हूँ और उनके साथ जवाब दूँगा/दूँगी।"),
        "clarification": ("स्पष्टीकरण का अनुरोध", "आपके पत्र{ref} के लिए धन्यवाद। दस्तावेज़ तैयार करने से पहले, कृपया नीचे दी गई बातें स्पष्ट करें।"),
        "status_follow_up": ("दावे की स्थिति", "मैं दावे{ref} की स्थिति जानने के लिए लिख रहा/रही हूँ। अब तक की तारीख़ें नीचे दी गई हैं।"),
        "missing_paperwork_response": ("आपके माँगे गए दस्तावेज़", "आपके पत्र{ref} के अनुसार, नीचे दी गई चीज़ें संलग्न हैं।"),
        "grievance": (
            "दावे की समीक्षा का अनुरोध",
            "मैं अनुरोध करता/करती हूँ कि अब तक दावे{ref} पर हुई कार्रवाई की समीक्षा की जाए। तारीख़ें और विवरण नीचे हैं। लिखित उत्तर के लिए आभारी रहूँगा/रहूँगी।",
        ),
    },
}

LABELS = {
    "en": {
        "to": "To",
        "subject": "Subject",
        "chronology": "Dates so far",
        "points": "Points",
        "attachments": "Enclosed",
        "resolution": "What I am asking for",
        "regards": "Yours sincerely",
        "name": "[Your name]",
        "contact": "[Your contact details]",
        "date": "[Date]",
        "check_channel": "[Before sending: check the institution's current grievance channel, any steps it requires first and any time limit on its official website.]",
        "not_sent": "Draft only. Viraasat does not send letters.",
    },
    "hi": {
        "to": "प्रति",
        "subject": "विषय",
        "chronology": "अब तक की तारीख़ें",
        "points": "बिंदु",
        "attachments": "संलग्न",
        "resolution": "मेरा अनुरोध",
        "regards": "भवदीय",
        "name": "[आपका नाम]",
        "contact": "[आपका संपर्क]",
        "date": "[तारीख़]",
        "check_channel": "[भेजने से पहले: संस्था की आधिकारिक वेबसाइट पर उसका मौजूदा शिकायत माध्यम, पहले के ज़रूरी कदम और समय-सीमा जाँच लें।]",
        "not_sent": "केवल मसौदा। विरासत पत्र नहीं भेजता।",
    },
}


def build(
    kind: str,
    lang: str,
    issuer: str,
    reference: str,
    chronology: list[dict],
    selected_requests: list[dict],
    attachments: list[str],
    requested_resolution: str,
    sender_name: str,
) -> dict:
    subject, opening = TEMPLATES[lang][kind]
    lab = LABELS[lang]
    ref = f" ({reference})" if reference else ""
    lines = [lab["date"], "", f"{lab['to']}: {issuer}", f"{lab['subject']}: {subject}{ref}", "", opening.format(ref=ref), ""]
    if chronology:
        lines.append(f"{lab['chronology']}:")
        for c in sorted(chronology, key=lambda x: str(x.get("date", ""))):
            lines.append(f"- {str(c.get('date', ''))[:10]}: {str(c.get('what', ''))[:200]}")
        lines.append("")
    if selected_requests:
        lines.append(f"{lab['points']}:")
        for i, r in enumerate(selected_requests, 1):
            lines.append(f"{i}. {str(r.get('text', ''))[:300]}")
        lines.append("")
    if attachments:
        lines.append(f"{lab['attachments']}:")
        lines += [f"- {a[:120]}" for a in attachments]
        lines.append("")
    if requested_resolution:
        lines.append(f"{lab['resolution']}: {requested_resolution[:400]}")
        lines.append("")
    if kind == "grievance":
        lines.append(lab["check_channel"])
        lines.append("")
    lines += [lab["regards"], sender_name or lab["name"], lab["contact"]]
    return {
        "kind": kind,
        "lang": lang,
        "subject": subject + ref,
        "body": "\n".join(lines),
        "sent": False,
        "note": lab["not_sent"],
        "placeholders": [p for p in (lab["date"], lab["name"], lab["contact"], lab["check_channel"]) if p in "\n".join(lines)],
    }
