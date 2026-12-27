"""Other financial assets: a manual tracker with no automated procedure."""

from .base import CategoryModule, T, detail

MODULE = CategoryModule(
    id="other",
    name=T("Other financial asset", "अन्य वित्तीय संपत्ति", "Doosri financial asset"),
    description=T(
        "Anything outside the categories above. Track it with your own tasks, documents and questions. Viraasat has no automated procedure for it.",
        "ऊपर की श्रेणियों से बाहर कुछ भी। इसे अपने कामों, दस्तावेज़ों और सवालों के साथ ट्रैक करें। इसके लिए विरासत के पास कोई स्वचालित प्रक्रिया नहीं है।",
        "Upar ki categories se bahar kuch bhi. Ise apne tasks, documents aur sawaalon ke saath track karein. Iske liye Viraasat ke paas koi automated process nahi hai.",
    ),
    products={"other": T("other financial asset", "अन्य वित्तीय संपत्ति", "doosri financial asset")},
    facts=("holding", "nomination", "primary_claimant", "amount", "dispute", "court_restriction"),
    details={
        "description": detail(
            "text",
            T("What it is", "यह क्या है", "Yeh kya hai"),
            user=T("In a few words, what is this?", "कुछ शब्दों में, यह क्या है?", "Kuch shabdon mein, yeh kya hai?"),
        ),
        "contact": detail(
            "text",
            T("Who holds the records", "रिकॉर्ड किसके पास हैं", "Records kiske paas hain"),
            user=T("Which office or company holds the records?", "रिकॉर्ड किस दफ़्तर या कंपनी के पास हैं?", "Records kis office ya company ke paas hain?"),
        ),
        "custom_questions": detail(
            "text_list",
            T("Your own questions to ask", "पूछने के लिए आपके अपने सवाल", "Poochhne ke liye aapke apne sawaal"),
            user=T("What do you want to ask about it?", "आप इसके बारे में क्या पूछना चाहते हैं?", "Aap iske baare mein kya poochna chahte hain?"),
        ),
    },
    safe_facts=("holding", "nomination"),
    next_step=T(
        "Track this yourself: add your own tasks, documents and questions, and ask the office that holds the records what it needs.",
        "इसे खुद ट्रैक करें: अपने काम, दस्तावेज़ और सवाल जोड़ें, और रिकॉर्ड रखने वाले दफ़्तर से पूछें कि उसे क्या चाहिए।",
        "Ise khud track karein: apne tasks, documents aur sawaal add karein, aur records rakhne wale office se poochhein ki use kya chahiye.",
    ),
    automated=False,
    tracking_note=T(
        "Tracking only. Viraasat has no automated procedure for this kind of asset.",
        "केवल ट्रैकिंग। इस तरह की संपत्ति के लिए विरासत के पास कोई स्वचालित प्रक्रिया नहीं है।",
        "Sirf tracking. Is tarah ki asset ke liye Viraasat ke paas koi automated process nahi hai.",
    ),
    institution_kinds=(),
)
