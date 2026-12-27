"""Post office savings. The actual scheme must be selected before any procedure applies.

``scheme_unspecified`` always needs information. It never borrows another
scheme's checklist.
"""

from .base import CategoryModule, T, detail

MODULE = CategoryModule(
    id="post_office",
    name=T("Post office savings", "डाकघर बचत", "Post office savings"),
    description=T(
        "One entry per scheme account or certificate. Choose the actual scheme first; record the office and the form version you were given.",
        "हर योजना खाते या प्रमाणपत्र की एक प्रविष्टि। पहले असली योजना चुनें; दफ़्तर और मिले फ़ॉर्म का संस्करण दर्ज करें।",
        "Har scheme account ya certificate ki ek entry. Pehle asli scheme chunein; office aur mile form ka version record karein.",
    ),
    products={
        "posb": T("post office savings account", "डाकघर बचत खाता", "post office savings account"),
        "td": T("post office time deposit", "डाकघर सावधि जमा", "post office time deposit"),
        "rd": T("post office recurring deposit", "डाकघर आवर्ती जमा", "post office RD"),
        "mis": T("monthly income scheme account", "मासिक आय योजना खाता", "monthly income scheme account"),
        "scss": T("senior citizens savings scheme account", "वरिष्ठ नागरिक बचत योजना खाता", "senior citizens savings scheme account"),
        "nsc": T("national savings certificate", "राष्ट्रीय बचत पत्र", "NSC"),
        "kvp": T("kisan vikas patra", "किसान विकास पत्र", "KVP"),
        "ppf": T("public provident fund account", "लोक भविष्य निधि (PPF) खाता", "PPF account"),
        "ssa": T("sukanya samriddhi account", "सुकन्या समृद्धि खाता", "sukanya samriddhi account"),
        "scheme_unspecified": T("post office scheme (not known yet)", "डाकघर योजना (अभी पता नहीं)", "post office scheme (abhi pata nahi)"),
    },
    facts=(
        "holding",
        "joint_holders",
        "surviving_holders",
        "nomination",
        "primary_claimant",
        "will",
        "representation",
        "maturity_date",
        "amount",
        "dispute",
        "court_restriction",
    ),
    details={
        "office_name": detail(
            "text",
            T("Post office where it is held", "जिस डाकघर में है", "Jis post office mein hai"),
            user=T(
                "Which post office holds it? The passbook or certificate usually says.",
                "यह किस डाकघर में है? पासबुक या प्रमाणपत्र पर अक्सर लिखा होता है।",
                "Yeh kis post office mein hai? Passbook ya certificate par aksar likha hota hai.",
            ),
        ),
        "form_version": detail(
            "text",
            T("Version or date printed on the claim form", "दावा फ़ॉर्म पर छपा संस्करण या तारीख़", "Claim form par chhapa version ya date"),
            user=T(
                "If you have the claim form, what version or date is printed on it?",
                "अगर दावा फ़ॉर्म आपके पास है, तो उस पर कौन सा संस्करण या तारीख़ छपी है?",
                "Agar claim form aapke paas hai, to us par kaunsa version ya date chhapi hai?",
            ),
        ),
        "certificate_or_passbook": detail(
            "bool",
            T("Passbook or certificate is with the family", "पासबुक या प्रमाणपत्र परिवार के पास है", "Passbook ya certificate family ke paas hai"),
            user=T("Do you have the passbook or certificate?", "क्या आपके पास पासबुक या प्रमाणपत्र है?", "Kya aapke paas passbook ya certificate hai?"),
            institution=T(
                "Ask {institution}: what do you need if the passbook or certificate is lost?",
                "{institution} से पूछें: पासबुक या प्रमाणपत्र खो गया हो तो क्या चाहिए?",
                "{institution} se poochhein: passbook ya certificate kho gaya ho to kya chahiye?",
            ),
        ),
    },
    safe_facts=("holding", "nomination", "details.certificate_or_passbook"),
    next_step=T(
        "Ask the post office which claim form applies to this scheme, and note the version printed on it.",
        "डाकघर से पूछें कि इस योजना के लिए कौन सा दावा फ़ॉर्म लागू है, और उस पर छपा संस्करण लिख लें।",
        "Post office se poochhein ki is scheme ke liye kaunsa claim form lagu hai, aur us par chhapa version note kar lein.",
    ),
    product_required=("scheme_unspecified",),
    product_question=T(
        "Which post office scheme is this? Look at the passbook or certificate: for example savings account, time deposit, NSC, KVP, PPF or monthly income scheme.",
        "यह डाकघर की कौन सी योजना है? पासबुक या प्रमाणपत्र देखें: जैसे बचत खाता, सावधि जमा, NSC, KVP, PPF या मासिक आय योजना।",
        "Yeh post office ki kaunsi scheme hai? Passbook ya certificate dekhein: jaise savings account, time deposit, NSC, KVP, PPF ya monthly income scheme.",
    ),
    institution_kinds=("post",),
)
