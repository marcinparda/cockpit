# GitHub Secrets (required on MarcinParda/cockpit)

SSH: `RASPBERRY_PI_SSH_KEY`, `RASPBERRY_PI_USERNAME`, `CLOUDFLARE_TUNNEL_DOMAIN`. The Pi's SSH host key is not a secret: it is pinned in the committed [`.github/actions/setup-pi-ssh/known_hosts`](../../.github/actions/setup-pi-ssh/known_hosts) ([how to rotate it](OVERVIEW.md#1-ssh-via-cloudflare-tunnel)). The old `SSH_KNOWN_HOSTS` secret is obsolete and can be deleted.

API: `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_NAME`, `DB_PORT`, `CORS_ORIGINS`, `JWT_SECRET_KEY`, `JWT_ALGORITHM`, `JWT_EXPIRE_HOURS`, `BCRYPT_ROUNDS`, `COOKIE_DOMAIN`, `REDIS_PASSWORD`, `VIKUNJA_USERNAME`, `VIKUNJA_PASSWORD`, `ACTUAL_HTTP_API_KEY`, `ACTUAL_BUDGET_SYNC_ID`, `OPEN_ROUTER_KEY`, `SERPER_API_KEY`, `BRAIN_NOTES_PATH`, `BRAIN_GIT_REMOTE`, `OAUTH_SERVER_URL`

Extras: `OPEN_ROUTER_KEY`, `ACTUAL_HTTP_API_KEY`, `VIKUNJA_DB_NAME`, `VIKUNJA_DB_USER`, `VIKUNJA_DB_PASSWORD`, `VIKUNJA_DB_ROOT_PASSWORD`, `LITELLM_MASTER_KEY`, `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_HOST`

Habits (push notifications): `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY`, optional `VAPID_CONTACT` (VAPID `sub` claim, must be a `mailto:` or `https:` URL; defaults to `mailto:admin@parda.me` when unset) — keys generate with `py-vapid`: `python3 -c "from py_vapid import Vapid; v=Vapid(); v.generate_keys(); print('PRIVATE:', v.private_pem().decode()); print('PUBLIC:', v.public_key)"`

CI bot: `CI_BOT_PAT`, used by the `create-pr-on-drift` job in `app-scheduled-type-check.yml` to force-push `chore/update-api-types` and open its PR. It is a classic PAT owned by the agent bot account (the Write collaborator, not Admin), with scopes `repo` and `workflow` and an expiry. Without `workflow`, GitHub rejects the force-push whenever `master` changed `.github/workflows/` since the branch was last pushed. It is a separate token from the `GH_TOKEN` that local agent sessions use, so each can be rotated or revoked on its own. The workflow can't use `GITHUB_TOKEN`: GitHub starts no workflows for events that token causes, so the PR would get no required checks. When `CI_BOT_PAT` is unset, empty or expired, the daily type-drift job fails and no PR is opened or refreshed. Setup: [`agents/branch-protection.md`](../agents/branch-protection.md#setup).

App: none. Frontend config is committed in `environments.ts` and selected by build mode (see `docs/standards/frontend/typescript.md`). The old `ENVIRONMENTS` secret is obsolete and can be deleted.
