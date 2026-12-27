"""Unclaimed deposits: a private note of the family's own search on RBI's UDGAM service.

Viraasat never searches for the family, never simulates a result and never
asks for a portal login. A search note is not money: it is never counted in a
total, a gathering list, the today list or a headline count. When the search
points to a bank, the note is linked (``linked_asset_id``) to that bank claim,
and only the bank claim counts.
"""

from .base import CategoryModule, T, detail

UDGAM = {
    "name": T(
        "UDGAM (Unclaimed Deposits – Gateway to Access inforMation), run by the Reserve Bank of India",
        "UDGAM (अनक्लेम्ड डिपॉज़िट्स – गेटवे टू एक्सेस इन्फ़ॉर्मेशन), भारतीय रिज़र्व बैंक का पोर्टल",
        "UDGAM (Unclaimed Deposits – Gateway to Access inforMation), RBI ka portal",
    ),
    "publisher": "Reserve Bank of India",
    "information_url": "https://rbi.org.in/scripts/FS_FAQs.aspx?Id=166&fn=2",
    # As written on the RBI FAQ page; read through an automated fetch summary on 2026-12-26.
    "portal_url": "https://udgam.rbi.org.in/unclaimed-deposits/#/login",
    "source_note": "Portal address as written on RBI's UDGAM FAQ page, read through an automated fetch summary on 2026-12-26. Not yet verified by a human reviewer.",
    "checked_on": "2026-12-26",
}

MODULE = CategoryModule(
    id="unclaimed_deposit",
    name=T("Unclaimed deposit search (UDGAM)", "लावारिस जमा की खोज (UDGAM)", "Unclaimed deposit search (UDGAM)"),
    description=T(
        "A private note of a search you did yourself on RBI's UDGAM service. It is not money and is never counted. If it points to a bank, link it to that bank claim.",
        "RBI की UDGAM सेवा पर आपकी खुद की खोज का निजी नोट। यह कोई रकम नहीं है और कभी गिना नहीं जाता। अगर यह किसी बैंक की ओर इशारा करे, तो इसे उस बैंक दावे से जोड़ें।",
        "RBI ki UDGAM service par aapki khud ki search ka private note. Yeh koi rakam nahi hai aur kabhi count nahi hota. Agar yeh kisi bank ki taraf ishara kare, to ise us bank claim se jodein.",
    ),
    products={"udgam_search_lead": T("UDGAM search note", "UDGAM खोज नोट", "UDGAM search note")},
    facts=(),
    details={
        "search_done": detail(
            "bool",
            T("You searched UDGAM yourself", "आपने खुद UDGAM पर खोजा", "Aapne khud UDGAM par search kiya"),
            user=T(
                "Have you searched on RBI's UDGAM portal yourself? Viraasat cannot search for you and never needs your login.",
                "क्या आपने खुद RBI के UDGAM पोर्टल पर खोजा है? विरासत आपके लिए खोज नहीं कर सकता और उसे आपके लॉगिन की कभी ज़रूरत नहीं।",
                "Kya aapne khud RBI ke UDGAM portal par search kiya hai? Viraasat aapke liye search nahi kar sakta aur use aapke login ki kabhi zaroorat nahi.",
            ),
        ),
        "search_date": detail(
            "date",
            T("Date of your search", "आपकी खोज की तारीख़", "Aapki search ki date"),
            user=T("When did you search?", "आपने कब खोजा?", "Aapne kab search kiya?"),
        ),
        "search_result": detail(
            "enum",
            T("What your search showed", "आपकी खोज में क्या दिखा", "Aapki search mein kya dikha"),
            values={
                "no_match": T("No match", "कोई मेल नहीं", "Koi match nahi"),
                "possible_match": T("A possible match to check", "एक संभावित मेल, जाँचना है", "Ek possible match, check karna hai"),
                "match_found": T("A match at a bank", "किसी बैंक में मेल मिला", "Kisi bank mein match mila"),
            },
            user=T("What did your search show?", "आपकी खोज में क्या दिखा?", "Aapki search mein kya dikha?"),
        ),
        "reference_noted": detail(
            "bool",
            T("You noted the bank's reference from the result", "आपने नतीजे से बैंक का संदर्भ लिख लिया", "Aapne result se bank ka reference note kar liya"),
            user=T(
                "Did you note the reference shown with the result? Keep it with your papers; you do not need to type it here.",
                "क्या आपने नतीजे के साथ दिखा संदर्भ लिख लिया? इसे अपने कागज़ों के साथ रखें; यहाँ लिखना ज़रूरी नहीं।",
                "Kya aapne result ke saath dikha reference note kar liya? Ise apne papers ke saath rakhein; yahan likhna zaroori nahi.",
            ),
        ),
    },
    safe_facts=("details.search_done", "details.search_result"),
    next_step=T(
        "Search on RBI's UDGAM portal yourself. If it shows a match, the claim is made to that bank: add the bank claim here and link this note to it.",
        "RBI के UDGAM पोर्टल पर खुद खोजें। अगर मेल दिखे, तो दावा उसी बैंक में होता है: यहाँ बैंक दावा जोड़ें और यह नोट उससे जोड़ दें।",
        "RBI ke UDGAM portal par khud search karein. Agar match dikhe, to claim usi bank mein hota hai: yahan bank claim add karein aur yeh note usse jod dein.",
    ),
    automated=False,
    tracking_products=("udgam_search_lead",),
    tracking_note=T(
        "A search note, not money. Viraasat did not search any bank or portal. It is never added into totals.",
        "यह खोज का नोट है, रकम नहीं। विरासत ने किसी बैंक या पोर्टल में खोज नहीं की। इसे कभी कुल योग में नहीं जोड़ा जाता।",
        "Yeh search note hai, rakam nahi. Viraasat ne kisi bank ya portal mein search nahi kiya. Ise kabhi total mein nahi joda jata.",
    ),
    link_targets=("bank_savings", "deposit"),
    counts_as_money=False,
    institution_kinds=("bank",),
    official_service=UDGAM,
)
