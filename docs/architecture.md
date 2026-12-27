# Architecture

## One engine path

Every screen gets its plan from one pure function, `viraasat.engine.evaluate(confirmed_facts, policy_release, as_of_date)`. It reads no clock, network or database. The API re-evaluates from facts on each request, so the home screen, claim pages, print sheets, assistant and what-if view cannot disagree.

```
text or guided answers ──► intake.extract ──► proposals with verified spans
                                   │ (every proposal is decided by the person)
                                   ▼
                          intake.confirm ──► confirmed facts
                                   │
policy release (JSON) ────────────►│ engine.evaluate(facts, release, as_of)
                                   ▼
                                  plan ──► gathering list, today list, print sheet,
                                           assistant answers, what-if diff
```

## Facts

Each fact has a state: `unknown`, `absent`, `present` or `conflicting`, with a value and optional candidates or an estimate. Money is integer paise. The claimant is never inferred from kinship. Category-specific answers live under `asset.details` and only details a category module allowlists are accepted.

## Policy releases

A release lists institutions, citations, figures, aggregates, documents, forms and rules. Rules are matched by institution, category, product and dates, ordered by priority, and use a closed set of predicates (`present`, `eq`, `in`, `count_gte`, amount and aggregate comparisons, detail checks, `all/any/not`). Predicates are three-valued: a missing fact yields "needs information", never a guess.

A release is usable only when it is `approved` (or a sample fixture) and fresh. A draft release never produces a procedure; it produces "not approved" with safe questions. Real releases must cite https sources with check dates; citations marked checked need a date; approval needs a reviewer other than the author.

## Categories

`apps/api/viraasat/engine/modules/` has one module per category: bank savings, deposits, life insurance, EPF and pension, mutual funds, demat, government benefit, post office, unclaimed deposit search notes and other. A module names its products, the facts and details it reads, its safe next step, which products need identifying first, and whether it is tracking only. Search notes and "other" never get automated procedures, are never counted as money, and can be linked to a holding so the holding is counted once.

## Services

* `api/` FastAPI routers: public plan routes, guest intake, assistant and letters, workspaces and sharing, review console.
* `services/` releases store, permissions, encrypted file storage (Fernet), quotas.
* `providers/` Gemini and Gnani adapters with configuration checks, consent, quotas, timeouts.
* `worker/monitor.py` fetches allowlisted sources, records hashes and failures, and raises review items. It never changes a release.
* `printing/` A4 visit sheets (HTML to PDF) in English and Hindi, redacted by default and watermarked in sample mode.

## Web

Guest state lives in memory in the tab. "Save to this device" uses an AES-GCM vault in IndexedDB with a PBKDF2 key from the person's passphrase. Workspaces live on the server. Strings come from area files in `lib/i18n` with English, Hindi and Hinglish complete.
