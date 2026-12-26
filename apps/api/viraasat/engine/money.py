"""Money handling in integer paise.

Values are never floats. An amount is one of:

* ``{"kind": "exact", "paise": int}``
* ``{"kind": "range", "min_paise": int | None, "max_paise": int | None}``
  where ``None`` is an open bound. A range with both bounds open is not
  allowed; that is simply ``unknown``.
* ``{"kind": "unknown"}``

Comparisons are three-valued: ``True``, ``False`` or ``None`` (cannot tell).
Phrases such as "below the limit" never produce a number: they stay unknown.
"""

from __future__ import annotations

import re
from decimal import Decimal, InvalidOperation

PAISE_PER_RUPEE = 100
LAKH = 100_000
CRORE = 10_000_000

DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")

_UNIT_WORDS = {
    "lakh": LAKH,
    "lakhs": LAKH,
    "lac": LAKH,
    "lacs": LAKH,
    "lacks": LAKH,
    "लाख": LAKH,
    "crore": CRORE,
    "crores": CRORE,
    "cr": CRORE,
    "करोड़": CRORE,
    "करोड": CRORE,
    "thousand": 1_000,
    "hazaar": 1_000,
    "hazar": 1_000,
    "हज़ार": 1_000,
    "हजार": 1_000,
    "k": 1_000,
}

_NUMBER = r"[0-9०-९][0-9०-९,]*(?:\.[0-9०-९]+)?"
_UNIT = r"(?:lakhs?|lacs?|lacks|लाख|crores?|cr|करोड़|करोड|thousand|hazaa?r|हज़ार|हजार|k)\b"
_AMOUNT_RE = re.compile(rf"(?:₹|rs\.?|inr|रु\.?|रुपये)?\s*({_NUMBER})\s*({_UNIT})?", re.IGNORECASE)


class MoneyError(ValueError):
    pass


def unknown() -> dict:
    return {"kind": "unknown"}


def exact(paise: int) -> dict:
    if not isinstance(paise, int) or isinstance(paise, bool) or paise < 0:
        raise MoneyError("exact amount must be a non-negative integer number of paise")
    return {"kind": "exact", "paise": paise}


def range_(min_paise: int | None, max_paise: int | None) -> dict:
    if min_paise is None and max_paise is None:
        return unknown()
    for v in (min_paise, max_paise):
        if v is not None and (not isinstance(v, int) or isinstance(v, bool) or v < 0):
            raise MoneyError("range bounds must be non-negative integer paise")
    if min_paise is not None and max_paise is not None and min_paise > max_paise:
        raise MoneyError("range minimum is above its maximum")
    return {"kind": "range", "min_paise": min_paise, "max_paise": max_paise}


def validate(amount: dict) -> dict:
    if not isinstance(amount, dict) or "kind" not in amount:
        raise MoneyError("amount must be an object with a kind")
    kind = amount["kind"]
    if kind == "unknown":
        return unknown()
    if kind == "exact":
        return exact(amount.get("paise"))
    if kind == "range":
        return range_(amount.get("min_paise"), amount.get("max_paise"))
    raise MoneyError(f"unknown amount kind {kind!r}")


def bounds(amount: dict) -> tuple[int | None, int | None]:
    """Lower and upper bound in paise. ``None`` means open/unknown."""
    kind = amount.get("kind")
    if kind == "exact":
        return amount["paise"], amount["paise"]
    if kind == "range":
        return amount.get("min_paise"), amount.get("max_paise")
    return None, None


def lte(amount: dict, limit_paise: int) -> bool | None:
    """Is the amount at or below the limit? Three-valued."""
    lo, hi = bounds(amount)
    if hi is not None and hi <= limit_paise:
        return True
    if lo is not None and lo > limit_paise:
        return False
    return None


def gt(amount: dict, limit_paise: int) -> bool | None:
    r = lte(amount, limit_paise)
    return None if r is None else not r


def add(amounts: list[dict]) -> dict:
    """Sum amounts. Any unknown part makes the lower or upper bound open."""
    if not amounts:
        return exact(0)
    lo_total: int | None = 0
    hi_total: int | None = 0
    for a in amounts:
        lo, hi = bounds(a)
        lo_total = None if lo_total is None or lo is None else lo_total + lo
        hi_total = None if hi_total is None or hi is None else hi_total + hi
    # An unknown component still has a lower bound of zero.
    if lo_total is None:
        lo_total = sum((bounds(a)[0] or 0) for a in amounts)
        if lo_total == 0:
            lo_total = None
    if lo_total is not None and hi_total is not None and lo_total == hi_total:
        return exact(lo_total)
    return range_(lo_total, hi_total)


def _to_decimal(num: str) -> Decimal:
    num = num.translate(DEVANAGARI_DIGITS).replace(",", "")
    try:
        return Decimal(num)
    except InvalidOperation as exc:  # pragma: no cover - regex prevents this
        raise MoneyError(f"not a number: {num}") from exc


def parse_rupees(text: str) -> int | None:
    """Parse one rupee amount such as '₹5,00,000', '5 lakh' or '२.५ लाख' to paise.

    Returns None when no explicit number is present. Words such as
    'below the limit' or 'kuch hazaar' never produce a number.
    """
    m = _AMOUNT_RE.search(text.strip())
    if not m:
        return None
    value = _to_decimal(m.group(1))
    unit = (m.group(2) or "").lower()
    multiplier = _UNIT_WORDS.get(unit, 1)
    paise = value * multiplier * PAISE_PER_RUPEE
    if paise != paise.to_integral_value():
        raise MoneyError("amount has fractions of a paisa")
    return int(paise)


_RANGE_RE = re.compile(
    rf"({_NUMBER}\s*(?:{_UNIT})?)\s*(?:-|–|to|se|से)\s*({_NUMBER}\s*(?:{_UNIT})?)", re.IGNORECASE
)
_ABOVE_RE = re.compile(r"\b(?:above|over|more than|zyada|se zyada|से ज़्यादा|से अधिक|से ऊपर)\b", re.IGNORECASE)
_BELOW_RE = re.compile(r"\b(?:below|under|less than|kam|se kam|से कम|तक)\b", re.IGNORECASE)


def parse_amount(text: str) -> dict:
    """Parse free text into an amount object. Never invents a number."""
    t = text.strip()
    if not t:
        return unknown()
    rm = _RANGE_RE.search(t)
    if rm:
        a, b = parse_rupees(rm.group(1)), parse_rupees(rm.group(2))
        # "3-4 lakh": the unit on the second number applies to both.
        unit_b = re.search(_UNIT, rm.group(2), re.IGNORECASE)
        if unit_b and not re.search(_UNIT, rm.group(1), re.IGNORECASE):
            a = parse_rupees(rm.group(1) + " " + unit_b.group(0))
        if a is not None and b is not None:
            return range_(min(a, b), max(a, b))
    value = parse_rupees(t)
    if value is None:
        return unknown()
    if _ABOVE_RE.search(t):
        return range_(value + 1, None)
    if _BELOW_RE.search(t):
        return range_(0, value)
    return exact(value)


def group_indian(n: int) -> str:
    """12345678 -> '1,23,45,678'."""
    s = str(abs(n))
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        parts = []
        while len(head) > 2:
            parts.insert(0, head[-2:])
            head = head[:-2]
        if head:
            parts.insert(0, head)
        s = ",".join(parts) + "," + tail
    return ("-" if n < 0 else "") + s


def format_paise(paise: int, devanagari: bool = False) -> str:
    rupees, rem = divmod(paise, PAISE_PER_RUPEE)
    out = "₹" + group_indian(rupees)
    if rem:
        out += f".{rem:02d}"
    if devanagari:
        out = out.translate(str.maketrans("0123456789", "०१२३४५६७८९"))
    return out


def format_amount(amount: dict, devanagari: bool = False) -> str | None:
    kind = amount.get("kind")
    if kind == "exact":
        return format_paise(amount["paise"], devanagari)
    if kind == "range":
        lo, hi = amount.get("min_paise"), amount.get("max_paise")
        if lo is not None and hi is not None:
            return f"{format_paise(lo, devanagari)} – {format_paise(hi, devanagari)}"
        if lo is not None:
            return f"> {format_paise(lo - 1 if lo else 0, devanagari)}"
        return f"≤ {format_paise(hi, devanagari)}"
    return None
