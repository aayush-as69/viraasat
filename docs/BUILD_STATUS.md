# Viraasat build status

Single source of progress. Software coverage and policy coverage are tracked separately. Resume from the first row that is not **done**.

Last updated: 2026-12-26 (session 1). Last passing command: `cd apps/api && .venv/bin/python -m pytest -q` → 251 passed.

## Software coverage

| # | Feature | Location | Test evidence | State | Outstanding dependency |
|---|---|---|---|---|---|
| 1.1a | Local Hinglish/Hindi/English extractor with verified spans | apps/api/viraasat/intake/ | tests/test_opening_case.py, test_intake_verify.py | done | — |
| 1.1b | Confirmation of proposals into facts (every proposal decided) | apps/api/viraasat/intake/confirm.py | test_intake_verify.py | done | — |
| 1.1c | Guided questions, describe, voice, review UI | apps/web/app/start, intake, review | — | in progress (agent E) | Gnani key for live speech |
| 1.2a | Pure engine `evaluate(facts, release, as_of)` with three-valued predicates | apps/api/viraasat/engine/ | test_rules_matrix.py (156 matrix cases) | done | — |
| 1.2b | Money in paise, ranges, lakh/crore, Devanagari digits | engine/money.py | test_money.py | done | — |
| 1.2c | Policy schema validation, allowlisted predicates, citation rules | engine/policy.py | test_policy_validation.py | done | — |
| 1.2d | Evidence drawer | apps/web components/evidence | — | in progress (agent F) | — |
| 1.2e | A4 visit sheet PDF (en/hi, redacted, watermark, appendix) | apps/api/viraasat/printing/ | test_api_guest.py; rendered PDFs inspected | done (API) | UI in agent G |
| 2.1 | Home "What can I do today", claims tracker, stages and history | engine/today.py; api routes_workspace.py; web home/claims | test_gathering.py, test_api_workspace.py | API done; UI in progress (F) | — |
| 2.2a | Combined gathering list, group counting rules | engine/gathering.py | test_gathering.py | done | — |
| 2.2b | Encrypted device vault, backup/restore, camera, local text extraction | apps/web lib/vault.js | — | in progress (G) | — |
| 2.2c | Plan my next visit UI | apps/web app/visit | — | in progress (G) | — |
| 2.3 | Workspaces, roles, grants, invitations, revocation, activity | api routes_workspace.py, services/permissions.py | test_api_workspace.py | API done; UI in progress (I) | — |
| 3 | Nine categories + manual tracker | engine, policies, web assets | — | in progress (A backend, F UI) | official sources research (B) |
| 4.1 | Assistant, What if, speech | assistant/, engine/diff.py, providers/gnani.py | test_api_guest.py | API done; UI in progress (H, F, E) | Gemini/Gnani keys for live use |
| 4.2 | Letter reader and drafts | letters/ | test_api_guest.py::test_letter_with_two_requests | API done; UI in progress (H) | — |
| 4.3 | Source monitor, reviewer console, approvals, rollback | worker/monitor.py, api routes_review.py | test_api_review.py | API done; UI in progress (I) | — |
| 5.1 | Design system, accessibility | apps/web/app/globals.css | — | in progress (all UI agents, J) | — |
| 5.2 | Privacy and reliability | security.py, files.py | test_api_guest.py, test_api_workspace.py | partly done | independent security review |
| 5.3 | CI, Playwright, axe, screenshots | tests/e2e, .github | — | in progress (J, C) | — |
| H | Handoff docs, deployment guide, demo walkthrough | README, docs/ | — | in progress (C) | — |

## Policy coverage

| Institution / scheme | Product | Mode | Release state | Source access | Shown to families as |
|---|---|---|---|---|---|
| Kaveri Gramin, Neelgiri National, Saptarishi (all fictional) | savings, FD, RD | sample | approved as sample fixture | n/a | watermarked sample procedure |
| State Bank of India | savings, FD, RD | real | draft, no rules | official PDF not reachable from build environment | "research pending" + safe questions |
| HDFC Bank | savings, FD, RD | real | draft, no rules | official PDF not reachable from build environment | "research pending" + safe questions |
| ICICI Bank | savings, deposits | real | draft rules, unreviewed | page read via automated summary 2026-12-26 | "not approved" + safe questions |
| Other categories | — | — | research in progress (agent B) | — | tracking only |

## External reviews still needed
Legal, financial, privacy, security, accessibility and language reviews. None has happened. No test result is a certification.

## Current failure / next action
See the latest session notes at the end of this file.
