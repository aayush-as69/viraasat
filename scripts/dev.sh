#!/usr/bin/env bash
# Start the API (with auto-reload) and the Next.js dev server. Ctrl+C stops both.
#   scripts/dev.sh               migrate, then start both
#   scripts/dev.sh --no-migrate  skip `alembic upgrade head`
set -euo pipefail
# shellcheck source=scripts/lib.sh
. "$(cd "$(dirname "$0")" && pwd)/lib.sh"
load_env
require_setup

API_PORT="${API_PORT:-8000}"
WEB_PORT="${WEB_PORT:-3000}"
export VIRAASAT_API_URL="${VIRAASAT_API_URL:-http://127.0.0.1:$API_PORT}"
PY="$(api_python)"

if [ "${1:-}" != "--no-migrate" ]; then
  (cd "$ROOT/apps/api" && "$PY" -m alembic upgrade head)
fi

pids=()
cleanup() {
  trap - INT TERM EXIT
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
  wait 2>/dev/null || true
}
trap cleanup INT TERM EXIT

(cd "$ROOT/apps/api" && exec "$PY" -m uvicorn viraasat.main:app --reload --host 127.0.0.1 --port "$API_PORT") &
pids+=($!)
(cd "$ROOT/apps/web" && exec npx next dev -p "$WEB_PORT") &
pids+=($!)

echo "API: http://127.0.0.1:$API_PORT/v1/docs   Web: http://localhost:$WEB_PORT"
wait -n
