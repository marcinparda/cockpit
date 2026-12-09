# LiteLLM + Langfuse Setup

LiteLLM proxy runs on the Raspberry Pi (port 4000), exposed via Cloudflare Tunnel at `https://litellm.parda.me`. Server-side AI traffic (`cockpit-api`, OpenRouter) and opt-in local clients like Kiro flow through it and are logged to Langfuse Cloud. Claude Code doesn't go through it: its sessions reach Langfuse through a Stop hook ([below](#claude-code-langfuse-stop-hook)).

## Architecture

```
Kiro (local)        ──→ https://litellm.parda.me ──→ Anthropic API
  (OAuth token forwarded)         (logs to Langfuse)
                                       │
                                       └──→ Langfuse Cloud (traces, via the OTEL endpoint)
```

LiteLLM sends traces with the `langfuse_otel` callback. `deploy-litellm.sh` passes `LANGFUSE_HOST` to it as `LANGFUSE_OTEL_HOST`, so the EU host in the secret also picks the OTEL region.

## How Auth Works

Local clients use your **Pro subscription** (OAuth login). LiteLLM forwards your OAuth token to Anthropic via `forward_client_headers_to_llm_api: true`. LiteLLM authenticates you separately via `x-litellm-api-key` custom header. No Anthropic API key needed.

## Langfuse Cloud Setup

1. Sign up at https://cloud.langfuse.com (free tier: 50k observations/month, 30-day retention)
2. Create a project (e.g. "cockpit")
3. Go to Settings → API Keys → Create new key pair
4. Save `LANGFUSE_PUBLIC_KEY` (`pk-lf-...`) and `LANGFUSE_SECRET_KEY` (`sk-lf-...`)
5. Add these as GitHub Secrets (see below)

## Local Dev Setup (Kiro and Other Clients)

To route a local client through LiteLLM, set these for that client only (not as global exports in `~/.zshrc`):

```bash
export ANTHROPIC_BASE_URL=https://litellm.parda.me
export ANTHROPIC_CUSTOM_HEADERS="x-litellm-api-key: Bearer sk-<your-litellm-master-key>"
```

You still log in with your Pro subscription as usual — the OAuth flow is unchanged. LiteLLM just sits in the middle, logging everything to Langfuse.

Don't export them globally. Claude Code (terminal and desktop app) is traced by the Stop hook below, so routing it through LiteLLM too would log every turn twice. And the Claude desktop app inherits shell variables but replaces only `ANTHROPIC_BASE_URL`, so a global `ANTHROPIC_CUSTOM_HEADERS` sends the master key to `api.anthropic.com`.

## Claude Code (Langfuse Stop Hook)

Claude Code is traced by a Stop hook instead of LiteLLM, because desktop-app sessions can't go through LiteLLM:

- **`settings.json` `env` is ignored for `ANTHROPIC_BASE_URL`.** The app sets that variable itself, and Claude Code ignores a settings-file value for any variable the desktop launch environment already sets ([desktop docs](https://code.claude.com/docs/en/desktop), "Environment variables Desktop sets itself").
- **The app's own gateway setting doesn't fit.** Developer → Configure Third-Party Inference does exist. But it authenticates with an API key or OIDC instead of the claude.ai subscription, and it turns off Remote Control and cloud environments ([LLM gateway docs](https://code.claude.com/docs/en/llm-gateway)).
- **Claude Code's own OpenTelemetry export is a poor fit.** Langfuse's OTEL endpoint accepts only traces, and Claude Code's trace export is beta.

Instead, all Claude Code sessions (desktop and terminal) are traced by [Langfuse's Claude Code integration](https://langfuse.com/integrations/developer-tools/claude-code), a global Stop hook. After each turn it reads the session transcript and sends it straight to Langfuse Cloud. It doesn't depend on the Pi, LiteLLM or the sign-in method. Setup on the workstation:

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

Each turn becomes a trace named `Claude Code - Turn N`, tagged `claude-code` and grouped by session. Pickup runs in GitHub Actions run the same script once after Claude and add the tags `pickup-run` and `issue-<n>` ([tracing](../../agents/pickup-run.md#tracing)). It has one generation per model reply and one tool observation per tool call. That is about 15k Langfuse units in a busy month (Hobby limit: 50k). Hook errors go to `~/.claude/state/langfuse_hook.log`. Set `CC_LANGFUSE_DEBUG=true` in the env file for verbose logs.

## Cloudflare Tunnel Config

Add to your tunnel config (`~/.cloudflared/config.yml` on the Pi):

```yaml
- hostname: litellm.parda.me
  service: http://localhost:4000
```

Then add a DNS CNAME record for `litellm.parda.me` pointing to your tunnel.

## Verifying It Works

After deploying, test the proxy health:

```bash
curl https://litellm.parda.me/health
```

Then send a request through it (e.g. from Kiro) — check Langfuse Cloud, traces should appear within seconds. For Claude Code, finish one turn in any session and look for a `Claude Code - Turn N` trace.

## GitHub Secrets Required

| Secret | Value |
|--------|-------|
| `LITELLM_MASTER_KEY` | Generate with `openssl rand -hex 24 \| sed 's/^/sk-/'` |
| `LANGFUSE_PUBLIC_KEY` | `pk-lf-...` from Langfuse Cloud project settings |
| `LANGFUSE_SECRET_KEY` | `sk-lf-...` from Langfuse Cloud project settings |
| `LANGFUSE_HOST` | `https://cloud.langfuse.com` |

Note: `OPEN_ROUTER_KEY` is already a secret — LiteLLM uses it for OpenRouter traffic.
