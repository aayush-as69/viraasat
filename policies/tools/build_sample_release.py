"""Build the fictional sample release used by sample mode, demos and tests.

Every institution, figure, form and citation here is invented. The output is
watermarked by the engine and must never be shown as real guidance.

Run:  python policies/tools/build_sample_release.py
"""

from __future__ import annotations

import json
from pathlib import Path

import sample_categories as SC

OUT = Path(__file__).resolve().parents[1] / "releases" / "sample-banks-2026.1.json"

BANKS = {
    "kaveri": {
        "name": {"en": "Kaveri Gramin Bank (fictional)", "hi": "कावेरी ग्रामीण बैंक (काल्पनिक)", "hi-Latn": "Kaveri Gramin Bank (fictional)"},
        "short": "KGB",
        "threshold": 15_00_000_00,
        "fd_receipt": "original",
    },
    "neelgiri": {
        "name": {"en": "Neelgiri National Bank (fictional)", "hi": "नीलगिरी नेशनल बैंक (काल्पनिक)", "hi-Latn": "Neelgiri National Bank (fictional)"},
        "short": "NNB",
        "threshold": 10_00_000_00,
        "fd_receipt": "original_and_copy",
    },
    "saptarishi": {
        "name": {"en": "Saptarishi Bank (fictional)", "hi": "सप्तऋषि बैंक (काल्पनिक)", "hi-Latn": "Saptarishi Bank (fictional)"},
        "short": "SPB",
        "threshold": 5_00_000_00,
        "fd_receipt": "copy",
    },
}

T = lambda en, hi, hl=None: {"en": en, "hi": hi, "hi-Latn": hl or en}  # noqa: E731


def citations_for(bid, b):
    s = b["short"]
    base = {
        "publisher": f"{b['name']['en']}",
        "url": None,
        "effective_date": "2026-01-01",
        "last_checked": None,
        "check_status": "sample",
        "review_state": "sample",
        "sample": True,
        "passage_permission": "original_explanation",
    }
    return [
        {
            **base,
            "id": f"c-{bid}-nominee",
            "title": f"{s} sample circular 04/2026 · Deceased depositor claims",
            "locator": "Clause 3 (nominee claims)",
            "explanation": T(
                "Sample text: a registered nominee applies on the nominee claim form with the death certificate and their own identity proof.",
                "नमूना पाठ: दर्ज नॉमिनी मृत्यु प्रमाण पत्र और अपने पहचान प्रमाण के साथ नॉमिनी दावा फ़ॉर्म पर आवेदन करता है।",
                "Sample text: registered nominee death certificate aur apne ID proof ke saath nominee claim form par apply karta hai.",
            ),
        },
        {
            **base,
            "id": f"c-{bid}-survivor",
            "title": f"{s} sample circular 04/2026 · Deceased depositor claims",
            "locator": "Clause 4 (joint accounts with survivorship)",
            "explanation": T(
                "Sample text: where a joint account carries a survivorship instruction, the surviving holder asks for the deceased holder's name to be removed.",
                "नमूना पाठ: जहाँ जॉइंट खाते पर उत्तरजीविता निर्देश है, वहाँ जीवित धारक मृत धारक का नाम हटवाने का अनुरोध करता है।",
                "Sample text: jahan joint account par survivorship instruction hai, wahan surviving holder deceased holder ka naam hatwane ki request karta hai.",
            ),
        },
        {
            **base,
            "id": f"c-{bid}-jointly",
            "title": f"{s} sample circular 04/2026 · Deceased depositor claims",
            "locator": "Clause 5 (joint accounts operated jointly)",
            "explanation": T(
                "Sample text: for a joint account operated jointly, the surviving holders and the deceased holder's legal heirs apply together.",
                "नमूना पाठ: संयुक्त रूप से संचालित जॉइंट खाते के लिए जीवित धारक और मृत धारक के कानूनी वारिस साथ में आवेदन करते हैं।",
                "Sample text: jointly operated joint account ke liye surviving holders aur deceased ke legal heirs saath mein apply karte hain.",
            ),
        },
        {
            **base,
            "id": f"c-{bid}-simplified",
            "title": f"{s} sample circular 04/2026 · Deceased depositor claims",
            "locator": "Clause 6 (claims without nomination up to the bank's threshold)",
            "explanation": T(
                "Sample text: without a nominee or survivor, claims up to the bank's stated total across all deposits on the date of death follow a simplified procedure with an indemnity and an affidavit.",
                "नमूना पाठ: नॉमिनी या जीवित धारक न होने पर, मृत्यु की तारीख़ पर सभी जमा का कुल योग बैंक की बताई सीमा तक हो तो क्षतिपूर्ति पत्र और शपथपत्र के साथ सरल प्रक्रिया लागू होती है।",
                "Sample text: nominee ya survivor na hone par, death ki date par saare deposits ka total bank ki batayi limit tak ho to indemnity aur affidavit ke saath simple process lagu hoti hai.",
            ),
        },
        {
            **base,
            "id": f"c-{bid}-succession",
            "title": f"{s} sample circular 04/2026 · Deceased depositor claims",
            "locator": "Clause 7 (claims above the threshold)",
            "explanation": T(
                "Sample text: above the threshold, the bank asks for a succession certificate, probate or letters of administration.",
                "नमूना पाठ: सीमा से ऊपर, बैंक उत्तराधिकार प्रमाण पत्र, प्रोबेट या प्रशासन पत्र माँगता है।",
                "Sample text: limit se upar, bank succession certificate, probate ya letters of administration maangta hai.",
            ),
        },
        {
            **base,
            "id": f"c-{bid}-deposit",
            "title": f"{s} sample circular 04/2026 · Term deposits",
            "locator": "Clause 9 (term deposits and premature closure)",
            "explanation": T(
                "Sample text: a term deposit claim needs the deposit receipt; premature closure of a joint deposit after a death needs a separate request from all surviving holders.",
                "नमूना पाठ: सावधि जमा के दावे के लिए जमा रसीद चाहिए; मृत्यु के बाद जॉइंट जमा को समय से पहले बंद करने के लिए सभी जीवित धारकों का अलग अनुरोध चाहिए।",
                "Sample text: FD claim ke liye deposit receipt chahiye; death ke baad joint deposit ko jaldi band karne ke liye saare surviving holders ki alag request chahiye.",
            ),
        },
        {
            **base,
            "id": f"c-{bid}-threshold",
            "title": f"{s} sample schedule of limits 2026",
            "locator": "Schedule A, row 2",
            "explanation": T(
                "Sample text: the bank's stated threshold for simplified claims, counted across all deposits of the deceased at this bank on the date of death.",
                "नमूना पाठ: सरल दावों के लिए बैंक की बताई सीमा, मृत्यु की तारीख़ पर इस बैंक में मृतक की सभी जमा का कुल योग।",
                "Sample text: simple claims ke liye bank ki batayi limit, death ki date par is bank mein deceased ke saare deposits ka total.",
            ),
        },
        {
            **base,
            "id": f"c-{bid}-forms",
            "title": f"{s} sample claim forms booklet, version 2026-1",
            "locator": "Forms K-1 to K-4",
            "explanation": T(
                "Sample text: the booklet contains the nominee form, survivor request, simplified claim form and premature closure request.",
                "नमूना पाठ: पुस्तिका में नॉमिनी फ़ॉर्म, जीवित धारक अनुरोध, सरल दावा फ़ॉर्म और समय-पूर्व बंद करने का अनुरोध है।",
                "Sample text: booklet mein nominee form, survivor request, simple claim form aur premature closure request hai.",
            ),
        },
    ]


SAMPLE_REGULATOR_CITATION = {
    "id": "c-sample-regulator",
    "publisher": "Sample Regulator (fictional)",
    "title": "Sample direction on deceased depositor claims (fictional)",
    "url": None,
    "locator": "Para 2",
    "effective_date": "2026-01-01",
    "last_checked": None,
    "check_status": "sample",
    "review_state": "sample",
    "sample": True,
    "passage_permission": "original_explanation",
    "explanation": T(
        "Sample text: banks must offer a simplified procedure at least up to this total. A bank may state a higher threshold.",
        "नमूना पाठ: बैंकों को कम से कम इस कुल राशि तक सरल प्रक्रिया देनी होगी। कोई बैंक इससे ऊँची सीमा बता सकता है।",
        "Sample text: banks ko kam se kam is total tak simple process deni hogi. Koi bank isse oonchi limit bata sakta hai.",
    ),
}

DOCS = {
    "death-certificate": {
        "name": T("Death certificate", "मृत्यु प्रमाण पत्र", "Death certificate"),
        "form": "original_and_copy",
        "concerns": "deceased",
        "note": T(
            "Carry the original for checking and a copy to hand over.",
            "जाँच के लिए मूल और जमा करने के लिए प्रति साथ रखें।",
            "Checking ke liye original aur jama karne ke liye copy rakhein.",
        ),
    },
    "claimant-photo-id": {
        "name": T("Claimant's photo identity proof", "दावेदार का फ़ोटो पहचान प्रमाण", "Claimant ka photo ID proof"),
        "form": "self_attested_copy",
        "concerns": "claimant",
    },
    "claimant-address-proof": {
        "name": T("Claimant's address proof", "दावेदार का पता प्रमाण", "Claimant ka address proof"),
        "form": "self_attested_copy",
        "concerns": "claimant",
    },
    "claimant-kyc-letter": {
        "name": T("Claimant's KYC acknowledgement from the same bank", "उसी बैंक से दावेदार की KYC पावती", "Usi bank se claimant ki KYC acknowledgement"),
        "form": "copy",
        "concerns": "claimant",
    },
    "passbook-or-statement": {
        "name": T("Passbook or last statement", "पासबुक या आख़िरी स्टेटमेंट", "Passbook ya last statement"),
        "form": "not_specified",
        "concerns": "account",
    },
    "fd-receipt": {"name": T("Deposit receipt", "जमा रसीद", "Deposit receipt"), "form": "original", "concerns": "account"},
    "rd-passbook": {"name": T("Recurring deposit passbook", "आवर्ती जमा पासबुक", "RD passbook"), "form": "not_specified", "concerns": "account"},
    "indemnity-bond": {
        "name": T("Indemnity on the bank's format", "बैंक के प्रारूप पर क्षतिपूर्ति पत्र", "Bank ke format par indemnity"),
        "form": "original",
        "concerns": "claimant",
    },
    "affidavit-heirs": {
        "name": T("Affidavit listing the legal heirs", "कानूनी वारिसों की सूची वाला शपथपत्र", "Legal heirs ki list wala affidavit"),
        "form": "original",
        "concerns": "claimant",
    },
    "disclaimer-other-heirs": {
        "name": T("Letters of disclaimer from other heirs", "अन्य वारिसों के अस्वीकरण पत्र", "Doosre heirs ke disclaimer letters"),
        "form": "original",
        "concerns": "other_heirs",
    },
    "succession-certificate": {
        "name": T("Succession certificate", "उत्तराधिकार प्रमाण पत्र", "Succession certificate"),
        "form": "original_and_copy",
        "concerns": "claimant",
    },
    "probate": {"name": T("Probate of the will", "वसीयत का प्रोबेट", "Will ka probate"), "form": "original_and_copy", "concerns": "claimant"},
    "letters-of-administration": {
        "name": T("Letters of administration", "प्रशासन पत्र", "Letters of administration"),
        "form": "original_and_copy",
        "concerns": "claimant",
    },
    "guardian-id": {
        "name": T("Guardian's photo identity proof", "अभिभावक का फ़ोटो पहचान प्रमाण", "Guardian ka photo ID proof"),
        "form": "self_attested_copy",
        "concerns": "guardian",
    },
    "minor-birth-certificate": {
        "name": T("Minor nominee's birth certificate", "नाबालिग नॉमिनी का जन्म प्रमाण पत्र", "Minor nominee ka birth certificate"),
        "form": "copy",
        "concerns": "nominee",
    },
    "survivor-request": {
        "name": T("Surviving holder's request letter", "जीवित धारक का अनुरोध पत्र", "Surviving holder ka request letter"),
        "form": "original",
        "concerns": "surviving_holder",
    },
    "joint-heirs-application": {
        "name": T("Joint application by survivors and heirs", "जीवित धारकों और वारिसों का संयुक्त आवेदन", "Survivors aur heirs ki joint application"),
        "form": "original",
        "concerns": "other_heirs",
    },
    "premature-closure-request": {
        "name": T(
            "Premature closure request signed by all surviving holders",
            "सभी जीवित धारकों के हस्ताक्षर वाला समय-पूर्व बंद अनुरोध",
            "Saare surviving holders ke sign wali premature closure request",
        ),
        "form": "original",
        "concerns": "surviving_holder",
    },
}


def build():
    institutions, citations, forms, figures, aggregates, rules = [], [SAMPLE_REGULATOR_CITATION], {}, {}, {}, []
    documents = {did: dict(d) for did, d in DOCS.items()}
    figures["fig-sample-regulatory-minimum"] = {
        "paise": 5_00_000_00,
        "kind": "regulatory_minimum",
        "label": T(
            "Sample regulator's minimum for simplified claims (fictional)",
            "सरल दावों के लिए नमूना नियामक की न्यूनतम सीमा (काल्पनिक)",
            "Simple claims ke liye sample regulator ki minimum limit (fictional)",
        ),
        "citations": ["c-sample-regulator"],
    }
    for bid, b in BANKS.items():
        institutions.append({"id": bid, "name": b["name"], "fictional": True, "categories": ["bank_savings", "deposit"]})
        cites = citations_for(bid, b)
        citations.extend(cites)
        for code, (en, hi) in {
            "K-1": ("Nominee claim form", "नॉमिनी दावा फ़ॉर्म"),
            "K-2": ("Surviving holder request", "जीवित धारक अनुरोध"),
            "K-3": ("Simplified claim form (no nominee)", "सरल दावा फ़ॉर्म (नॉमिनी नहीं)"),
            "K-4": ("Premature closure request", "समय-पूर्व बंद करने का अनुरोध"),
        }.items():
            forms[f"{bid}:{code}"] = {
                "name": T(f"{b['short']} {code} · {en} (sample)", f"{b['short']} {code} · {hi} (नमूना)", f"{b['short']} {code} · {en} (sample)"),
                "version": "2026-1",
                "url": None,
                "citations": [f"c-{bid}-forms"],
            }
        figures[f"fig-{bid}-threshold"] = {
            "paise": b["threshold"],
            "kind": "institution_threshold",
            "institution": bid,
            "label": T(
                f"{b['name']['en']} stated threshold for simplified claims",
                f"{b['name']['hi']} की सरल दावों के लिए बताई सीमा",
                f"{b['name']['hi-Latn']} ki simple claims ki limit",
            ),
            "citations": [f"c-{bid}-threshold"],
        }
        aggregates[f"agg-{bid}-deposits"] = {
            "group_by": "institution",
            "categories": ["bank_savings", "deposit"],
            "date_basis": "date_of_death",
            "citations": [f"c-{bid}-threshold"],
        }

        D = lambda name, form=None: {"doc": name, "form": form} if form else name  # noqa: E731
        F = lambda code: f"{bid}:{code}"  # noqa: E731, B023
        id_proof_group = {
            "id": "claimant-id",
            "type": "any_one_of",
            "label": T("Claimant's identity (any one)", "दावेदार की पहचान (कोई एक)"),
            "items": [D("claimant-photo-id"), D("claimant-kyc-letter")],
        }
        for cat, products, account_doc in (
            (
                "bank_savings",
                ["savings", "current", "account_unspecified"],
                {"id": "account-record", "type": "optional", "items": [D("passbook-or-statement")]},
            ),
            ("deposit", ["fixed_deposit"], {"id": "account-record", "type": "all_of", "items": [D("fd-receipt", b["fd_receipt"])]}),
            ("deposit", ["recurring_deposit"], {"id": "account-record", "type": "optional", "items": [D("rd-passbook")]}),
        ):
            suffix = f"{cat}-{products[0]}"
            early = []
            if cat == "deposit":
                early = [
                    {
                        "id": "early-closure",
                        "type": "conditional",
                        "when": {"op": "present", "fact": "early_closure_requested"},
                        "items": [D("premature-closure-request")],
                    }
                ]
            common = {"institution": bid, "category": cat, "products": products, "applies_from": "2026-01-01", "applies_to": None, "review_state": "sample"}
            rules += [
                {
                    **common,
                    "id": f"{bid}-{suffix}-joint-survivor",
                    "priority": 10,
                    "conditions": {
                        "op": "all",
                        "of": [
                            {"op": "eq", "fact": "holding", "value": "joint"},
                            {
                                "op": "in",
                                "fact": "operating_mandate",
                                "values": ["either_or_survivor", "former_or_survivor", "latter_or_survivor", "anyone_or_survivor"],
                            },
                            {"op": "present", "fact": "surviving_holders"},
                        ],
                    },
                    "outcome": {
                        "status": "supported_procedure",
                        "claimant": "surviving_holder",
                        "next_action": T(
                            "{claimant} can ask {institution} to remove the deceased holder's name, using the surviving holder request.",
                            "{claimant} {institution} से जीवित धारक अनुरोध के ज़रिए मृत धारक का नाम हटाने को कह सकती/सकते हैं।",
                            "{claimant} {institution} se surviving holder request ke zariye deceased holder ka naam hatwa sakte hain.",
                        ),
                        "reason": T(
                            "The account is joint with a survivorship instruction, and you confirmed who survives.",
                            "खाता जॉइंट है और उस पर उत्तरजीविता निर्देश है, और आपने जीवित धारक की पुष्टि की है।",
                            "Account joint hai aur us par survivorship instruction hai, aur aapne surviving holder confirm kiya hai.",
                        ),
                        "questions": [
                            T(
                                "Ask {institution}: will the account continue in the survivor's name, or be closed and paid out?",
                                "{institution} से पूछें: क्या खाता जीवित धारक के नाम पर चलेगा, या बंद करके भुगतान होगा?",
                                "{institution} se poochhein: kya account survivor ke naam par chalega, ya band karke payment hoga?",
                            )
                        ]
                        + (
                            [
                                T(
                                    "Ask {institution}: if the family wants the deposit closed before maturity, what interest applies?",
                                    "{institution} से पूछें: अगर परिवार परिपक्वता से पहले जमा बंद करना चाहे तो कौन सा ब्याज लागू होगा?",
                                    "{institution} se poochhein: agar family maturity se pehle deposit band karna chahe to kaunsa interest lagu hoga?",
                                )
                            ]
                            if cat == "deposit"
                            else []
                        ),
                    },
                    "document_groups": [
                        {"id": "death", "type": "all_of", "items": [D("death-certificate")]},
                        {"id": "request", "type": "all_of", "items": [D("survivor-request")]},
                        id_proof_group,
                        account_doc,
                    ]
                    + early,
                    "forms": [F("K-2")] + ([F("K-4")] if cat == "deposit" else []),
                    "figures": [],
                    "citations": [f"c-{bid}-survivor"] + ([f"c-{bid}-deposit"] if cat == "deposit" else []),
                },
                {
                    **common,
                    "id": f"{bid}-{suffix}-joint-jointly",
                    "priority": 12,
                    "conditions": {
                        "op": "all",
                        "of": [{"op": "eq", "fact": "holding", "value": "joint"}, {"op": "eq", "fact": "operating_mandate", "value": "jointly"}],
                    },
                    "outcome": {
                        "status": "supported_procedure",
                        "claimant": "surviving_holder",
                        "next_action": T(
                            "The surviving holders and the deceased holder's legal heirs apply together at {institution}.",
                            "जीवित धारक और मृत धारक के कानूनी वारिस {institution} में साथ मिलकर आवेदन करते हैं।",
                            "Surviving holders aur deceased ke legal heirs {institution} mein saath milkar apply karte hain.",
                        ),
                        "reason": T(
                            "The joint account was operated jointly, so the survivor alone does not sign for it.",
                            "जॉइंट खाता संयुक्त रूप से चलता था, इसलिए अकेले जीवित धारक के हस्ताक्षर काफ़ी नहीं।",
                            "Joint account jointly operate hota tha, isliye akele survivor ka sign kaafi nahi.",
                        ),
                        "questions": [
                            T(
                                "Ask {institution}: which heirs must sign the joint application?",
                                "{institution} से पूछें: संयुक्त आवेदन पर किन वारिसों के हस्ताक्षर चाहिए?",
                                "{institution} se poochhein: joint application par kin heirs ke sign chahiye?",
                            )
                        ],
                    },
                    "document_groups": [
                        {"id": "death", "type": "all_of", "items": [D("death-certificate")]},
                        {"id": "joint-app", "type": "all_of", "items": [D("joint-heirs-application")]},
                        id_proof_group,
                        account_doc,
                    ]
                    + early,
                    "forms": [F("K-2")],
                    "figures": [],
                    "citations": [f"c-{bid}-jointly"],
                },
                {
                    **common,
                    "id": f"{bid}-{suffix}-minor-nominee",
                    "priority": 18,
                    "conditions": {
                        "op": "all",
                        "of": [
                            {"op": "present", "fact": "nomination"},
                            {"op": "not", "of": {"op": "eq", "fact": "holding", "value": "joint"}},
                            {"op": "nominee_is_minor"},
                        ],
                    },
                    "outcome": {
                        "status": "supported_procedure",
                        "claimant": "nominee",
                        "handoff": "institution",
                        "next_action": T(
                            "The guardian or appointee named for the minor nominee applies at {institution}.",
                            "नाबालिग नॉमिनी के लिए नामित अभिभावक या नियुक्त व्यक्ति {institution} में आवेदन करते हैं।",
                            "Minor nominee ke liye named guardian ya appointee {institution} mein apply karte hain.",
                        ),
                        "reason": T(
                            "A nominee is under 18, so an adult signs on their behalf.",
                            "एक नॉमिनी 18 साल से कम है, इसलिए उनकी ओर से कोई वयस्क हस्ताक्षर करता है।",
                            "Ek nominee 18 saal se kam hai, isliye unki taraf se koi adult sign karta hai.",
                        ),
                        "questions": [
                            T(
                                "Ask {institution}: is an appointee recorded for the minor nominee, and if not, who may sign?",
                                "{institution} से पूछें: क्या नाबालिग नॉमिनी के लिए कोई नियुक्त व्यक्ति दर्ज है, और न हो तो कौन हस्ताक्षर कर सकता है?",
                                "{institution} se poochhein: kya minor nominee ke liye koi appointee recorded hai, aur na ho to kaun sign kar sakta hai?",
                            )
                        ],
                    },
                    "document_groups": [
                        {"id": "death", "type": "all_of", "items": [D("death-certificate")]},
                        {"id": "minor", "type": "all_of", "items": [D("minor-birth-certificate"), D("guardian-id")]},
                        account_doc,
                    ]
                    + early,
                    "forms": [F("K-1")],
                    "figures": [],
                    "citations": [f"c-{bid}-nominee"],
                },
                {
                    **common,
                    "id": f"{bid}-{suffix}-multiple-nominees",
                    "priority": 19,
                    "conditions": {
                        "op": "all",
                        "of": [{"op": "count_gte", "fact": "nomination", "value": 2}, {"op": "not", "of": {"op": "eq", "fact": "holding", "value": "joint"}}],
                    },
                    "outcome": {
                        "status": "supported_procedure",
                        "claimant": "nominee",
                        "next_action": T(
                            "Each registered nominee signs the nominee claim form at {institution}.",
                            "हर दर्ज नॉमिनी {institution} में नॉमिनी दावा फ़ॉर्म पर हस्ताक्षर करता है।",
                            "Har registered nominee {institution} mein nominee claim form par sign karta hai.",
                        ),
                        "reason": T("More than one nominee is registered.", "एक से अधिक नॉमिनी दर्ज हैं।", "Ek se zyada nominee registered hain."),
                        "questions": [
                            T(
                                "Ask {institution}: are shares recorded for each nominee?",
                                "{institution} से पूछें: क्या हर नॉमिनी का हिस्सा दर्ज है?",
                                "{institution} se poochhein: kya har nominee ka hissa recorded hai?",
                            )
                        ],
                    },
                    "document_groups": [{"id": "death", "type": "all_of", "items": [D("death-certificate")]}, id_proof_group, account_doc] + early,
                    "forms": [F("K-1")],
                    "figures": [],
                    "citations": [f"c-{bid}-nominee"],
                },
                {
                    **common,
                    "id": f"{bid}-{suffix}-nominee",
                    "priority": 20,
                    "conditions": {
                        "op": "all",
                        "of": [
                            {"op": "present", "fact": "nomination"},
                            {"op": "not", "of": {"op": "eq", "fact": "holding", "value": "joint"}},
                            {"op": "not", "of": {"op": "nominee_is_minor"}},
                        ],
                    },
                    "outcome": {
                        "status": "supported_procedure",
                        "claimant": "nominee",
                        "next_action": T(
                            "{claimant}, as the registered nominee, can apply on the nominee claim form at {institution}.",
                            "{claimant}, दर्ज नॉमिनी के रूप में, {institution} में नॉमिनी दावा फ़ॉर्म पर आवेदन कर सकती/सकते हैं।",
                            "{claimant}, registered nominee ke roop mein, {institution} mein nominee claim form par apply kar sakte hain.",
                        ),
                        "reason": T(
                            "You confirmed a registered nominee for this account. The nominee route does not decide who finally inherits.",
                            "आपने इस खाते के लिए दर्ज नॉमिनी की पुष्टि की है। नॉमिनी की राह यह तय नहीं करती कि अंततः विरासत किसे मिलेगी।",
                            "Aapne is account ke liye registered nominee confirm kiya hai. Nominee route yeh tay nahi karta ki aakhir mein virasat kise milegi.",
                        ),
                        "alternatives": [
                            T(
                                "If the nominee cannot visit, ask {institution} whether a branch visit can be arranged another way.",
                                "अगर नॉमिनी शाखा नहीं जा सकते, तो {institution} से दूसरे तरीके के बारे में पूछें।",
                                "Agar nominee branch nahi ja sakte, to {institution} se doosre tareeke ke baare mein poochhein.",
                            )
                        ],
                        "questions": [
                            T(
                                "Ask {institution}: does the nominee need to visit the branch where the account was opened?",
                                "{institution} से पूछें: क्या नॉमिनी को उसी शाखा में जाना होगा जहाँ खाता खुला था?",
                                "{institution} se poochhein: kya nominee ko usi branch mein jaana hoga jahan account khula tha?",
                            )
                        ],
                    },
                    "document_groups": [
                        {"id": "death", "type": "all_of", "items": [D("death-certificate")]},
                        id_proof_group,
                        {"id": "address", "type": "optional", "items": [D("claimant-address-proof")]},
                        account_doc,
                    ]
                    + early,
                    "forms": [F("K-1")],
                    "figures": [],
                    "citations": [f"c-{bid}-nominee"] + ([f"c-{bid}-deposit"] if cat == "deposit" else []),
                },
                {
                    **common,
                    "id": f"{bid}-{suffix}-will",
                    "priority": 25,
                    "conditions": {"op": "all", "of": [{"op": "absent", "fact": "nomination"}, {"op": "present", "fact": "will"}]},
                    "outcome": {
                        "status": "professional_review",
                        "handoff": "institution_and_professional",
                        "next_action": T(
                            "Ask {institution} how it handles a will, and consider a qualified lawyer before collecting documents.",
                            "{institution} से पूछें कि वह वसीयत को कैसे देखता है, और कागज़ जुटाने से पहले किसी योग्य वकील से सलाह पर विचार करें।",
                            "{institution} se poochhein ki woh will ko kaise handle karta hai, aur documents jutane se pehle kisi qualified lawyer se salah par vichaar karein.",
                        ),
                        "reason": T(
                            "There is a will and no nominee. Whether probate is needed is a legal question Viraasat does not answer.",
                            "वसीयत है और नॉमिनी नहीं। प्रोबेट चाहिए या नहीं, यह कानूनी सवाल है जिसका जवाब विरासत नहीं देता।",
                            "Will hai aur nominee nahi. Probate chahiye ya nahi, yeh legal sawaal hai jiska jawaab Viraasat nahi deta.",
                        ),
                        "questions": [
                            T(
                                "Ask {institution}: do you need probate of the will for this account?",
                                "{institution} से पूछें: क्या इस खाते के लिए वसीयत का प्रोबेट चाहिए?",
                                "{institution} se poochhein: kya is account ke liye will ka probate chahiye?",
                            )
                        ],
                    },
                    "document_groups": [{"id": "death", "type": "all_of", "items": [D("death-certificate")]}],
                    "forms": [],
                    "figures": [],
                    "citations": [f"c-{bid}-succession"],
                },
                {
                    **common,
                    "id": f"{bid}-{suffix}-no-nominee-simplified",
                    "priority": 30,
                    "conditions": {
                        "op": "all",
                        "of": [
                            {"op": "absent", "fact": "nomination"},
                            {"op": "absent", "fact": "will"},
                            {"op": "any", "of": [{"op": "eq", "fact": "holding", "value": "sole"}, {"op": "absent", "fact": "surviving_holders"}]},
                            {"op": "aggregate_lte", "aggregate": f"agg-{bid}-deposits", "figure": f"fig-{bid}-threshold"},
                        ],
                    },
                    "outcome": {
                        "status": "supported_procedure",
                        "claimant": "legal_heir",
                        "next_action": T(
                            "The legal heirs can use the simplified claim form at {institution}, with an indemnity and an affidavit.",
                            "कानूनी वारिस {institution} में सरल दावा फ़ॉर्म, क्षतिपूर्ति पत्र और शपथपत्र के साथ इस्तेमाल कर सकते हैं।",
                            "Legal heirs {institution} mein simple claim form, indemnity aur affidavit ke saath use kar sakte hain.",
                        ),
                        "reason": T(
                            "No nominee or survivor, no will, and the total you gave for this bank is within its stated threshold.",
                            "नॉमिनी या जीवित धारक नहीं, वसीयत नहीं, और इस बैंक के लिए आपकी बताई कुल राशि उसकी सीमा के भीतर है।",
                            "Nominee ya survivor nahi, will nahi, aur is bank ke liye aapka bataya total uski limit ke andar hai.",
                        ),
                        "questions": [
                            T(
                                "Ask {institution}: which heirs must sign the indemnity, and whether a witness or surety is needed.",
                                "{institution} से पूछें: क्षतिपूर्ति पत्र पर किन वारिसों के हस्ताक्षर चाहिए, और क्या गवाह या ज़मानतदार चाहिए।",
                                "{institution} se poochhein: indemnity par kin heirs ke sign chahiye, aur kya witness ya surety chahiye.",
                            )
                        ],
                    },
                    "document_groups": [
                        {"id": "death", "type": "all_of", "items": [D("death-certificate")]},
                        {"id": "simplified", "type": "all_of", "items": [D("indemnity-bond"), D("affidavit-heirs")]},
                        {
                            "id": "disclaimers",
                            "type": "optional",
                            "label": T("Only if some heirs are not applying", "केवल अगर कुछ वारिस आवेदन नहीं कर रहे"),
                            "items": [D("disclaimer-other-heirs")],
                        },
                        id_proof_group,
                        account_doc,
                    ]
                    + early,
                    "forms": [F("K-3")],
                    "figures": [f"fig-{bid}-threshold", "fig-sample-regulatory-minimum"],
                    "citations": [f"c-{bid}-simplified", f"c-{bid}-threshold"],
                },
                {
                    **common,
                    "id": f"{bid}-{suffix}-no-nominee-court-document",
                    "priority": 31,
                    "conditions": {
                        "op": "all",
                        "of": [
                            {"op": "absent", "fact": "nomination"},
                            {"op": "any", "of": [{"op": "eq", "fact": "holding", "value": "sole"}, {"op": "absent", "fact": "surviving_holders"}]},
                            {"op": "aggregate_gt", "aggregate": f"agg-{bid}-deposits", "figure": f"fig-{bid}-threshold"},
                        ],
                    },
                    "outcome": {
                        "status": "supported_procedure",
                        "claimant": "legal_representative",
                        "handoff": "professional",
                        "next_action": T(
                            "{institution} asks for a court document such as a succession certificate. A qualified lawyer can explain which one fits.",
                            "{institution} उत्तराधिकार प्रमाण पत्र जैसा अदालती दस्तावेज़ माँगता है। कौन सा उपयुक्त है, यह कोई योग्य वकील बता सकता है।",
                            "{institution} succession certificate jaisa court document maangta hai. Kaunsa sahi hai, yeh koi qualified lawyer bata sakta hai.",
                        ),
                        "reason": T(
                            "No nominee or survivor, and the total you gave for this bank is above its stated threshold.",
                            "नॉमिनी या जीवित धारक नहीं, और इस बैंक के लिए आपकी बताई कुल राशि उसकी सीमा से ऊपर है।",
                            "Nominee ya survivor nahi, aur is bank ke liye aapka bataya total uski limit se upar hai.",
                        ),
                        "questions": [
                            T(
                                "Ask {institution}: which court documents do you accept for this claim?",
                                "{institution} से पूछें: इस दावे के लिए आप कौन से अदालती दस्तावेज़ स्वीकार करते हैं?",
                                "{institution} se poochhein: is claim ke liye aap kaunse court documents accept karte hain?",
                            )
                        ],
                    },
                    "document_groups": [
                        {"id": "death", "type": "all_of", "items": [D("death-certificate")]},
                        {
                            "id": "court",
                            "type": "alternative_sets",
                            "label": T("One court document (any one complete set)", "एक अदालती दस्तावेज़ (कोई एक पूरा सेट)"),
                            "sets": [[D("succession-certificate")], [D("probate")], [D("letters-of-administration")]],
                        },
                        id_proof_group,
                        account_doc,
                    ]
                    + early,
                    "forms": [],
                    "figures": [f"fig-{bid}-threshold"],
                    "citations": [f"c-{bid}-succession", f"c-{bid}-threshold"],
                },
            ]
    institutions += SC.INSTITUTIONS
    citations += SC.CITATIONS
    documents.update({did: dict(d) for did, d in SC.DOCS.items()})
    forms.update(SC.FORMS)
    figures.update(SC.FIGURES)
    aggregates.update(SC.AGGREGATES)
    rules += SC.rules()
    return {
        "schema": "viraasat.policy-release/1",
        "release_id": "sample-banks-2026.1",
        "version": "2026.1.0",
        "mode": "sample",
        "status": "approved",
        "jurisdiction": "IN",
        "title": T("Sample release · fictional institutions", "नमूना रिलीज़ · काल्पनिक संस्थाएँ", "Sample release · fictional institutions"),
        "authors": ["sample-fixture"],
        "sample_approval": {"note": "Approved only as a sample fixture. Contains no real procedures."},
        "verification": {"last_full_review": "2026-01-01", "max_age_days": 3650},
        "institutions": institutions,
        "citations": citations,
        "figures": figures,
        "aggregates": aggregates,
        "documents": documents,
        "forms": forms,
        "rules": rules,
    }


if __name__ == "__main__":
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(build(), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {OUT}")
