## Backup & Operations Standards

### Backup Strategy
Enforced by: review

- Weekly automated backups via GitHub Actions (`scheduled-backup.yml`, Sunday 3 AM UTC)
- All backups stored on Pi at `~/backups/` with 28-day retention (auto-pruned)
- Script: `deployment-scripts/backup.sh`, executed over SSH via Cloudflare Tunnel

### What Gets Backed Up
Enforced by: review

| Data | Method | Output |
|------|--------|--------|
| PostgreSQL (`cockpit_db_prod`) | `pg_dumpall` | `.sql.gz` |
| Redis (`cockpit_redis_prod`) | `BGSAVE` + copy `.rdb` | `.rdb.gz` |
| Vikunja MariaDB (`vikunja-db`) | `mysqldump` | `.sql.gz` |
| Vikunja files (`~/vikunja/files`) | `tar` | `.tar.gz` |
| Brain notes (`$BRAIN_NOTES_PATH`) | `tar` | `.tar.gz` |
| Meeple recordings (`$MEEPLE_RECORDINGS_PATH`, default `~/meeple/recordings`) | `tar` | `.tar.gz` |

### Backup Scripts Are Strict and shellcheck-Clean
Enforced by: script (scripts/standards-checks/shell.sh)

`backup.sh`, `restore.sh` and `tests/redis-backup-restore.sh` start with `set -euo pipefail` and pass shellcheck. Fix a finding, or disable one rule on one line with a comment saying why. Under `pipefail`, a pipe into `head` fails when the writer is killed by SIGPIPE: stop the writer itself (`grep -m 1`) instead.

### Conventions for Backup Scripts
Enforced by: review

- Compress all outputs with gzip
- Name files with ISO date: `<service>_YYYY-MM-DD_HHMM.<ext>.gz`
- Log success/failure per step; don't abort entire script on single service failure
- Secrets come from GitHub Actions secrets, passed as env vars over SSH

### Restore Procedure
Enforced by: review

- Script: `deployment-scripts/restore.sh <service>`
- Restores one service at a time: `postgres`, `redis`, `vikunja-db`, `vikunja-files`, `brain`, `meeple-recordings`
- Always prompts for confirmation before overwriting data
- Automatically picks the latest backup file from `~/backups/`
- Requires the same env vars as `backup.sh` (only those relevant to the chosen service)
- `BACKUP_DIR` overrides `~/backups/` in both scripts (used by the script test)
- Redis restore: production Redis runs with `--appendonly yes`, so it loads only its AOF and never reads `dump.rdb` (with no AOF it starts empty). The restore therefore `docker stop`s `cockpit_redis_prod` (holds against `--restart always`, unlike `SHUTDOWN`), moves `appendonlydir` aside as `appendonlydir.pre-restore-<timestamp>` (undo = move it back), writes the backup as `dump.rdb`, loads it in a throwaway `cockpit_redis_restore` container with `--appendonly no`, then `CONFIG SET appendonly yes` so Redis writes a fresh AOF from it, and starts `cockpit_redis_prod` again. Volume and image are read from the running container. Prints the key count at the end. If any step after the stop fails, an `EXIT` trap removes the loader, moves the previous AOF back and starts Redis, so the data is as before
- Tested by `deployment-scripts/tests/redis-backup-restore.sh` (`make scripts-test`, needs Docker): round-trips the real `backup.sh` and `restore.sh redis` against a local `cockpit_redis_prod` on a throwaway volume. Runs in CI as the `redis-backup-restore-test` job of `api-checks.yml` on PRs that touch `deployment-scripts/**`; refuses to run where a `cockpit_redis_prod` already exists
