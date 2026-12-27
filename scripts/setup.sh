#!/usr/bin/env bash
# One-time local setup: Python virtual environment for the API and npm packages for the web app.
# Installs only the pinned packages from apps/api/requirements.lock and apps/web/package-lock.json.
set -euo pipefail
# shellcheck source=scripts/lib.sh
. "$(cd "$(dirname "$0")" && pwd)/lib.sh"

PY="${PYTHON:-python3}"
"$PY" -c 'import sys; assert sys.version_info >= (3, 11), "Python 3.11 or newer is needed"'

cd "$ROOT/apps/api"
[ -d .venv ] || "$PY" -m venv .venv
.venv/bin/python -m pip install --upgrade pip >/dev/null
.venv/bin/python -m pip install -r requirements.lock

cd "$ROOT/apps/web"
npm ci

[ -f "$ROOT/.env" ] || { cp "$ROOT/.env.example" "$ROOT/.env"; echo "Created .env from .env.example."; }
echo "Setup done. Next: create the database (see README), then scripts/dev.sh"
