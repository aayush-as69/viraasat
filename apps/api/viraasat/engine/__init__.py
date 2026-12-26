"""Viraasat policy engine.

Pure Python. No network, no model, no clock. The only entry point screens,
exports, comparisons and case questions use is :func:`evaluate`.
"""

from .diff import compare, diff_plans
from .evaluate import ENGINE_VERSION, evaluate
from .facts import FactsError, normalize
from .gathering import build as build_gathering
from .policy import PolicyError, load_all, load_release, usability, validate_release
from .today import prioritize

__all__ = [
    "ENGINE_VERSION",
    "FactsError",
    "PolicyError",
    "build_gathering",
    "compare",
    "diff_plans",
    "evaluate",
    "load_all",
    "load_release",
    "normalize",
    "prioritize",
    "usability",
    "validate_release",
]
