"""Transmission status values shared by mutual fund folios and demat accounts.

Shared because both are securities transmissions with the same family-side
stages; the procedures themselves stay in separate policy modules.
"""

from .base import T, detail


def transmission_status() -> dict:
    return detail(
        "enum",
        T("Transmission request", "ट्रांसमिशन अनुरोध", "Transmission request"),
        values={
            "not_started": T("Not started", "शुरू नहीं हुआ", "Shuru nahi hua"),
            "requested": T("Request submitted", "अनुरोध जमा किया", "Request jama ki"),
            "in_progress": T("Being processed", "प्रक्रिया में", "Process ho raha hai"),
            "completed": T("Completed", "पूरा हुआ", "Poora hua"),
            "rejected": T("Returned or rejected", "लौटाया या अस्वीकार किया", "Lautaya ya reject kiya"),
        },
        user=T("Has a transmission request been made yet?", "क्या ट्रांसमिशन का अनुरोध किया जा चुका है?", "Kya transmission ki request ki ja chuki hai?"),
    )
