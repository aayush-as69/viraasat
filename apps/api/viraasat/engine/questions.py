"""Fact-based questions.

These questions depend only on what the family has or has not confirmed. They
never assert a procedure, form, amount or deadline, so they are safe to show
even when no reviewed policy covers an account.
"""

from __future__ import annotations

from .modules import MODULES


def product_name(product: str, category: str | None = None) -> dict:
    cats = [MODULES[category]] if category in MODULES else list(MODULES.values())
    for m in cats:
        if product in m.products:
            return m.products[product]
    return {"en": product.replace("_", " "), "hi": product.replace("_", " ")}


def _fill(template: dict, **kw) -> dict:
    out = {}
    for lang, text in template.items():
        vals = {k: (v.get(lang) or v.get("en")) if isinstance(v, dict) else v for k, v in kw.items()}
        out[lang] = text.format(**vals)
    return out


# For each missing fact: a question to the family, and a question to ask the institution.
FACT_QUESTIONS = {
    "nomination": {
        "user": {
            "en": "Do you know whether a nominee is registered on this {product}?",
            "hi": "क्या आपको पता है कि इस {product} पर कोई नॉमिनी दर्ज है?",
            "hi-Latn": "Kya aapko pata hai ki is {product} par koi nominee registered hai?",
        },
        "institution": {
            "en": "Ask {institution}: is a nominee registered on this {product}?",
            "hi": "{institution} से पूछें: क्या इस {product} पर कोई नॉमिनी दर्ज है?",
            "hi-Latn": "{institution} se poochhein: kya is {product} par koi nominee registered hai?",
        },
    },
    "holding": {
        "user": {
            "en": "Was this {product} in one name, or joint with someone?",
            "hi": "क्या यह {product} एक ही नाम में था, या किसी के साथ जॉइंट था?",
            "hi-Latn": "Kya yeh {product} ek hi naam mein tha, ya kisi ke saath joint tha?",
        },
        "institution": {
            "en": "Ask {institution}: was this {product} held singly or jointly?",
            "hi": "{institution} से पूछें: यह {product} अकेले नाम में था या जॉइंट?",
            "hi-Latn": "{institution} se poochhein: yeh {product} single naam mein tha ya joint?",
        },
    },
    "operating_mandate": {
        "user": {
            "en": "Do you know the joint account's operating instruction, such as 'either or survivor'?",
            "hi": "क्या आपको जॉइंट खाते का संचालन निर्देश पता है, जैसे 'either or survivor'?",
            "hi-Latn": "Kya aapko joint account ka operating instruction pata hai, jaise 'either or survivor'?",
        },
        "institution": {
            "en": "Ask {institution}: what operating instruction is recorded on this joint {product}, and what does it mean for the surviving holder?",
            "hi": "{institution} से पूछें: इस जॉइंट {product} पर कौन सा संचालन निर्देश दर्ज है, और जीवित धारक के लिए इसका क्या अर्थ है?",
            "hi-Latn": "{institution} se poochhein: is joint {product} par kaunsa operating instruction recorded hai, aur surviving holder ke liye iska kya matlab hai?",
        },
    },
    "surviving_holders": {
        "user": {
            "en": "Who is the other holder on this {product}?",
            "hi": "इस {product} में दूसरे धारक कौन हैं?",
            "hi-Latn": "Is {product} mein doosre holder kaun hain?",
        },
        "institution": {
            "en": "Ask {institution}: who is recorded as the surviving holder on this {product}?",
            "hi": "{institution} से पूछें: इस {product} पर जीवित धारक के रूप में कौन दर्ज है?",
            "hi-Latn": "{institution} se poochhein: is {product} par surviving holder kaun recorded hai?",
        },
    },
    "joint_holders": {
        "user": {
            "en": "Who else was named on this {product}?",
            "hi": "इस {product} में और किसका नाम था?",
            "hi-Latn": "Is {product} mein aur kiska naam tha?",
        },
        "institution": {
            "en": "Ask {institution}: which names are recorded on this {product}?",
            "hi": "{institution} से पूछें: इस {product} पर किन लोगों के नाम दर्ज हैं?",
            "hi-Latn": "{institution} se poochhein: is {product} par kin logon ke naam recorded hain?",
        },
    },
    "primary_claimant": {
        "user": {
            "en": "Who in the family will make the claim for this {product}?",
            "hi": "इस {product} का दावा परिवार में कौन करेगा?",
            "hi-Latn": "Is {product} ka claim family mein kaun karega?",
        },
        "institution": {
            "en": "Ask {institution}: who can make the claim for this {product}, and in what capacity?",
            "hi": "{institution} से पूछें: इस {product} का दावा कौन और किस हैसियत से कर सकता है?",
            "hi-Latn": "{institution} se poochhein: is {product} ka claim kaun aur kis role mein kar sakta hai?",
        },
    },
    "amount": {
        "user": {
            "en": "Do you know roughly how much is in this {product}? A range is fine, or say you're not sure.",
            "hi": "क्या आपको अंदाज़ा है कि इस {product} में कितनी रकम है? सीमा बताना भी ठीक है, या 'पता नहीं' चुनें।",
            "hi-Latn": "Kya aapko andaaza hai ki is {product} mein kitni rakam hai? Range bhi chalega, ya 'pata nahi' chunein.",
        },
        "institution": {
            "en": "Ask {institution}: what was the balance on this {product} on the date of death?",
            "hi": "{institution} से पूछें: मृत्यु की तारीख़ पर इस {product} में कितनी राशि थी?",
            "hi-Latn": "{institution} se poochhein: death ki date par is {product} mein kitna balance tha?",
        },
    },
    "will": {
        "user": {
            "en": "Did they leave a will?",
            "hi": "क्या उन्होंने कोई वसीयत छोड़ी है?",
            "hi-Latn": "Kya unhone koi will (vasiyat) chhodi hai?",
        },
        "institution": {
            "en": "Ask {institution}: does a will change what you need for this {product}?",
            "hi": "{institution} से पूछें: क्या वसीयत होने से इस {product} के लिए ज़रूरी कागज़ बदलते हैं?",
            "hi-Latn": "{institution} se poochhein: kya will hone se is {product} ke liye zaroori documents badalte hain?",
        },
    },
    "representation": {
        "user": {
            "en": "Has anyone obtained a probate, letters of administration or succession certificate?",
            "hi": "क्या किसी ने प्रोबेट, प्रशासन पत्र या उत्तराधिकार प्रमाण पत्र लिया है?",
            "hi-Latn": "Kya kisi ne probate, letters of administration ya succession certificate liya hai?",
        },
        "institution": {
            "en": "Ask {institution}: is a court document such as a succession certificate needed for this {product}?",
            "hi": "{institution} से पूछें: क्या इस {product} के लिए उत्तराधिकार प्रमाण पत्र जैसा अदालती दस्तावेज़ ज़रूरी है?",
            "hi-Latn": "{institution} se poochhein: kya is {product} ke liye succession certificate jaisa court document zaroori hai?",
        },
    },
    "minor_involved": {
        "user": {
            "en": "Is any nominee or claimant under 18?",
            "hi": "क्या कोई नॉमिनी या दावेदार 18 साल से कम उम्र का है?",
            "hi-Latn": "Kya koi nominee ya claimant 18 saal se kam umar ka hai?",
        },
        "institution": {
            "en": "Ask {institution}: who signs for a nominee or claimant who is under 18?",
            "hi": "{institution} से पूछें: 18 साल से कम उम्र के नॉमिनी या दावेदार की ओर से कौन हस्ताक्षर करेगा?",
            "hi-Latn": "{institution} se poochhein: 18 saal se kam umar ke nominee ya claimant ki taraf se kaun sign karega?",
        },
    },
    "dispute": {
        "user": {
            "en": "Does anyone in the family disagree about this {product}?",
            "hi": "क्या परिवार में इस {product} को लेकर कोई असहमति है?",
            "hi-Latn": "Kya family mein is {product} ko lekar koi disagreement hai?",
        },
        "institution": {
            "en": "Ask {institution}: what happens to a claim on this {product} if family members disagree?",
            "hi": "{institution} से पूछें: परिवार में असहमति हो तो इस {product} के दावे का क्या होता है?",
            "hi-Latn": "{institution} se poochhein: family mein disagreement ho to is {product} ke claim ka kya hota hai?",
        },
    },
    "court_restriction": {
        "user": {
            "en": "Has any court or authority ordered a hold on this {product}?",
            "hi": "क्या किसी अदालत या प्राधिकरण ने इस {product} पर रोक लगाई है?",
            "hi-Latn": "Kya kisi court ya authority ne is {product} par rok lagayi hai?",
        },
        "institution": {
            "en": "Ask {institution}: is there any hold or restriction recorded on this {product}?",
            "hi": "{institution} से पूछें: क्या इस {product} पर कोई रोक दर्ज है?",
            "hi-Latn": "{institution} se poochhein: kya is {product} par koi hold ya restriction recorded hai?",
        },
    },
    "maturity_date": {
        "user": {
            "en": "Do you know when this {product} matures? The receipt usually shows it.",
            "hi": "क्या आपको पता है यह {product} कब परिपक्व होगी? रसीद पर अक्सर लिखा होता है।",
            "hi-Latn": "Kya aapko pata hai yeh {product} kab mature hogi? Receipt par aksar likha hota hai.",
        },
        "institution": {
            "en": "Ask {institution}: what is the maturity date of this {product}?",
            "hi": "{institution} से पूछें: इस {product} की परिपक्वता तिथि क्या है?",
            "hi-Latn": "{institution} se poochhein: is {product} ki maturity date kya hai?",
        },
    },
    "early_closure_requested": {
        "user": {
            "en": "Does the family want this {product} closed before it matures, or kept until maturity?",
            "hi": "क्या परिवार यह {product} परिपक्वता से पहले बंद करना चाहता है, या परिपक्वता तक रखना?",
            "hi-Latn": "Kya family yeh {product} maturity se pehle band karna chahti hai, ya maturity tak rakhna?",
        },
        "institution": {
            "en": "Ask {institution}: can this joint {product} be closed early after a holder's death, and is any interest deducted?",
            "hi": "{institution} से पूछें: क्या धारक की मृत्यु के बाद यह जॉइंट {product} समय से पहले बंद हो सकती है, और क्या ब्याज कटता है?",
            "hi-Latn": "{institution} se poochhein: kya holder ki death ke baad yeh joint {product} jaldi band ho sakti hai, aur kya interest kat-ta hai?",
        },
    },
}

GENERIC_INSTITUTION_QUESTION = {
    "en": "Ask {institution}: which claim form and document list currently apply to a {product} whose holder has died?",
    "hi": "{institution} से पूछें: जिस {product} के धारक की मृत्यु हो गई है, उसके लिए अभी कौन सा दावा फ़ॉर्म और दस्तावेज़ सूची लागू है?",
    "hi-Latn": "{institution} se poochhein: jis {product} ke holder ki death ho gayi hai, uske liye abhi kaunsa claim form aur document list lagu hai?",
}

HANDOFF_QUESTION = {
    "en": "Ask {institution} how a claim on this {product} proceeds while the disagreement or court matter is open, and consider speaking to a qualified lawyer.",
    "hi": "{institution} से पूछें कि असहमति या अदालती मामला चलते हुए इस {product} का दावा कैसे आगे बढ़ता है, और किसी योग्य वकील से बात करने पर विचार करें।",
    "hi-Latn": "{institution} se poochhein ki disagreement ya court matter chalte hue is {product} ka claim kaise aage badhta hai, aur kisi qualified lawyer se baat karne par vichaar karein.",
}

LEAD_QUESTION = {
    "en": "Confirm whether this exists before preparing a claim: {description}",
    "hi": "दावा तैयार करने से पहले पक्का करें कि यह मौजूद है: {description}",
    "hi-Latn": "Claim taiyaar karne se pehle confirm karein ki yeh exist karta hai: {description}",
}


def _detail_template(name: str, category: str | None):
    if not name.startswith("details.") or category not in MODULES:
        return None
    spec = MODULES[category].all_details().get(name[len("details.") :])
    return spec["question"] if spec else None


def questions_for(missing: list[str], institution_name: dict, product: str, category: str | None = None) -> tuple[list[dict], list[dict]]:
    """Questions for each missing fact or category detail (``details.<key>``)."""
    pname = product_name(product, category)
    user_qs, inst_qs = [], []
    for name in missing:
        tpl = FACT_QUESTIONS.get(name) or _detail_template(name, category)
        if not tpl:
            continue
        user_qs.append({"fact": name, "text": _fill(tpl["user"], product=pname, institution=institution_name)})
        if tpl.get("institution"):
            inst_qs.append({"fact": name, "text": _fill(tpl["institution"], product=pname, institution=institution_name)})
    return user_qs, inst_qs


def product_question(category: str, institution_name: dict) -> dict | None:
    m = MODULES.get(category)
    if not m or not m.product_question:
        return None
    return {"fact": "product", "text": _fill(m.product_question, institution=institution_name)}


def next_step(category: str, institution_name: dict) -> dict:
    return _fill(MODULES[category].next_step, institution=institution_name)


GENERIC_BY_CATEGORY = {
    "life_insurance": {
        "en": "Ask {institution}: which claim form and document list currently apply to a death claim on this {product}?",
        "hi": "{institution} से पूछें: इस {product} पर मृत्यु दावे के लिए अभी कौन सा दावा फ़ॉर्म और दस्तावेज़ सूची लागू है?",
        "hi-Latn": "{institution} se poochhein: is {product} par death claim ke liye abhi kaunsa claim form aur document list lagu hai?",
    },
    "epf_pension": {
        "en": "Ask {institution}: which claim forms and documents apply to the {product} after a member's death?",
        "hi": "{institution} से पूछें: सदस्य की मृत्यु के बाद {product} के लिए कौन से दावा फ़ॉर्म और दस्तावेज़ लागू हैं?",
        "hi-Latn": "{institution} se poochhein: member ki death ke baad {product} ke liye kaunse claim forms aur documents lagu hain?",
    },
    "mutual_fund": {
        "en": "Ask {institution}: which transmission request form and document list currently apply to this {product}?",
        "hi": "{institution} से पूछें: इस {product} के लिए अभी कौन सा ट्रांसमिशन अनुरोध फ़ॉर्म और दस्तावेज़ सूची लागू है?",
        "hi-Latn": "{institution} se poochhein: is {product} ke liye abhi kaunsa transmission request form aur document list lagu hai?",
    },
    "government_benefit": {
        "en": "Ask {institution}: which application form and documents apply to the {product} after a death in the family, and by when should the family apply?",
        "hi": "{institution} से पूछें: परिवार में मृत्यु के बाद {product} के लिए कौन सा आवेदन फ़ॉर्म और दस्तावेज़ लागू हैं, और परिवार को कब तक आवेदन करना चाहिए?",
        "hi-Latn": "{institution} se poochhein: family mein death ke baad {product} ke liye kaunsa application form aur documents lagu hain, aur family ko kab tak apply karna chahiye?",
    },
    "other": {
        "en": "Ask {institution}: what do you need from the family to deal with this {product}?",
        "hi": "{institution} से पूछें: इस {product} के लिए आपको परिवार से क्या चाहिए?",
        "hi-Latn": "{institution} se poochhein: is {product} ke liye aapko family se kya chahiye?",
    },
}
GENERIC_BY_CATEGORY["demat"] = GENERIC_BY_CATEGORY["mutual_fund"]


def generic_institution_question(institution_name: dict, product: str, category: str | None = None) -> dict:
    tpl = GENERIC_BY_CATEGORY.get(category, GENERIC_INSTITUTION_QUESTION)
    return {"fact": None, "text": _fill(tpl, product=product_name(product, category), institution=institution_name)}


def handoff_question(institution_name: dict, product: str, category: str | None = None) -> dict:
    return {"fact": None, "text": _fill(HANDOFF_QUESTION, product=product_name(product, category), institution=institution_name)}


def lead_question(description: str) -> dict:
    return {"fact": None, "text": _fill(LEAD_QUESTION, description=description)}


PRODUCT_INSTITUTION_QUESTION = {
    "en": "Ask {institution}: which scheme or product is this, and which claim form applies to it?",
    "hi": "{institution} से पूछें: यह कौन सी योजना या उत्पाद है, और इस पर कौन सा दावा फ़ॉर्म लागू है?",
    "hi-Latn": "{institution} se poochhein: yeh kaunsi scheme ya product hai, aur is par kaunsa claim form lagu hai?",
}


def product_question_for_institution(institution_name: dict, category: str) -> dict:
    return _fill(PRODUCT_INSTITUTION_QUESTION, institution=institution_name)
