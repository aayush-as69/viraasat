# Common tasks. Run `make help` for the list. Windows users: see README for the PowerShell scripts.

SHELL := /bin/bash
API := apps/api
WEB := apps/web
PY := $(if $(wildcard $(API)/.venv/bin/python),$(CURDIR)/$(API)/.venv/bin/python,python3)
TEST_DB ?= postgresql+psycopg://viraasat:viraasat@localhost:5432/viraasat_test

.DEFAULT_GOAL := help
.PHONY: help setup dev api web migrate downgrade seed reset check-config check-policies load-sources \
        test test-api test-web lint lint-api lint-web format build e2e ci compose-config compose-up compose-down

help: ## List the targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-16s %s\n", $$1, $$2}'

setup: ## Create the API virtualenv, install pinned packages, npm ci
	scripts/setup.sh

dev: ## Start API and web dev servers (migrates first)
	scripts/dev.sh

api: ## Start only the API with auto-reload
	cd $(API) && $(PY) -m uvicorn viraasat.main:app --reload --port 8000

web: ## Start only the web dev server
	cd $(WEB) && npx next dev -p 3000

migrate: ## alembic upgrade head
	cd $(API) && $(PY) -m alembic upgrade head

downgrade: ## alembic downgrade -1
	cd $(API) && $(PY) -m alembic downgrade -1

seed: ## Load the source registry (and demo accounts when enabled)
	scripts/seed.sh

reset: ## Confirmed reset of the local database and storage, then seed
	scripts/reset.sh

check-config: ## Show settings and run the production safety check
	cd $(API) && $(PY) -m viraasat.cli check-config

check-policies: ## Validate every policy release file
	cd $(API) && $(PY) -m viraasat.cli check-policies

load-sources: ## Load the source registry without fetching anything
	cd $(API) && $(PY) -m viraasat.cli load-sources

test: test-api test-web ## API and web unit tests

test-api: ## pytest against TEST_DB (tables are dropped and recreated there)
	cd $(API) && VIRAASAT_TEST_DATABASE_URL=$(TEST_DB) $(PY) -m pytest -q

test-web: ## JavaScript unit tests
	cd $(WEB) && npm test

lint: lint-api lint-web ## All linters and format checks

lint-api: ## ruff check and ruff format --check
	cd $(API) && $(PY) -m ruff check . && $(PY) -m ruff format --check .

lint-web: ## eslint
	cd $(WEB) && npm run lint

format: ## Apply ruff format to the API
	cd $(API) && $(PY) -m ruff format .

build: ## Production build of the web app
	cd $(WEB) && npx next build

e2e: ## Playwright smoke tests (API and web must be running)
	cd $(WEB) && npx playwright test --project=smoke

ci: lint check-policies test build ## Roughly what CI runs, minus the browser job

compose-config: ## Validate docker-compose.yml
	docker compose config -q && echo "docker-compose.yml is valid"

compose-up: ## Build and start db, api and web with Docker Compose
	docker compose up --build

compose-down: ## Stop the Compose stack (data volumes are kept)
	docker compose down
