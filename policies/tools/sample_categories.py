"""Fictional institutions and sample rules for the eight categories beyond bank accounts.

Every name, form code, figure and citation here is invented, so the sample mode can show a
complete procedure for each category. None of it describes a real insurer, fund, office or scheme.
Unclaimed-deposit search leads and "other" assets never get rules: the engine keeps them as tracking only.
"""

from __future__ import annotations

T = lambda en, hi, hl=None: {"en": en, "hi": hi, "hi-Latn": hl or en}  # noqa: E731
D = lambda name, form=None: {"doc": name, "form": form} if form else name  # noqa: E731

INSTITUTIONS = [
    {"id": "suraksha", "name": T("Suraksha Jeevan Bima (fictional)", "सुरक्षा जीवन बीमा (काल्पनिक)"), "fictional": True, "categories": ["life_insurance"]},
    {"id": "shramik", "name": T("Shramik Nidhi Office (fictional)", "श्रमिक निधि कार्यालय (काल्पनिक)"), "fictional": True, "categories": ["epf_pension"]},
    {"id": "ganga-mf", "name": T("Ganga Mutual Fund (fictional)", "गंगा म्यूचुअल फंड (काल्पनिक)"), "fictional": True, "categories": ["mutual_fund"]},
    {
        "id": "yamuna-rta",
        "name": T("Yamuna Registrar Services (fictional)", "यमुना रजिस्ट्रार सर्विसेज़ (काल्पनिक)"),
        "fictional": True,
        "categories": ["mutual_fund"],
        "role": "registrar",
    },
    {
        "id": "narmada",
        "name": T("Narmada Securities (fictional participant)", "नर्मदा सिक्योरिटीज़ (काल्पनिक प्रतिभागी)"),
        "fictional": True,
        "categories": ["demat"],
    },
    {
        "id": "sample-welfare",
        "name": T("Sample District Welfare Office (fictional)", "नमूना ज़िला कल्याण कार्यालय (काल्पनिक)"),
        "fictional": True,
        "categories": ["government_benefit"],
        "role": "administrator",
    },
    {"id": "dak-sample", "name": T("Sample Dak Savings (fictional)", "नमूना डाक बचत (काल्पनिक)"), "fictional": True, "categories": ["post_office"]},
]

DOCS = {
    "policy-document": {
        "name": T("Original policy document (bond)", "मूल पॉलिसी दस्तावेज़ (बॉन्ड)", "Original policy document (bond)"),
        "form": "original",
        "concerns": "account",
    },
    "lost-policy-indemnity": {
        "name": T("Indemnity for a lost policy document", "खोए पॉलिसी दस्तावेज़ के लिए क्षतिपूर्ति", "Khoye policy document ke liye indemnity"),
        "form": "original",
        "concerns": "claimant",
    },
    "claimant-bank-proof": {
        "name": T(
            "Claimant's bank account proof (cancelled cheque or passbook page)",
            "दावेदार के बैंक खाते का प्रमाण (रद्द चेक या पासबुक पेज)",
            "Claimant ke bank account ka proof (cancelled cheque ya passbook page)",
        ),
        "form": "copy",
        "concerns": "claimant",
    },
    "medical-attendant-certificate": {
        "name": T("Certificate from the last treating doctor", "आख़िरी इलाज करने वाले डॉक्टर का प्रमाण पत्र", "Aakhri ilaaj karne wale doctor ka certificate"),
        "form": "original",
        "concerns": "deceased",
    },
    "hospital-records": {
        "name": T("Hospital treatment records", "अस्पताल के इलाज के रिकॉर्ड", "Hospital ke ilaaj ke records"),
        "form": "copy",
        "concerns": "deceased",
    },
    "employer-attestation": {
        "name": T("Employer's attestation on the claim form", "दावा फ़ॉर्म पर नियोक्ता का सत्यापन", "Claim form par employer ka attestation"),
        "form": "original",
        "concerns": "claimant",
    },
    "family-members-declaration": {
        "name": T("Declaration listing family members", "परिवार के सदस्यों की सूची वाला घोषणा पत्र", "Family members ki list wala declaration"),
        "form": "original",
        "concerns": "claimant",
    },
    "marriage-proof": {"name": T("Proof of marriage", "विवाह का प्रमाण", "Shaadi ka proof"), "form": "copy", "concerns": "claimant"},
    "child-birth-proof": {"name": T("Child's proof of age", "संतान की उम्र का प्रमाण", "Bachche ki umar ka proof"), "form": "copy", "concerns": "claimant"},
    "transmission-request": {
        "name": T("Transmission request form", "ट्रांसमिशन अनुरोध फ़ॉर्म", "Transmission request form"),
        "form": "original",
        "concerns": "claimant",
    },
    "claimant-kyc": {"name": T("Claimant's KYC record", "दावेदार का KYC रिकॉर्ड", "Claimant ka KYC record"), "form": "copy", "concerns": "claimant"},
    "account-statement": {
        "name": T("Latest account or holding statement", "नवीनतम खाता या होल्डिंग विवरण", "Latest account ya holding statement"),
        "form": "copy",
        "concerns": "account",
    },
    "client-master": {
        "name": T("Client master list of the deceased's demat account", "मृतक के डीमैट खाते की क्लाइंट मास्टर सूची", "Deceased ke demat account ki client master list"),
        "form": "copy",
        "concerns": "account",
    },
    "household-card": {"name": T("Household ration card", "परिवार का राशन कार्ड", "Family ka ration card"), "form": "copy", "concerns": "claimant"},
    "income-declaration": {
        "name": T("Household income declaration", "परिवार की आय का घोषणा पत्र", "Family ki income ka declaration"),
        "form": "original",
        "concerns": "claimant",
    },
    "age-proof-deceased": {
        "name": T("Proof of age of the person who died", "जिनका देहांत हुआ उनकी उम्र का प्रमाण", "Jinka dehaant hua unki umar ka proof"),
        "form": "copy",
        "concerns": "deceased",
    },
    "postal-passbook-or-certificate": {
        "name": T("Passbook or savings certificate", "पासबुक या बचत पत्र", "Passbook ya savings certificate"),
        "form": "original",
        "concerns": "account",
    },
}


def _cite(cid, publisher, title, locator, en, hi, hl):
    return {
        "id": cid,
        "publisher": publisher,
        "title": title,
        "url": None,
        "locator": locator,
        "effective_date": "2026-01-01",
        "last_checked": None,
        "check_status": "sample",
        "review_state": "sample",
        "sample": True,
        "passage_permission": "original_explanation",
        "explanation": T(en, hi, hl),
    }


CITATIONS = [
    _cite(
        "c-suraksha-death-claim",
        "Suraksha Jeevan Bima (fictional)",
        "SJB sample claims guide 2026",
        "Section 2 (death claims with a nominee)",
        "Sample text: the nominee sends the claim form, death certificate, policy bond and bank proof.",
        "नमूना पाठ: नॉमिनी दावा फ़ॉर्म, मृत्यु प्रमाण पत्र, पॉलिसी बॉन्ड और बैंक प्रमाण भेजता है।",
        "Sample text: nominee claim form, death certificate, policy bond aur bank proof bhejta hai.",
    ),
    _cite(
        "c-suraksha-early-claim",
        "Suraksha Jeevan Bima (fictional)",
        "SJB sample claims guide 2026",
        "Section 3 (claims within three years)",
        "Sample text: when the policy is under three years old, the insurer also asks for the treating doctor's certificate and hospital records.",
        "नमूना पाठ: पॉलिसी तीन साल से कम पुरानी हो तो बीमा कंपनी डॉक्टर का प्रमाण पत्र और अस्पताल के रिकॉर्ड भी माँगती है।",
        "Sample text: policy teen saal se kam purani ho to insurer doctor ka certificate aur hospital records bhi maangta hai.",
    ),
    _cite(
        "c-suraksha-no-nominee",
        "Suraksha Jeevan Bima (fictional)",
        "SJB sample claims guide 2026",
        "Section 4 (no nominee)",
        "Sample text: without a nominee, the insurer asks for a court document showing who can receive the money.",
        "नमूना पाठ: नॉमिनी न हो तो बीमा कंपनी अदालती दस्तावेज़ माँगती है जो बताए कि पैसा कौन ले सकता है।",
        "Sample text: nominee na ho to insurer court document maangta hai jo bataye ki paisa kaun le sakta hai.",
    ),
    _cite(
        "c-suraksha-lost-policy",
        "Suraksha Jeevan Bima (fictional)",
        "SJB sample claims guide 2026",
        "Section 5 (lost policy documents)",
        "Sample text: if the policy bond is lost, an indemnity on the insurer's format is accepted instead.",
        "नमूना पाठ: पॉलिसी बॉन्ड खो गया हो तो उसकी जगह बीमा कंपनी के प्रारूप पर क्षतिपूर्ति स्वीकार है।",
        "Sample text: policy bond kho gaya ho to uski jagah insurer ke format par indemnity accept hai.",
    ),
    _cite(
        "c-shramik-pf",
        "Shramik Nidhi Office (fictional)",
        "SNO sample member death claims circular 2026",
        "Para 2 (provident fund)",
        "Sample text: the nominee files form SN-20 with the employer's attestation; without a nominee, family members file together.",
        "नमूना पाठ: नॉमिनी नियोक्ता के सत्यापन के साथ फ़ॉर्म SN-20 भरता है; नॉमिनी न हो तो परिवार के सदस्य साथ भरते हैं।",
        "Sample text: nominee employer ke attestation ke saath form SN-20 bharta hai; nominee na ho to family members saath bharte hain.",
    ),
    _cite(
        "c-shramik-pension",
        "Shramik Nidhi Office (fictional)",
        "SNO sample member death claims circular 2026",
        "Para 3 (family pension)",
        "Sample text: the surviving spouse, or a child, files form SN-10D with proof of the relationship.",
        "नमूना पाठ: जीवित जीवनसाथी, या संतान, रिश्ते के प्रमाण के साथ फ़ॉर्म SN-10D भरते हैं।",
        "Sample text: surviving spouse, ya bachcha, rishte ke proof ke saath form SN-10D bharte hain.",
    ),
    _cite(
        "c-shramik-edli",
        "Shramik Nidhi Office (fictional)",
        "SNO sample member death claims circular 2026",
        "Para 4 (linked insurance)",
        "Sample text: the linked insurance benefit is claimed on form SN-5IF by the nominee or family members.",
        "नमूना पाठ: संबद्ध बीमा लाभ नॉमिनी या परिवार के सदस्य फ़ॉर्म SN-5IF पर माँगते हैं।",
        "Sample text: linked insurance benefit nominee ya family members form SN-5IF par claim karte hain.",
    ),
    _cite(
        "c-ganga-transmission",
        "Ganga Mutual Fund (fictional)",
        "GMF sample transmission guide 2026",
        "Section 1 (nominee or surviving holder)",
        "Sample text: the nominee or surviving holder sends the transmission request with the death certificate and their KYC.",
        "नमूना पाठ: नॉमिनी या जीवित धारक मृत्यु प्रमाण पत्र और अपने KYC के साथ ट्रांसमिशन अनुरोध भेजते हैं।",
        "Sample text: nominee ya surviving holder death certificate aur apne KYC ke saath transmission request bhejte hain.",
    ),
    _cite(
        "c-ganga-heirs",
        "Ganga Mutual Fund (fictional)",
        "GMF sample transmission guide 2026",
        "Section 2 (no nominee)",
        "Sample text: without a nominee, up to the fund's limit the heirs give an indemnity and affidavit; above it, a court document.",
        "नमूना पाठ: नॉमिनी न हो तो फंड की सीमा तक वारिस क्षतिपूर्ति और शपथपत्र देते हैं; उससे ऊपर अदालती दस्तावेज़।",
        "Sample text: nominee na ho to fund ki limit tak heirs indemnity aur affidavit dete hain; usse upar court document.",
    ),
    _cite(
        "c-narmada-transmission",
        "Narmada Securities (fictional participant)",
        "NS sample transmission note 2026",
        "Clause 1 and 2",
        "Sample text: the nominee or surviving holder files the transmission form with the death certificate and client master list.",
        "नमूना पाठ: नॉमिनी या जीवित धारक मृत्यु प्रमाण पत्र और क्लाइंट मास्टर सूची के साथ ट्रांसमिशन फ़ॉर्म भरते हैं।",
        "Sample text: nominee ya surviving holder death certificate aur client master list ke saath transmission form bharte hain.",
    ),
    _cite(
        "c-narmada-heirs",
        "Narmada Securities (fictional participant)",
        "NS sample transmission note 2026",
        "Clause 3",
        "Sample text: without a nominee, the participant asks for a court document above its limit.",
        "नमूना पाठ: नॉमिनी न हो तो सीमा से ऊपर प्रतिभागी अदालती दस्तावेज़ माँगता है।",
        "Sample text: nominee na ho to limit se upar participant court document maangta hai.",
    ),
    _cite(
        "c-welfare-scheme",
        "Sample District Welfare Office (fictional)",
        "Sample family support scheme note 2026",
        "Eligibility and application",
        "Sample text: a household on a priority card can apply within the scheme's time limit after the death of its main earner.",
        "नमूना पाठ: प्राथमिकता कार्ड वाला परिवार मुख्य कमाने वाले के देहांत के बाद योजना की समय-सीमा में आवेदन कर सकता है।",
        "Sample text: priority card wala family main earner ke dehaant ke baad scheme ki time limit mein apply kar sakta hai.",
    ),
    _cite(
        "c-dak-claim",
        "Sample Dak Savings (fictional)",
        "SDS sample deceased claims order 2026",
        "Para 5 and 6",
        "Sample text: the nominee claims on form SD-11; without a nominee, heirs claim up to the stated limit with an indemnity, and above it with a court document.",
        "नमूना पाठ: नॉमिनी फ़ॉर्म SD-11 पर दावा करता है; नॉमिनी न हो तो वारिस बताई सीमा तक क्षतिपूर्ति के साथ, और उससे ऊपर अदालती दस्तावेज़ के साथ दावा करते हैं।",
        "Sample text: nominee form SD-11 par claim karta hai; nominee na ho to heirs batayi limit tak indemnity ke saath, aur usse upar court document ke saath claim karte hain.",
    ),
    _cite(
        "c-sample-limits",
        "Sample Regulator (fictional)",
        "Sample schedule of limits for funds, securities and postal savings (fictional)",
        "Rows 3 to 5",
        "Sample text: the fictional limits used by the sample fund, participant and postal savings rules.",
        "नमूना पाठ: नमूना फंड, प्रतिभागी और डाक बचत नियमों में इस्तेमाल काल्पनिक सीमाएँ।",
        "Sample text: sample fund, participant aur postal savings rules mein use hui fictional limits.",
    ),
]

FORMS = {
    "suraksha:SJB-3783": {
        "name": T("SJB 3783 · Death claim form (sample)", "SJB 3783 · मृत्यु दावा फ़ॉर्म (नमूना)"),
        "version": "2026-1",
        "url": None,
        "citations": ["c-suraksha-death-claim"],
    },
    "suraksha:SJB-3784": {
        "name": T("SJB 3784 · Treating doctor's certificate (sample)", "SJB 3784 · इलाज करने वाले डॉक्टर का प्रमाण पत्र (नमूना)"),
        "version": "2026-1",
        "url": None,
        "citations": ["c-suraksha-early-claim"],
    },
    "shramik:SN-20": {
        "name": T("SN-20 · Provident fund death claim (sample)", "SN-20 · भविष्य निधि मृत्यु दावा (नमूना)"),
        "version": "2026-1",
        "url": None,
        "citations": ["c-shramik-pf"],
    },
    "shramik:SN-10D": {
        "name": T("SN-10D · Family pension claim (sample)", "SN-10D · पारिवारिक पेंशन दावा (नमूना)"),
        "version": "2026-1",
        "url": None,
        "citations": ["c-shramik-pension"],
    },
    "shramik:SN-5IF": {
        "name": T("SN-5IF · Linked insurance claim (sample)", "SN-5IF · संबद्ध बीमा दावा (नमूना)"),
        "version": "2026-1",
        "url": None,
        "citations": ["c-shramik-edli"],
    },
    "ganga-mf:GT-1": {
        "name": T("GT-1 · Transmission request (sample)", "GT-1 · ट्रांसमिशन अनुरोध (नमूना)"),
        "version": "2026-1",
        "url": None,
        "citations": ["c-ganga-transmission"],
    },
    "narmada:NT-2": {
        "name": T("NT-2 · Transmission form (sample)", "NT-2 · ट्रांसमिशन फ़ॉर्म (नमूना)"),
        "version": "2026-1",
        "url": None,
        "citations": ["c-narmada-transmission"],
    },
    "sample-welfare:SW-1": {
        "name": T("SW-1 · Family support application (sample)", "SW-1 · पारिवारिक सहायता आवेदन (नमूना)"),
        "version": "2026-1",
        "url": None,
        "citations": ["c-welfare-scheme"],
    },
    "dak-sample:SD-11": {
        "name": T("SD-11 · Deceased claim application (sample)", "SD-11 · मृत खाताधारक दावा आवेदन (नमूना)"),
        "version": "2026-1",
        "url": None,
        "citations": ["c-dak-claim"],
    },
}

FIGURES = {
    "fig-ganga-threshold": {
        "paise": 5_00_000_00,
        "kind": "institution_threshold",
        "institution": "ganga-mf",
        "label": T("Ganga Mutual Fund (fictional) limit for claims without a court document", "गंगा म्यूचुअल फंड (काल्पनिक) की बिना अदालती दस्तावेज़ वाले दावों की सीमा"),
        "citations": ["c-ganga-heirs", "c-sample-limits"],
    },
    "fig-narmada-threshold": {
        "paise": 5_00_000_00,
        "kind": "institution_threshold",
        "institution": "narmada",
        "label": T(
            "Narmada Securities (fictional) limit for claims without a court document", "नर्मदा सिक्योरिटीज़ (काल्पनिक) की बिना अदालती दस्तावेज़ वाले दावों की सीमा"
        ),
        "citations": ["c-narmada-heirs", "c-sample-limits"],
    },
    "fig-dak-threshold": {
        "paise": 5_00_000_00,
        "kind": "institution_threshold",
        "institution": "dak-sample",
        "label": T("Sample Dak Savings (fictional) limit for claims without a court document", "नमूना डाक बचत (काल्पनिक) की बिना अदालती दस्तावेज़ वाले दावों की सीमा"),
        "citations": ["c-dak-claim", "c-sample-limits"],
    },
}

AGGREGATES = {
    "agg-ganga": {"group_by": "institution", "categories": ["mutual_fund"], "date_basis": "date_of_death", "citations": ["c-ganga-heirs"]},
    "agg-narmada": {"group_by": "institution", "categories": ["demat"], "date_basis": "date_of_death", "citations": ["c-narmada-heirs"]},
    "agg-dak": {"group_by": "institution", "categories": ["post_office"], "date_basis": "date_of_death", "citations": ["c-dak-claim"]},
}

NOT_JOINT = {"op": "not", "of": {"op": "eq", "fact": "holding", "value": "joint"}}
DEATH = {"id": "death", "type": "all_of", "items": [D("death-certificate")]}
ID = {"id": "claimant-id", "type": "all_of", "items": [D("claimant-photo-id")]}
COURT = {
    "id": "court",
    "type": "alternative_sets",
    "label": T("One court document (any one complete set)", "एक अदालती दस्तावेज़ (कोई एक पूरा सेट)"),
    "sets": [[D("succession-certificate")], [D("probate")], [D("letters-of-administration")]],
}


def _r(inst, cat, products, rid, prio, cond, outcome, groups, forms, figures, cites):
    return {
        "institution": inst,
        "category": cat,
        "products": products,
        "applies_from": "2026-01-01",
        "applies_to": None,
        "review_state": "sample",
        "id": rid,
        "priority": prio,
        "conditions": cond,
        "outcome": outcome,
        "document_groups": groups,
        "forms": forms,
        "figures": figures,
        "citations": cites,
    }


def _out(status, claimant, en, hi, hl, reason, questions, handoff=None):
    o = {"status": status, "next_action": T(en, hi, hl), "reason": reason, "questions": questions}
    if claimant:
        o["claimant"] = claimant
    if handoff:
        o["handoff"] = handoff
    return o


def rules():
    out = []
    # ---------------------------------------------------------------- life insurance
    ins_products = ["term", "endowment", "money_back", "ulip", "policy_unspecified"]
    policy_doc = {
        "id": "policy",
        "type": "alternative_sets",
        "label": T("The policy bond, or an indemnity if it is lost", "पॉलिसी बॉन्ड, या खो गया हो तो क्षतिपूर्ति"),
        "sets": [[D("policy-document")], [D("lost-policy-indemnity")]],
    }
    bank = {"id": "bank", "type": "all_of", "items": [D("claimant-bank-proof")]}
    q_ins = T(
        "Ask {institution}: was the policy in force on the date of death, and is it assigned to anyone?",
        "{institution} से पूछें: क्या मृत्यु की तारीख़ पर पॉलिसी चालू थी, और क्या यह किसी को सौंपी गई है?",
        "{institution} se poochhein: kya death ki date par policy chalu thi, aur kya yeh kisi ko assign hai?",
    )
    out += [
        _r(
            "suraksha",
            "life_insurance",
            ins_products,
            "suraksha-assigned",
            5,
            {"op": "detail_eq", "detail": "assigned", "value": True},
            _out(
                "professional_review",
                None,
                "Ask {institution} who the policy is assigned to before making a claim.",
                "दावा करने से पहले {institution} से पूछें कि पॉलिसी किसे सौंपी गई है।",
                "Claim karne se pehle {institution} se poochhein ki policy kise assign hai.",
                T(
                    "An assigned policy may be payable to the assignee first.",
                    "सौंपी गई पॉलिसी पहले उसे मिल सकती है जिसे सौंपी गई।",
                    "Assign ki gayi policy pehle assignee ko mil sakti hai.",
                ),
                [q_ins],
                handoff="institution",
            ),
            [DEATH],
            [],
            [],
            ["c-suraksha-death-claim"],
        ),
        _r(
            "suraksha",
            "life_insurance",
            ins_products,
            "suraksha-lapsed",
            8,
            {"op": "detail_eq", "detail": "policy_in_force", "value": "lapsed"},
            _out(
                "needs_information",
                None,
                "Ask {institution} whether a lapsed policy still has any paid-up value.",
                "{institution} से पूछें कि लैप्स पॉलिसी का कोई पेड-अप मूल्य बचा है या नहीं।",
                "{institution} se poochhein ki lapsed policy ki koi paid-up value bachi hai ya nahi.",
                T(
                    "Premiums had stopped, so the insurer decides what, if anything, is payable.",
                    "प्रीमियम रुक गए थे, इसलिए बीमा कंपनी तय करती है कि कुछ देय है या नहीं।",
                    "Premium ruk gaye the, isliye insurer tay karta hai ki kuch payable hai ya nahi.",
                ),
                [q_ins],
            ),
            [DEATH],
            [],
            [],
            ["c-suraksha-death-claim"],
        ),
        _r(
            "suraksha",
            "life_insurance",
            ins_products,
            "suraksha-nominee-early",
            15,
            {
                "op": "all",
                "of": [
                    {"op": "present", "fact": "nomination"},
                    {"op": "detail_in", "detail": "policy_in_force", "values": ["in_force", "paid_up"]},
                    {"op": "detail_eq", "detail": "policy_age_band", "value": "under_3_years"},
                ],
            },
            _out(
                "supported_procedure",
                "nominee",
                "{claimant} can send the death claim form to {institution}, with the doctor's certificate and hospital records.",
                "{claimant} {institution} को मृत्यु दावा फ़ॉर्म, डॉक्टर के प्रमाण पत्र और अस्पताल के रिकॉर्ड के साथ भेज सकते हैं।",
                "{claimant} {institution} ko death claim form, doctor ke certificate aur hospital records ke saath bhej sakte hain.",
                T(
                    "A nominee is registered and the policy is less than three years old.",
                    "नॉमिनी दर्ज है और पॉलिसी तीन साल से कम पुरानी है।",
                    "Nominee registered hai aur policy teen saal se kam purani hai.",
                ),
                [q_ins],
            ),
            [DEATH, ID, bank, policy_doc, {"id": "early", "type": "all_of", "items": [D("medical-attendant-certificate"), D("hospital-records")]}],
            ["suraksha:SJB-3783", "suraksha:SJB-3784"],
            [],
            ["c-suraksha-death-claim", "c-suraksha-early-claim", "c-suraksha-lost-policy"],
        ),
        _r(
            "suraksha",
            "life_insurance",
            ins_products,
            "suraksha-nominee",
            20,
            {
                "op": "all",
                "of": [
                    {"op": "present", "fact": "nomination"},
                    {"op": "detail_in", "detail": "policy_in_force", "values": ["in_force", "paid_up"]},
                    {"op": "detail_eq", "detail": "policy_age_band", "value": "3_years_or_more"},
                ],
            },
            _out(
                "supported_procedure",
                "nominee",
                "{claimant} can send the death claim form to {institution} with the policy bond and bank proof.",
                "{claimant} {institution} को पॉलिसी बॉन्ड और बैंक प्रमाण के साथ मृत्यु दावा फ़ॉर्म भेज सकते हैं।",
                "{claimant} {institution} ko policy bond aur bank proof ke saath death claim form bhej sakte hain.",
                T("A nominee is registered and the policy was in force.", "नॉमिनी दर्ज है और पॉलिसी चालू थी।", "Nominee registered hai aur policy chalu thi."),
                [q_ins],
            ),
            [DEATH, ID, bank, policy_doc],
            ["suraksha:SJB-3783"],
            [],
            ["c-suraksha-death-claim", "c-suraksha-lost-policy"],
        ),
        _r(
            "suraksha",
            "life_insurance",
            ins_products,
            "suraksha-no-nominee",
            30,
            {"op": "absent", "fact": "nomination"},
            _out(
                "supported_procedure",
                "legal_representative",
                "{institution} asks for a court document such as a succession certificate. A qualified lawyer can explain which one fits.",
                "{institution} उत्तराधिकार प्रमाण पत्र जैसा अदालती दस्तावेज़ माँगती है। कौन सा उपयुक्त है, यह कोई योग्य वकील बता सकता है।",
                "{institution} succession certificate jaisa court document maangta hai. Kaunsa sahi hai, yeh koi qualified lawyer bata sakta hai.",
                T("No nominee is registered on the policy.", "पॉलिसी पर कोई नॉमिनी दर्ज नहीं है।", "Policy par koi nominee registered nahi hai."),
                [q_ins],
                handoff="professional",
            ),
            [DEATH, ID, bank, policy_doc, COURT],
            ["suraksha:SJB-3783"],
            [],
            ["c-suraksha-no-nominee"],
        ),
    ]
    # ---------------------------------------------------------------- EPF and pension
    attest = {"id": "attest", "type": "all_of", "items": [D("employer-attestation")]}
    q_emp = T(
        "Ask {institution}: does the employer need to attest the form, or can it be filed without that?",
        "{institution} से पूछें: क्या फ़ॉर्म पर नियोक्ता का सत्यापन चाहिए, या उसके बिना भरा जा सकता है?",
        "{institution} se poochhein: kya form par employer ka attestation chahiye, ya uske bina bhara ja sakta hai?",
    )
    out += [
        _r(
            "shramik",
            "epf_pension",
            ["provident_fund"],
            "shramik-pf-nominee",
            20,
            {"op": "present", "fact": "nomination"},
            _out(
                "supported_procedure",
                "nominee",
                "{claimant} can file form SN-20 at {institution}, attested by the last employer.",
                "{claimant} आख़िरी नियोक्ता के सत्यापन के साथ {institution} में फ़ॉर्म SN-20 भर सकते हैं।",
                "{claimant} last employer ke attestation ke saath {institution} mein form SN-20 bhar sakte hain.",
                T("A nominee is registered for the provident fund.", "भविष्य निधि के लिए नॉमिनी दर्ज है।", "Provident fund ke liye nominee registered hai."),
                [q_emp],
            ),
            [DEATH, ID, {"id": "bank", "type": "all_of", "items": [D("claimant-bank-proof")]}, attest],
            ["shramik:SN-20"],
            [],
            ["c-shramik-pf"],
        ),
        _r(
            "shramik",
            "epf_pension",
            ["provident_fund"],
            "shramik-pf-family",
            30,
            {"op": "absent", "fact": "nomination"},
            _out(
                "supported_procedure",
                "legal_heir",
                "The family members can file form SN-20 together at {institution}, with a declaration listing them.",
                "परिवार के सदस्य {institution} में अपनी सूची वाले घोषणा पत्र के साथ मिलकर फ़ॉर्म SN-20 भर सकते हैं।",
                "Family members {institution} mein apni list wale declaration ke saath milkar form SN-20 bhar sakte hain.",
                T(
                    "No nominee is registered, so the family members claim together.",
                    "कोई नॉमिनी दर्ज नहीं, इसलिए परिवार के सदस्य मिलकर दावा करते हैं।",
                    "Koi nominee registered nahi, isliye family members milkar claim karte hain.",
                ),
                [q_emp],
            ),
            [DEATH, ID, {"id": "family", "type": "all_of", "items": [D("family-members-declaration")]}, attest],
            ["shramik:SN-20"],
            [],
            ["c-shramik-pf"],
        ),
        _r(
            "shramik",
            "epf_pension",
            ["family_pension"],
            "shramik-pension-spouse",
            20,
            {"op": "detail_eq", "detail": "pension_claimant_category", "value": "spouse"},
            _out(
                "supported_procedure",
                None,
                "The surviving spouse can file form SN-10D at {institution} with proof of marriage.",
                "जीवित जीवनसाथी विवाह के प्रमाण के साथ {institution} में फ़ॉर्म SN-10D भर सकते हैं।",
                "Surviving spouse shaadi ke proof ke saath {institution} mein form SN-10D bhar sakte hain.",
                T(
                    "You said the surviving spouse is claiming the family pension.",
                    "आपने बताया कि पारिवारिक पेंशन जीवित जीवनसाथी माँग रहे हैं।",
                    "Aapne bataya ki family pension surviving spouse claim kar rahe hain.",
                ),
                [q_emp],
            ),
            [DEATH, ID, {"id": "marriage", "type": "all_of", "items": [D("marriage-proof")]}, attest],
            ["shramik:SN-10D"],
            [],
            ["c-shramik-pension"],
        ),
        _r(
            "shramik",
            "epf_pension",
            ["family_pension"],
            "shramik-pension-child",
            21,
            {"op": "detail_eq", "detail": "pension_claimant_category", "value": "child"},
            _out(
                "supported_procedure",
                None,
                "The child, or their guardian if under 18, can file form SN-10D at {institution} with proof of age.",
                "संतान, या 18 से कम हो तो अभिभावक, उम्र के प्रमाण के साथ {institution} में फ़ॉर्म SN-10D भर सकते हैं।",
                "Bachcha, ya 18 se kam ho to guardian, umar ke proof ke saath {institution} mein form SN-10D bhar sakte hain.",
                T(
                    "You said a child is claiming the family pension.",
                    "आपने बताया कि पारिवारिक पेंशन एक संतान माँग रही है।",
                    "Aapne bataya ki family pension ek bachcha claim kar raha hai.",
                ),
                [q_emp],
            ),
            [DEATH, ID, {"id": "child", "type": "all_of", "items": [D("child-birth-proof")]}, attest],
            ["shramik:SN-10D"],
            [],
            ["c-shramik-pension"],
        ),
        _r(
            "shramik",
            "epf_pension",
            ["linked_insurance"],
            "shramik-edli",
            20,
            {"op": "any", "of": [{"op": "present", "fact": "nomination"}, {"op": "absent", "fact": "nomination"}]},
            _out(
                "supported_procedure",
                None,
                "The nominee, or the family members if there is none, can claim on form SN-5IF at {institution}.",
                "नॉमिनी, या न हो तो परिवार के सदस्य, {institution} में फ़ॉर्म SN-5IF पर दावा कर सकते हैं।",
                "Nominee, ya na ho to family members, {institution} mein form SN-5IF par claim kar sakte hain.",
                T(
                    "The linked insurance benefit is claimed separately from the provident fund.",
                    "संबद्ध बीमा लाभ भविष्य निधि से अलग माँगा जाता है।",
                    "Linked insurance benefit provident fund se alag claim hota hai.",
                ),
                [q_emp],
            ),
            [DEATH, ID, {"id": "bank", "type": "all_of", "items": [D("claimant-bank-proof")]}, attest],
            ["shramik:SN-5IF"],
            [],
            ["c-shramik-edli"],
        ),
    ]
    # ---------------------------------------------------------------- mutual funds and demat
    for inst, cat, prods, fig, agg, form, cite_t, cite_h, kyc_doc, extra_doc in (
        (
            "ganga-mf",
            "mutual_fund",
            ["folio"],
            "fig-ganga-threshold",
            "agg-ganga",
            "ganga-mf:GT-1",
            "c-ganga-transmission",
            "c-ganga-heirs",
            "claimant-kyc",
            "account-statement",
        ),
        (
            "narmada",
            "demat",
            ["demat_account"],
            "fig-narmada-threshold",
            "agg-narmada",
            "narmada:NT-2",
            "c-narmada-transmission",
            "c-narmada-heirs",
            "claimant-kyc",
            "client-master",
        ),
    ):
        req = {"id": "request", "type": "all_of", "items": [D("transmission-request")]}
        kyc = {"id": "kyc", "type": "all_of", "items": [D(kyc_doc)]}
        rec = {"id": "record", "type": "optional" if cat == "mutual_fund" else "all_of", "items": [D(extra_doc)]}
        q = T(
            "Ask {institution}: should units be moved to the claimant's own folio or account, or redeemed?",
            "{institution} से पूछें: यूनिट दावेदार के अपने फ़ोलियो या खाते में जाएँ, या भुना दी जाएँ?",
            "{institution} se poochhein: units claimant ke apne folio ya account mein jaayein, ya redeem ho?",
        )
        if cat == "mutual_fund":
            out.append(
                _r(
                    inst,
                    cat,
                    prods,
                    f"{inst}-in-demat",
                    5,
                    {"op": "detail_eq", "detail": "holding_format", "value": "demat"},
                    _out(
                        "needs_information",
                        None,
                        "These units are held in a demat account, so the depository participant handles the transmission. Add the demat account to your list.",
                        "ये यूनिट डीमैट खाते में हैं, इसलिए ट्रांसमिशन डिपॉज़िटरी प्रतिभागी करता है। डीमैट खाता अपनी सूची में जोड़ें।",
                        "Yeh units demat account mein hain, isliye transmission depository participant karta hai. Demat account apni list mein jodein.",
                        T(
                            "A fund house cannot transmit units held in demat form.",
                            "फंड हाउस डीमैट रूप में रखी यूनिट ट्रांसमिट नहीं कर सकता।",
                            "Fund house demat form mein rakhi units transmit nahi kar sakta.",
                        ),
                        [q],
                    ),
                    [],
                    [],
                    [],
                    [cite_t],
                )
            )
        out += [
            _r(
                inst,
                cat,
                prods,
                f"{inst}-survivor",
                10,
                {"op": "all", "of": [{"op": "eq", "fact": "holding", "value": "joint"}, {"op": "present", "fact": "surviving_holders"}]},
                _out(
                    "supported_procedure",
                    "surviving_holder",
                    "{claimant} can send the transmission request to {institution} as the surviving holder.",
                    "{claimant} जीवित धारक के रूप में {institution} को ट्रांसमिशन अनुरोध भेज सकते हैं।",
                    "{claimant} surviving holder ki tarah {institution} ko transmission request bhej sakte hain.",
                    T(
                        "The holding is joint and you confirmed who survives.",
                        "होल्डिंग जॉइंट है और आपने जीवित धारक की पुष्टि की है।",
                        "Holding joint hai aur aapne surviving holder confirm kiya hai.",
                    ),
                    [q],
                ),
                [DEATH, req, kyc, rec],
                [form],
                [],
                [cite_t],
            ),
            _r(
                inst,
                cat,
                prods,
                f"{inst}-nominee",
                20,
                {"op": "all", "of": [{"op": "present", "fact": "nomination"}, NOT_JOINT]},
                _out(
                    "supported_procedure",
                    "nominee",
                    "{claimant} can send the transmission request to {institution} as the nominee.",
                    "{claimant} नॉमिनी के रूप में {institution} को ट्रांसमिशन अनुरोध भेज सकते हैं।",
                    "{claimant} nominee ki tarah {institution} ko transmission request bhej sakte hain.",
                    T("A nominee is registered.", "नॉमिनी दर्ज है।", "Nominee registered hai."),
                    [q],
                ),
                [DEATH, req, kyc, rec],
                [form],
                [],
                [cite_t],
            ),
            _r(
                inst,
                cat,
                prods,
                f"{inst}-heirs-simplified",
                30,
                {"op": "all", "of": [{"op": "absent", "fact": "nomination"}, NOT_JOINT, {"op": "aggregate_lte", "aggregate": agg, "figure": fig}]},
                _out(
                    "supported_procedure",
                    "legal_heir",
                    "The legal heirs can apply to {institution} with an indemnity and an affidavit.",
                    "कानूनी वारिस क्षतिपूर्ति और शपथपत्र के साथ {institution} में आवेदन कर सकते हैं।",
                    "Legal heirs indemnity aur affidavit ke saath {institution} mein apply kar sakte hain.",
                    T(
                        "No nominee, and the total you gave is within the stated limit.",
                        "नॉमिनी नहीं, और आपकी बताई कुल राशि बताई सीमा के भीतर है।",
                        "Nominee nahi, aur aapka bataya total batayi limit ke andar hai.",
                    ),
                    [q],
                ),
                [DEATH, req, kyc, {"id": "heirs", "type": "all_of", "items": [D("indemnity-bond"), D("affidavit-heirs")]}, rec],
                [form],
                [fig],
                [cite_h],
            ),
            _r(
                inst,
                cat,
                prods,
                f"{inst}-heirs-court",
                31,
                {"op": "all", "of": [{"op": "absent", "fact": "nomination"}, NOT_JOINT, {"op": "aggregate_gt", "aggregate": agg, "figure": fig}]},
                _out(
                    "supported_procedure",
                    "legal_representative",
                    "{institution} asks for a court document such as a succession certificate. A qualified lawyer can explain which one fits.",
                    "{institution} उत्तराधिकार प्रमाण पत्र जैसा अदालती दस्तावेज़ माँगता है। कौन सा उपयुक्त है, यह कोई योग्य वकील बता सकता है।",
                    "{institution} succession certificate jaisa court document maangta hai. Kaunsa sahi hai, yeh koi qualified lawyer bata sakta hai.",
                    T(
                        "No nominee, and the total you gave is above the stated limit.",
                        "नॉमिनी नहीं, और आपकी बताई कुल राशि बताई सीमा से ऊपर है।",
                        "Nominee nahi, aur aapka bataya total batayi limit se upar hai.",
                    ),
                    [q],
                    handoff="professional",
                ),
                [DEATH, req, kyc, COURT, rec],
                [form],
                [fig],
                [cite_h],
            ),
        ]
    # ---------------------------------------------------------------- government benefit (fictional scheme)
    qw = T(
        "Ask {institution}: what is the last date to apply, and does the applicant need to visit in person?",
        "{institution} से पूछें: आवेदन की आख़िरी तारीख़ क्या है, और क्या आवेदक को खुद आना होगा?",
        "{institution} se poochhein: apply karne ki last date kya hai, aur kya applicant ko khud aana hoga?",
    )
    out += [
        _r(
            "sample-welfare",
            "government_benefit",
            ["state_family_benefit"],
            "welfare-not-breadwinner",
            5,
            {"op": "detail_eq", "detail": "breadwinner_death", "value": False},
            _out(
                "needs_information",
                None,
                "Ask {institution} whether any scheme applies. This sample scheme is for the death of a household's main earner.",
                "{institution} से पूछें कि कोई योजना लागू होती है या नहीं। यह नमूना योजना परिवार के मुख्य कमाने वाले के देहांत के लिए है।",
                "{institution} se poochhein ki koi scheme laagu hoti hai ya nahi. Yeh sample scheme family ke main earner ke dehaant ke liye hai.",
                T(
                    "You said the person who died was not the household's main earner.",
                    "आपने बताया कि जिनका देहांत हुआ वे परिवार के मुख्य कमाने वाले नहीं थे।",
                    "Aapne bataya ki jinka dehaant hua woh family ke main earner nahi the.",
                ),
                [qw],
            ),
            [],
            [],
            [],
            ["c-welfare-scheme"],
        ),
        _r(
            "sample-welfare",
            "government_benefit",
            ["state_family_benefit"],
            "welfare-priority",
            20,
            {
                "op": "all",
                "of": [
                    {"op": "detail_eq", "detail": "breadwinner_death", "value": True},
                    {"op": "detail_eq", "detail": "household_card", "value": "priority_household"},
                ],
            },
            _out(
                "supported_procedure",
                None,
                "The household can apply on form SW-1 at {institution} within the scheme's time limit.",
                "परिवार योजना की समय-सीमा में {institution} में फ़ॉर्म SW-1 पर आवेदन कर सकता है।",
                "Family scheme ki time limit mein {institution} mein form SW-1 par apply kar sakta hai.",
                T(
                    "The main earner died and the household has a priority card.",
                    "मुख्य कमाने वाले का देहांत हुआ और परिवार के पास प्राथमिकता कार्ड है।",
                    "Main earner ka dehaant hua aur family ke paas priority card hai.",
                ),
                [qw],
            ),
            [
                DEATH,
                ID,
                {"id": "household", "type": "all_of", "items": [D("household-card"), D("income-declaration"), D("age-proof-deceased")]},
                {"id": "bank", "type": "all_of", "items": [D("claimant-bank-proof")]},
            ],
            ["sample-welfare:SW-1"],
            [],
            ["c-welfare-scheme"],
        ),
        _r(
            "sample-welfare",
            "government_benefit",
            ["state_family_benefit"],
            "welfare-other-card",
            25,
            {
                "op": "all",
                "of": [
                    {"op": "detail_eq", "detail": "breadwinner_death", "value": True},
                    {"op": "detail_in", "detail": "household_card", "values": ["other_card", "no_card"]},
                ],
            },
            _out(
                "needs_information",
                None,
                "Ask {institution} whether the household qualifies without a priority card, and what proof of income it accepts.",
                "{institution} से पूछें कि प्राथमिकता कार्ड के बिना परिवार पात्र है या नहीं, और आय का कौन सा प्रमाण मान्य है।",
                "{institution} se poochhein ki priority card ke bina family eligible hai ya nahi, aur income ka kaunsa proof maanya hai.",
                T(
                    "Eligibility depends on the household's income, which the office decides.",
                    "पात्रता परिवार की आय पर निर्भर है, जो कार्यालय तय करता है।",
                    "Eligibility family ki income par depend karti hai, jo office tay karta hai.",
                ),
                [qw],
            ),
            [],
            [],
            [],
            ["c-welfare-scheme"],
        ),
    ]
    # ---------------------------------------------------------------- post office (product must be chosen first)
    post_products = ["posb", "td", "rd", "mis", "scss", "nsc", "kvp", "ppf", "ssa"]
    rec = {"id": "record", "type": "all_of", "items": [D("postal-passbook-or-certificate")]}
    qp = T(
        "Ask {institution}: does the claim go to the office where the account is, or any office?",
        "{institution} से पूछें: दावा उसी दफ़्तर में जाएगा जहाँ खाता है, या किसी भी दफ़्तर में?",
        "{institution} se poochhein: claim usi office mein jaayega jahan account hai, ya kisi bhi office mein?",
    )
    out += [
        _r(
            "dak-sample",
            "post_office",
            post_products,
            "dak-survivor",
            10,
            {"op": "all", "of": [{"op": "eq", "fact": "holding", "value": "joint"}, {"op": "present", "fact": "surviving_holders"}]},
            _out(
                "supported_procedure",
                "surviving_holder",
                "{claimant} can apply on form SD-11 at {institution} as the surviving holder.",
                "{claimant} जीवित धारक के रूप में {institution} में फ़ॉर्म SD-11 पर आवेदन कर सकते हैं।",
                "{claimant} surviving holder ki tarah {institution} mein form SD-11 par apply kar sakte hain.",
                T(
                    "The account is joint and you confirmed who survives.",
                    "खाता जॉइंट है और आपने जीवित धारक की पुष्टि की है।",
                    "Account joint hai aur aapne surviving holder confirm kiya hai.",
                ),
                [qp],
            ),
            [DEATH, ID, rec],
            ["dak-sample:SD-11"],
            [],
            ["c-dak-claim"],
        ),
        _r(
            "dak-sample",
            "post_office",
            post_products,
            "dak-nominee",
            20,
            {"op": "all", "of": [{"op": "present", "fact": "nomination"}, NOT_JOINT]},
            _out(
                "supported_procedure",
                "nominee",
                "{claimant} can apply on form SD-11 at {institution} as the nominee.",
                "{claimant} नॉमिनी के रूप में {institution} में फ़ॉर्म SD-11 पर आवेदन कर सकते हैं।",
                "{claimant} nominee ki tarah {institution} mein form SD-11 par apply kar sakte hain.",
                T("A nominee is registered.", "नॉमिनी दर्ज है।", "Nominee registered hai."),
                [qp],
            ),
            [DEATH, ID, rec],
            ["dak-sample:SD-11"],
            [],
            ["c-dak-claim"],
        ),
        _r(
            "dak-sample",
            "post_office",
            post_products,
            "dak-heirs-simplified",
            30,
            {
                "op": "all",
                "of": [{"op": "absent", "fact": "nomination"}, NOT_JOINT, {"op": "aggregate_lte", "aggregate": "agg-dak", "figure": "fig-dak-threshold"}],
            },
            _out(
                "supported_procedure",
                "legal_heir",
                "The legal heirs can apply on form SD-11 at {institution} with an indemnity and an affidavit.",
                "कानूनी वारिस क्षतिपूर्ति और शपथपत्र के साथ {institution} में फ़ॉर्म SD-11 पर आवेदन कर सकते हैं।",
                "Legal heirs indemnity aur affidavit ke saath {institution} mein form SD-11 par apply kar sakte hain.",
                T(
                    "No nominee, and the total you gave is within the stated limit.",
                    "नॉमिनी नहीं, और आपकी बताई कुल राशि बताई सीमा के भीतर है।",
                    "Nominee nahi, aur aapka bataya total batayi limit ke andar hai.",
                ),
                [qp],
            ),
            [DEATH, ID, rec, {"id": "heirs", "type": "all_of", "items": [D("indemnity-bond"), D("affidavit-heirs")]}],
            ["dak-sample:SD-11"],
            ["fig-dak-threshold"],
            ["c-dak-claim"],
        ),
        _r(
            "dak-sample",
            "post_office",
            post_products,
            "dak-heirs-court",
            31,
            {
                "op": "all",
                "of": [{"op": "absent", "fact": "nomination"}, NOT_JOINT, {"op": "aggregate_gt", "aggregate": "agg-dak", "figure": "fig-dak-threshold"}],
            },
            _out(
                "supported_procedure",
                "legal_representative",
                "{institution} asks for a court document such as a succession certificate. A qualified lawyer can explain which one fits.",
                "{institution} उत्तराधिकार प्रमाण पत्र जैसा अदालती दस्तावेज़ माँगता है। कौन सा उपयुक्त है, यह कोई योग्य वकील बता सकता है।",
                "{institution} succession certificate jaisa court document maangta hai. Kaunsa sahi hai, yeh koi qualified lawyer bata sakta hai.",
                T(
                    "No nominee, and the total you gave is above the stated limit.",
                    "नॉमिनी नहीं, और आपकी बताई कुल राशि बताई सीमा से ऊपर है।",
                    "Nominee nahi, aur aapka bataya total batayi limit se upar hai.",
                ),
                [qp],
                handoff="professional",
            ),
            [DEATH, ID, rec, COURT],
            ["dak-sample:SD-11"],
            ["fig-dak-threshold"],
            ["c-dak-claim"],
        ),
    ]
    return out
