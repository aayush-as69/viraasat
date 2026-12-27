"""Demat accounts: depository, participant, holding pattern and transmission.

Kept distinct from mutual fund folios. Fund units shown inside a demat
account are recorded here.
"""

from ._transmission import transmission_status
from .base import CategoryModule, T, detail

MODULE = CategoryModule(
    id="demat",
    name=T("Demat account and securities", "डीमैट खाता और प्रतिभूतियाँ", "Demat account aur securities"),
    description=T(
        "One entry per demat account. Record the depository participant, the depository, the holding pattern and the transmission request.",
        "हर डीमैट खाते की एक प्रविष्टि। डिपॉज़िटरी पार्टिसिपेंट, डिपॉज़िटरी, धारण का तरीका और ट्रांसमिशन अनुरोध दर्ज करें।",
        "Har demat account ki ek entry. Depository participant, depository, holding pattern aur transmission request record karein.",
    ),
    products={"demat_account": T("demat account", "डीमैट खाता", "demat account")},
    facts=(
        "holding",
        "joint_holders",
        "surviving_holders",
        "nomination",
        "primary_claimant",
        "will",
        "representation",
        "amount",
        "dispute",
        "court_restriction",
    ),
    details={
        "depository": detail(
            "enum",
            T("Depository", "डिपॉज़िटरी", "Depository"),
            values={
                "nsdl": T("NSDL", "NSDL", "NSDL"),
                "cdsl": T("CDSL", "CDSL", "CDSL"),
            },
            user=T(
                "Which depository is named on the holding statement (NSDL or CDSL)?",
                "होल्डिंग विवरण पर किस डिपॉज़िटरी का नाम है (NSDL या CDSL)?",
                "Holding statement par kis depository ka naam hai (NSDL ya CDSL)?",
            ),
            institution=T(
                "Ask {institution}: with which depository is this demat account held?",
                "{institution} से पूछें: यह डीमैट खाता किस डिपॉज़िटरी के साथ है?",
                "{institution} se poochhein: yeh demat account kis depository ke saath hai?",
            ),
            readable=False,
        ),
        "transmission_status": transmission_status(),
        "holding_statement_available": detail(
            "bool",
            T("A holding statement is with the family", "होल्डिंग विवरण परिवार के पास है", "Holding statement family ke paas hai"),
            user=T(
                "Do you have a recent holding statement or client master?",
                "क्या आपके पास हाल का होल्डिंग विवरण या क्लाइंट मास्टर है?",
                "Kya aapke paas recent holding statement ya client master hai?",
            ),
        ),
        "holds_fund_units": detail(
            "bool",
            T("Includes mutual fund units", "इसमें म्यूचुअल फ़ंड यूनिट भी हैं", "Ismein mutual fund units bhi hain"),
            user=T(
                "Does this demat account also show mutual fund units? If so, track them here, not as a separate folio.",
                "क्या इस डीमैट खाते में म्यूचुअल फ़ंड यूनिट भी दिखती हैं? तो उन्हें यहीं दर्ज करें, अलग फ़ोलियो के रूप में नहीं।",
                "Kya is demat account mein mutual fund units bhi dikhti hain? To unhe yahin track karein, alag folio ki tarah nahi.",
            ),
        ),
    },
    safe_facts=("holding", "nomination", "surviving_holders", "details.depository"),
    next_step=T(
        "Ask the depository participant for its transmission request form and document list.",
        "डिपॉज़िटरी पार्टिसिपेंट से उसका ट्रांसमिशन अनुरोध फ़ॉर्म और दस्तावेज़ सूची माँगें।",
        "Depository participant se uska transmission request form aur document list maangein.",
    ),
    institution_kinds=("depository_participant",),
)
