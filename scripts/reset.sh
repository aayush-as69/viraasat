#!/usr/bin/env bash
# Delete and recreate the local database schema (alembic downgrade base, upgrade head),
# clear the API storage directory, then load the source registry again.
# Asks you to type "reset" first. `scripts/reset.sh --yes` skips the prompt.
# Refuses when VIRAASAT_ENV=production. Data kept only in a browser is not affected.
set -euo pipefail
# shellcheck source=scripts/lib.sh
. "$(cd "$(dirname "$0")" && pwd)/lib.sh"
load_env
require_setup
if [ "${VIRAASAT_ENV:-development}" = "production" ]; then
  echo "Refusing to reset: VIRAASAT_ENV is production." >&2
  exit 2
fi
cd "$ROOT/apps/api"
PY="$(api_python)"
"$PY" -m viraasat.cli reset "$@"
"$PY" -m viraasat.cli seed
