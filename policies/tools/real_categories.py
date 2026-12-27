"""Research drafts for real institutions beyond banks (status: draft, not reviewed).

Research log, 2026-12-26/27, from the build environment. Every page below was read
through an automated fetch that returns a summary written by another model, not the
raw page. Nothing here is a quotation, and every figure must be checked by a person
against the page itself before any review. A coding agent cannot approve these rules.

* LIC claims page: read (summary). Lists Claim Form A (download named form 3783),
  death register extract, age proof if not admitted, title evidence when the policy
  is not nominated or assigned, and the original policy. Early claims: contact the
  servicing branch; the extra requirements are not listed on the page.
* EPFO home page: not retrievable (client error). EDLI manual (CBT 236th meeting,
  30.11.2024): read in part (first 100,000 of 120,000 characters). Composite Claim
  Form covers Forms 20, 10-D and 5(IF); employer attestation field; nominee first,
  then family members. Pension manual (dated 15-11-2024): read in part; order of
  family pension (spouse with children, orphans, nominee, dependent parents). The
  claim documents chapter was not reached.
* SEBI circular HO/38/13/11(14)2026-MIRSD-POD/I/17111/2026 dated 23 July 2026 on
  transmission of securities: PDF read (summary). Thresholds as summarised: demat
  QTP 30 thousand and simplified up to 30 lakh rupees; physical 10 thousand and
  10 lakh. These figures must be checked against the PDF before use.
* AMFI death-of-unitholder page: read (summary). Lists FORM-1 to FORM-4 and
  annexures; points to a ready reckoner (August 2026) that was not read.
* CDSL transmission FAQ PDF: refused (robots). India Post claim form: refused
  (robots). PIB release on NFBS (28 July 2026): read, but gives only state-level
  totals, not individual eligibility or amounts.
"""

from __future__ import annotations

CHECKED = "2026-12-27"
NOTE = "Read through an automated fetch that returned a summary, not the raw page. A reviewer must read the source itself."


def T(en, hi=None, hl=None):
    return {"en": en, **({"hi": hi} if hi else {}), **({"hi-Latn": hl} if hl else {})}


def _c(cid, publisher, title, url, locator, explanation, status="checked", note=NOTE, effective=None):
    checked = status == "checked"
    return {
        "id": cid,
        "publisher": publisher,
        "title": title,
        "url": url,
        "locator": locator,
        "effective_date": effective,
        "last_checked": CHECKED if checked else None,
        "check_status": status,
        "review_state": "unreviewed",
        "passage_permission": "original_explanation",
        **({"explanation": T(explanation)} if explanation else {}),
        "check_note": note,
    }


SEBI_PDF = "https://www.sebi.gov.in/sebi_data/attachdocs/jul-2026/1784869499027.pdf"

CITATIONS = [
    _c(
        "c-lic-claims",
        "Life Insurance Corporation of India",
        "Claims settlement requirements",
        "https://licindia.in/en/claims-settlement-requirements",
        "Death claim section",
        "Viraasat's summary for a reviewer to verify: Claim Form A, a death register extract, the original policy, age proof if age was not admitted, and evidence of title when the policy is not nominated, assigned or under the Married Women's Property Act. For a death within three years of the risk date or revival, the page says to contact the servicing branch.",
    ),
    _c(
        "c-epfo-edli-manual",
        "Employees' Provident Fund Organisation",
        "Manual of Accounting Procedure on the EDLI Scheme, 1976 (revised, CBT 236th meeting, 30.11.2024)",
        "https://pdunass.epfo.gov.in/wp-content/uploads/pdunass-documents/research/manuals/edli-manual.pdf",
        "Sections 4.1 to 5.4",
        "Viraasat's summary for a reviewer to verify: death claims use Form 5(IF) or the Composite Claim Form, which also covers Form 20 and Form 10-D; a valid nomination comes first, otherwise family members in equal shares with stated exclusions; the form has an employer attestation field.",
        note=NOTE + " Only the first 100,000 of about 120,000 characters were read.",
    ),
    _c(
        "c-epfo-pension-manual",
        "Employees' Provident Fund Organisation",
        "Pension manual (dated 15-11-2024)",
        "https://pdunass.epfo.gov.in/wp-content/uploads/pdunass-documents/research/manuals/pension-manual.pdf",
        "Paras 2.9 to 2.13",
        "Viraasat's summary for a reviewer to verify: widow or widower pension with children's pension, then orphan pension, then nominee pension where there is no eligible family, then dependent parent pension.",
        note=NOTE + " The claim documents chapter was not reached.",
    ),
    _c(
        "c-epfo-home",
        "Employees' Provident Fund Organisation",
        "EPFO home page",
        "https://www.epfo.gov.in/",
        None,
        None,
        status="inaccessible",
        note="Not retrievable from the build environment on 2026-12-27 (client error).",
    ),
    _c(
        "c-sebi-transmission-2026",
        "Securities and Exchange Board of India",
        "Simplification and standardisation of the framework for transmission of securities (circular dated 23 July 2026)",
        SEBI_PDF,
        "Paras 3, 4, 6 and 7",
        "Viraasat's summary for a reviewer to verify: a nominee files the transmission request with the client master list, a death certificate and the statement of holding; a surviving joint holder needs only the death certificate; legal heirs without a nominee follow one of three routes by value, with an indemnity and an affidavit-cum-no-objection in the middle band and a court or authority document above it. The intermediary is asked to finish within 21 days of complete documents.",
        effective="2026-08-22",
    ),
    _c(
        "c-amfi-death",
        "Association of Mutual Funds in India",
        "Transmission on death of unitholder",
        "https://www.amfiindia.com/investor/become-mf-distributor?zoneName=deathOfUnitHolder",
        "Forms list",
        "Viraasat's summary for a reviewer to verify: the page lists standard transmission forms and annexures (indemnity, affidavit-cum-no-objection, bank attestation) and points to a documents ready reckoner that was not read.",
    ),
    _c(
        "c-cdsl-faq",
        "Central Depository Services (India) Limited",
        "Demat the CDSL way, part IX: Transmission (FAQ, 2025)",
        "https://www.cdslindia.com/downloads/Investors/FAQs/09%20Demat%20CDSL%20Way%20-%20IX%20-%20Transmission%20-2025.pdf",
        None,
        None,
        status="inaccessible",
        note="Refused by the site's robots rules on 2026-12-27. Not read.",
    ),
    _c(
        "c-indiapost-form",
        "India Post",
        "Application for settlement of deceased claim case",
        "https://www.indiapost.gov.in/api/documents/file/application-for-settlement-of-deceased-claim-case-20250816-7be2c7",
        None,
        None,
        status="inaccessible",
        note="Refused by the site's robots rules on 2026-12-27. Not read.",
    ),
    _c(
        "c-pib-nfbs",
        "Press Information Bureau (Ministry of Rural Development)",
        "Release on the National Family Benefit Scheme, 28 July 2026",
        "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2290671&lang=2&reg=48",
        "Lok Sabha written reply",
        "Viraasat's summary: the release gives state-wise funds and beneficiary caps only. It does not state individual eligibility, the amount per family or how to apply.",
        note=NOTE + " Not enough to describe a procedure.",
    ),
]

INSTITUTIONS = [
    {
        "id": "lic",
        "name": T("Life Insurance Corporation of India", "भारतीय जीवन बीमा निगम"),
        "categories": ["life_insurance"],
        "research_status": "draft_awaiting_review",
        "citations": ["c-lic-claims"],
    },
    {
        "id": "epfo",
        "name": T("Employees' Provident Fund Organisation", "कर्मचारी भविष्य निधि संगठन"),
        "categories": ["epf_pension"],
        "research_status": "draft_awaiting_review",
        "citations": ["c-epfo-edli-manual", "c-epfo-pension-manual", "c-epfo-home"],
    },
    {
        "id": "cdsl-dp",
        "name": T("A depository participant holding the account on CDSL", "CDSL पर खाता रखने वाला डिपॉज़िटरी प्रतिभागी"),
        "categories": ["demat"],
        "research_status": "draft_awaiting_review",
        "citations": ["c-sebi-transmission-2026", "c-cdsl-faq"],
    },
    {
        "id": "nsdl-dp",
        "name": T("A depository participant holding the account on NSDL", "NSDL पर खाता रखने वाला डिपॉज़िटरी प्रतिभागी"),
        "categories": ["demat"],
        "research_status": "draft_awaiting_review",
        "citations": ["c-sebi-transmission-2026"],
    },
    {
        "id": "amc-statement",
        "name": T("A mutual fund house (units held as a statement account)", "म्यूचुअल फ़ंड हाउस (खाता विवरण वाली यूनिट)"),
        "categories": ["mutual_fund"],
        "research_status": "draft_awaiting_review",
        "citations": ["c-sebi-transmission-2026", "c-amfi-death"],
    },
    {
        "id": "indiapost",
        "name": T("India Post", "भारतीय डाक"),
        "categories": ["post_office"],
        "research_status": "source_inaccessible",
        "citations": ["c-indiapost-form"],
    },
    {
        "id": "nfbs",
        "name": T(
            "National Family Benefit Scheme (through the state's social welfare office)", "राष्ट्रीय पारिवारिक लाभ योजना (राज्य के समाज कल्याण कार्यालय के ज़रिए)"
        ),
        "categories": ["government_benefit"],
        "role": "administrator",
        "research_status": "research_pending",
        "citations": ["c-pib-nfbs"],
    },
]

FIGURES = {
    "fig-sebi-demat-simplified": {
        "paise": 30_00_000_00,
        "kind": "institution_threshold",
        "label": T("Simplified documents limit for demat holdings, as summarised from the SEBI circular (unchecked)"),
        "citations": ["c-sebi-transmission-2026"],
    },
    "fig-sebi-demat-qtp": {
        "paise": 30_000_00,
        "kind": "institution_threshold",
        "label": T("Lowest-value route limit for demat holdings, as summarised from the SEBI circular (unchecked)"),
        "citations": ["c-sebi-transmission-2026"],
    },
}

DOCS = {
    "lic-claim-form-a": {"name": T("LIC Claim Form A (claimant's statement)"), "form": "original", "concerns": "claimant"},
    "death-register-extract": {"name": T("Certified extract from the death register"), "form": "not_specified", "concerns": "deceased"},
    "policy-document": {"name": T("Original policy document"), "form": "original", "concerns": "account"},
    "age-proof-deceased": {"name": T("Proof of age of the person who died (if not already admitted)"), "form": "not_specified", "concerns": "deceased"},
    "title-evidence": {"name": T("Evidence of title to the estate (such as a succession certificate)"), "form": "not_specified", "concerns": "claimant"},
    "epfo-composite-claim-form": {"name": T("EPFO Composite Claim Form (death)"), "form": "original", "concerns": "claimant"},
    "joint-photo-claimants": {"name": T("Joint photograph of all claimants"), "form": "original", "concerns": "claimant"},
    "children-birth-proof": {"name": T("Date of birth proof of children claiming pension"), "form": "not_specified", "concerns": "claimant"},
    "cancelled-cheque": {"name": T("Cancelled cheque or attested first page of the bank passbook"), "form": "not_specified", "concerns": "claimant"},
    "transmission-request": {"name": T("Standard transmission request form"), "form": "original", "concerns": "claimant"},
    "client-master-list": {"name": T("Client master list of the claimant's own demat account"), "form": "not_specified", "concerns": "claimant"},
    "statement-of-holding": {"name": T("Statement of account or holding of the deceased"), "form": "not_specified", "concerns": "account"},
    "indemnity-notarised": {"name": T("Notarised indemnity bond"), "form": "original", "concerns": "claimant"},
    "affidavit-noc-heirs": {"name": T("Notarised affidavit-cum-no-objection from all legal heirs"), "form": "original", "concerns": "other_heirs"},
}


def rules():
    draft = {"applies_from": "2026-01-01", "applies_to": None, "review_state": "draft"}
    R = lambda **kw: {**draft, **kw}  # noqa: E731
    DRAFT_REASON = T("Draft research summary, not reviewed.")
    lic_prods = ["term", "endowment", "money_back", "ulip", "policy_unspecified"]
    out = [
        R(
            id="lic-nominee",
            institution="lic",
            category="life_insurance",
            products=lic_prods,
            priority=20,
            citations=["c-lic-claims"],
            conditions={
                "op": "all",
                "of": [{"op": "present", "fact": "nomination"}, {"op": "detail_eq", "detail": "policy_age_band", "value": "3_years_or_more"}],
            },
            outcome={
                "status": "supported_procedure",
                "claimant": "nominee",
                "next_action": T("Draft: the nominee files Claim Form A with the death register extract and the original policy at {institution}."),
                "reason": DRAFT_REASON,
            },
            document_groups=[
                {"type": "all_of", "items": ["lic-claim-form-a", "death-register-extract", "policy-document"]},
                {"type": "optional", "items": ["age-proof-deceased"]},
            ],
            research_notes="The page names Claim Form A without a number; the download is named form 3783. Confirm before review.",
        ),
        R(
            id="lic-early-claim",
            institution="lic",
            category="life_insurance",
            products=lic_prods,
            priority=15,
            citations=["c-lic-claims"],
            conditions={"op": "detail_eq", "detail": "policy_age_band", "value": "under_3_years"},
            outcome={
                "status": "needs_information",
                "next_action": T("Draft: ask the servicing branch of {institution} for the extra requirements for a claim within three years."),
                "reason": DRAFT_REASON,
            },
            document_groups=[],
            research_notes="The page does not list the extra requirements for early claims.",
        ),
        R(
            id="lic-no-nominee",
            institution="lic",
            category="life_insurance",
            products=lic_prods,
            priority=30,
            citations=["c-lic-claims"],
            conditions={"op": "absent", "fact": "nomination"},
            outcome={
                "status": "supported_procedure",
                "claimant": "legal_representative",
                "handoff": "professional",
                "next_action": T("Draft: {institution} asks for evidence of title to the estate when the policy is not nominated or assigned."),
                "reason": DRAFT_REASON,
            },
            document_groups=[{"type": "all_of", "items": ["lic-claim-form-a", "death-register-extract", "policy-document", "title-evidence"]}],
        ),
        R(
            id="epfo-pf-edli",
            institution="epfo",
            category="epf_pension",
            products=["provident_fund", "linked_insurance"],
            priority=20,
            citations=["c-epfo-edli-manual"],
            conditions={"op": "present", "fact": "nomination"},
            outcome={
                "status": "supported_procedure",
                "claimant": "nominee",
                "next_action": T("Draft: the nominee files the Composite Claim Form (death), attested by the employer, at {institution}."),
                "reason": DRAFT_REASON,
            },
            document_groups=[{"type": "all_of", "items": ["epfo-composite-claim-form", "death-certificate", "joint-photo-claimants", "cancelled-cheque"]}],
            research_notes="Online filing and Aadhaar-linked routes were not researched. The manual section on documents was read only in part.",
        ),
        R(
            id="epfo-pf-family",
            institution="epfo",
            category="epf_pension",
            products=["provident_fund", "linked_insurance"],
            priority=30,
            citations=["c-epfo-edli-manual"],
            conditions={"op": "absent", "fact": "nomination"},
            outcome={
                "status": "supported_procedure",
                "claimant": "legal_heir",
                "next_action": T("Draft: family members file the Composite Claim Form (death) together at {institution}."),
                "reason": DRAFT_REASON,
            },
            document_groups=[{"type": "all_of", "items": ["epfo-composite-claim-form", "death-certificate", "joint-photo-claimants", "cancelled-cheque"]}],
            research_notes="The exclusions among family members need a reviewer; Viraasat must not decide who is excluded.",
        ),
        R(
            id="epfo-family-pension",
            institution="epfo",
            category="epf_pension",
            products=["family_pension"],
            priority=20,
            citations=["c-epfo-pension-manual", "c-epfo-edli-manual"],
            conditions={"op": "detail_in", "detail": "pension_claimant_category", "values": ["spouse", "child"]},
            outcome={
                "status": "supported_procedure",
                "next_action": T("Draft: the spouse or child files the pension part (Form 10-D) of the Composite Claim Form at {institution}."),
                "reason": DRAFT_REASON,
            },
            document_groups=[
                {"type": "all_of", "items": ["epfo-composite-claim-form", "death-certificate", "cancelled-cheque"]},
                {"type": "optional", "items": ["children-birth-proof"]},
            ],
            research_notes="The pension manual's document chapter was not reached.",
        ),
    ]
    for inst in ("cdsl-dp", "nsdl-dp", "amc-statement"):
        cat, prods = ("mutual_fund", ["folio"]) if inst == "amc-statement" else ("demat", ["demat_account"])
        base = dict(institution=inst, category=cat, products=prods, citations=["c-sebi-transmission-2026"] + (["c-amfi-death"] if cat == "mutual_fund" else []))
        out += [
            R(
                id=f"{inst}-survivor",
                priority=10,
                **base,
                conditions={"op": "all", "of": [{"op": "eq", "fact": "holding", "value": "joint"}, {"op": "present", "fact": "surviving_holders"}]},
                outcome={
                    "status": "supported_procedure",
                    "claimant": "surviving_holder",
                    "next_action": T(
                        "Draft: the surviving holder asks {institution} to remove the deceased holder's name, with a copy of the death certificate."
                    ),
                    "reason": DRAFT_REASON,
                },
                document_groups=[{"type": "all_of", "items": ["death-certificate"]}],
            ),
            R(
                id=f"{inst}-nominee",
                priority=20,
                **base,
                conditions={
                    "op": "all",
                    "of": [{"op": "present", "fact": "nomination"}, {"op": "not", "of": {"op": "eq", "fact": "holding", "value": "joint"}}],
                },
                outcome={
                    "status": "supported_procedure",
                    "claimant": "nominee",
                    "next_action": T("Draft: the nominee sends the standard transmission request to {institution}."),
                    "reason": DRAFT_REASON,
                },
                document_groups=[
                    {
                        "type": "all_of",
                        "items": ["transmission-request", "death-certificate", "statement-of-holding"] + (["client-master-list"] if cat == "demat" else []),
                    }
                ],
            ),
            R(
                id=f"{inst}-heirs",
                priority=30,
                **base,
                conditions={
                    "op": "all",
                    "of": [{"op": "absent", "fact": "nomination"}, {"op": "not", "of": {"op": "eq", "fact": "holding", "value": "joint"}}],
                },
                outcome={
                    "status": "professional_review",
                    "claimant": "legal_heir",
                    "handoff": "institution_and_professional",
                    "next_action": T("Draft: ask {institution} which value route applies; the documents differ by the holding's value."),
                    "reason": DRAFT_REASON,
                },
                document_groups=[
                    {"type": "all_of", "items": ["transmission-request", "death-certificate", "statement-of-holding"]},
                    {"type": "optional", "items": ["indemnity-notarised", "affidavit-noc-heirs"]},
                ],
                research_notes="Value routes and their limits come from a model summary of the circular and must be checked against the PDF.",
            ),
        ]
    return out
