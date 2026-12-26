import pytest

from viraasat.engine import money


@pytest.mark.parametrize(
    "text,paise",
    [
        ("₹5,00,000", 5_00_000_00),
        ("5 lakh", 5_00_000_00),
        ("2.5 lakh", 2_50_000_00),
        ("२.५ लाख", 2_50_000_00),
        ("1 crore", 1_00_00_000_00),
        ("Rs. 1,234.50", 1_234_50),
        ("50 hazaar", 50_000_00),
    ],
)
def test_parse_exact(text, paise):
    assert money.parse_amount(text) == {"kind": "exact", "paise": paise}


def test_never_manufactures_a_number():
    for t in ("below the limit", "kuch hazaar", "thoda sa", "not sure", ""):
        assert money.parse_amount(t) == {"kind": "unknown"}


def test_ranges_and_open_bounds():
    assert money.parse_amount("3-4 lakh") == {"kind": "range", "min_paise": 3_00_000_00, "max_paise": 4_00_000_00}
    assert money.parse_amount("below 5 lakh") == {"kind": "range", "min_paise": 0, "max_paise": 5_00_000_00}
    assert money.parse_amount("more than 5 lakh") == {"kind": "range", "min_paise": 5_00_000_01, "max_paise": None}


def test_boundaries_are_three_valued():
    limit = 15_00_000_00
    assert money.lte(money.exact(limit), limit) is True  # equality is within
    assert money.lte(money.exact(limit + 1), limit) is False
    assert money.lte(money.exact(limit - 1), limit) is True
    assert money.lte(money.range_(14_00_000_00, 16_00_000_00), limit) is None  # overlapping estimate
    assert money.lte(money.range_(None, 15_00_000_00), limit) is True
    assert money.lte(money.range_(15_00_000_01, None), limit) is False
    assert money.lte(money.unknown(), limit) is None


def test_add_multiple_deposits():
    total = money.add([money.exact(10_00_000_00), money.range_(2_00_000_00, 3_00_000_00)])
    assert total == {"kind": "range", "min_paise": 12_00_000_00, "max_paise": 13_00_000_00}
    with_unknown = money.add([money.exact(10_00_000_00), money.unknown()])
    assert with_unknown == {"kind": "range", "min_paise": 10_00_000_00, "max_paise": None}


def test_indian_grouping_and_devanagari():
    assert money.group_indian(12345678) == "1,23,45,678"
    assert money.format_paise(15_00_000_00) == "₹15,00,000"
    assert money.format_paise(15_00_000_00, devanagari=True) == "₹१५,००,०००"
    assert money.format_paise(1_234_50) == "₹1,234.50"


def test_rejects_floats_and_negatives():
    with pytest.raises(money.MoneyError):
        money.exact(10.5)
    with pytest.raises(money.MoneyError):
        money.exact(-1)
    with pytest.raises(money.MoneyError):
        money.range_(5, 1)
