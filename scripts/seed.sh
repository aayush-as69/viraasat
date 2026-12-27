#!/usr/bin/env bash
# Load the public source registry and, when VIRAASAT_DEMO_USERS_ENABLED=true outside production,
# demo accounts with a fictional sample case. Extra arguments go to `python -m viraasat.cli seed`,
# for example: scripts/seed.sh --demo-password 'choose-a-demo-password'
set -euo pipefail
# shellcheck source=scripts/lib.sh
. "$(cd "$(dirname "$0")" && pwd)/lib.sh"
load_env
require_setup
cd "$ROOT/apps/api"
exec "$(api_python)" -m viraasat.cli seed "$@"
