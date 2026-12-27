# Shared helpers for the Viraasat shell scripts. Source it; do not run it.
# shellcheck shell=bash

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export ROOT

# Load KEY=VALUE lines from the repository's .env without overriding variables already set.
# Empty values are skipped so the application default applies.
load_env() {
  local file="$ROOT/.env" line key val
  [ -f "$file" ] || return 0
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%$'\r'}"
    case "$line" in '' | '#'*) continue ;; esac
    key="${line%%=*}"
    val="${line#*=}"
    [[ "$key" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || continue
    val="${val%\"}"; val="${val#\"}"; val="${val%\'}"; val="${val#\'}"
    [ -n "$val" ] || continue
    if [ -z "${!key+x}" ]; then export "$key=$val"; fi
  done <"$file"
}

# The API's Python: the project virtual environment when present.
api_python() {
  if [ -x "$ROOT/apps/api/.venv/bin/python" ]; then
    echo "$ROOT/apps/api/.venv/bin/python"
  elif command -v python3 >/dev/null 2>&1; then
    echo python3
  else
    echo python
  fi
}

require_setup() {
  if [ ! -x "$ROOT/apps/api/.venv/bin/python" ]; then
    echo "No Python environment at apps/api/.venv. Run scripts/setup.sh first." >&2
    exit 1
  fi
}
