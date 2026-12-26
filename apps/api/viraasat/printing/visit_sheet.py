"""A4 counter sheets for 'Plan my next visit'.

Rendered from the authoritative plan with WeasyPrint, which shapes Devanagari
correctly and embeds the fonts. Monochrome-safe. Redacted by default: no
amounts, no names, no account references and never any attached file.
"""

from __future__ import annotations

import html
from pathlib import Path

from ..engine import money

FONT_DIR = Path(__file__).resolve().parent / "fonts"

L = {
    "en": {
        "title": "Counter sheet",
        "for": "For",
        "printed": "Printed",
        "policy": "Policy",
        "evaluated": "Evaluated on",
        "status": "Where this stands",
        "next": "Next step",
        "why": "Why",
        "carry": "What to carry",
        "carry_note": "A tick means your family has prepared it. Only the institution can accept a document.",
        "unknown": "Still unknown",
        "ask": "Questions to ask at the counter",
        "forms": "Forms",
        "no_forms": "No form is named in the reviewed material.",
        "receipt": "Receipt and notes from this visit",
        "receipt_fields": [
            "Date of visit",
            "Name or desk of the officer",
            "Reference or acknowledgement number",
            "What they asked for",
            "Next date they mentioned (write who said it)",
        ],
        "appendix": "Evidence appendix",
        "publisher": "Publisher",
        "locator": "Where in the source",
        "checked": "Last checked",
        "review": "Review state",
        "link": "Link",
        "not_checked": "not checked",
        "footer": "Viraasat gives procedural guidance only. It is not legal or investment advice, it is not affiliated with any institution, and the institution decides every claim.",
        "redacted": "Redacted copy: names, amounts and account details are left out.",
        "one_of": "Any one of these",
        "alt_sets": "One complete set from these options",
        "optional": "Optional",
        "may_be_needed": "May be needed",
        "form_words": {
            "original": "original",
            "copy": "copy",
            "self_attested_copy": "self-attested copy",
            "original_and_copy": "original and a copy",
            "not_specified": "form not specified",
        },
        "status_words": {
            "supported_procedure": "Procedure found in reviewed material",
            "needs_information": "More information needed",
            "conflicting_evidence": "Answers disagree",
            "professional_review": "Needs the institution or a qualified professional",
            "coverage_unavailable": "No reviewed procedure available",
        },
        "figures": "Figures from the source",
        "lead_note": "Leads are not printed. Confirm them first.",
    },
    "hi": {
        "title": "काउंटर पर्ची",
        "for": "संस्था",
        "printed": "छापने की तारीख़",
        "policy": "नीति",
        "evaluated": "जाँच की तारीख़",
        "status": "स्थिति",
        "next": "अगला कदम",
        "why": "क्यों",
        "carry": "साथ ले जाएँ",
        "carry_note": "टिक का मतलब है कि आपके परिवार ने इसे तैयार किया है। दस्तावेज़ केवल संस्था ही स्वीकार कर सकती है।",
        "unknown": "अभी पता नहीं",
        "ask": "काउंटर पर पूछने के सवाल",
        "forms": "फ़ॉर्म",
        "no_forms": "समीक्षित सामग्री में किसी फ़ॉर्म का नाम नहीं है।",
        "receipt": "इस मुलाक़ात की रसीद और नोट्स",
        "receipt_fields": ["मुलाक़ात की तारीख़", "अधिकारी का नाम या काउंटर", "संदर्भ या पावती संख्या", "उन्होंने क्या माँगा", "उनकी बताई अगली तारीख़ (किसने कहा, लिखें)"],
        "appendix": "प्रमाण परिशिष्ट",
        "publisher": "प्रकाशक",
        "locator": "स्रोत में कहाँ",
        "checked": "आख़िरी जाँच",
        "review": "समीक्षा स्थिति",
        "link": "लिंक",
        "not_checked": "जाँच नहीं हुई",
        "footer": "विरासत केवल प्रक्रिया से जुड़ा मार्गदर्शन देता है। यह कानूनी या निवेश सलाह नहीं है, किसी संस्था से जुड़ा नहीं है, और हर दावे का फ़ैसला संस्था करती है।",
        "redacted": "संपादित प्रति: नाम, राशि और खाते का विवरण हटाया गया है।",
        "one_of": "इनमें से कोई एक",
        "alt_sets": "इन विकल्पों में से एक पूरा सेट",
        "optional": "वैकल्पिक",
        "may_be_needed": "शायद ज़रूरत पड़े",
        "form_words": {
            "original": "मूल",
            "copy": "प्रति",
            "self_attested_copy": "स्व-सत्यापित प्रति",
            "original_and_copy": "मूल और एक प्रति",
            "not_specified": "प्रकार नहीं बताया",
        },
        "status_words": {
            "supported_procedure": "समीक्षित सामग्री में प्रक्रिया मिली",
            "needs_information": "और जानकारी चाहिए",
            "conflicting_evidence": "जवाब आपस में मेल नहीं खाते",
            "professional_review": "संस्था या योग्य पेशेवर की ज़रूरत",
            "coverage_unavailable": "कोई समीक्षित प्रक्रिया उपलब्ध नहीं",
        },
        "figures": "स्रोत से राशियाँ",
        "lead_note": "सुराग छापे नहीं जाते। पहले उनकी पुष्टि करें।",
    },
}


def t(loc: dict | None, lang: str) -> str:
    if not loc:
        return ""
    return loc.get(lang) or loc.get("en") or ""


def e(s) -> str:
    return html.escape(str(s or ""), quote=True)


CSS = """
@font-face { font-family: 'VLatin'; src: url('{fonts}/NotoSans-Regular.ttf'); }
@font-face { font-family: 'VLatin'; src: url('{fonts}/NotoSans-Bold.ttf'); font-weight: bold; }
@font-face { font-family: 'VDeva'; src: url('{fonts}/NotoSansDevanagari-Regular.ttf'); }
@font-face { font-family: 'VDeva'; src: url('{fonts}/NotoSansDevanagari-Bold.ttf'); font-weight: bold; }
@font-face { font-family: 'VSerifLatin'; src: url('{fonts}/NotoSerif-Bold.ttf'); font-weight: bold; }
@font-face { font-family: 'VSerifDeva'; src: url('{fonts}/NotoSerifDevanagari-Bold.ttf'); font-weight: bold; }
@page { size: A4; margin: 16mm 15mm 18mm 15mm;
  @bottom-left { content: "{footer}"; font: 7.5pt VLatin, VDeva; color: #333; width: 150mm; }
  @bottom-right { content: counter(page) " / " counter(pages); font: 8pt VLatin, VDeva; } }
body { font-family: VLatin, VDeva; font-size: 10.5pt; line-height: 1.45; color: #111; }
h1, h2, h3 { font-family: VSerifLatin, VSerifDeva, VLatin, VDeva; font-weight: bold; margin: 0 0 4pt; }
h1 { font-size: 16pt; } h2 { font-size: 12.5pt; margin-top: 10pt; border-bottom: 1.2pt solid #111; padding-bottom: 2pt; }
h3 { font-size: 10.5pt; margin-top: 8pt; }
.mark { font-family: VSerifLatin, VSerifDeva; font-weight: bold; font-size: 11pt; letter-spacing: .5pt; }
.meta { font-size: 8.5pt; color: #333; }
.watermark { position: fixed; top: 105mm; left: 0; width: 180mm; text-align: center; transform: rotate(-30deg); font-size: 30pt; color: #bbb; font-weight: bold; z-index: -1; }
.banner { border: 1.5pt solid #111; padding: 4pt 6pt; font-weight: bold; margin: 6pt 0; }
.claim { page-break-inside: auto; break-after: page; }
.claim:last-of-type { break-after: auto; }
ul.check { list-style: none; padding: 0; margin: 2pt 0; }
ul.check li { padding: 2pt 0 2pt 18pt; position: relative; break-inside: avoid; }
ul.check li:before { content: "☐"; position: absolute; left: 0; font-size: 12pt; line-height: 1; }
ul.check li.done:before { content: "☑"; }
.group-label { font-size: 9pt; font-weight: bold; margin-top: 4pt; }
.small { font-size: 8.5pt; color: #333; }
.box { border: 1pt solid #111; padding: 4pt 6pt; margin: 4pt 0; break-inside: avoid; }
.receipt div { border-bottom: 0.8pt solid #555; height: 16pt; margin: 2pt 0 6pt; }
.appendix { break-before: page; }
table { border-collapse: collapse; width: 100%; font-size: 8.5pt; }
td, th { border: 0.6pt solid #444; padding: 3pt; vertical-align: top; text-align: left; }
a { color: #111; }
"""


def render_html(
    plan: dict,
    gathering: dict,
    institution_id: str,
    lang: str = "en",
    redacted: bool = True,
    include_appendix: bool = True,
    receipt_space: bool = True,
    printed_on: str = "",
    asset_ids=None,
) -> str:
    S = L[lang]
    results = [r for r in plan["results"] if r["institution_id"] == institution_id and (asset_ids is None or r["asset_id"] in asset_ids)]
    statuses = {i["key"]: i["status"] for i in gathering["items"]}
    sample = plan["policy"]["sample"]
    parts = [
        "<!doctype html><html lang='",
        "hi" if lang == "hi" else "en",
        "'><head><meta charset='utf-8'><title>",
        e(S["title"]),
        "</title><style>",
        CSS.replace("{fonts}", FONT_DIR.as_uri()).replace("{footer}", S["footer"].replace('"', "'")),
        "</style></head><body>",
    ]
    if sample:
        parts.append(f"<div class='watermark'>{e(t(plan['policy']['watermark'], lang))}</div>")
    parts.append(f"<div class='mark'>Viraasat · विरासत</div><h1>{e(S['title'])}</h1>")
    parts.append(
        f"<div class='meta'>{e(S['printed'])}: {e(printed_on)} · {e(S['policy'])}: {e(plan['policy']['release_id'])} {e(plan['policy']['version'])} ({e(plan['policy']['status'])}) · {e(S['evaluated'])}: {e(plan['evaluated_on'])}</div>"
    )
    if sample:
        parts.append(f"<div class='banner'>{e(t(plan['policy']['watermark'], lang))}</div>")
    if redacted:
        parts.append(f"<div class='small'>{e(S['redacted'])}</div>")
    for r in results:
        parts.append("<section class='claim'>")
        parts.append(f"<h2>{e(t(r['title'], lang))}</h2>")
        parts.append(
            f"<div class='box'><b>{e(S['status'])}:</b> {e(S['status_words'][r['status']])}<br><b>{e(S['next'])}:</b> {e(t(r['next_action'], lang))}<br><b>{e(S['why'])}:</b> {e(t(r['reason'], lang))}</div>"
        )
        if r["checklist"]:
            parts.append(f"<h3>{e(S['carry'])}</h3><div class='small'>{e(S['carry_note'])}</div>")
            for g in r["checklist"]:
                if g["state"] == "not_needed":
                    continue
                label = {"any_one_of": S["one_of"], "alternative_sets": S["alt_sets"], "optional": S["optional"]}.get(g["type"])
                if g["state"] == "may_be_needed":
                    label = S["may_be_needed"]
                if g.get("label"):
                    label = t(g["label"], lang)
                if label:
                    parts.append(f"<div class='group-label'>{e(label)}</div>")
                parts.append("<ul class='check'>")
                for si, s in enumerate(g["sets"]):
                    for it in s:
                        done = statuses.get(it["key"]) in ("have_paper", "attached", "checked")
                        prefix = f"[{si + 1}] " if g["type"] == "alternative_sets" else ""
                        parts.append(
                            f"<li class='{'done' if done else ''}'>{e(prefix)}{e(t(it['name'], lang))} <span class='small'>({e(S['form_words'].get(it['form'], it['form']))})</span></li>"
                        )
                parts.append("</ul>")
        unknown = r.get("questions_for_family") or []
        if unknown:
            parts.append(f"<h3>{e(S['unknown'])}</h3><ul>")
            for q in unknown:
                parts.append(f"<li>{e(t(q['text'], lang))}</li>")
            parts.append("</ul>")
        if r.get("questions_for_institution"):
            parts.append(f"<h3>{e(S['ask'])}</h3><ul class='check'>")
            for q in r["questions_for_institution"]:
                parts.append(f"<li>{e(t(q['text'], lang))}</li>")
            parts.append("</ul>")
        parts.append(f"<h3>{e(S['forms'])}</h3>")
        if r["forms"]:
            parts.append("<ul>")
            for f in r["forms"]:
                link = f" — {e(f['url'])}" if f.get("url") else ""
                parts.append(f"<li>{e(t(f['name'], lang))}{' · ' + e(f['version']) if f.get('version') else ''}{link}</li>")
            parts.append("</ul>")
        else:
            parts.append(f"<div class='small'>{e(S['no_forms'])}</div>")
        if r.get("figures"):
            parts.append(f"<h3>{e(S['figures'])}</h3><ul>")
            for f in r["figures"]:
                amount = money.format_paise(f["paise"], devanagari=False) if f.get("paise") is not None else ""
                parts.append(f"<li>{e(t(f['label'], lang))}: {e(amount)}</li>")
            parts.append("</ul>")
        if receipt_space:
            parts.append(f"<h3>{e(S['receipt'])}</h3><div class='receipt'>")
            for field in S["receipt_fields"]:
                parts.append(f"<span class='small'>{e(field)}</span><div></div>")
            parts.append("</div>")
        parts.append("</section>")
    if include_appendix:
        parts.append(
            f"<section class='appendix'><h2>{e(S['appendix'])}</h2><table><tr><th>{e(S['publisher'])}</th><th>{e(S['locator'])}</th><th>{e(S['checked'])}</th><th>{e(S['review'])}</th><th>{e(S['link'])}</th></tr>"
        )
        seen = set()
        for r in results:
            for s in r["sources"]:
                if s["id"] in seen:
                    continue
                seen.add(s["id"])
                expl = t(s.get("explanation"), lang)
                parts.append(
                    f"<tr><td><b>{e(s['publisher'])}</b><br>{e(s['title'])}<br><span class='small'>{e(expl)}</span></td><td>{e(s.get('locator'))}</td>"
                    f"<td>{e(s.get('last_checked') or S['not_checked'])}</td><td>{e(s['review_state'])}</td><td>{e(s.get('url') or '—')}</td></tr>"
                )
        parts.append("</table></section>")
    parts.append("</body></html>")
    return "".join(parts)


def render_pdf(html_text: str) -> bytes:
    from weasyprint import HTML

    return HTML(string=html_text, base_url=str(FONT_DIR)).write_pdf()
