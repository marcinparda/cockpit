# langfuse

LLM observability service (Langfuse Cloud, EU region). External and hosted, not part of the `cockpit-app` monorepo and not on the Raspberry Pi. Planned to feed Cockpit dashboards.

- **What logs to it**: Claude Code sessions only, through Langfuse's Claude Code Stop hook. Local sessions (desktop app and terminal) run it after each turn ([setup below](#claude-code-langfuse-stop-hook)); pickup runs in GitHub Actions run the same script once after Claude ([tracing](../../agents/pickup-run.md#tracing)). Cloud Claude Code sessions are not traced.
- **No gateway**: no LLM proxy sits between Claude Code and Anthropic. The hook reads the session transcript and sends it straight to Langfuse, so it doesn't depend on the Pi or the sign-in method.
- **Plan**: Hobby (free) tier, 50k units/month, 30-day retention.
- **Keys**: one project key pair per client. The local hook reads its pair from `~/.claude/hooks/langfuse.env`; the pickup run reads the `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` and `LANGFUSE_HOST` repo secrets ([secrets](../../deployment/GITHUB_SECRETS.md)).

## Project and keys

1. Sign up at https://cloud.langfuse.com and create a project (e.g. "cockpit").
2. Settings → API Keys → Create new key pair. Note the public key (`pk-lf-...`) and the secret key (`sk-lf-...`).
3. Use one pair for the workstation hook (below) and one for the pickup-run repo secrets, so each can be revoked on its own.

## Claude Code (Langfuse Stop Hook)

Claude Code is traced by a Stop hook, not by a gateway, because desktop-app sessions can't be routed through one:

- **`settings.json` `env` is ignored for `ANTHROPIC_BASE_URL`.** The app sets that variable itself, and Claude Code ignores a settings-file value for any variable the desktop launch environment already sets ([desktop docs](https://code.claude.com/docs/en/desktop), "Environment variables Desktop sets itself").
- **The app's own gateway setting doesn't fit.** Developer → Configure Third-Party Inference does exist. But it authenticates with an API key or OIDC instead of the claude.ai subscription, and it turns off Remote Control and cloud environments ([LLM gateway docs](https://code.claude.com/docs/en/llm-gateway)).
- **Claude Code's own OpenTelemetry export is a poor fit.** Langfuse's OTEL endpoint accepts only traces, and Claude Code's trace export is beta.

Instead, all Claude Code sessions (desktop and terminal) are traced by [Langfuse's Claude Code integration](https://langfuse.com/integrations/developer-tools/claude-code), a global Stop hook. After each turn it reads the session transcript and sends it straight to Langfuse Cloud. Setup on the workstation:

1. **Virtualenv:** `python3 -m venv ~/.claude/hooks/.venv-langfuse && ~/.claude/hooks/.venv-langfuse/bin/pip install -r .github/actions/langfuse-trace/requirements.txt`. The script relies on SDK 4.x internals, so keep the pin.
2. **Script:** copy [`.github/actions/langfuse-trace/langfuse_hook.py`](../../../.github/actions/langfuse-trace/langfuse_hook.py) to `~/.claude/hooks/langfuse_hook.py`. It is the integration page's script plus an optional `CC_LANGFUSE_TAGS` setting, shared with the pickup run.
3. **Keys:** put them in `~/.claude/hooks/langfuse.env` (mode 600), not in `settings.json` `env`, which would expose them to every session and Bash subprocess:

   ```bash
   TRACE_TO_LANGFUSE=true
   CC_LANGFUSE_BASE_URL=https://cloud.langfuse.com
   CC_LANGFUSE_PUBLIC_KEY=pk-lf-...
   CC_LANGFUSE_SECRET_KEY=sk-lf-...
   ```

4. **Hook:** add a Stop hook to `~/.claude/settings.json` that loads the file and runs the script, exiting quietly if the file is missing:

   ```json
   {
     "type": "command",
     "command": "bash -c 'set -a; . ~/.claude/hooks/langfuse.env 2>/dev/null || exit 0; exec ~/.claude/hooks/.venv-langfuse/bin/python ~/.claude/hooks/langfuse_hook.py'",
     "timeout": 15
   }
   ```

Each turn becomes a trace named `Claude Code - Turn N`, tagged `claude-code` and grouped by session. Pickup runs add the tags `pickup-run` and `issue-<n>`. A trace has one generation per model reply and one tool observation per tool call. That is about 15k Langfuse units in a busy month (Hobby limit: 50k). Hook errors go to `~/.claude/state/langfuse_hook.log`. Set `CC_LANGFUSE_DEBUG=true` in the env file for verbose logs.

## Verifying It Works

Finish one turn in any local Claude Code session, then look in Langfuse Cloud for a `Claude Code - Turn N` trace tagged `claude-code`. It should appear within seconds. If it doesn't, check `~/.claude/state/langfuse_hook.log`.
