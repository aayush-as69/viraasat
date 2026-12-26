"""Scheduled source monitor.

Runs against the allowlisted registry only, with no user data. For each
source it records a check: a successful fetch (changed or unchanged), an
error, a blocked or disallowed URL, or a manual check. A fetch is not a text
match and neither is an approval: the worker never touches a policy's
verification dates or review states.

Safety: https only, hosts limited to the registry, redirects followed one at
a time and only to an allowed host, downloads capped in bytes, robots.txt
respected, no cookies, no credentials.
"""

from __future__ import annotations

import hashlib
import html
import re
import urllib.robotparser
from urllib.parse import urljoin, urlparse

import httpx

from ..config import Settings
from ..db import models as m
from ..providers.documents import extract_pdf_text
from ..services.sources import load_registry, sync_registry

USER_AGENT = "ViraasatSourceMonitor/1.0 (+public policy monitoring; no personal data)"
FORM_REF = re.compile(r"\b(?:Annex(?:ure)?|Form|Schedule)\s*[-–]?\s*[A-Z0-9][A-Z0-9-]{0,8}\b", re.IGNORECASE)
LINK = re.compile(r"href=[\"']([^\"'#]+)[\"']", re.IGNORECASE)


def allowed_hosts(reg: dict) -> set[str]:
    return {urlparse(s["url"]).hostname for s in reg["sources"] if s.get("allowlisted", True)}


def html_to_text(raw: str) -> str:
    raw = re.sub(r"(?is)<(script|style|noscript).*?</\1>", " ", raw)
    raw = re.sub(r"(?s)<[^>]+>", " ", raw)
    return re.sub(r"\s+", " ", html.unescape(raw)).strip()


class Fetcher:
    def __init__(self, settings: Settings, hosts: set[str], transport: httpx.BaseTransport | None = None):
        self.s, self.hosts, self.transport = settings, hosts, transport
        self._robots: dict[str, urllib.robotparser.RobotFileParser] = {}

    def _client(self):
        return httpx.Client(timeout=20, follow_redirects=False, transport=self.transport, headers={"User-Agent": USER_AGENT})

    def robots_allows(self, url: str) -> bool:
        u = urlparse(url)
        base = f"{u.scheme}://{u.hostname}"
        if base not in self._robots:
            rp = urllib.robotparser.RobotFileParser()
            try:
                with self._client() as c:
                    r = c.get(base + "/robots.txt")
                rp.parse(r.text.splitlines() if r.status_code == 200 else [])
            except httpx.HTTPError:
                rp.parse([])
            self._robots[base] = rp
        return self._robots[base].can_fetch(USER_AGENT, url)

    def fetch(self, url: str) -> dict:
        current = url
        for _ in range(self.s.monitor_max_redirects + 1):
            u = urlparse(current)
            if u.scheme != "https" or u.hostname not in self.hosts:
                return {"outcome": "not_allowlisted", "final_url": current, "error": "address is outside the allowlist"}
            if not self.robots_allows(current):
                return {"outcome": "blocked", "final_url": current, "error": "the site's robots rules disallow this address"}
            try:
                with self._client() as c, c.stream("GET", current) as r:
                    if r.status_code in (301, 302, 303, 307, 308):
                        current = urljoin(current, r.headers.get("location", ""))
                        continue
                    if r.status_code != 200:
                        return {"outcome": "fetch_error", "http_status": r.status_code, "final_url": current, "error": f"HTTP {r.status_code}"}
                    body = bytearray()
                    for chunk in r.iter_bytes():
                        body += chunk
                        if len(body) > self.s.monitor_max_bytes:
                            return {"outcome": "fetch_error", "http_status": 200, "final_url": current, "error": "download exceeded the size cap"}
                    return {
                        "outcome": "fetched",
                        "http_status": 200,
                        "final_url": current,
                        "content": bytes(body),
                        "content_type": r.headers.get("content-type", ""),
                    }
            except httpx.HTTPError as exc:
                return {"outcome": "fetch_error", "final_url": current, "error": type(exc).__name__}
        return {"outcome": "fetch_error", "final_url": current, "error": "too many redirects"}


def extract(content: bytes, content_type: str, settings: Settings) -> tuple[str, list[str]]:
    if content.startswith(b"%PDF-"):
        try:
            return extract_pdf_text(content, settings)["text"], []
        except Exception:  # noqa: BLE001
            return "", []
    raw = content.decode("utf-8", "replace")
    return html_to_text(raw), LINK.findall(raw)


def run_once(db, settings: Settings, transport: httpx.BaseTransport | None = None, only: list[str] | None = None) -> list[dict]:
    sync_registry(db)
    reg = load_registry()
    fetcher = Fetcher(settings, allowed_hosts(reg), transport)
    report = []
    for s in reg["sources"]:
        if only and s["id"] not in only:
            continue
        if not s.get("allowlisted", True):
            continue
        res = fetcher.fetch(s["url"])
        src = db.get(m.Source, s["id"])
        check = m.SourceCheck(
            source_id=s["id"],
            method="automated",
            outcome=res["outcome"],
            http_status=res.get("http_status"),
            final_url=res.get("final_url"),
            error=res.get("error"),
        )
        if res["outcome"] == "fetched":
            digest = hashlib.sha256(res["content"]).hexdigest()
            text, links = extract(res["content"], res.get("content_type", ""), settings)
            check.content_hash = digest
            check.form_references = sorted(set(FORM_REF.findall(text)))[:100]
            changed = src.last_hash is not None and src.last_hash != digest
            check.outcome = "fetched_changed" if changed else "fetched_unchanged"
            if src.last_hash != digest:
                db.add(
                    m.SourceSnapshot(
                        source_id=s["id"], content_hash=digest, text=text[:500_000], links=[urljoin(res["final_url"], href) for href in links][:300]
                    )
                )
            src.last_hash = digest
            src.last_success_at = m.now()  # the source's fetch time only; policy verification dates are untouched
        db.add(check)
        report.append({"source": s["id"], "outcome": check.outcome, "error": check.error})
    db.commit()
    return report


def manual_check(db, source_id: str, text: str, actor: str) -> m.SourceCheck:
    """Manual upload when automated access is unavailable. Recorded as a manual check, not a fetch."""
    digest = hashlib.sha256(text.encode("utf-8")).hexdigest()
    src = db.get(m.Source, source_id)
    changed = src.last_hash is not None and src.last_hash != digest
    db.add(m.SourceSnapshot(source_id=source_id, content_hash=digest, text=text[:500_000], links=[]))
    check = m.SourceCheck(
        source_id=source_id,
        method="manual_upload",
        outcome="manual_changed" if changed else "manual",
        content_hash=digest,
        form_references=sorted(set(FORM_REF.findall(text)))[:100],
        error=None,
    )
    src.last_hash = digest
    db.add(check)
    db.commit()
    return check


def main():  # pragma: no cover - CLI entry for the scheduled job
    import argparse
    import json

    from ..config import get_settings
    from ..db.session import session_scope

    ap = argparse.ArgumentParser(description="Check allowlisted public sources once.")
    ap.add_argument("--only", nargs="*")
    args = ap.parse_args()
    with session_scope() as db:
        print(json.dumps(run_once(db, get_settings(), only=args.only), indent=1))


if __name__ == "__main__":  # pragma: no cover
    main()
