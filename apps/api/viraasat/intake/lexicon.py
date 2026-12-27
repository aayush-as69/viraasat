"""Words the local extractor recognises, in English, Hindi and Hinglish.

This is deliberately a small, auditable vocabulary rather than a model. Each
entry maps surface forms to a meaning. Matching is case-insensitive and
respects word boundaries (Latin) or token boundaries (Devanagari).
"""

INSTITUTIONS = {
    # Real institutions: recognised for intake and scope only. No procedure is
    # shown for them until a reviewed policy exists.
    "sbi": {"name": "State Bank of India", "aliases": ["sbi", "state bank of india", "state bank", "एसबीआई", "स्टेट बैंक"], "kind": "bank"},
    "hdfc": {"name": "HDFC Bank", "aliases": ["hdfc bank", "hdfc", "एचडीएफसी"], "kind": "bank"},
    "icici": {"name": "ICICI Bank", "aliases": ["icici bank", "icici", "आईसीआईसीआई"], "kind": "bank"},
    "pnb": {"name": "Punjab National Bank", "aliases": ["pnb", "punjab national bank", "पंजाब नेशनल बैंक"], "kind": "bank"},
    "bob": {"name": "Bank of Baroda", "aliases": ["bank of baroda", "bob", "बैंक ऑफ़ बड़ौदा", "बैंक ऑफ बड़ौदा"], "kind": "bank"},
    "axis": {"name": "Axis Bank", "aliases": ["axis bank", "axis", "एक्सिस"], "kind": "bank"},
    "kotak": {"name": "Kotak Mahindra Bank", "aliases": ["kotak", "kotak mahindra", "कोटक"], "kind": "bank"},
    "canara": {"name": "Canara Bank", "aliases": ["canara bank", "canara", "केनरा"], "kind": "bank"},
    "lic": {"name": "Life Insurance Corporation of India", "aliases": ["lic", "एलआईसी"], "kind": "insurer"},
    "epfo": {"name": "Employees' Provident Fund Organisation", "aliases": ["epfo"], "kind": "epf"},
    "indiapost": {"name": "India Post", "aliases": ["post office", "india post", "dak ghar", "डाकघर", "पोस्ट ऑफिस", "पोस्ट ऑफ़िस"], "kind": "post"},
    # Fictional institutions used in sample mode.
    "suraksha": {
        "name": "Suraksha Jeevan Bima (fictional)",
        "aliases": ["suraksha jeevan bima", "suraksha bima", "suraksha", "सुरक्षा बीमा", "सुरक्षा"],
        "kind": "insurer",
        "fictional": True,
    },
    "shramik": {
        "name": "Shramik Nidhi Office (fictional)",
        "aliases": ["shramik nidhi office", "shramik nidhi", "shramik", "श्रमिक निधि"],
        "kind": "epf",
        "fictional": True,
    },
    "ganga-mf": {
        "name": "Ganga Mutual Fund (fictional)",
        "aliases": ["ganga mutual fund", "ganga mf", "ganga fund", "गंगा म्यूचुअल फंड", "गंगा फंड"],
        "kind": "fund",
        "fictional": True,
    },
    "narmada": {
        "name": "Narmada Securities (fictional participant)",
        "aliases": ["narmada securities", "narmada", "नर्मदा सिक्योरिटीज़", "नर्मदा"],
        "kind": "depository",
        "fictional": True,
    },
    "dak-sample": {"name": "Sample Dak Savings (fictional)", "aliases": ["sample dak savings", "dak savings", "डाक बचत"], "kind": "post", "fictional": True},
    "kaveri": {
        "name": "Kaveri Gramin Bank (fictional)",
        "aliases": ["kaveri gramin bank", "kaveri bank", "kaveri", "कावेरी बैंक", "कावेरी"],
        "kind": "bank",
        "fictional": True,
    },
    "neelgiri": {
        "name": "Neelgiri National Bank (fictional)",
        "aliases": ["neelgiri national bank", "neelgiri bank", "neelgiri", "नीलगिरी बैंक", "नीलगिरी"],
        "kind": "bank",
        "fictional": True,
    },
    "saptarishi": {
        "name": "Saptarishi Bank (fictional)",
        "aliases": ["saptarishi bank", "saptarishi", "सप्तऋषि बैंक", "सप्तऋषि"],
        "kind": "bank",
        "fictional": True,
    },
}

PRODUCTS = {
    "fixed_deposit": ["fixed deposit", "term deposit", "fd", "fds", "एफडी", "एफ़डी", "सावधि जमा", "फिक्स्ड डिपॉज़िट", "फिक्स्ड डिपॉजिट"],
    "recurring_deposit": ["recurring deposit", "rd", "आरडी", "आवर्ती जमा"],
    "savings": ["savings account", "saving account", "savings", "saving", "sb account", "सेविंग्स अकाउंट", "सेविंग अकाउंट", "सेविंग्स", "बचत खाता", "बचत"],
    "current": ["current account", "करंट अकाउंट", "चालू खाता"],
    "account_unspecified": ["account", "a/c", "khata", "khaata", "अकाउंट", "खाता", "खाते"],
}

# Post office savings schemes. "PPF" alone can also be at a bank, so only a post
# office mention or a post-only scheme name makes the asset a post office one.
POST_PRODUCTS = {
    "nsc": ["nsc", "national savings certificate", "एनएससी"],
    "kvp": ["kvp", "kisan vikas patra", "किसान विकास पत्र"],
    "ppf": ["ppf", "public provident fund", "पीपीएफ"],
    "mis": ["mis", "monthly income scheme", "मासिक आय योजना"],
    "scss": ["scss", "senior citizen savings scheme", "senior citizens savings scheme", "वरिष्ठ नागरिक बचत योजना"],
    "ssa": ["sukanya", "sukanya samriddhi", "सुकन्या", "सुकन्या समृद्धि"],
}
POST_ONLY = {"nsc", "kvp", "mis", "scss", "ssa"}
FUND = ["mutual fund", "mutual funds", "sip", "folio", "म्यूचुअल फंड", "म्यूचुअल फ़ंड", "म्यूचुअल फण्ड"]
DEMAT = ["demat", "demat account", "shares", "share market", "stocks", "डीमैट", "शेयर"]
BENEFIT = ["nfbs", "family benefit", "parivarik labh", "sarkari yojana", "government scheme", "yojana", "योजना", "पारिवारिक लाभ"]
NFBS = ["nfbs", "national family benefit", "family benefit"]

PRODUCT_CATEGORY = {
    "fixed_deposit": "deposit",
    "recurring_deposit": "deposit",
    "savings": "bank_savings",
    "current": "bank_savings",
    "account_unspecified": "bank_savings",
}

RELATIONS = {
    "father": ["papa", "papaji", "pitaji", "dad", "daddy", "father", "my father", "पापा", "पिताजी", "पिता", "बाबूजी"],
    "mother": ["mummy", "mumma", "mummi", "mom", "mum", "mother", "maa", "mother's", "मम्मी", "माँ", "मां", "माता", "मम्मा"],
    "brother": ["bhai", "bhaiya", "brother", "भाई", "भैया"],
    "sister": ["didi", "behen", "bahan", "sister", "दीदी", "बहन"],
    "spouse": ["wife", "husband", "patni", "pati", "पत्नी", "पति"],
    "son": ["beta", "son", "बेटा"],
    "daughter": ["beti", "daughter", "बेटी"],
    "grandmother": ["dadi", "nani", "grandmother", "दादी", "नानी"],
}

# Relations that are adults by definition relative to an adult app user.
ADULT_RELATIONS = {"father", "mother", "spouse", "grandmother"}

NOMINEE = ["nominee", "nominees", "nomination", "नॉमिनी", "नामिनी", "नोमिनी", "नामांकित", "नामांकन"]
JOINT = ["joint", "jointly", "jointholder", "जॉइंट", "ज्वाइंट", "संयुक्त"]
WITH = ["ke saath", "ke sath", "ke saat", "with", "के साथ", "संग"]
SOLE = [
    "sole",
    "single name",
    "only in his name",
    "only in her name",
    "akele naam",
    "ek hi naam",
    "sirf unke naam",
    "अकेले नाम",
    "सिर्फ़ उनके नाम",
    "सिर्फ उनके नाम",
    "एक ही नाम",
]
UNKNOWN = [
    "nahi pata",
    "nahin pata",
    "nahi pta",
    "pata nahi",
    "pata nahin",
    "pta nahi",
    "maloom nahi",
    "malum nahi",
    "idea nahi",
    "not sure",
    "don't know",
    "dont know",
    "do not know",
    "no idea",
    "unsure",
    "not known",
    "नहीं पता",
    "पता नहीं",
    "मालूम नहीं",
    "पक्का नहीं",
]
NEGATIVE = [
    "koi nominee nahi",
    "nominee nahi hai",
    "nominee nahi tha",
    "no nominee",
    "without nominee",
    "not nominated",
    "कोई नॉमिनी नहीं",
    "नॉमिनी नहीं है",
    "नॉमिनी नहीं था",
]
MANDATES = {
    "either_or_survivor": ["either or survivor", "either-or-survivor", "e or s", "e/s"],
    "former_or_survivor": ["former or survivor", "former-or-survivor", "f or s"],
    "jointly": ["operated jointly", "jointly operated", "dono sign", "both sign"],
}
WILL = ["will", "vasiyat", "wasiyat", "वसीयत"]
WILL_NEGATIVE = ["no will", "koi will nahi", "will nahi", "vasiyat nahi", "koi vasiyat nahi", "कोई वसीयत नहीं", "वसीयत नहीं"]
DISPUTE = ["dispute", "jhagda", "jhagra", "disagree", "objection", "विवाद", "झगड़ा", "आपत्ति"]
COURT = ["court order", "stay order", "court case", "attached by", "freeze order", "अदालत", "कोर्ट"]
EMPLOYMENT = ["pf", "epf", "provident fund", "pension", "gratuity", "पीएफ", "भविष्य निधि", "पेंशन"]
EMPLOYER = ["office", "employer", "company", "hr", "ऑफिस", "ऑफ़िस", "दफ़्तर", "दफ्तर", "कंपनी"]
INSURANCE = ["insurance", "policy", "bima", "बीमा", "पॉलिसी"]
ESTIMATE = ["around", "about", "approx", "approximately", "roughly", "lagbhag", "kareeb", "karib", "लगभग", "करीब", "क़रीब"]
ASK = ["poochna", "puchna", "pochna", "need to ask", "have to ask", "should ask", "पूछना"]
