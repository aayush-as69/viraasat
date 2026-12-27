"""Life insurance policies: insurer, policy type, claimant, intimation, correspondence and outcome."""

from .base import CategoryModule, T, detail

MODULE = CategoryModule(
    id="life_insurance",
    name=T("Life insurance", "जीवन बीमा", "Life insurance"),
    description=T(
        "One entry per policy. Record the insurer, the policy type, who will claim, whether the insurer has been told, what it has written and the outcome.",
        "हर पॉलिसी की एक प्रविष्टि। बीमा कंपनी, पॉलिसी का प्रकार, दावा कौन करेगा, कंपनी को सूचना दी या नहीं, कंपनी ने क्या लिखा और नतीजा दर्ज करें।",
        "Har policy ki ek entry. Insurer, policy type, claim kaun karega, insurer ko bataya ya nahi, insurer ne kya likha aur result record karein.",
    ),
    products={
        "term": T("term insurance policy", "टर्म बीमा पॉलिसी", "term insurance policy"),
        "endowment": T("endowment policy", "एंडोमेंट पॉलिसी", "endowment policy"),
        "money_back": T("money-back policy", "मनी-बैक पॉलिसी", "money-back policy"),
        "ulip": T("unit-linked policy (ULIP)", "यूनिट-लिंक्ड पॉलिसी (ULIP)", "ULIP policy"),
        "policy_unspecified": T("life insurance policy", "जीवन बीमा पॉलिसी", "life insurance policy"),
    },
    facts=("nomination", "primary_claimant", "will", "representation", "amount", "dispute", "court_restriction"),
    details={
        "claim_intimated": detail(
            "bool",
            T("Insurer told about the death (claim intimation)", "बीमा कंपनी को मृत्यु की सूचना दी गई", "Insurer ko death ki soochna di gayi"),
            user=T(
                "Has anyone told the insurer about the death yet (a claim intimation)?",
                "क्या किसी ने बीमा कंपनी को अभी तक मृत्यु की सूचना (क्लेम इंटिमेशन) दी है?",
                "Kya kisi ne insurer ko abhi tak death ki soochna (claim intimation) di hai?",
            ),
            institution=T(
                "Ask {institution}: how do we tell you about the death, and will you give a written acknowledgement?",
                "{institution} से पूछें: मृत्यु की सूचना कैसे दें, और क्या आप लिखित पावती देंगे?",
                "{institution} se poochhein: death ki soochna kaise dein, aur kya aap likhit acknowledgement denge?",
            ),
        ),
        "intimation_date": detail(
            "date",
            T("Date the insurer was told", "बीमा कंपनी को सूचना की तारीख़", "Insurer ko soochna ki date"),
            user=T("On what date was the insurer told?", "बीमा कंपनी को किस तारीख़ को सूचना दी गई?", "Insurer ko kis date ko bataya gaya?"),
        ),
        "policy_in_force": detail(
            "enum",
            T("Policy status", "पॉलिसी की स्थिति", "Policy status"),
            values={
                "in_force": T("Premiums were paid up", "प्रीमियम भरे हुए थे", "Premium bhare hue the"),
                "lapsed": T("Premiums had stopped (lapsed)", "प्रीमियम रुक गए थे (लैप्स)", "Premium ruk gaye the (lapsed)"),
                "paid_up": T("Paid-up policy (no more premiums due)", "पेड-अप पॉलिसी (आगे प्रीमियम नहीं)", "Paid-up policy (aage premium nahi)"),
            },
            user=T(
                "Were the premiums up to date when they died? The last premium receipt usually shows this.",
                "क्या मृत्यु के समय प्रीमियम भरे हुए थे? आख़िरी प्रीमियम रसीद से अक्सर पता चलता है।",
                "Kya death ke samay premium bhare hue the? Last premium receipt se aksar pata chalta hai.",
            ),
            institution=T(
                "Ask {institution}: was this policy in force on the date of death?",
                "{institution} से पूछें: क्या मृत्यु की तारीख़ पर यह पॉलिसी चालू थी?",
                "{institution} se poochhein: kya death ki date par yeh policy chalu thi?",
            ),
        ),
        "policy_age_band": detail(
            "enum",
            T("How long the policy had run", "पॉलिसी कितने समय से चल रही थी", "Policy kitne samay se chal rahi thi"),
            values={
                "under_3_years": T(
                    "Less than 3 years since it started or was revived", "शुरू होने या दोबारा चालू होने से 3 साल से कम", "Shuru hone ya revive hone se 3 saal se kam"
                ),
                "3_years_or_more": T("3 years or more", "3 साल या ज़्यादा", "3 saal ya zyada"),
            },
            user=T(
                "Roughly how long had the policy been running, counting from its start or its last revival?",
                "पॉलिसी शुरू होने या पिछली बार दोबारा चालू होने से लगभग कितने समय से चल रही थी?",
                "Policy shuru hone ya last revival se lagbhag kitne samay se chal rahi thi?",
            ),
            institution=T(
                "Ask {institution}: does the time since the policy started change what you need for this claim?",
                "{institution} से पूछें: क्या पॉलिसी शुरू होने के बाद का समय इस दावे के कागज़ बदलता है?",
                "{institution} se poochhein: kya policy shuru hone ke baad ka samay is claim ke documents badalta hai?",
            ),
        ),
        "assigned": detail(
            "bool",
            T("Policy assigned to a lender or someone else", "पॉलिसी किसी ऋणदाता या अन्य को असाइन की गई", "Policy kisi lender ya aur ko assign ki gayi"),
            user=T(
                "Was this policy assigned to a bank or lender, for example against a loan?",
                "क्या यह पॉलिसी किसी बैंक या ऋणदाता को असाइन की गई थी, जैसे किसी लोन के लिए?",
                "Kya yeh policy kisi bank ya lender ko assign ki gayi thi, jaise kisi loan ke liye?",
            ),
            institution=T(
                "Ask {institution}: is any assignment recorded on this policy?",
                "{institution} से पूछें: क्या इस पॉलिसी पर कोई असाइनमेंट दर्ज है?",
                "{institution} se poochhein: kya is policy par koi assignment recorded hai?",
            ),
        ),
        "policy_document_available": detail(
            "bool",
            T("Original policy document is with the family", "मूल पॉलिसी दस्तावेज़ परिवार के पास है", "Original policy document family ke paas hai"),
            user=T(
                "Do you have the original policy document (the bond)?",
                "क्या आपके पास मूल पॉलिसी दस्तावेज़ (बॉन्ड) है?",
                "Kya aapke paas original policy document (bond) hai?",
            ),
            institution=T(
                "Ask {institution}: what do you need if the original policy document is lost?",
                "{institution} से पूछें: मूल पॉलिसी दस्तावेज़ खो गया हो तो क्या चाहिए?",
                "{institution} se poochhein: original policy document kho gaya ho to kya chahiye?",
            ),
        ),
        "insurer_correspondence": detail(
            "enum",
            T("Latest letter from the insurer", "बीमा कंपनी का ताज़ा पत्र", "Insurer ka latest letter"),
            values={
                "none": T("Nothing received yet", "अभी कुछ नहीं आया", "Abhi kuch nahi aaya"),
                "acknowledgement": T("An acknowledgement", "एक पावती", "Ek acknowledgement"),
                "more_documents_requested": T("A request for more documents", "और कागज़ों की माँग", "Aur documents ki maang"),
                "decision_letter": T("A decision letter", "फ़ैसले का पत्र", "Decision letter"),
            },
            user=T("What is the latest thing the insurer has sent?", "बीमा कंपनी ने सबसे ताज़ा क्या भेजा है?", "Insurer ne sabse latest kya bheja hai?"),
        ),
        "claim_outcome": detail(
            "enum",
            T("Outcome so far", "अब तक का नतीजा", "Ab tak ka result"),
            values={
                "not_decided": T("Not decided yet", "अभी तय नहीं", "Abhi tay nahi"),
                "settled": T("Settled", "निपटा दिया गया", "Settle ho gaya"),
                "partly_settled": T("Partly settled", "आंशिक रूप से निपटा", "Partly settle hua"),
                "repudiated": T("Turned down (repudiated)", "अस्वीकार कर दिया गया", "Reject kar diya gaya"),
            },
            user=T("Has the insurer decided the claim?", "क्या बीमा कंपनी ने दावे पर फ़ैसला किया है?", "Kya insurer ne claim par faisla kiya hai?"),
        ),
    },
    safe_facts=("nomination", "details.claim_intimated", "details.policy_in_force", "details.policy_document_available", "primary_claimant"),
    next_step=T(
        "Tell the insurer about the death and ask for its claim form and document list in writing.",
        "बीमा कंपनी को मृत्यु की सूचना दें और उसका दावा फ़ॉर्म और दस्तावेज़ सूची लिखित में माँगें।",
        "Insurer ko death ki soochna dein aur uska claim form aur document list likhit mein maangein.",
    ),
    institution_kinds=("insurer",),
)
