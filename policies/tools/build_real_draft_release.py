"""Build the real-institution DRAFT release from recorded research.

Status stays "draft". Nothing here has been reviewed by a person, so the
engine shows no procedure from it: it only explains that review is missing
and offers safe questions. A coding agent cannot approve this release.

Research log (2026-12-26, from the build environment):
* ICICI Bank deceased claim page: retrieved. Content recorded below as an
  original summary for a reviewer to verify against the page. No passage is
  quoted because verbatim text and reproduction terms were not checked.
* SBI claim forms PDF and HDFC Bank process PDF: not retrievable from the
  build environment (connection refused by the network policy / site error).
  Recorded as inaccessible with no check date. Their rules are research
  targets only.
* RBI Commercial Banks (Responsible Business Conduct) Directions, 2025:
  page retrieved, but the part of the page holding the deceased-claims
  annexes could not be read. Only the title, date and the definition of
  "accounts with survivorship clause" (para 4(1)) were seen.

Run:  python policies/tools/build_real_draft_release.py
"""

from __future__ import annotations

import json
from pathlib import Path

import real_categories as RC

OUT = Path(__file__).resolve().parents[1] / "releases" / "in-banks-2026.0-draft.json"
CHECKED = "2026-12-26"


def T(en, hi=None, hl=None):
    return {"en": en, **({"hi": hi} if hi else {}), **({"hi-Latn": hl} if hl else {})}


def build():
    icici_page = "https://www.icici.bank.in/deceased-claim-policy-and-forms"
    citations = [
        {
            "id": "c-icici-claims-page",
            "publisher": "ICICI Bank",
            "title": "Deceased Depositors Policy and Deceased Claim Forms",
            "url": icici_page,
            "locator": "Section 'Deceased Claim Forms' (table of cases and annexures)",
            "effective_date": None,
            "last_checked": CHECKED,
            "check_status": "checked",
            "review_state": "unreviewed",
            "passage_permission": "original_explanation",
            "explanation": T(
                "Viraasat's summary for a reviewer to verify: the page lists separate document sets for claims with a nominee or survivorship clause (Annexure 1), "
                "claims with legal representation (Annexure 2 with a succession certificate, letter of administration or court order), and claims without "
                "nomination or representation, which differ above and below an amount stated on the page."
            ),
            "check_note": "Retrieved through an automated fetch that returned a summary, not the raw page. A reviewer must read the page itself.",
        },
        {
            "id": "c-icici-policy-pdf",
            "publisher": "ICICI Bank",
            "title": "Deceased Depositors Policy (PDF linked from the claims page)",
            "url": icici_page,
            "locator": "Linked 'Deceased Depositors Policy' document",
            "effective_date": None,
            "last_checked": None,
            "check_status": "pending",
            "review_state": "unreviewed",
            "passage_permission": "original_explanation",
            "check_note": "The PDF itself was not read. Its link must be followed from the claims page during review.",
        },
        {
            "id": "c-rbi-rbc-directions-2025",
            "publisher": "Reserve Bank of India",
            "title": "Reserve Bank of India (Commercial Banks – Responsible Business Conduct) Directions, 2025",
            "url": "https://rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13140",
            "locator": "Para 4(1) definition of accounts with survivorship clause; annexes on settlement of claims not yet read",
            "effective_date": None,
            "last_checked": CHECKED,
            "check_status": "checked",
            "review_state": "unreviewed",
            "passage_permission": "original_explanation",
            "explanation": T(
                "Viraasat's summary: the Directions define accounts with a survivorship clause as joint accounts styled 'either or survivor' or similar."
            ),
            "check_note": "Only part of the page was readable. The deceased-claims annexes remain to be researched.",
        },
        {
            "id": "c-sbi-claim-forms",
            "publisher": "State Bank of India",
            "title": "Revised deceased claim forms for deposits and safe deposit lockers (PDF)",
            "url": "https://sbi.bank.in/documents/16012/22770835/18122025_Revised%2BDeceased%2BClaim%2BForms%2Bfor%2BDeposits%2Band%2BSafe%2BDeposit%2BLockers.pdf/719e7408-ed57-a359-2c33-ccb12ba6d362?download=true&t=1766040111244&version=1.0",
            "locator": None,
            "effective_date": None,
            "last_checked": None,
            "check_status": "inaccessible",
            "review_state": "unreviewed",
            "passage_permission": "original_explanation",
            "check_note": "Not retrievable from the build environment on 2026-12-26.",
        },
        {
            "id": "c-hdfc-process",
            "publisher": "HDFC Bank",
            "title": "Deceased claim process for CASA and deposits (PDF)",
            "url": "https://www.hdfc.bank.in/content/dam/hdfcbankpws/in/en/personal-banking/discover-products/our-corporate-commitment/Deceased_Claim_Process_CASA_and_Deposits.pdf",
            "locator": None,
            "effective_date": None,
            "last_checked": None,
            "check_status": "inaccessible",
            "review_state": "unreviewed",
            "passage_permission": "original_explanation",
            "check_note": "Not retrievable from the build environment on 2026-12-26.",
        },
    ]
    docs = {
        "death-certificate": {"name": T("Death certificate", "मृत्यु प्रमाण पत्र"), "form": "not_specified", "concerns": "deceased"},
        "claimant-kyc": {"name": T("Claimant's KYC documents", "दावेदार के KYC दस्तावेज़"), "form": "not_specified", "concerns": "claimant"},
        "icici-annex-1": {"name": T("ICICI Annexure 1 claim form (nominee or survivor)"), "form": "original", "concerns": "claimant"},
        "icici-annex-2": {"name": T("ICICI Annexure 2 claim form (no nominee or survivor)"), "form": "original", "concerns": "claimant"},
        "icici-annex-3": {"name": T("ICICI Annexure 3 bond of indemnity"), "form": "original", "concerns": "claimant"},
        "icici-annex-4": {"name": T("ICICI Annexure 4 disclaimer from non-claimant heirs"), "form": "original", "concerns": "other_heirs"},
        "icici-annex-5": {"name": T("ICICI Annexure 5 declaration about legal heirs by an independent person"), "form": "original", "concerns": "other"},
        "icici-annex-10": {"name": T("ICICI Annexure 10 acknowledgement"), "form": "original", "concerns": "claimant"},
        "icici-annex-16": {"name": T("ICICI Annexure 16 no-objection from legal heirs for premature closure"), "form": "original", "concerns": "other_heirs"},
        "legal-heir-certificate": {"name": T("Legal heir certificate", "उत्तराधिकारी प्रमाण पत्र"), "form": "not_specified", "concerns": "claimant"},
        "succession-certificate": {"name": T("Succession certificate", "उत्तराधिकार प्रमाण पत्र"), "form": "not_specified", "concerns": "claimant"},
        "letters-of-administration": {"name": T("Letters of administration", "प्रशासन पत्र"), "form": "not_specified", "concerns": "claimant"},
        "court-order": {"name": T("Court order", "अदालती आदेश"), "form": "not_specified", "concerns": "claimant"},
    }
    cite = ["c-icici-claims-page"]
    rules = []
    for cat, prods in (("bank_savings", ["savings", "current", "account_unspecified"]), ("deposit", ["fixed_deposit", "recurring_deposit"])):
        common = {
            "institution": "icici",
            "category": cat,
            "products": prods,
            "applies_from": "2026-01-01",
            "applies_to": None,
            "review_state": "draft",
            "citations": cite,
        }
        rules += [
            {
                **common,
                "id": f"icici-{cat}-nominee-or-survivor",
                "priority": 10,
                "conditions": {
                    "op": "any",
                    "of": [
                        {"op": "present", "fact": "nomination"},
                        {
                            "op": "all",
                            "of": [
                                {"op": "eq", "fact": "holding", "value": "joint"},
                                {
                                    "op": "in",
                                    "fact": "operating_mandate",
                                    "values": ["either_or_survivor", "former_or_survivor", "latter_or_survivor", "anyone_or_survivor"],
                                },
                            ],
                        },
                    ],
                },
                "outcome": {
                    "status": "supported_procedure",
                    "claimant": "nominee",
                    "next_action": T("Draft: nominee or survivor applies on Annexure 1 at {institution}."),
                    "reason": T("Draft research summary, not reviewed."),
                },
                "document_groups": [{"type": "all_of", "items": ["icici-annex-1", "death-certificate", "claimant-kyc", "icici-annex-10"]}]
                + (
                    [{"type": "conditional", "when": {"op": "present", "fact": "early_closure_requested"}, "items": ["icici-annex-16"]}]
                    if cat == "deposit"
                    else []
                ),
                "research_notes": "Order between nominee and survivorship routes for joint accounts needs review.",
            },
            {
                **common,
                "id": f"icici-{cat}-legal-representation",
                "priority": 20,
                "conditions": {"op": "all", "of": [{"op": "absent", "fact": "nomination"}, {"op": "present", "fact": "representation"}]},
                "outcome": {
                    "status": "supported_procedure",
                    "claimant": "legal_representative",
                    "next_action": T("Draft: claim with the court document on Annexure 2 at {institution}."),
                    "reason": T("Draft research summary, not reviewed."),
                },
                "document_groups": [
                    {"type": "all_of", "items": ["icici-annex-2", "death-certificate", "claimant-kyc", "icici-annex-10"]},
                    {"type": "alternative_sets", "sets": [["succession-certificate"], ["letters-of-administration"], ["court-order"]]},
                ],
            },
            {
                **common,
                "id": f"icici-{cat}-no-representation-up-to-threshold",
                "priority": 30,
                "conditions": {
                    "op": "all",
                    "of": [
                        {"op": "absent", "fact": "nomination"},
                        {"op": "absent", "fact": "representation"},
                        {"op": "amount_lte", "figure": "fig-icici-threshold"},
                    ],
                },
                "outcome": {
                    "status": "supported_procedure",
                    "claimant": "legal_heir",
                    "next_action": T("Draft: simplified claim on Annexure 2 with indemnity at {institution}."),
                    "reason": T("Draft research summary, not reviewed."),
                },
                "document_groups": [
                    {"type": "all_of", "items": ["icici-annex-2", "death-certificate", "claimant-kyc", "icici-annex-3", "icici-annex-10"]},
                    {"type": "optional", "items": ["icici-annex-4"]},
                    {"type": "alternative_sets", "sets": [["legal-heir-certificate"], ["icici-annex-5"]]},
                ],
                "figures": ["fig-icici-threshold"],
                "research_notes": "Whether the amount is per account or across accounts, and on which date, is not confirmed. Do not approve until resolved.",
            },
        ]
    citations += RC.CITATIONS
    docs.update(RC.DOCS)
    rules += RC.rules()
    return {
        "schema": "viraasat.policy-release/1",
        "release_id": "in-banks-2026.0-draft",
        "version": "2026.0.0-draft",
        "mode": "real",
        "status": "draft",
        "jurisdiction": "IN",
        "title": T("Named institutions · research draft (not reviewed)", "नामित संस्थाएँ · शोध मसौदा (समीक्षा नहीं हुई)"),
        "authors": ["viraasat-build-agent"],
        "approvals": [],
        "verification": {"last_full_review": None, "max_age_days": 180},
        "institutions": [
            {"id": "sbi", "name": T("State Bank of India", "भारतीय स्टेट बैंक"), "research_status": "source_inaccessible", "categories": ["bank_savings", "deposit"], "citations": ["c-sbi-claim-forms"]},
            {"id": "hdfc", "name": T("HDFC Bank", "एचडीएफसी बैंक"), "research_status": "source_inaccessible", "categories": ["bank_savings", "deposit"], "citations": ["c-hdfc-process"]},
            {
                "id": "icici",
                "name": T("ICICI Bank", "आईसीआईसीआई बैंक"),
                "research_status": "draft_awaiting_review",
                "categories": ["bank_savings", "deposit"],
                "citations": ["c-icici-claims-page", "c-icici-policy-pdf"],
            },
        ]
        + RC.INSTITUTIONS,
        "citations": citations,
        "figures": {
            "fig-icici-threshold": {
                "paise": 2_00_00_000_00,
                "kind": "institution_threshold",
                "institution": "icici",
                "label": T("ICICI Bank amount separating the two no-representation document sets (draft, basis unconfirmed)"),
                "citations": cite,
            },
            **RC.FIGURES,
        },
        "aggregates": {},
        "documents": docs,
        "forms": {},
        "rules": rules,
    }


if __name__ == "__main__":
    OUT.write_text(json.dumps(build(), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {OUT}")
