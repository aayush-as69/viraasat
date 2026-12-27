# Environment variables

All API settings are read by `apps/api/viraasat/config.py` with the prefix `VIRAASAT_`. Nothing is required for local development: the defaults run against a local PostgreSQL with no paid services. Copy `.env.example` to `.env` at the repository root to change them. The dev scripts and Docker Compose read that file.

The API also reads `apps/api/.env` when it is started from `apps/api` (that is how pydantic-settings is configured). Real environment variables win over either file.

"Required in production" means the production safety check (`check_production_safety`, run at API start and by `python -m viraasat.cli check-config`) refuses to start without a safe value, or the feature cannot work without it.

## API

| Name | Purpose | Default | Required in production | Secret |
|---|---|---|---|---|
| `VIRAASAT_ENV` | `development`, `test` or `production`. Production turns on the safety check. | `development` | yes, set to `production` | no |
| `VIRAASAT_DATABASE_URL` | SQLAlchemy URL for PostgreSQL. Use the `postgresql+psycopg://` driver prefix. The Docker image converts a plain `postgres://` or `postgresql://` URL for you. | `postgresql+psycopg://viraasat:viraasat@localhost:5432/viraasat` | yes | yes (contains the password) |
| `VIRAASAT_SECRET_KEY` | Signs guest CSRF tokens. | `dev-only-change-me` | yes, 32+ random characters; the default is refused | yes |
| `VIRAASAT_FILE_ENCRYPTION_KEY` | Fernet key for files an owner explicitly shares with the server. Never stored next to the files. | empty (development creates `var/dev-file-key` outside the storage directory) | yes; refused when empty | yes |
| `VIRAASAT_STORAGE_DIR` | Where encrypted shared files are written. Relative to the API's working directory. | `var/storage` | yes, on a persistent disk | no |
| `VIRAASAT_ALLOWED_ORIGINS` | Comma-separated CORS origins. The web app normally reaches the API through its own origin, so this is a second line of defence. | `http://localhost:3000` | yes, https origins only (refused otherwise) | no |
| `VIRAASAT_PUBLIC_BASE_URL` | Base address used when building invitation links. | `http://localhost:3000` | yes, the public web address | no |
| `VIRAASAT_COOKIE_SECURE` | Marks session and guest cookies `Secure`. | `false` | yes, `true` (refused otherwise) | no |
| `VIRAASAT_SAMPLE_MODE_ENABLED` | Allows the fictional, watermarked sample banks. | `true` | no; decide deliberately | no |
| `VIRAASAT_DEMO_USERS_ENABLED` | Lets `cli seed` create demo accounts and lets demo accounts sign in. | `false` | must be `false` (refused otherwise) | no |
| `VIRAASAT_TEST_REVIEW_BYPASS` | Reserved test switch. No code path reads it today; production refuses it when `true`. | `false` | must be `false` | no |
| `VIRAASAT_FIXED_DATE` | Pins "today" (`YYYY-MM-DD`) for tests and demos. | empty (real clock) | must be empty | no |
| `VIRAASAT_GEMINI_API_KEY` | Gemini key. Without it the assistant and AI extraction report "not configured" and everything else works. | empty | no | yes |
| `VIRAASAT_GEMINI_MODEL` | Gemini model name. Set it after checking the provider's current model list; there is deliberately no default. | empty | only if Gemini is used | no |
| `VIRAASAT_GEMINI_BASE_URL` | Gemini API base address. | `https://generativelanguage.googleapis.com/v1beta` | no | no |
| `VIRAASAT_GNANI_API_KEY` | Gnani.ai speech key. Without it voice entry is hidden and typing stays available. | empty | no | yes |
| `VIRAASAT_GNANI_CLIENT_ID` | Reserved for Gnani accounts that issue a client id. Not read by the current adapter. | empty | no | treat as secret |
| `VIRAASAT_GNANI_BASE_URL` | Gnani API base address. Empty uses the adapter's built-in default. | empty | no | no |
| `VIRAASAT_TESSERACT_CMD` | Tesseract executable for server OCR. | `tesseract` | no | no |
| `VIRAASAT_OCR_SERVER_ENABLED` | Allows server OCR (still needs the person's document-processing consent). | `true` | no | no |
| `VIRAASAT_PROVIDER_TIMEOUT_SECONDS` | Timeout for each provider request. | `20` | no | no |
| `VIRAASAT_PROVIDER_MAX_RETRIES` | Retries after a failed provider request. | `1` | no | no |
| `VIRAASAT_PROVIDER_DAILY_QUOTA_PER_USER` | Provider calls per person per day. | `50` | no | no |
| `VIRAASAT_PROVIDER_DAILY_QUOTA_GLOBAL` | Provider calls per day across everyone. | `2000` | no | no |
| `VIRAASAT_PROVIDER_DAILY_COST_CEILING_PAISE` | Daily spend ceiling across providers, in paise. | `50000` (₹500) | no | no |
| `VIRAASAT_MAX_UPLOAD_BYTES` | Largest accepted upload. | `10485760` (10 MiB) | no | no |
| `VIRAASAT_MAX_PDF_PAGES` | Most PDF pages read during text extraction. | `30` | no | no |
| `VIRAASAT_OCR_TIMEOUT_SECONDS` | Time limit for the isolated PDF and OCR worker. | `30` | no | no |
| `VIRAASAT_SESSION_DAYS` | Signed-in session lifetime. | `14` | no | no |
| `VIRAASAT_INVITE_HOURS` | Invitation lifetime. | `72` | no | no |
| `VIRAASAT_RATE_LIMIT_PER_MINUTE` | Requests per client address per route group per minute (in memory, per process). | `120` | no | no |
| `VIRAASAT_MONITOR_INTERVAL_HOURS` | Sleep between source-monitor runs in the Docker Compose worker loop. The monitor itself runs once per call. | `24` | no | no |
| `VIRAASAT_MONITOR_MAX_BYTES` | Largest download the source monitor accepts. | `15728640` (15 MiB) | no | no |
| `VIRAASAT_MONITOR_MAX_REDIRECTS` | Redirects the monitor follows, each checked against the allowlist. | `3` | no | no |

## Tests and migrations

| Name | Purpose | Default | Required in production | Secret |
|---|---|---|---|---|
| `VIRAASAT_TEST_DATABASE_URL` | Database used by the API tests. The tests drop and recreate every table in it. | `postgresql+psycopg://viraasat:viraasat@localhost:5432/viraasat_test` | never set in production | yes |
| `VIRAASAT_MIGRATION_URL` | When set, Alembic migrates this database instead of `VIRAASAT_DATABASE_URL`. | empty | no | yes |

## Web

| Name | Purpose | Default | Required in production | Secret |
|---|---|---|---|---|
| `VIRAASAT_API_URL` | Where the Next.js server proxies `/v1/*`. Read by `next.config.mjs`; set it for both `next build` and `next start` because rewrites are fixed at build time. | `http://127.0.0.1:8000` | yes, the API's https address | no |
| `NODE_ENV` | Set by Next.js. Development adds `'unsafe-eval'` to the content security policy for hot reload. | set by Next | set by the platform | no |

## Container and script variables

These are read by the scripts and Docker files, not by the application.

| Name | Used by | Purpose | Default |
|---|---|---|---|
| `PORT` | `apps/api/Dockerfile` | Port uvicorn listens on (Render sets it). | `8000` |
| `API_PORT`, `WEB_PORT` | `scripts/dev.sh`, `scripts/dev.ps1` | Ports for the local dev servers. | `8000`, `3000` |
| `POSTGRES_PASSWORD` | `docker-compose.yml` | Password of the local Compose database. | `viraasat` |

## Generating secrets

```sh
python -c "import secrets; print(secrets.token_urlsafe(48))"                                  # VIRAASAT_SECRET_KEY
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"     # VIRAASAT_FILE_ENCRYPTION_KEY
```

Keep secrets in the hosting platform's secret store. Do not put them in `render.yaml`, the repository, a URL or a log. Losing `VIRAASAT_FILE_ENCRYPTION_KEY` makes every shared file unreadable: store it in a second safe place before the first upload.
