# Viraasat build status

Single source of progress. Software coverage and policy coverage are tracked separately. Resume from the first row that is not **done**.

Last updated: 2026-12-27 (session 2). Last passing commands:

* `cd apps/api && .venv/bin/python -m pytest -q` → 402 passed
* `cd apps/web && node --test tests/unit/*.test.js` → 162 passed
* `cd apps/web && npx playwright test --project=smoke` → 32 passed; `--project=e2e` → 8 passed; `--project=a11y` → 152 passed, 2 skipped; `--project=visual` → 210 passed
* `ruff check`, `ruff format --check`, `eslint .`, `node scripts/i18n-check.mjs` (0 missing in en, hi, hi-Latn), `next build` → clean

## Software coverage

| # | Feature | Location | Test evidence | State | Outstanding dependency |
|---|---|---|---|---|---|
| 1.1a | Local Hinglish/Hindi/English extractor with verified spans, all nine categories | api/viraasat/intake/ | test_opening_case.py, test_intake_verify.py, test_categories.py | done | — |
| 1.1b | Confirmation of proposals into facts | intake/confirm.py, web /review | test_intake_verify.py, journey-check script | done | — |
| 1.1c | Guided questions, describe, voice entry with consent | web /start, /intake/* | guided-check, smoke, a11y | done | Gnani key for live speech |
| 1.2a | Pure engine with three-valued predicates | engine/ | test_rules_matrix.py | done | — |
| 1.2b | Money in paise, ranges, lakh/crore, Devanagari digits | engine/money.py | test_money.py | done | — |
| 1.2c | Policy validation and citation rules | engine/policy.py | test_policy_validation.py | done | — |
| 1.2d | Evidence drawer and sources | web components/evidence, /sources | smoke, a11y | done | — |
| 1.2e | A4 visit sheet (en/hi, redacted, watermark) | printing/, web /visit | journey-print.spec (PDF renders in docs/test-evidence/pdf) | done | — |
| 2.1 | Home "what can I do today", claims tracker, stages, history | engine/today.py, web /home, /claims | test_gathering.py, journey checks | done | — |
| 2.2a | Combined gathering list | engine/gathering.py | test_gathering.py, test_categories.py | done | — |
| 2.2b | Encrypted device vault, backup and restore | web lib/vault*.js, /documents/vault | unit tests, smoke, a11y | done | — |
| 2.2c | Plan my next visit | web /visit | journey-print.spec | done | — |
| 2.3 | Workspaces, roles, grants, invitations, revocation, activity | routes_workspace.py, web /family | test_api_workspace.py | done | — |
| 3 | Nine categories, asset editor, linked search notes, coverage filter | engine/modules, policies, web /assets, /coverage | test_categories.py (mixed case, 51 tests), category-check script | done | Real-source review (see policy table) |
| 4.1 | Assistant (refuses secrets and requests to act), What-if view, speech | assistant/, engine/diff.py, web /compare | test_api_guest.py, whatif-check, ask-check | done | Gemini and Gnani keys for live use |
| 4.2 | Letter reader, reminders, reply drafts | letters/, web /letters, /reminders | test_letter_with_two_requests, letter-check | done | — |
| 4.3 | Source monitor, reviewer console, approvals, suspension, rollback | worker/monitor.py, routes_review.py, web /review-console | test_api_review.py, review-check | done | Named human reviewers |
| 5.1 | Design system, WCAG 2.2 AA checks | globals.css, a11y.spec | axe on every route en/hi, keyboard, 44px targets, reflow at 320 | done (automated) | Manual screen-reader and expert audit |
| 5.2 | Privacy and reliability: no-store, offline shell, safe production config | security.py, sw.js, config.py | smoke, journey-offline, test_cli | done (automated) | Independent security and privacy review |
| 5.3 | CI, Playwright, axe, screenshots | .github/workflows/ci.yml, tests/e2e | local runs above; first GitHub Actions run on 3ebdbaa passed (api, web, e2e) | done | — |
| H | Handoff docs | README.md, docs/*.md | — | done | — |

## Policy coverage

| Institution / scheme | Category | Mode | Release state | Source access | Shown to families as |
|---|---|---|---|---|---|
| Kaveri, Neelgiri, Saptarishi banks; Suraksha insurer; Shramik fund office; Ganga MF; Narmada participant; Sample welfare office; Sample Dak (all fictional) | all except search notes and other | sample | approved as sample fixture | n/a | watermarked sample procedure |
| ICICI Bank | savings, deposits | real | draft rules, unreviewed | page read via automated summary 2026-12-26 | "not approved" with safe questions |
| LIC | life insurance | real | draft rules, unreviewed | claims page read via automated summary 2026-12-27 | research pending |
| EPFO | PF, pension, EDLI | real | draft rules, unreviewed | manuals partly read 2026-12-27; home page not reachable | research pending |
| Depository participants (CDSL, NSDL) and fund houses | demat, mutual funds | real | draft rules, unreviewed | SEBI circular of 23 July 2026 and AMFI page read via summaries; CDSL FAQ refused | research pending |
| State Bank of India, HDFC Bank | savings, deposits | real | no rules | official PDFs not reachable | research pending |
| India Post | post office | real | no rules | claim form refused by the site | research pending |
| National Family Benefit Scheme | government benefit | real | no rules | PIB release read; gives no individual eligibility | research pending |
| UDGAM search notes, other assets | — | — | never automated | — | tracking only |

Figures summarised from fetch summaries (for example the SEBI value bands) are unchecked and must be verified against the source before any review.

## External reviews still needed
Legal (succession, nomination and every draft rule), financial, privacy (DPDP Act), security (penetration test, key handling), accessibility (manual audit with screen readers), and language review of Hindi and Hinglish text. None has happened. No test result is a certification.

## Needs credentials or the owner's decision
* `VIRAASAT_GEMINI_API_KEY` and model name for AI help; `VIRAASAT_GNANI_API_KEY` for speech.
* The code is on GitHub at aayush-as69/viraasat (pushed 2026-12-27). It was created private; the owner switches it to public in the repository settings. Nothing has been deployed.

## Next action
Owner decisions above, including making the GitHub repository public. Engineering follow-ups: Marathi strings are a partial pilot; add more real-institution research once sources are readable; manual audit on a physical Android phone.
