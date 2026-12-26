"""Registry of permitted public sources and the record of every check."""

from __future__ import annotations

import json
from pathlib import Path

from ..db import models as m


def registry_path() -> Path:
    here = Path(__file__).resolve()
    for parent in here.parents:
        p = parent / "policies" / "sources" / "registry.json"
        if p.exists():
            return p
    raise FileNotFoundError("policies/sources/registry.json")


def load_registry() -> dict:
    return json.loads(registry_path().read_text(encoding="utf-8"))


def sync_registry(db) -> int:
    reg = load_registry()
    n = 0
    for s in reg["sources"]:
        row = db.get(m.Source, s["id"])
        if not row:
            row = m.Source(id=s["id"])
            db.add(row)
            n += 1
        row.publisher, row.title, row.url, row.kind, row.scope = s["publisher"], s["title"], s["url"], s["kind"], s["scope"]
        row.allowlisted = s.get("allowlisted", True)
        row.parent_id = s.get("parent")
    db.commit()
    return n


def registry_with_checks(db) -> dict:
    reg = load_registry()
    out = []
    for s in reg["sources"]:
        checks = (
            db.query(m.SourceCheck).filter(m.SourceCheck.source_id == s["id"]).order_by(m.SourceCheck.created_at.desc()).limit(5).all()
            if db is not None
            else []
        )
        last_success = next((c for c in checks if c.outcome.startswith("fetched")), None)
        out.append(
            {
                **s,
                "recent_checks": [
                    {
                        "at": c.created_at.isoformat(),
                        "method": c.method,
                        "outcome": c.outcome,
                        "http_status": c.http_status,
                        "content_hash": c.content_hash,
                        "error": c.error,
                    }
                    for c in checks
                ],
                "last_successful_fetch": last_success.created_at.isoformat() if last_success else None,
            }
        )
    return {"sources": out, "legend": reg.get("legend", {})}
