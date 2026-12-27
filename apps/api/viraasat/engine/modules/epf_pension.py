"""Provident fund, family pension and linked insurance.

These are three different workflows. An employment lead ("ask the office
about PF") is tracked separately from a confirmed holding and never becomes a
balance: it cannot carry an amount, and it is never added into a total.
"""

from .base import CategoryModule, T, detail

MODULE = CategoryModule(
    id="epf_pension",
    name=T("Provident fund and pension", "भविष्य निधि (PF) और पेंशन", "PF aur pension"),
    description=T(
        "Provident fund, family pension and employment-linked insurance are separate claims. An employment lead stays a lead until the employer or fund confirms something.",
        "भविष्य निधि, पारिवारिक पेंशन और नौकरी से जुड़ा बीमा अलग-अलग दावे हैं। नौकरी से जुड़ा सुराग तब तक सुराग रहता है जब तक नियोक्ता या फ़ंड किसी बात की पुष्टि न करे।",
        "PF, family pension aur naukri se juda insurance alag-alag claims hain. Employment lead tab tak lead rehti hai jab tak employer ya fund kuch confirm na kare.",
    ),
    products={
        "provident_fund": T("provident fund account", "भविष्य निधि (PF) खाता", "PF account"),
        "family_pension": T("family pension", "पारिवारिक पेंशन", "family pension"),
        "linked_insurance": T("employment-linked insurance", "नौकरी से जुड़ा बीमा", "naukri se juda insurance"),
        "employment_lead": T("possible employment benefit (to ask about)", "संभावित नौकरी से जुड़ा लाभ (पूछना है)", "possible naukri ka benefit (poochna hai)"),
    },
    facts=("nomination", "primary_claimant", "amount", "dispute", "court_restriction"),
    details={
        "employer_name": detail(
            "text",
            T("Employer or office", "नियोक्ता या दफ़्तर", "Employer ya office"),
            user=T(
                "Which employer or office should the family ask?",
                "परिवार को किस नियोक्ता या दफ़्तर से पूछना चाहिए?",
                "Family ko kis employer ya office se poochna chahiye?",
            ),
        ),
        "employment_status_at_death": detail(
            "enum",
            T("Work status at the time of death", "मृत्यु के समय काम की स्थिति", "Death ke samay kaam ki sthiti"),
            values={
                "in_service": T("Still working there", "अभी भी वहाँ काम कर रहे थे", "Abhi bhi wahan kaam kar rahe the"),
                "retired": T("Retired from there", "वहाँ से सेवानिवृत्त", "Wahan se retire ho chuke the"),
                "left_job": T("Had left that job", "वह नौकरी छोड़ चुके थे", "Woh naukri chhod chuke the"),
            },
            user=T(
                "Were they still working for that employer when they died?",
                "क्या मृत्यु के समय वे उसी नियोक्ता के यहाँ काम कर रहे थे?",
                "Kya death ke samay woh usi employer ke yahan kaam kar rahe the?",
            ),
            institution=T(
                "Ask {institution}: does it matter for this claim whether they were still in service?",
                "{institution} से पूछें: क्या इस दावे के लिए यह मायने रखता है कि वे नौकरी में थे या नहीं?",
                "{institution} se poochhein: kya is claim ke liye yeh matter karta hai ki woh service mein the ya nahi?",
            ),
        ),
        "employer_contacted": detail(
            "enum",
            T("Employer follow-up", "नियोक्ता से बात", "Employer follow-up"),
            values={
                "not_yet": T("Not asked yet", "अभी नहीं पूछा", "Abhi nahi poochha"),
                "asked": T("Asked, waiting for a reply", "पूछा, जवाब का इंतज़ार", "Poochha, jawaab ka intezaar"),
                "replied": T("The employer replied", "नियोक्ता ने जवाब दिया", "Employer ne jawaab diya"),
            },
            user=T(
                "Has anyone asked the employer about PF, pension or insurance yet?",
                "क्या किसी ने नियोक्ता से PF, पेंशन या बीमा के बारे में पूछा है?",
                "Kya kisi ne employer se PF, pension ya insurance ke baare mein poochha hai?",
            ),
        ),
        "member_id_known": detail(
            "bool",
            T("Member number is known (not stored here)", "सदस्य संख्या पता है (यहाँ दर्ज नहीं)", "Member number pata hai (yahan record nahi)"),
            user=T(
                "Do you know where to find the member number, for example on a payslip? Do not type the number here.",
                "क्या आपको पता है सदस्य संख्या कहाँ मिलेगी, जैसे सैलरी स्लिप पर? संख्या यहाँ न लिखें।",
                "Kya aapko pata hai member number kahan milega, jaise salary slip par? Number yahan na likhein.",
            ),
        ),
        "pension_claimant_category": detail(
            "enum",
            T("Who is applying for the pension", "पेंशन के लिए कौन आवेदन कर रहा है", "Pension ke liye kaun apply kar raha hai"),
            values={
                "spouse": T("The surviving spouse", "जीवित जीवनसाथी", "Surviving spouse"),
                "child": T("A child", "एक संतान", "Ek bachcha"),
                "dependent_parent": T("A dependent parent", "आश्रित माता-पिता", "Dependent maa-baap"),
                "nominee": T("A nominee", "एक नॉमिनी", "Ek nominee"),
                "other": T("Someone else", "कोई और", "Koi aur"),
            },
            user=T(
                "Who in the family will apply for the pension? This records your answer; it does not decide who qualifies.",
                "परिवार में पेंशन के लिए कौन आवेदन करेगा? यह केवल आपका जवाब दर्ज करता है; यह तय नहीं करता कि कौन योग्य है।",
                "Family mein pension ke liye kaun apply karega? Yeh sirf aapka jawaab record karta hai; yeh tay nahi karta ki kaun qualify karta hai.",
            ),
            institution=T(
                "Ask {institution}: who can apply for the family pension, and in what order?",
                "{institution} से पूछें: पारिवारिक पेंशन के लिए कौन और किस क्रम में आवेदन कर सकता है?",
                "{institution} se poochhein: family pension ke liye kaun aur kis order mein apply kar sakta hai?",
            ),
        ),
        "claim_status": detail(
            "enum",
            T("Claim status", "दावे की स्थिति", "Claim status"),
            values={
                "not_started": T("Not started", "शुरू नहीं हुआ", "Shuru nahi hua"),
                "filed": T("Filed", "दायर किया", "File kiya"),
                "returned": T("Returned with questions", "सवालों के साथ लौटाया गया", "Sawaalon ke saath lautaya gaya"),
                "settled": T("Settled", "निपटा दिया गया", "Settle ho gaya"),
            },
            user=T("Where is this claim now?", "यह दावा अभी कहाँ है?", "Yeh claim abhi kahan hai?"),
        ),
    },
    safe_facts=("details.employment_status_at_death", "nomination", "details.employer_contacted"),
    next_step=T(
        "Ask the employer's HR or accounts office which of these apply: provident fund, family pension, linked insurance. Ask them to reply in writing.",
        "नियोक्ता के HR या अकाउंट्स दफ़्तर से पूछें कि इनमें से कौन लागू हैं: भविष्य निधि, पारिवारिक पेंशन, जुड़ा हुआ बीमा। लिखित जवाब माँगें।",
        "Employer ke HR ya accounts office se poochhein ki inmein se kaun lagu hain: PF, family pension, linked insurance. Likhit jawaab maangein.",
    ),
    tracking_products=("employment_lead",),
    tracking_note=T(
        "This is a lead to ask about, not a confirmed holding. Viraasat has not checked any record and does not know whether a balance exists.",
        "यह पूछने का एक सुराग है, पक्की संपत्ति नहीं। विरासत ने कोई रिकॉर्ड नहीं देखा है और नहीं जानता कि कोई राशि है या नहीं।",
        "Yeh poochhne ki ek lead hai, confirmed holding nahi. Viraasat ne koi record check nahi kiya hai aur nahi jaanta ki koi balance hai ya nahi.",
    ),
    link_targets=("epf_pension",),
    institution_kinds=("epf", "employer"),
)
