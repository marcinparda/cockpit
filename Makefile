API_DIR = cockpit-api
APP_DIR = cockpit-app

# ── Root: run everything ──────────────────────────────────────────────────────
run:
	$(MAKE) api-up-d
	cd $(APP_DIR) && npm run start:all

# ── API (cockpit-api) ─────────────────────────────────────────────────────────
api-up:
	$(MAKE) -C $(API_DIR) up

api-up-d:
	$(MAKE) -C $(API_DIR) up-d

api-down:
	$(MAKE) -C $(API_DIR) down

api-restart:
	$(MAKE) -C $(API_DIR) restart

api-logs:
	$(MAKE) -C $(API_DIR) logs

api-install:
	$(MAKE) -C $(API_DIR) install

api-migrate:
	$(MAKE) -C $(API_DIR) migrate

api-downgrade:
	$(MAKE) -C $(API_DIR) downgrade

# Usage: make api-migration m="add_users_table"
api-migration:
	$(MAKE) -C $(API_DIR) migration m="$(m)"

api-test:
	$(MAKE) -C $(API_DIR) test

api-test-cov:
	$(MAKE) -C $(API_DIR) test-cov

api-typecheck:
	$(MAKE) -C $(API_DIR) typecheck

api-shell:
	$(MAKE) -C $(API_DIR) shell

# ── App (cockpit-app) ─────────────────────────────────────────────────────────
app-install:
	cd $(APP_DIR) && npm install

app-run:
	cd $(APP_DIR) && npm run start:all

app-lint:
	cd $(APP_DIR) && npm run build:all

app-test:
	cd $(APP_DIR) && npm run test:all

app-update-types:
	cd $(APP_DIR) && npm run update:types

app-validate-types:
	cd $(APP_DIR) && npm run validate:types

app-coverage-ui:
	cd $(APP_DIR) && npm run test:coverage-ui

# ── Deployment scripts ────────────────────────────────────────────────────────
# Needs Docker; refuses to run where a cockpit_redis_prod container exists.
scripts-test:
	deployment-scripts/tests/redis-backup-restore.sh

# ── Combined ──────────────────────────────────────────────────────────────────
install:
	$(MAKE) api-install
	$(MAKE) app-install

test:
	$(MAKE) api-test
	$(MAKE) app-test

.PHONY: run \
	api-up api-up-d api-down api-restart api-logs \
	api-install api-migrate api-downgrade api-migration \
	api-test api-test-cov api-typecheck api-shell \
	app-install app-run \
	app-run-cockpit app-run-login app-run-cv app-run-store \
	app-build app-test app-update-types app-validate-types app-coverage-ui \
	scripts-test install test
