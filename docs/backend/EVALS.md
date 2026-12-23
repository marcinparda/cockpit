# Evals

> If you need to run, read or extend the MCP tool-selection **Eval**, or want to learn how Evals are done well — read this file.

The first **Eval** in Cockpit measures whether an **Agent** (Claude Code) picks the right MCP tool, in the right order, with the right arguments, for a request like "add milk to my shopping list". Tool descriptions are the main thing Cockpit controls here, and this Eval measures them. It **only reports**: a failing **Eval case** never fails `make check` or CI.

The main deliverable is the learning: the practices below, each tied to where it shows up in this Eval. Terms (**Eval**, **Eval case**, **Grader**) are defined in [`CONTEXT.md`](../../CONTEXT.md).

## Running it

```bash
make eval        # from the repo root or cockpit-api/
make eval-view   # promptfoo's local viewer on the stored results
make eval-test   # in cockpit-api/ only: the Graders' own tests (pytest runs them too when Node is installed)
```

`make eval`:

1. Exports the real server's tool definitions (name, description, input schema) to `cockpit-api/evals/mcp_tools/.build/tools.json` (`export_tools.py`, FastMCP `list_tools`). It runs on **every** run, so a changed tool description shows up in the next run with no manual step.
2. Installs promptfoo and the Claude Agent SDK (`cockpit-api/evals/package.json`, pinned) and fills `promptfooconfig.yaml` into the git-ignored `promptfooconfig.generated.yaml` (absolute paths).
3. Runs every Eval case 3 times on two models (`sonnet`, `haiku`, aliases that follow the latest of each), writes `.build/results.json`, and prints pass rates per case, per model and overall (`summarize.js`).

**Needs:** Node, Poetry, and a local Claude Code login (`claude` signed in). No API key. **It costs real usage**: 25 cases × 3 repeats × 2 models = 150 Agent runs, plus a judge call for the few rubric asserts.

**Spending cap:** `max_budget_usd` per Agent run (promptfoo's Agent SDK provider option): $0.20 for Sonnet, $0.10 for Haiku, $0.05 for the judge. With Cockpit's tools loaded a Sonnet run costs about $0.06 and can pass $0.10, and a run that hits the cap errors out. The ceiling for a whole run is therefore 75 × $0.20 + 75 × $0.10 = $22.50; a run is expected to cost about a quarter of that (one run cost about $5.70).

**Exit code:** promptfoo's pass-rate threshold is set to 0 (`PROMPTFOO_PASS_RATE_THRESHOLD=0`), so failing cases do not fail the target. It fails when the setup is broken: a missing tool, every run errored (for example, not logged in), or no run called a tool (the models never saw Cockpit's tools, for example the stub did not connect; the no-tool cases still pass then, so the pass rate alone would look like bad models).

### Reading the results

- Terminal summary: pass rate per case (both models side by side), per model, overall. A case is a pass in a run when **all** its Graders pass.
- `make eval-view`: promptfoo's viewer, one row per run (repeat). It has no per-case pass rate across repeats: by design the aggregate lives in the terminal summary only, and the viewer is for reading transcripts. Open a failing row to see the Agent's tool calls and the Grader's `reason` (for example `project_id: got 1, expected 12`).
- Runs that errored (provider failure, not a wrong answer) are counted as failures and reported separately; a row of errors means the setup is broken, not the tool descriptions.

## How the Eval is built

| Part | File (`cockpit-api/evals/mcp_tools/`) | What it does |
|---|---|---|
| Export | `export_tools.py` | Reads the real tool list; read-only, calls no tool. |
| Stub server | `stub_server.py`, `fixtures.json` | stdio MCP server serving the exported definitions and answering each tool from a fixed fixture. Imports nothing from `src` and has no network code: an Eval run cannot reach Vikunja, Actual Budget, the Vault or any real service. A tool without a fixture answers `{"message": "ok"}`. |
| Config | `promptfooconfig.yaml` | Two providers (`anthropic:claude-agent-sdk`: `sonnet`, `haiku`), the stub as the only MCP server, `tools: []` (built-in tools off), `strict_mcp_config`, `MCP_CONNECTION_NONBLOCKING: "false"` (wait for the stub to connect before the first turn; without it every run answers with no tools), no settings sources (no hooks, no CLAUDE.md), 3 repeats, no cache, and the 25 Eval cases. |
| Graders | `graders.js` | Code Graders over `metadata.toolCalls`; tested by `graders.test.js`. |
| Summary | `summarize.js` | Pass rates from the results file. |

Python tests (`src/tests/evals/`): the export equals the real tool list, a changed description is exported, the stub serves the definitions and fixture answers over a real MCP client session, and the stub imports no application code.

The stub omits the tools' output schemas: the Agent chooses a tool from the name, description and input schema, so outputs are free text from fixtures.

## Fixtures

`fixtures.json` is the world the Agent sees: Vikunja projects Inbox (1), Praca (7), **Zakupy (12)**, Dom (15); users Marcin (1) and Ola (2); task `Chleb` (101); Actual accounts `Konto osobiste` (`acc-checking`), `Karta kredytowa` (`acc-card`), `Gotówka` (`acc-cash`) and a closed one; categories and payees; a sample Brain search result. Multi-step cases depend on these values: the Graders require the second call to use what the first call's fixture returned (for example `project_id: 12`, `account_id: acc-card`).

## Graders

`toolCalls` (a `type: javascript` assertion) reads the Agent's calls and checks, per case:

- `sequence`: tools that must be called in this order, with `args` matchers (literal, `oneOf`, `regex`, `contains`, `dateOffsetDays`, `absent`, `present`). Other read calls may sit in between; a step may list several acceptable tools.
- `strict`: the calls are exactly the sequence. `none`: no tool call at all.
- Always: a **write** tool that is not in the sequence fails the case (no unrequested side effects, so "remind me" must not create a Brain note or a transaction).

`llm-rubric` is used only for free text, on four cases: the task title means milk, the text names bread and eggs, the note text says what the user asked to remember, and an ambiguous request is answered with a question. The judge is Haiku through the same runtime; for write cases it reads the text sent to Cockpit (`writtenText`), not the Agent's closing chatter.

## Best practices and where they show up

Sources (primary, read for this doc):

- Anthropic, [Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)
- OpenAI, [Evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices)
- Langfuse, [Evaluation overview](https://langfuse.com/docs/evaluation/overview)
- Hamel Husain, [Your AI Product Needs Evals](https://hamel.dev/blog/posts/evals/)
- promptfoo, [Claude Agent SDK provider](https://www.promptfoo.dev/docs/providers/claude-agent-sdk/)

| Practice | Source | Where it shows up here |
|---|---|---|
| **Start small, from real use:** "20-50 simple tasks drawn from real failures is a great start"; match real traffic. | Anthropic; OpenAI | 25 cases over Brain, Budget, Tasks and CV, written from requests the owner makes, in Polish and English. |
| **Cover both directions:** test where a behaviour should and should not occur. | Anthropic | Negative cases (`tasks: negative: general question needs no tool`, `ambiguous delete, ask back`); "remind me" must be a Task and "remember" a Brain note; the unrequested-write rule. |
| **Cover edge cases:** multilingual input, vague requests, chained tool calls with wrong arguments. | OpenAI | Polish cases, an ambiguous request, multi-step cases (`list_projects` → `create_task`) where the second call must carry the first call's value. |
| **Unambiguous cases:** two experts should reach the same verdict. A near-0% pass rate usually means a broken case. | Anthropic | Fixtures fix the world; matchers accept the legitimate variants (`oneOf` priorities, several note-writing tools). A case at 0% on both models is first read as a broken case, then as a bad description. |
| **Code Graders where the answer can be checked exactly:** fast, cheap, reproducible, but brittle to valid variation. | Anthropic; OpenAI ("function-call accuracy"); Langfuse (code evaluators) | `toolCalls` checks tool names, order and key arguments. A tool counts as a write tool unless its exported definition says `readOnlyHint: true` (the Grader reads `.build/tools.json`; a tool missing from it counts as a write tool). Matchers carry the tolerance. |
| **Model Graders only for nuance, with an escape hatch and calibration against humans.** | Anthropic; OpenAI; Hamel | `llm-rubric` only on four free-text cases. Not calibrated yet: read the judge's reason in the viewer for these four before trusting them. |
| **Human Graders as the gold standard, used to calibrate.** | Anthropic; OpenAI; Langfuse | You: reading transcripts below. |
| **Grade the outcome, not the path** (when many paths are valid). | Anthropic | Non-strict sequences allow extra read calls and several equivalent write tools; only calls with side effects, order of dependent calls and key arguments are graded. |
| **Expect variance; run several trials.** pass@k = at least one of k succeeds, pass^k = all k succeed. | Anthropic; OpenAI | Each case runs 3 times, no cache. The pass rate per case (x/3) is the signal; for an Agent doing someone's chores, "all 3" (pass^k) is the bar to read. |
| **Set pass criteria before running; 100% is not the default target.** | OpenAI; Hamel | A run passes when all Graders pass. There is no threshold or gate: the Eval reports (see Baseline). |
| **Read the transcripts**: "You won't know if your graders are working well unless you read the transcripts." Failures should seem fair. | Anthropic; Hamel ("You can never stop looking at data") | Analysing failures below. `graders.test.js` also tests the Graders on fake responses. |
| **Grow the set from failures**, and move saturated cases to regression. | Anthropic; Hamel; Langfuse (datasets from interesting traces) | How to add a case below. |
| **Offline now, online later.** | Langfuse | Out of scope here: Claude Code sessions already go to Langfuse ([`projects/langfuse/`](../projects/langfuse/README.md)); a later issue may feed failures from there. |
| **Reproducible environment:** fixtures, built-in tools off, no ambient settings. | Anthropic | Stub with fixtures, `tools: []`, `strict_mcp_config`, `setting_sources: []`. |

## Analysing failures

1. `make eval`, read the per-case line: which model, how many of 3.
2. `make eval-view`, open a failing row: the tool calls, then the Grader's reason.
3. Decide **whose fault it is** (Anthropic: failures should seem fair):
   - Grader or case too strict (valid alternative rejected): fix the matcher, add a test in `graders.test.js`.
   - Case ambiguous or fixture misleading: fix the case or the fixture.
   - Agent really chose wrong: that is a finding about the tool descriptions. Record it (below). Rewriting descriptions to raise scores is out of scope for the first Eval.
4. Compare models: a case only Haiku fails says the description is thin; both failing says it is wrong or the case is broken.

## How to add an Eval case

1. Take a request that went wrong in real use (or one you suspect will). Write it down as the user said it, in the language they used.
2. Add an entry under `tests:` in `promptfooconfig.yaml`: `description: "<group>: <what it checks>"`, `vars.request`, and a `javascript` assert with `value: file://graders.js:toolCalls` and a `config` (see Graders). Add an `llm-rubric` only for free text.
3. If it needs data the fixtures lack, add it to `fixtures.json` (and keep ids stable: cases refer to them).
4. Check the new case against a fake response in `graders.test.js` if it uses a matcher that is not covered yet.
5. `make eval`; read the case's transcripts on both models before believing the result.

Adding a tool to the real server needs nothing: it is exported on the next run (it answers `{"message": "ok"}` until it gets a fixture).

## Baseline

**Not recorded.** The run that built this Eval had no Claude Code login (`Claude Code returned an error result: Not logged in`), so no Agent run completed: the pipeline (export, stub, config, 150 runs, summary) was exercised end to end, and the Graders against fake responses, but not against a real model. Record the first real run here: date, `sonnet` and `haiku` pass rates per model, the cases below 100%, and what the transcripts showed.

| Date | Model | Pass rate | Cases below 100% |
|---|---|---|---|
| — | sonnet | — | — |
| — | haiku | — | — |

## Findings

Failures that point at a tool description go here, with the case and the model, instead of being fixed in the same change as the Eval. None recorded yet.
