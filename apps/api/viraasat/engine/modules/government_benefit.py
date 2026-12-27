"""Government benefits: one named scheme at a time, in one jurisdiction.

The administering authority is the institution. A scheme that has not been
identified gets no procedure.
"""

from .base import CategoryModule, T, detail

MODULE = CategoryModule(
    id="government_benefit",
    name=T("Government benefit", "सरकारी लाभ", "Sarkari benefit"),
    description=T(
        "One named scheme in one state or union territory. Record the administering office, the application and its status.",
        "एक राज्य या केंद्र शासित प्रदेश की एक नामित योजना। देखरेख करने वाला दफ़्तर, आवेदन और उसकी स्थिति दर्ज करें।",
        "Ek state ya UT ki ek named scheme. Scheme chalane wala office, application aur uska status record karein.",
    ),
    products={
        "nfbs": T("National Family Benefit Scheme", "राष्ट्रीय परिवार लाभ योजना", "National Family Benefit Scheme"),
        "state_family_benefit": T("state family benefit scheme", "राज्य परिवार लाभ योजना", "state family benefit scheme"),
        "scheme_unspecified": T("government benefit (scheme not known)", "सरकारी लाभ (योजना पता नहीं)", "sarkari benefit (scheme pata nahi)"),
    },
    facts=("primary_claimant", "dispute", "court_restriction"),
    details={
        "breadwinner_death": detail(
            "bool",
            T(
                "The person who died was the household's main earner",
                "जिनकी मृत्यु हुई वे परिवार के मुख्य कमाने वाले थे",
                "Jinki death hui woh ghar ke main kamane wale the",
            ),
            user=T(
                "Was the person who died the household's main earner?",
                "क्या जिनकी मृत्यु हुई वे परिवार के मुख्य कमाने वाले थे?",
                "Kya jinki death hui woh ghar ke main kamane wale the?",
            ),
            institution=T(
                "Ask {institution}: what does the scheme count as the household's main earner?",
                "{institution} से पूछें: योजना में परिवार का मुख्य कमाने वाला किसे माना जाता है?",
                "{institution} se poochhein: scheme mein ghar ka main kamane wala kise maana jata hai?",
            ),
        ),
        "household_card": detail(
            "enum",
            T("Household ration or welfare card", "परिवार का राशन या कल्याण कार्ड", "Ghar ka ration ya welfare card"),
            values={
                "priority_household": T("A priority or below-poverty-line household card", "प्राथमिकता या गरीबी रेखा से नीचे वाला कार्ड", "Priority ya BPL card"),
                "other_card": T("Another kind of card", "किसी और तरह का कार्ड", "Kisi aur tarah ka card"),
                "no_card": T("No card", "कोई कार्ड नहीं", "Koi card nahi"),
            },
            user=T(
                "What kind of household ration or welfare card does the family have, if any?",
                "परिवार के पास कौन सा राशन या कल्याण कार्ड है, अगर है?",
                "Family ke paas kaunsa ration ya welfare card hai, agar hai?",
            ),
            institution=T(
                "Ask {institution}: which household records does the scheme ask for?",
                "{institution} से पूछें: योजना परिवार के कौन से रिकॉर्ड माँगती है?",
                "{institution} se poochhein: scheme ghar ke kaunse records maangti hai?",
            ),
        ),
        "application_status": detail(
            "enum",
            T("Application status", "आवेदन की स्थिति", "Application status"),
            values={
                "not_started": T("Not applied yet", "अभी आवेदन नहीं किया", "Abhi apply nahi kiya"),
                "applied": T("Applied", "आवेदन किया", "Apply kiya"),
                "sanctioned": T("Sanctioned", "स्वीकृत", "Sanction hua"),
                "rejected": T("Turned down", "अस्वीकार", "Reject hua"),
            },
            user=T("Has the family applied yet?", "क्या परिवार ने आवेदन किया है?", "Kya family ne apply kiya hai?"),
        ),
        "office_name": detail(
            "text",
            T("Office handling the application", "आवेदन देखने वाला दफ़्तर", "Application dekhne wala office"),
            user=T(
                "Which local office handles the application, if you know?",
                "अगर पता हो, तो कौन सा स्थानीय दफ़्तर आवेदन देखता है?",
                "Agar pata ho, to kaunsa local office application dekhta hai?",
            ),
        ),
    },
    safe_facts=("details.breadwinner_death", "details.household_card", "details.application_status"),
    next_step=T(
        "Ask the local welfare office which scheme applies, which form to use, and by when to apply.",
        "स्थानीय कल्याण दफ़्तर से पूछें कि कौन सी योजना लागू है, कौन सा फ़ॉर्म भरना है, और कब तक आवेदन करना है।",
        "Local welfare office se poochhein ki kaunsi scheme lagu hai, kaunsa form bharna hai, aur kab tak apply karna hai.",
    ),
    product_required=("scheme_unspecified",),
    product_question=T(
        "Which scheme is this? Name the scheme on the notice or form, or ask the local welfare office.",
        "यह कौन सी योजना है? सूचना या फ़ॉर्म पर लिखी योजना का नाम बताएँ, या स्थानीय कल्याण दफ़्तर से पूछें।",
        "Yeh kaunsi scheme hai? Notice ya form par likha scheme ka naam batayein, ya local welfare office se poochhein.",
    ),
    institution_kinds=("government",),
)
