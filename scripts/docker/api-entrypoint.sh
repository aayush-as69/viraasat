#!/bin/sh
# Entry point for the API image. Normalises the database URL, then runs the given command.
# Hosting platforms often hand out postgres:// or postgresql:// URLs; SQLAlchemy needs the psycopg driver named.
set -eu

case "${VIRAASAT_DATABASE_URL:-}" in
  postgres://*) export VIRAASAT_DATABASE_URL="postgresql+psycopg://${VIRAASAT_DATABASE_URL#postgres://}" ;;
  postgresql://*) export VIRAASAT_DATABASE_URL="postgresql+psycopg://${VIRAASAT_DATABASE_URL#postgresql://}" ;;
esac

exec "$@"
