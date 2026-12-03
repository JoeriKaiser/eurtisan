.PHONY: help db-migrate-unit up ensure-up down stop logs dev build preview start install lint format format-fix check verify verify-fix bundle-check test test-related test-accessibility e2e e2e-only e2e-install e2e-ui e2e-report playwright-cli email-last email-links meili-status webhook-mollie webhook-sendcloud webhook-brevo sandbox-tunnel shell auth-secret db-generate db-check db-migrate db-migrate-fresh db-push db-seed db-seed-fast db-staging-seed db-studio i18n-compile init meili-setup promtool-check promtool-test pgbackrest-check audit-production production-image-smoke compose-check ci-workflow-check shell-syntax ansible-check ansible-syntax ansible-preflight-staging ansible-preflight-production staging-smoke staging-status staging-evidence-create staging-evidence-validate staging-evidence-final infra-setup-staging infra-setup-production infra-deploy-staging infra-deploy-production infra-init infra-secrets FORCE

# Run `make` or `make help` to list common Docker-first targets.
help:
	@echo "Eurtisan Make targets (Docker-first workflows):"
	@echo ""
	@echo "Lifecycle & setup:"
	@echo "  make init                       First-time build, install, migrate, and fast seed"
	@echo "  make up / down / stop / logs    Manage local Docker Compose stack"
	@echo "  make shell                      Open a shell in the running app container"
	@echo "  make install                    Install dependencies with frozen lockfile"
	@echo "  make i18n-compile               Compile Paraglide locale modules from messages/"
	@echo "  make auth-secret                Generate a Better Auth secret"
	@echo ""
	@echo "Verification & build:"
	@echo "  make verify / verify-fix        Run lint + format (+ format-fix) + tsc in one container"
	@echo "  make lint / format / check      Run Biome lint, Biome format check, or tsc individually"
	@echo "  make build                      Run production build with strict public env checks"
	@echo "  make bundle-check               Assert client bundle size budgets"
	@echo "  make production-image-smoke     Build and smoke-test the production container image"
	@echo "  make audit-production           Check production dependencies for moderate+ advisories"
	@echo ""
	@echo "Testing:"
	@echo "  make test [ARGS='...']          Run Vitest suite (full or targeted paths/flags)"
	@echo "  make test-related <paths>       Run Vitest tests related to changed files"
	@echo "  make test-accessibility         Run focused a11y + contrast/reflow contracts"
	@echo "  make e2e [ARGS='...']           Recreate/seed eurtisan_test and run Playwright E2E"
	@echo "  make e2e-only [ARGS='...']      Run Playwright E2E against already-seeded eurtisan_test"
	@echo "  make e2e-install / e2e-report   Install Chromium in container or serve E2E HTML report"
	@echo ""
	@echo "Database & search:"
	@echo "  make db-generate                Generate a Drizzle migration from schema changes"
	@echo "  make db-check                   Verify Drizzle schema and migration integrity"
	@echo "  make db-migrate                 Apply pending migrations to dev database"
	@echo "  make db-migrate-fresh           Verify migrations apply cleanly from an empty DB"
	@echo "  make db-seed / db-seed-fast     Reset and seed local dev database (destructive)"
	@echo "  make db-staging-seed            Run idempotent, additive curated staging seed"
	@echo "  make db-studio                  Launch Drizzle Studio on port 4983"
	@echo "  make meili-setup / meili-status Configure Meilisearch indexes or inspect index stats"
	@echo ""
	@echo "Dev utilities:"
	@echo "  make email-last / email-links   Inspect last Mailpit email or extract its links"
	@echo "  make webhook-mollie|sendcloud|brevo  Trigger local webhook test payloads"
	@echo "  make playwright-cli CMD='...'   Run playwright-cli inside the app container"
	@echo "  make sandbox-tunnel             Start cloudflared sandbox tunnel profile"
	@echo ""
	@echo "Observability, validation & release:"
	@echo "  make obs-up / obs-down / obs-status  Manage local Grafana/Prometheus/Loki/Tempo stack"
	@echo "  make promtool-check / promtool-test  Lint and test Prometheus alert rules"
	@echo "  make compose-check / ci-workflow-check / shell-syntax / pgbackrest-check"
	@echo "  make ansible-check / ansible-syntax  Validate Ansible playbooks and syntax"
	@echo "  make staging-status / staging-smoke  Inspect or smoke-test staging"
	@echo "  make infra-deploy-staging       Fast signed release rollout to staging"
	@echo "  make infra-deploy-production    Fast signed release rollout to production"

# Run a command inside `app`: reuse the running container if up, otherwise run
# a one-shot container without starting unrelated backing services.
define run_in_app
if [ "$(SKIP_DOCKER_ENSURE_UP)" = "true" ] || [ "$$(docker inspect -f '{{.State.Running}}' eurtisan-app 2>/dev/null || echo false)" = "true" ]; then \
	docker compose exec -T $(1) app $(2); \
else \
	touch .env.garage; \
	docker compose run --rm --no-deps -T $(1) app $(2); \
fi
endef

# Docker Compose lifecycle
up:
	touch .env.garage
	docker compose up -d
	@if [ "$(SKIP_GARAGE_INIT)" != "true" ]; then sh scripts/garage-init.sh; fi

# Start services only if they are not already running. Avoids recreating a container
# that was started with a different compose override (e.g. docker-compose.e2e.yml).
ensure-up:
	@if [ "$(SKIP_DOCKER_ENSURE_UP)" != "true" ]; then \
		touch .env.garage; \
		app_running=$$(docker inspect -f '{{.State.Running}}' eurtisan-app 2>/dev/null || echo false); \
		garage_ready="true"; \
		if [ "$(SKIP_GARAGE_INIT)" != "true" ]; then \
			garage_health=$$(docker inspect -f '{{.State.Health.Status}}' eurtisan-garage 2>/dev/null || echo none); \
			if [ ! -s .env.garage ] || [ "$$garage_health" != "healthy" ]; then \
				garage_ready="false"; \
			fi; \
		fi; \
		if [ "$$app_running" != "true" ] || [ "$$garage_ready" != "true" ]; then \
			docker compose up -d --no-recreate; \
			if [ "$(SKIP_GARAGE_INIT)" != "true" ]; then sh scripts/garage-init.sh; fi; \
		fi; \
	fi

down:
	docker compose down

stop:
	docker compose stop

logs:
	docker compose logs -f

shell:
	docker compose exec app sh

# Dependencies (works even if app isn't running; populates the node_modules volume)
install:
	docker compose run --rm app bun install --frozen-lockfile

# Development server (starts the app container with hot reload)
dev: up

# Build & Production
build: up
	docker compose exec -T \
	  -e EURTISAN_PUBLIC_ENV_ONLY=true \
	  -e VITE_ANALYTICS_CONSENT_REQUIRED=true \
	  -e VITE_APP_ENV=production \
	  -e VITE_APP_VERSION=0000000000000000000000000000000000000000 \
	  -e VITE_FARO_COLLECTOR_URL=/collect \
	  -e VITE_FARO_ENABLED=true \
	  -e VITE_FARO_APP_NAME=eurtisan \
	  -e VITE_FARO_SAMPLE_RATE=0.1 \
	  -e VITE_IMGPROXY_BASE_URL=https://build-smoke.eurtisan.test/uploads \
	  -e VITE_PUBLIC_URL=https://build-smoke.eurtisan.test \
	  -e VITE_S3_BUCKET=eurtisan-build-smoke \
	  -e VITE_UMAMI_ENABLED=false \
	  -e VITE_UMAMI_HOST_URL= \
	  -e VITE_UMAMI_SCRIPT_INTEGRITY= \
	  -e VITE_UMAMI_SCRIPT_URL= \
	  -e VITE_UMAMI_WEBSITE_ID= \
	  app bun run build

bundle-check:
	@$(call run_in_app,,bun run bundle:check)

preview: up
	docker compose exec app bun run preview

start: up
	docker compose exec app bun run start

production-image-smoke:
	sh scripts/smoke-production-image.sh

# Tooling
lint:
	@$(call run_in_app,,bun run lint)

format:
	@$(call run_in_app,,bun run format)

format-fix:
	@$(call run_in_app,,bun run format:fix)

check:
	@$(call run_in_app,,bun run check)

# Combined static verification gate (lint + format + typecheck in a single container invocation)
verify:
	@$(call run_in_app,,sh -c "bun run lint && bun run format && bun run check")

# Format then run the full static verification gate in one container invocation
verify-fix:
	@$(call run_in_app,,sh -c "bun run format:fix && bun run lint && bun run format && bun run check")

# Fail on production dependency advisories of moderate severity or higher.
# - GHSA-vfj7-8cjw-p6xm: transitive braces dependency inside @tanstack/start-plugin-core.
# - GHSA-p6vx-979v-rg4c, GHSA-jp82-f5mq-hwhp: seroval vulnerabilities in @tanstack/react-start.
#   Seroval >= 1.6 breaks TanStack Start SSR query streaming at runtime; await upstream patch.
audit-production:
	@$(call run_in_app,,bun audit --production --audit-level=moderate --ignore=GHSA-vfj7-8cjw-p6xm --ignore=GHSA-p6vx-979v-rg4c --ignore=GHSA-jp82-f5mq-hwhp)

i18n-compile:
	@$(call run_in_app,,bun run i18n:compile)

# Observability & alerting validation
PROMETHEUS_IMAGE ?= prom/prometheus:v3.15.0@sha256:efd719c99d83b060d9daefdcf00360461adf279f45ef5391f8d111892118753e

promtool-check:
	docker run --rm -v "$(PWD)/infrastructure/observability/prometheus/rules:/rules:ro" \
	  --entrypoint promtool \
	  $(PROMETHEUS_IMAGE) \
	  check rules \
	  /rules/app-health.yml \
	  /rules/backup-failure.yml \
	  /rules/checkout-failures.yml \
	  /rules/database-connectivity.yml \
	  /rules/dependency-health.yml \
	  /rules/disk-space.yml \
	  /rules/email-alerts.yml \
	  /rules/financial-reconciliation.yml \
	  /rules/job-errors.yml \
	  /rules/meilisearch-health.yml \
	  /rules/payment-webhook-errors.yml \
	  /rules/payout-stale-pending.yml

# Behavioural tests for alert rules. `promtool-check` only proves the PromQL
# parses; these prove it selects the series and fires when it should. The
# background-job rules had a parsing-clean expression that silently matched the
# wrong label for a long time, which is what these guard against.
promtool-test:
	docker run --rm -v "$(PWD)/infrastructure/observability/prometheus:/p:ro" \
	  --entrypoint promtool \
	  $(PROMETHEUS_IMAGE) \
	  test rules \
	  /p/tests/job-errors.test.yml \
	  /p/tests/backup-failure.test.yml

# Backup validation
backup-dry-run:
	@echo "backup-dry-run does not talk to PostgreSQL. Run make ansible-check and make pgbackrest-check."
	@exit 1

pgbackrest-check:
	bash scripts/validate-pgbackrest.sh

SMOKE_TEST_BASE ?= http://localhost:3000
SMOKE_TEST_TIMEOUT_SECONDS ?= 120

deploy-smoke-test: up
	@echo "Running deploy-style smoke tests against $(SMOKE_TEST_BASE)..."
	@i=0; \
	while [ $$i -lt $(SMOKE_TEST_TIMEOUT_SECONDS) ]; do \
	  if curl -fsS "$(SMOKE_TEST_BASE)/api/health/ready" >/dev/null 2>&1; then \
	    echo "ready OK"; break; \
	  fi; \
	  i=$$((i + 1)); sleep 1; \
	done; \
	if [ $$i -eq $(SMOKE_TEST_TIMEOUT_SECONDS) ]; then echo "ready FAILED"; exit 1; fi
	curl -fsS "$(SMOKE_TEST_BASE)/api/health/live" >/dev/null && echo "live OK" || (echo "live FAILED"; exit 1)
	curl -fsS "$(SMOKE_TEST_BASE)/api/health" >/dev/null && echo "health OK" || (echo "health FAILED"; exit 1)
	curl -fsS "$(SMOKE_TEST_BASE)/api/health/deps" >/dev/null && echo "deps OK" || (echo "deps FAILED"; exit 1)

# Local observability stack
obs-up:
	docker compose -f infrastructure/observability/docker-compose.observability.yml --profile full-obs --env-file .env.local up -d

obs-down:
	docker compose -f infrastructure/observability/docker-compose.observability.yml --profile full-obs --env-file .env.local down

obs-logs:
	docker compose -f infrastructure/observability/docker-compose.observability.yml --env-file .env.local logs -f

obs-status:
	@echo "Grafana:      http://127.0.0.1:3001"
	@echo "Prometheus:   http://127.0.0.1:9090"
	@echo "Alertmanager: http://127.0.0.1:9093"
	@echo "Loki:         http://127.0.0.1:3100"
	@echo "Tempo:        http://127.0.0.1:3200"

# Testing

E2E_DATABASE_URL ?= postgresql://eurtisan:eurtisan@db-test:5432/eurtisan_test

# Vitest's own database, separate from both seeded ones. DB-backed unit tests
# truncate tables, so they must not share with development or E2E. Lives on the
# db-test container because it is already throwaway.
UNIT_DATABASE_URL ?= postgresql://eurtisan:eurtisan@db-test:5432/eurtisan_unit

db-migrate-unit:
	@if [ "$(SKIP_DOCKER_ENSURE_UP)" != "true" ] && [ "$$(docker inspect -f '{{.State.Health.Status}}' eurtisan-postgres-test 2>/dev/null)" != "healthy" ]; then \
		docker compose up -d --wait db-test; \
	fi
	@expected=$$(awk -F'[:, ]+' '$$2 == "\"when\"" { c++; if ($$3 > m) m = $$3 } END { print c "|" (m + 0) }' drizzle/meta/_journal.json); \
	actual=$$(docker compose exec -T db-test psql -U eurtisan -d eurtisan_unit -tAc "SELECT count(*) || '|' || coalesce(max(created_at), 0) FROM public.__drizzle_migrations" 2>/dev/null || echo "0|0"); \
	if [ "$$expected" != "$$actual" ]; then \
		docker compose exec -T db-test psql -U eurtisan -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'eurtisan_unit'" | grep -q 1 || docker compose exec -T db-test createdb -U eurtisan eurtisan_unit; \
		if [ "$(SKIP_DOCKER_ENSURE_UP)" = "true" ] || [ "$$(docker inspect -f '{{.State.Running}}' eurtisan-app 2>/dev/null || echo false)" = "true" ]; then \
			docker compose exec -T -e DATABASE_URL=$(UNIT_DATABASE_URL) app bun run db:migrate; \
		else \
			touch .env.garage; \
			docker compose run --rm --no-deps -T -e DATABASE_URL=$(UNIT_DATABASE_URL) app bun run db:migrate; \
		fi; \
	fi

# Ensure the isolated E2E database is up before migrating/seeding.
# Using the e2e compose overlay for these commands guarantees the correct
# DATABASE_URL, E2E_TEST flag, and other e2e-only env vars are in scope.
# The E2E database is disposable (seed data only, never shared), so it is
# recreated on every run: migrations must always apply to a pristine schema.
# In-place migration deadlocks when a fail-closed data migration collides with
# stale seed data (e.g. 0081_remove_food_categories against pre-removal
# seeded products), because seeding -- which would clear that data -- only
# runs after migration succeeds.
db-migrate-e2e: up
	docker compose -f docker-compose.yml -f docker-compose.e2e.yml up -d db-test
	docker compose -f docker-compose.yml -f docker-compose.e2e.yml exec -T db-test psql -U eurtisan -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS eurtisan_test WITH (FORCE)" -c "CREATE DATABASE eurtisan_test"
	docker compose -f docker-compose.yml -f docker-compose.e2e.yml run --rm app bun run db:migrate

E2E_SEED ?= 42

db-seed-e2e: db-migrate-e2e
	docker compose -f docker-compose.yml -f docker-compose.e2e.yml run --rm app bun run db:seed -- --clear --force --seed $(E2E_SEED)
	docker compose run --rm app bun run scripts/setup-garage-cors.ts
	@rm -f e2e/.auth/*.json

# Bun/JSC heap cap for the test runner. The full browser project needs a large
# heap because Vitest keeps Vite transforms in memory across ~40 test files.
BUN_JSC_FORCE_RAM_SIZE ?= 30000000000
TEST_ENV_FLAGS = -e BUN_JSC_forceRAMSize=$(BUN_JSC_FORCE_RAM_SIZE) $(if $(VITEST_PARALLEL_WORKERS),-e VITEST_PARALLEL_WORKERS=$(VITEST_PARALLEL_WORKERS))
TEST_TARGET_ARGS = $(if $(ARGS),$(ARGS),$(filter-out test,$(MAKECMDGOALS)))

test:
	@set -e; \
	needs_db="true"; \
	if [ -n "$(strip $(TEST_TARGET_ARGS))" ]; then \
		if [ "$(SKIP_DOCKER_ENSURE_UP)" = "true" ] || [ "$$(docker inspect -f '{{.State.Running}}' eurtisan-app 2>/dev/null || echo false)" = "true" ]; then \
			needs_db=$$(docker compose exec -T app bun run scripts/run-vitest-suite.ts --needs-db $(TEST_TARGET_ARGS)); \
		else \
			touch .env.garage; \
			needs_db=$$(docker compose run --rm --no-deps -T app bun run scripts/run-vitest-suite.ts --needs-db $(TEST_TARGET_ARGS)); \
		fi; \
	fi; \
	if [ "$$needs_db" = "true" ]; then \
		$(MAKE) db-migrate-unit; \
	fi; \
	if [ "$(SKIP_DOCKER_ENSURE_UP)" = "true" ] || [ "$$(docker inspect -f '{{.State.Running}}' eurtisan-app 2>/dev/null || echo false)" = "true" ]; then \
		docker compose exec -T $(TEST_ENV_FLAGS) app bun run scripts/run-checked-command.ts test -- bun run scripts/run-vitest-suite.ts $(TEST_TARGET_ARGS); \
	else \
		touch .env.garage; \
		docker compose run --rm --no-deps -T $(TEST_ENV_FLAGS) app bun run scripts/run-checked-command.ts test -- bun run scripts/run-vitest-suite.ts $(TEST_TARGET_ARGS); \
	fi

test-related: db-migrate-unit
	@$(call run_in_app,,bunx vitest related $(if $(ARGS),$(ARGS),$(filter-out test-related,$(MAKECMDGOALS))) --run)

# Focused rendered accessibility scans and static theme/reflow contracts (browser-only, DB-free).
test-accessibility:
	@$(call run_in_app,$(TEST_ENV_FLAGS),bun run scripts/run-checked-command.ts test -- bun run scripts/run-vitest-suite.ts \
	  src/lib/accessibility/contrast.test.ts \
	  src/components/ui/accessibility.test.tsx \
	  src/components/ui/primitives/accessibility.test.tsx \
	  src/components/admin/DataTable.test.tsx \
	  src/components/admin/DataTablePagination.test.tsx \
	  src/route-components/signin.test.tsx \
	  src/components/ProductDetail.test.tsx \
	  src/components/CartPage.test.tsx \
	  src/components/CheckoutPage.test.tsx \
	  src/components/DisputeThreadPage.test.tsx \
	  src/route-components/shops/ShopStorefront.test.tsx \
	  'src/route-components/category/$$slug.test.tsx')

e2e-install: ensure-up
	docker compose exec -T app bunx playwright install --with-deps chromium

E2E_READY_TIMEOUT_SECONDS ?= 120

define run_e2e_specs
	@docker compose -f docker-compose.yml -f docker-compose.e2e.yml up -d app --force-recreate
	@echo "Waiting for app to be ready (max $(E2E_READY_TIMEOUT_SECONDS)s)..."
	@i=0; \
	while [ $$i -lt $(E2E_READY_TIMEOUT_SECONDS) ]; do \
		if docker compose -f docker-compose.yml -f docker-compose.e2e.yml exec -T app bun -e "fetch('http://127.0.0.1:3000/api/health/ready').then(r => { if (!r.ok) process.exit(1); process.exit(0); }).catch(() => process.exit(1))" >/dev/null 2>&1; then \
			echo "App is ready"; \
			docker compose -f docker-compose.yml -f docker-compose.e2e.yml exec -T app bun -e "await fetch('http://127.0.0.1:3000/').then(r => r.text()).catch(() => {})" >/dev/null 2>&1; \
			break; \
		fi; \
		i=$$((i + 1)); \
		sleep 1; \
	done; \
	if [ $$i -eq $(E2E_READY_TIMEOUT_SECONDS) ]; then \
		echo "App did not become ready within $(E2E_READY_TIMEOUT_SECONDS)s"; \
		docker compose up -d app --force-recreate; \
		exit 1; \
	fi
	docker compose -f docker-compose.yml -f docker-compose.e2e.yml exec -T -e E2E_DATABASE_URL=$(E2E_DATABASE_URL) app bunx playwright test $(1); \
		e2e_exit=$$?; \
		docker compose up -d app --force-recreate; \
		exit $$e2e_exit
endef

e2e: up db-seed-e2e
	$(call run_e2e_specs,$(if $(ARGS),$(ARGS),$(filter-out e2e,$(MAKECMDGOALS))))

# Fast single-spec iteration against an already-seeded eurtisan_test database (skips drop/migrate/re-seed).
e2e-only: up
	docker compose -f docker-compose.yml -f docker-compose.e2e.yml up -d db-test
	$(call run_e2e_specs,$(if $(ARGS),$(ARGS),$(filter-out e2e-only,$(MAKECMDGOALS))))

e2e-ui:
	@echo "Playwright UI mode requires a display server (X11/Wayland) and cannot run inside a headless Docker container."
	@echo ""
	@echo "Run it on your host machine after installing dependencies:"
	@echo "  npx playwright install"
	@echo "  npx playwright test --ui"
	@echo ""
	@echo "Alternatively, run the tests headless in Docker and view the report:"
	@echo "  make e2e"
	@echo "  make e2e-report"

e2e-report: up
	@if [ ! -f e2e/report/index.html ]; then echo "No report found. Run 'make e2e' first."; exit 1; fi
	docker compose run --rm -p 9323:9323 app bun run e2e/serve-report.ts

# Playwright Agent CLI (for browser automation by AI coding agents)
playwright-cli: ensure-up
	docker compose exec -T app bunx playwright-cli $(if $(CMD),$(CMD),$(if $(ARGS),$(ARGS),$(filter-out playwright-cli,$(MAKECMDGOALS))))

# Retrieve the last sent email from Mailpit as JSON
email-last: ensure-up
	docker compose exec -T app bun run scripts/mailpit-helper.ts last

# Retrieve extracted links from the last sent email
email-links: ensure-up
	docker compose exec -T app bun run scripts/mailpit-helper.ts links

# Check local Meilisearch indexing stats
meili-status: ensure-up
	docker compose exec -T app bun -e "fetch('http://meilisearch:7700/stats', { headers: { Authorization: 'Bearer meilisearch-api-key' } }).then(r => r.json()).then(console.log)"

# Webhook triggers for local development and testing
webhook-mollie: ensure-up
	docker compose exec -T app bun run scripts/trigger-webhook.ts mollie $(if $(ARGS),$(ARGS),$(filter-out webhook-mollie,$(MAKECMDGOALS)))

webhook-sendcloud: ensure-up
	docker compose exec -T app bun run scripts/trigger-webhook.ts sendcloud $(if $(ARGS),$(ARGS),$(filter-out webhook-sendcloud,$(MAKECMDGOALS)))

webhook-brevo: ensure-up
	docker compose exec -T app bun run scripts/trigger-webhook.ts brevo $(if $(ARGS),$(ARGS),$(filter-out webhook-brevo,$(MAKECMDGOALS)))

sandbox-tunnel: ensure-up
	docker compose --profile sandbox up cloudflared


# Auth
auth-secret: ensure-up
	docker compose exec -T app bunx @better-auth/cli secret

# Init
init:
	docker compose build app
	docker compose run --rm --no-deps -T app bun install --frozen-lockfile
	$(MAKE) up
	docker compose exec -T app bun run i18n:compile
	docker compose exec -T app bun run db:migrate
	docker compose exec -T app bun run db:seed -- --clear --force --fast

# Database
db-generate: up
	docker compose exec -T -u $$(id -u):$$(id -g) app bun run db:generate

db-check:
	@$(call run_in_app,,bun run db:check)

db-migrate: up
	docker compose exec -T app bun run db:migrate

db-migrate-fresh: ensure-up
	sh scripts/validate-fresh-migrations.sh

db-push: up
	docker compose exec -T app bun run db:push

db-seed: up
	docker compose exec -T app bun run src/db/seed.ts --clear --force

db-seed-fast: up
	docker compose exec -T app bun run src/db/seed.ts --clear --force --fast

# Staging / Production seed: idempotent, additive only. Safe to re-run.
db-staging-seed: up
	docker compose exec -T app bun run src/db/seed-staging.ts

db-studio:
	docker compose run --rm -p 4983:4983 app bun run db:studio

# Meilisearch
meili-setup: up
	docker compose exec -T app bun run src/lib/meili-setup.ts

# ── Release and infrastructure validation ───────────────────────────────
ACTIONLINT_IMAGE ?= rhysd/actionlint:1.7.12@sha256:b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667

compose-check:
	sh scripts/validate-compose-config.sh

ci-workflow-check:
	docker run --rm -v "$(PWD):/repo:ro" -w /repo $(ACTIONLINT_IMAGE)

shell-syntax:
	bash scripts/validate-shell-syntax.sh

ansible-check:
	bash scripts/validate-ansible.sh

# ── Authorized staging qualification ─────────────────────────────────────
staging-smoke: ensure-up
	@test -n "$(STAGING_BASE_URL)" || (echo "STAGING_BASE_URL is required"; exit 1)
	@test -n "$(EXPECTED_RELEASE)" || (echo "EXPECTED_RELEASE is required"; exit 1)
	@docker compose exec -T app bun --silent run staging:qualification smoke --base-url "$(STAGING_BASE_URL)" --expected-release "$(EXPECTED_RELEASE)"

staging-status:
	ansible eurtisan-staging -i infrastructure/ansible/inventory/staging.yml -b -m script -a "scripts/staging-status-remote.sh"

staging-evidence-create: ensure-up
	@test -n "$(QUALIFICATION_EVIDENCE)" || (echo "QUALIFICATION_EVIDENCE is required"; exit 1)
	@mkdir -p "$$(dirname "$(QUALIFICATION_EVIDENCE)")"
	docker compose exec -T -u $$(id -u):$$(id -g) app bun --silent run staging:qualification create --output "$(QUALIFICATION_EVIDENCE)" --qualification-id "$(QUALIFICATION_ID)" --eu-region "$(QUALIFICATION_REGION)" --git-sha "$(QUALIFICATION_GIT_SHA)" --image-repository "$(QUALIFICATION_IMAGE_REPOSITORY)" --image-digest "$(QUALIFICATION_IMAGE_DIGEST)" --public-config-digest "$(QUALIFICATION_PUBLIC_CONFIG_DIGEST)"

staging-evidence-validate: ensure-up
	@test -n "$(QUALIFICATION_EVIDENCE)" || (echo "QUALIFICATION_EVIDENCE is required"; exit 1)
	docker compose exec -T app bun --silent run staging:qualification validate --evidence "$(QUALIFICATION_EVIDENCE)" --final false

staging-evidence-final: ensure-up
	@test -n "$(QUALIFICATION_EVIDENCE)" || (echo "QUALIFICATION_EVIDENCE is required"; exit 1)
	docker compose exec -T app bun --silent run staging:qualification validate --evidence "$(QUALIFICATION_EVIDENCE)" --final true

# ── Owner-supplied Ansible validation/deployment ─────────────────────────
ANSIBLE_PREFLIGHT_VARS ?=
ANSIBLE_VALIDATION_IMAGE ?= python:3.13-slim@sha256:70729b46c69b4f1e97c4822c1af3df53a1476cf5ddc6c087c0c10bc3a5678c2f
ANSIBLE_VALIDATION_SETUP = PIP_ROOT_USER_ACTION=ignore pip install --disable-pip-version-check --quiet ansible==14.5.0

ansible-syntax:
	docker run --rm -v "$(PWD):/workspace:ro" -w /workspace $(ANSIBLE_VALIDATION_IMAGE) sh -c "$(ANSIBLE_VALIDATION_SETUP) && ansible-playbook -i infrastructure/ansible/inventory/staging.example.yml infrastructure/ansible/playbook.yml --syntax-check && ansible-playbook -i infrastructure/ansible/inventory/production.example.yml infrastructure/ansible/playbook.yml --syntax-check"

ansible-preflight-staging:
	@test -n "$(ANSIBLE_PREFLIGHT_VARS)" || (echo "ANSIBLE_PREFLIGHT_VARS is required"; exit 1)
	docker run --rm -v "$(PWD):/workspace:ro" -v "$(ANSIBLE_PREFLIGHT_VARS):/tmp/preflight-vars.yml:ro" -w /workspace $(ANSIBLE_VALIDATION_IMAGE) sh -c "$(ANSIBLE_VALIDATION_SETUP) && ansible-playbook -i infrastructure/ansible/inventory/staging.example.yml infrastructure/ansible/preflight.yml -e @/tmp/preflight-vars.yml"

ansible-preflight-production:
	@test -n "$(ANSIBLE_PREFLIGHT_VARS)" || (echo "ANSIBLE_PREFLIGHT_VARS is required"; exit 1)
	docker run --rm -v "$(PWD):/workspace:ro" -v "$(ANSIBLE_PREFLIGHT_VARS):/tmp/preflight-vars.yml:ro" -w /workspace $(ANSIBLE_VALIDATION_IMAGE) sh -c "$(ANSIBLE_VALIDATION_SETUP) && ansible-playbook -i infrastructure/ansible/inventory/production.example.yml infrastructure/ansible/preflight.yml -e @/tmp/preflight-vars.yml"

infra-setup-staging:
	ansible-playbook -i infrastructure/ansible/inventory/staging.yml infrastructure/ansible/playbook.yml -e @infrastructure/ansible/secrets.yml --vault-password-file infrastructure/ansible/.vault_pass

infra-setup-production:
	ansible-playbook -i infrastructure/ansible/inventory/production.yml infrastructure/ansible/playbook.yml -e @infrastructure/ansible/secrets.yml --vault-password-file infrastructure/ansible/.vault_pass

# Fast release rollout (preflight + signed build/sign/push/pull + migrations + rollout, skipping host bootstrap/backups/Garage)
infra-deploy-staging:
	ansible-playbook -i infrastructure/ansible/inventory/staging.yml infrastructure/ansible/playbook.yml -e @infrastructure/ansible/secrets.yml --vault-password-file infrastructure/ansible/.vault_pass --tags preflight,release

infra-deploy-production:
	ansible-playbook -i infrastructure/ansible/inventory/production.yml infrastructure/ansible/playbook.yml -e @infrastructure/ansible/secrets.yml --vault-password-file infrastructure/ansible/.vault_pass --tags preflight,release

# Copy example inventory files before first use
infra-init:
	cp infrastructure/ansible/inventory/staging.example.yml infrastructure/ansible/inventory/staging.yml
	cp infrastructure/ansible/inventory/production.example.yml infrastructure/ansible/inventory/production.yml

# Generate production secrets (run locally, copy output to secrets.yml)
infra-secrets:
	@echo "postgres_password: $$(openssl rand -base64 32 | tr '+/' '-_')"
	@echo "better_auth_secret: $$(openssl rand -base64 32)"
	@echo "database_encryption_key: $$(openssl rand -base64 32)"
	@echo "meilisearch_api_key: $$(openssl rand -base64 32 | tr '+/' '-_')"
	@echo "imgproxy_key: $$(openssl rand -hex 32)"
	@echo "imgproxy_salt: $$(openssl rand -hex 32)"
	@echo "metrics_token: $$(openssl rand -base64 32 | tr '+/' '-_')"
	@echo "pgbackrest_repo_cipher_pass: $$(openssl rand -base64 48)"
	@echo "backup_logical_cipher_pass: $$(openssl rand -base64 48)"

# Catch-all rule to allow passing arbitrary arguments (like file paths) to test/other commands without Make complaining
%: FORCE
	@:

FORCE:
