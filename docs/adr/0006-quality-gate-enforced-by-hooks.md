# The quality gate is enforced by hooks, not by skill prose

Enforced by: script (make check, .githooks/pre-push, .claude/hooks)

Format, lint, typecheck and tests run through one entry point, `make check`, which checks only the projects changed since the merge-base with `origin/master`. Two local layers enforce it: a Claude Code `PostToolUse` hook formats and lints each edited file, and a git `pre-push` hook runs `make check`. CI calls the same make targets as the backstop. Skills no longer say which checks to run or when. Existing violations were fixed up front, not baselined. Details: [`standards/global/quality-gate.md`](../standards/global/quality-gate.md).

## Considered options

- **Skill prose (previous state)**: "run typechecking regularly, lint before finishing". Rejected: which commands, when, and what counts as passing were left to each agent, so errors surfaced in CI or review.
- **Pre-commit hook**: also gates humans, but taxes every commit, including work-in-progress ones. Rejected in favour of pre-push, which gates the same code at the point it leaves the machine.
- **Claude Code `Stop` hook running `make check`**: fires at the end of every reply, plain conversation included. Rejected.
- **Baseline existing violations and ratchet**: smaller first diff, but leaves per-file ignores that never get cleaned up. Rejected: about 90 Prettier files and every ruff finding were fixed in tool-only commits.
- **Check everything instead of changed-only**: simpler, but slow on every push. Rejected: changed-only, relative to the merge-base with `origin/master`, locally and on PRs.

## Consequences

- Claude Code blocks `git push --no-verify`, the common way around the pre-push hook. It does not block every way (for example `git -c core.hooksPath=... push`), and humans can still use `--no-verify`; CI is the backstop.
- The gate checks the working tree you push from, not the pushed ref.
- ruff 0.17's default rule set is broad (bugbear, pyupgrade, simplify and more, not only pyflakes); adopting it meant hand fixes such as narrowing blind `except Exception` handlers.
- Deployed migrations keep their blind `except Exception` handlers under a line-level `# noqa: BLE001`, because migrations are never changed after deployment; formatting them changed no behaviour.
- Generated files (`openapi.json`, `openapi-types.ts`) are excluded from Prettier so the type-drift bot's PRs pass.
