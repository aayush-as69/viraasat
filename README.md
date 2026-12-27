<div align="center">

# Viraasat · विरासत

**When someone in the family dies, Viraasat helps you list what they left, see what each bank or office may ask for, and keep track of every claim.**

English · हिन्दी · Hinglish, phone first

[![CI](https://github.com/aayush-as69/viraasat/actions/workflows/ci.yml/badge.svg)](https://github.com/aayush-as69/viraasat/actions/workflows/ci.yml)
![Status: prototype](https://img.shields.io/badge/status-prototype-orange)
![Next.js 15](https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs)
![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Python%203.11%2B-009688?logo=fastapi&logoColor=white)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169e1?logo=postgresql&logoColor=white)
![Playwright and axe](https://img.shields.io/badge/tested%20with-Playwright%20%2B%20axe-2ead33?logo=playwright&logoColor=white)

[Quick start](#quick-start) · [How it works](#how-it-works) · [Features](#features) · [Docs](#documentation) · [Limits](#honest-limits)

</div>

> [!IMPORTANT]
> **Viraasat is a prototype.** No real institution's procedure has been reviewed by a lawyer, a financial adviser or the institution itself. Real banks and offices show only questions to ask. **Sample mode uses invented institutions**, and every sample screen and printout is watermarked. Viraasat never decides who inherits and never files anything for you.

## Contents

- [Why Viraasat](#why-viraasat)
- [Quick start](#quick-start)
- [How it works](#how-it-works)
- [Features](#features)
- [What it covers today](#what-it-covers-today)
- [Tech stack](#tech-stack)
- [Configuration](#configuration)
- [Tests](#tests)
- [Project structure](#project-structure)
- [Privacy and safety](#privacy-and-safety)
- [Honest limits](#honest-limits)
- [Documentation](#documentation)

## Why Viraasat

After a death, a family often has to deal with several banks, an insurer, a provident fund office and the post office, each with its own forms and rules. The papers are scattered, nobody is sure what exists, and the same death certificate is asked for again and again.

Viraasat turns what the family already knows, typed in their own words or answered one question at a time, into one list. Each item gets a next step, the documents to gather, the questions to ask and the source behind every line. Where no checked procedure exists, it says so plainly and still helps you track the item.

## Quick start

You need Python 3.11 or newer, Node.js 22 and PostgreSQL 16. No API key is needed.

```bash
# 1. A local database the defaults expect (user, password and database all "viraasat")
createuser -P viraasat            # enter the password: viraasat
createdb -O viraasat viraasat
createdb -O viraasat viraasat_test

# 2. Install pinned packages, then start the API on :8000 and the web app on :3000
make setup
make dev
```

Open http://localhost:3000, choose **Explore a sample family**, accept the proposals and confirm. [`docs/demo-walkthrough.md`](docs/demo-walkthrough.md) takes about ten minutes and covers every main screen.

<details>
<summary>Prefer Docker?</summary>

```bash
make compose-up      # builds and starts db, api and web
```

The web app is on http://localhost:3000. PostgreSQL is mapped to host port 5433, so a database already on 5432 is left alone.

</details>

<details>
<summary>On Windows</summary>

PowerShell versions of the scripts live in `scripts/`: `setup.ps1`, `dev.ps1`, `seed.ps1` and `reset.ps1`.

</details>

## How it works

```mermaid
flowchart TD
    A["Family's words<br/>or guided answers"] --> B["Local extractor<br/>(English, Hindi, Hinglish)"]
    B --> C["Proposals with the<br/>exact words behind them"]
    C -->|"you accept, reject<br/>or mark unknown"| D["Confirmed facts"]
    P[("Versioned policy<br/>release (JSON)")] --> E
    D --> E{{"Pure engine<br/>evaluate(facts, release, date)"}}
    E --> F["Plan for each item:<br/>next step, documents,<br/>questions, sources"]
    F --> G["Today list and<br/>claim tracker"]
    F --> H["A4 visit sheet<br/>(PDF)"]
    F --> I["Assistant and<br/>what-if view"]
```

1. **Nothing is guessed.** The extractor only proposes. Every proposal shows the words it came from, and nothing is used until you confirm it.
2. **One engine path.** Every screen, printout and assistant answer comes from the same pure function, so they cannot disagree. Facts can be unknown, absent, present or conflicting, and a missing fact gives "needs information", never a guess.
3. **Rules live in data.** Procedures are versioned JSON releases with citations. A real release is shown as a procedure only after someone other than its author approves it.

## Features

| | |
|---|---|
| **Three ways to start** | Describe it in your own words, answer guided questions, or speak (with your consent, once a speech key is set) |
| **Ten kinds of asset** | Savings accounts, fixed and recurring deposits, life insurance, EPF and pension, mutual funds, demat accounts, government benefits, post office savings, unclaimed deposit search notes and anything else |
| **What can I do today** | One list across every claim, with documents that several claims share counted once |
| **Claim tracker** | Stages, the institution's replies, follow-up dates and a timeline you can correct |
| **Visit sheets** | A4 PDF for one institution in English or Hindi, redacted by default, with space for the branch's receipt |
| **Letter reader** | Splits a bank's letter into its requests, marks the ones the policy backs, flags requests for passwords or OTPs, and drafts a reply that you send yourself |
| **What if?** | Change a fact on a throwaway copy and see both plans side by side, clearly labelled as hypothetical |
| **Claim assistant** | Answers from the claim's own plan and cited sources; refuses to act, and never sends a question that looks like a password or OTP |
| **Device vault** | Keep the list and scanned papers encrypted on your phone with a passphrase only you know |
| **Family workspace** | Invite relatives with roles, share single cases, revoke access, and see an activity log |
| **Reviewer console** | Separate editor and reviewer roles, independent approval, suspension, rollback, and a source monitor that flags changed pages |
| **Works offline** | In production builds, pages you have opened still load, and you see in words when you are offline |

## What it covers today

| | Institutions | Shown to families as |
|---|---|---|
| **Sample (fictional)** | Kaveri Gramin Bank, Neelgiri National Bank, Saptarishi Bank, Suraksha Jeevan Bima, Shramik Nidhi Office, Ganga Mutual Fund, Narmada Securities, Sample District Welfare Office, Sample Dak Savings | A full, watermarked sample procedure |
| **Real, research draft** | ICICI Bank, LIC, EPFO, depository participants on CDSL and NSDL, mutual fund houses | Not approved yet: questions to ask only |
| **Real, source not read** | State Bank of India, HDFC Bank, India Post | Research pending: questions to ask only |
| **Real, research pending** | National Family Benefit Scheme | Research pending: questions to ask only |
| **Always tracking only** | Unclaimed deposit search notes (RBI's UDGAM), other assets | Your own steps and documents |

The research behind each draft, including which official pages could not be read, is recorded in [`policies/sources/registry.json`](policies/sources/registry.json) and [`docs/BUILD_STATUS.md`](docs/BUILD_STATUS.md).

## Tech stack

| Layer | Choice |
|---|---|
| Web | Next.js 15 App Router, React 19, JavaScript and plain CSS (no TypeScript) |
| API | FastAPI, Pydantic, SQLAlchemy 2, Alembic |
| Database | PostgreSQL 16 (pgvector optional) |
| Policy engine | Pure Python over versioned JSON releases |
| Printing | WeasyPrint with bundled Noto Sans, Noto Serif and Devanagari fonts |
| On-device storage | IndexedDB vault with AES-GCM and a PBKDF2 key from your passphrase |
| Optional services | Gemini (AI help) and Gnani.ai (speech), both off until configured |
| Tests | pytest, node:test, Playwright, axe-core |

## Configuration

Everything runs locally with the defaults. Settings use the `VIRAASAT_` prefix; copy `.env.example` to `.env` to change them. The full list, with what production requires, is in [`docs/env.md`](docs/env.md).

| Variable | What it does |
|---|---|
| `VIRAASAT_DATABASE_URL` | PostgreSQL connection |
| `VIRAASAT_SAMPLE_MODE_ENABLED` | Turns the fictional sample institutions on or off |
| `VIRAASAT_GEMINI_API_KEY`, `VIRAASAT_GEMINI_MODEL` | Optional AI help in the assistant |
| `VIRAASAT_GNANI_API_KEY` | Optional voice entry |
| `VIRAASAT_ENV=production` | Turns on a safety check that refuses to start with unsafe settings |

Run `make check-config` to see the current settings (secret values are never printed) and what production would refuse.

## Tests

```bash
make test               # pytest for the API and node:test for the web app
make lint               # ruff and eslint
make check-policies     # validates every policy release
cd apps/web && npx playwright test   # browser tests; needs the API and web servers running
```

Latest local run:

| Suite | Result |
|---|---|
| API (pytest) | 402 passed |
| Web unit (node:test) | 162 passed |
| Smoke: every route loads | 32 passed |
| Journeys: offline recovery, printed sheets | 8 passed |
| Accessibility: axe WCAG 2.x A/AA in English and Hindi, keyboard, 44 px targets, 320 px reflow | 152 passed, 2 skipped |
| Screenshots at 320, 390, 768 and 1440 px | 210 captured |

GitHub Actions runs the API, web and browser jobs on every push to `main` and every pull request.

## Project structure

```
apps/
  api/                 FastAPI service
    viraasat/engine/     pure policy engine and one module per asset kind
    viraasat/intake/     local extractor and confirmation
    viraasat/letters/    letter reader and reply drafts
    viraasat/printing/   A4 visit sheets
    viraasat/worker/     source monitor
  web/                 Next.js app (app/, components/, lib/i18n/, tests/)
policies/
  releases/            versioned policy releases (sample and real draft)
  tools/               builders for those releases, with research logs
  sources/             public source registry
fixtures/              invented cases and letters for tests and demos
docs/                  build status, architecture, runbook, deployment and more
```

## Privacy and safety

- Viraasat **never asks for** bank passwords, PINs, OTPs, full Aadhaar numbers, card details or full account numbers. Claim references keep only their last four characters.
- Without an account, your answers stay in the browser tab and are gone when you close it.
- Pages and API responses are sent with `Cache-Control: private, no-store`, and the offline cache never stores API data.
- No analytics or tracking scripts are loaded.

More detail, and what still needs an independent review, is in [`docs/privacy-and-security.md`](docs/privacy-and-security.md).

## Honest limits

- **No reviewed real procedure yet.** Every real institution is a research draft or pending, so families see questions rather than checklists.
- **Research came from summaries.** Official pages were read through automated summaries. Figures such as the SEBI value bands must be checked against the source PDFs before any review.
- **No professional review.** Legal, financial, privacy, security, accessibility and Hindi language reviews have not happened. Passing tests is not a certification.
- **Optional services are untested live.** The Gemini and Gnani adapters have configuration checks, but no real key has been used.
- **Marathi is a partial pilot.** English, Hindi and Hinglish are complete.
- **Not deployed.** [`docs/deployment.md`](docs/deployment.md) has the steps for when you choose a host.

## Documentation

| Document | What's in it |
|---|---|
| [`docs/BUILD_STATUS.md`](docs/BUILD_STATUS.md) | What's done, test evidence and what's still open |
| [`docs/architecture.md`](docs/architecture.md) | Engine, facts, policy releases and services |
| [`docs/policy-authoring.md`](docs/policy-authoring.md) | How a release is researched, validated and approved |
| [`docs/demo-walkthrough.md`](docs/demo-walkthrough.md) | A ten-minute tour in sample mode |
| [`docs/runbook.md`](docs/runbook.md) | Everyday operator commands |
| [`docs/deployment.md`](docs/deployment.md) | Production setup, prepared but not performed |
| [`docs/env.md`](docs/env.md) | Every setting and what production requires |
| [`docs/privacy-and-security.md`](docs/privacy-and-security.md) | Data handling and open review items |

Font licences are in [`THIRD_PARTY/`](THIRD_PARTY).
