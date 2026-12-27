"""Fixed and recurring deposits. Each deposit is tracked on its own."""

from .base import CategoryModule, T, detail

MODULE = CategoryModule(
    id="deposit",
    name=T("Fixed or recurring deposit", "सावधि या आवर्ती जमा", "FD ya RD"),
    description=T(
        "Each deposit is tracked separately with its holding terms, maturity and any request to close it early.",
        "हर जमा अलग से दर्ज होती है: धारक की शर्तें, परिपक्वता और समय से पहले बंद करने का कोई अनुरोध।",
        "Har deposit alag se track hota hai: holding terms, maturity aur jaldi band karne ki koi request.",
    ),
    products={
        "fixed_deposit": T("fixed deposit", "सावधि जमा (FD)", "FD"),
        "recurring_deposit": T("recurring deposit", "आवर्ती जमा (RD)", "RD"),
        "deposit_unspecified": T("deposit (type not known)", "जमा (प्रकार पता नहीं)", "deposit (type pata nahi)"),
    },
    facts=(
        "holding",
        "joint_holders",
        "surviving_holders",
        "operating_mandate",
        "nomination",
        "primary_claimant",
        "maturity_date",
        "early_closure_requested",
        "will",
        "representation",
        "amount",
        "dispute",
        "court_restriction",
    ),
    details={
        "receipt_available": detail(
            "bool",
            T("Deposit receipt or passbook is with the family", "जमा रसीद या पासबुक परिवार के पास है", "Deposit receipt ya passbook family ke paas hai"),
            user=T("Do you have the deposit receipt or passbook?", "क्या आपके पास जमा रसीद या पासबुक है?", "Kya aapke paas deposit receipt ya passbook hai?"),
            institution=T(
                "Ask {institution}: what do you need if the deposit receipt cannot be found?",
                "{institution} से पूछें: जमा रसीद न मिले तो क्या चाहिए?",
                "{institution} se poochhein: deposit receipt na mile to kya chahiye?",
            ),
        ),
    },
    safe_facts=("holding", "nomination", "operating_mandate", "surviving_holders", "maturity_date", "early_closure_requested"),
    next_step=T(
        "Ask the bank which claim form applies to this deposit, and whether it can be kept until maturity.",
        "बैंक से पूछें कि इस जमा के लिए कौन सा दावा फ़ॉर्म लागू है, और क्या इसे परिपक्वता तक रखा जा सकता है।",
        "Bank se poochhein ki is deposit ke liye kaunsa claim form lagu hai, aur kya ise maturity tak rakha ja sakta hai.",
    ),
    product_required=("deposit_unspecified",),
    product_question=T(
        "Was this a fixed deposit (one lump sum) or a recurring deposit (monthly instalments)? The receipt or passbook usually says.",
        "क्या यह सावधि जमा (एक बार में रकम) थी या आवर्ती जमा (हर महीने किस्त)? रसीद या पासबुक पर अक्सर लिखा होता है।",
        "Kya yeh FD (ek baar mein rakam) thi ya RD (har mahine kisht)? Receipt ya passbook par aksar likha hota hai.",
    ),
    institution_kinds=("bank",),
)
