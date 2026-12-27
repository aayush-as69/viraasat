# Viraasat · विरासत

Viraasat helps an Indian family list what a person who died left with banks and other institutions, see what each institution may ask for, prepare visits and letters, and track every claim. It works in English, Hindi and Hinglish, on a phone first.

It never decides who inherits, never files anything for the family, and never asks for passwords, PINs, OTPs, full Aadhaar numbers or card details.

> **Status: prototype.** No real institution's procedure has been reviewed. Real institutions are research drafts and show only safe questions. Sample mode uses invented institutions and is watermarked on every screen and printout. See `docs/BUILD_STATUS.md`.

## Try it in five minutes

```bash
make setup        # Python venv, pinned packages, npm ci
make dev          # migrates the local database, starts API on :8000 and web on :3000
```

Open http://localhost:3000, choose **Explore a sample family**, accept the proposals and confirm. The full walkthrough is in `docs/demo-walkthrough.md`.

No API key is needed. Speech (Gnani.ai) and AI help (Gemini) show "not configured" until keys are set; every other feature works.

## Layout

| Path | What it is |
|---|---|
| `apps/api` | FastAPI service: policy engine, intake extractor, letters, printing, workspaces, review console API, source monitor |
| `apps/web` | Next.js App Router front end, JavaScript only |
| `policies/releases` | Versioned policy releases (JSON). `sample-banks-2026.1` is fictional; `in-banks-2026.0-draft` holds real-institution research drafts |
| `policies/tools` | Builders for those releases, with research logs |
| `policies/sources/registry.json` | Public source registry and what happened when each source was last read |
| `fixtures` | Invented cases and letters used by tests and demos |
| `docs` | Build status, architecture, policy authoring, privacy and security notes, runbook, deployment guide |

## Checks

```bash
make test         # pytest (API) and node --test (web)
make lint         # ruff and eslint
make check-policies
cd apps/web && npx playwright test   # smoke, journeys, axe and screenshots; needs both servers running
```

## What needs people, not code

Legal, financial, privacy, security, accessibility and language reviews have not happened. A qualified policy reviewer must approve any real policy before it is shown as a procedure; the code refuses approval by the person who wrote a release. See `docs/BUILD_STATUS.md` for the full list.
