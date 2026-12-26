"""Text span helpers and verification.

Every proposed fact must point at the exact words it came from. A proposal
whose span does not match the input, or whose value is not supported by the
words in its span, is rejected. This applies equally to the local extractor
and to any model adapter.
"""

from __future__ import annotations

import re
import unicodedata

DEVANAGARI = re.compile(r"[\u0900-\u097F]")


def norm(s: str) -> str:
    return unicodedata.normalize("NFC", s).lower()


def find_all(text: str, phrases: list[str], start: int = 0, end: int | None = None) -> list[tuple[int, int, str]]:
    """Find non-overlapping occurrences, longest phrase first, with word boundaries."""
    end = len(text) if end is None else end
    segment = norm(text[start:end])
    taken = [False] * len(segment)
    hits = []
    for phrase in sorted(set(phrases), key=len, reverse=True):
        p = norm(phrase)
        if DEVANAGARI.search(p):
            pattern = re.compile(r"(?<![\u0900-\u097F])" + re.escape(p) + r"(?![\u0900-\u0963\u0966-\u097F])")
        else:
            pattern = re.compile(r"(?<![\w'])" + re.escape(p) + r"(?![\w])")
        for m in pattern.finditer(segment):
            s, e = m.span()
            if any(taken[s:e]):
                continue
            for i in range(s, e):
                taken[i] = True
            hits.append((start + s, start + e, phrase))
    return sorted(hits)


def span(text: str, s: int, e: int) -> dict:
    return {"start": s, "end": e, "text": text[s:e]}


def verify_span(text: str, sp: dict) -> bool:
    try:
        s, e = int(sp["start"]), int(sp["end"])
    except (KeyError, TypeError, ValueError):
        return False
    if not (0 <= s < e <= len(text)):
        return False
    return text[s:e] == sp.get("text")


def supported_by(text: str, spans: list[dict], required_terms: list[list[str]]) -> bool:
    """Each group in ``required_terms`` needs at least one term inside the cited spans."""
    joined = " ".join(norm(text[int(sp["start"]) : int(sp["end"])]) for sp in spans)
    for group in required_terms:
        if not any(find_all(joined, [t]) for t in group):
            return False
    return True
