"""Bank savings and current accounts."""

from .base import CategoryModule, T

MODULE = CategoryModule(
    id="bank_savings",
    name=T("Bank savings account", "बैंक बचत खाता", "Bank savings account"),
    description=T(
        "Savings or current accounts. Sole and joint accounts, survivors and nominees are recorded separately for each account.",
        "बचत या चालू खाते। हर खाते के लिए अकेले या जॉइंट खाते, जीवित धारक और नॉमिनी अलग-अलग दर्ज होते हैं।",
        "Savings ya current account. Har account ke liye sole ya joint, surviving holder aur nominee alag-alag record hote hain.",
    ),
    products={
        "savings": T("savings account", "बचत खाता", "savings account"),
        "current": T("current account", "चालू खाता", "current account"),
        "account_unspecified": T("account", "खाता", "account"),
    },
    facts=(
        "holding",
        "joint_holders",
        "surviving_holders",
        "operating_mandate",
        "nomination",
        "primary_claimant",
        "will",
        "representation",
        "amount",
        "dispute",
        "court_restriction",
    ),
    details={},
    safe_facts=("holding", "nomination", "operating_mandate", "surviving_holders"),
    next_step=T(
        "Ask the bank which claim form and document list apply, and note what they say.",
        "बैंक से पूछें कि कौन सा दावा फ़ॉर्म और दस्तावेज़ सूची लागू है, और जवाब लिख लें।",
        "Bank se poochhein ki kaunsa claim form aur document list lagu hai, aur jawaab likh lein.",
    ),
    institution_kinds=("bank",),
)
