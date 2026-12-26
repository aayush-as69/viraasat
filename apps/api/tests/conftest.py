import json
import sys
from pathlib import Path

import pytest

API = Path(__file__).resolve().parents[1]
ROOT = API.parents[1]
sys.path.insert(0, str(API))

from viraasat.engine import load_all  # noqa: E402
from viraasat.intake.confirm import build_facts  # noqa: E402
from viraasat.intake.extractor import extract  # noqa: E402
from viraasat.intake.verify import verify  # noqa: E402

AS_OF = "2026-12-26"  # fixed test clock


@pytest.fixture(scope="session")
def releases():
    return load_all(ROOT / "policies" / "releases")


@pytest.fixture(scope="session")
def sample(releases):
    return releases["sample-banks-2026.1"]


@pytest.fixture(scope="session")
def draft(releases):
    return releases["in-banks-2026.0-draft"]


@pytest.fixture(scope="session")
def opening():
    return json.loads((ROOT / "fixtures" / "cases" / "opening-case.json").read_text(encoding="utf-8"))


def confirm_all(text, **kw):
    ex = verify(text, extract(text))
    return build_facts(ex, {p["id"]: {"action": "accept"} for p in ex["proposals"]}, **kw), ex
