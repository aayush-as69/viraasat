"""One module per asset or benefit category. See ``base.CategoryModule``."""

from . import bank_savings, demat, deposit, epf_pension, government_benefit, life_insurance, mutual_fund, other, post_office, unclaimed_deposit
from .base import READABLE_TYPES, CategoryModule

MODULES: dict[str, CategoryModule] = {
    m.MODULE.id: m.MODULE
    for m in (bank_savings, deposit, life_insurance, epf_pension, mutual_fund, demat, unclaimed_deposit, government_benefit, post_office, other)
}

CATEGORY_ORDER = tuple(MODULES)


def module(category: str) -> CategoryModule:
    return MODULES[category]


def readable_detail(category: str, key: str) -> dict | None:
    m = MODULES.get(category)
    if not m:
        return None
    spec = m.all_details().get(key)
    if spec and spec["type"] in READABLE_TYPES and spec["readable"]:
        return spec
    return None


def is_tracking_only(asset: dict) -> bool:
    m = MODULES[asset["category"]]
    return (not m.automated) or asset["product"] in m.tracking_products


def counts_as_money(asset: dict) -> bool:
    """Whether this asset may ever be added into a money total or a holdings count."""
    m = MODULES[asset["category"]]
    return m.counts_as_money and asset["product"] not in m.tracking_products and not asset.get("linked_asset_id")


__all__ = ["CATEGORY_ORDER", "MODULES", "CategoryModule", "counts_as_money", "is_tracking_only", "module", "readable_detail"]
