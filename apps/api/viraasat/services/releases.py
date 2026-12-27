"""Policy release store: files in policies/releases plus reviewer actions in the database.

File releases are the authored source. The reviewer console creates new
versions in the database; the newest non-rolled-back version of a release id
is the active one. Earlier versions stay readable so old plan snapshots keep
showing exactly what they were evaluated against.
"""

from __future__ import annotations

import copy
import threading

from ..engine.policy import load_all, validate_release


class ReleaseStore:
    def __init__(self):
        self._lock = threading.Lock()
        self._versions: dict[str, list[dict]] = {}
        self.loaded = False

    def load_files(self, directory=None):
        with self._lock:
            for rid, rel in load_all(directory).items():
                self._versions.setdefault(rid, [])
                if not any(v["version"] == rel["version"] for v in self._versions[rid]):
                    self._versions[rid].append(rel)
            self.loaded = True

    def load_db(self, db):
        from ..db import models as m

        rows = db.query(m.PolicyRelease).order_by(m.PolicyRelease.created_at).all()
        with self._lock:
            for r in rows:
                doc = validate_release(copy.deepcopy(r.document))
                doc["status"] = r.status
                lst = self._versions.setdefault(r.release_id, [])
                lst[:] = [v for v in lst if v["version"] != r.version] + [doc]

    def put(self, release: dict):
        rel = validate_release(copy.deepcopy(release))
        with self._lock:
            lst = self._versions.setdefault(rel["release_id"], [])
            lst[:] = [v for v in lst if v["version"] != rel["version"]] + [rel]

    def active(self, release_id: str) -> dict | None:
        with self._lock:
            lst = [v for v in self._versions.get(release_id, []) if v["status"] != "rolled_back"]
            if not lst:
                return None
            approved = [v for v in lst if v["status"] == "approved"]
            pool = approved or lst
            return copy.deepcopy(sorted(pool, key=lambda v: _vkey(v["version"]))[-1])

    def version(self, release_id: str, version: str) -> dict | None:
        with self._lock:
            for v in self._versions.get(release_id, []):
                if v["version"] == version:
                    return copy.deepcopy(v)
        return None

    def all_versions(self, release_id: str) -> list[dict]:
        with self._lock:
            return [copy.deepcopy(v) for v in sorted(self._versions.get(release_id, []), key=lambda v: _vkey(v["version"]))]

    def summary(self) -> list[dict]:
        out = []
        with self._lock:
            ids = sorted(self._versions)
        for rid in ids:
            a = self.active(rid)
            if a:
                out.append(
                    {
                        "release_id": rid,
                        "version": a["version"],
                        "mode": a["mode"],
                        "status": a["status"],
                        "title": a["title"],
                        "institutions": [
                            {
                                "id": i["id"],
                                "name": i["name"],
                                "research_status": i.get("research_status"),
                                "categories": i.get("categories"),
                                "fictional": bool(i.get("fictional")),
                            }
                            for i in a["institutions"]
                        ],
                        "versions": [v["version"] for v in self.all_versions(rid)],
                    }
                )
        return out


def _vkey(v: str):
    parts = []
    for p in v.replace("-", ".").split("."):
        parts.append((0, int(p)) if p.isdigit() else (1, p))
    return parts


STORE = ReleaseStore()


def store() -> ReleaseStore:
    if not STORE.loaded:
        STORE.load_files()
    return STORE
