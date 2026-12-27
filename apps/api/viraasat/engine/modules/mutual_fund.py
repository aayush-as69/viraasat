"""Mutual fund folios held directly with a fund house (statement account).

Units held inside a demat account belong to the demat module, not here.
"""

from ._transmission import transmission_status
from .base import CategoryModule, T, detail

MODULE = CategoryModule(
    id="mutual_fund",
    name=T("Mutual fund folio", "म्यूचुअल फ़ंड फ़ोलियो", "Mutual fund folio"),
    description=T(
        "One entry per folio. Record the fund house, its registrar, how the units are held, the joint holders and the transmission request.",
        "हर फ़ोलियो की एक प्रविष्टि। फ़ंड हाउस, उसका रजिस्ट्रार, यूनिट कैसे रखी हैं, जॉइंट धारक और ट्रांसमिशन अनुरोध दर्ज करें।",
        "Har folio ki ek entry. Fund house, uska registrar, units kaise rakhi hain, joint holders aur transmission request record karein.",
    ),
    products={"folio": T("mutual fund folio", "म्यूचुअल फ़ंड फ़ोलियो", "mutual fund folio")},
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
        "holding_format": detail(
            "enum",
            T("How the units are held", "यूनिट कैसे रखी हैं", "Units kaise rakhi hain"),
            values={
                "statement_account": T(
                    "Folio with the fund house (account statement)", "फ़ंड हाउस के पास फ़ोलियो (खाता विवरण)", "Fund house ke paas folio (account statement)"
                ),
                "demat": T("Inside a demat account", "डीमैट खाते के अंदर", "Demat account ke andar"),
            },
            user=T(
                "Do the statements come from the fund house or registrar, or are the units shown in a demat account?",
                "क्या विवरण फ़ंड हाउस या रजिस्ट्रार से आते हैं, या यूनिट डीमैट खाते में दिखती हैं?",
                "Kya statements fund house ya registrar se aate hain, ya units demat account mein dikhti hain?",
            ),
            institution=T(
                "Ask {institution}: is this folio held as a statement account or in demat form?",
                "{institution} से पूछें: यह फ़ोलियो खाता विवरण के रूप में है या डीमैट रूप में?",
                "{institution} se poochhein: yeh folio statement account hai ya demat form mein?",
            ),
        ),
        "registrar_id": detail(
            "ref",
            T("Registrar for this fund house", "इस फ़ंड हाउस का रजिस्ट्रार", "Is fund house ka registrar"),
            user=T(
                "Which registrar's name is on the account statement?",
                "खाता विवरण पर किस रजिस्ट्रार का नाम है?",
                "Account statement par kis registrar ka naam hai?",
            ),
        ),
        "transmission_status": transmission_status(),
        "statement_available": detail(
            "bool",
            T("A recent account statement is with the family", "हाल का खाता विवरण परिवार के पास है", "Recent account statement family ke paas hai"),
            user=T(
                "Do you have a recent account statement for this folio?",
                "क्या आपके पास इस फ़ोलियो का हाल का खाता विवरण है?",
                "Kya aapke paas is folio ka recent account statement hai?",
            ),
        ),
    },
    safe_facts=("details.holding_format", "holding", "nomination", "surviving_holders"),
    next_step=T(
        "Ask the fund house or its registrar for the transmission request form and document list for this folio.",
        "फ़ंड हाउस या उसके रजिस्ट्रार से इस फ़ोलियो के लिए ट्रांसमिशन अनुरोध फ़ॉर्म और दस्तावेज़ सूची माँगें।",
        "Fund house ya uske registrar se is folio ke liye transmission request form aur document list maangein.",
    ),
    institution_kinds=("fund_house",),
)
