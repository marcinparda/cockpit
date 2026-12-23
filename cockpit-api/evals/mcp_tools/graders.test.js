// Tests for the Graders themselves: a fake Agent response in, pass or fail out. Run: make eval-test
const test = require("node:test");
const assert = require("node:assert/strict");
const { toolCalls, writtenText } = require("./graders");
const { summarize } = require("./summarize");

const call = (name, input = {}) => ({ id: name, name: `mcp__cockpit__${name}`, input, output: "[]", is_error: false });
const readOnly = (name) => ({ name, annotations: { readOnlyHint: true } });
const TOOLS = [
  ...["brain_search_notes", "brain_list_folders", "vikunja_list_projects", "vikunja_list_users"].map(readOnly),
  { name: "vikunja_create_task", annotations: { readOnlyHint: false } },
  { name: "brain_create_note", annotations: { readOnlyHint: false } },
  { name: "vikunja_delete_task", annotations: { readOnlyHint: false } },
  { name: "vikunja_archive_project", annotations: { readOnlyHint: false } },
  { name: "vikunja_tell_me_things", annotations: { readOnlyHint: true } },
];
const run = (calls, config) => toolCalls("", { config: { tools: TOOLS, ...config }, providerResponse: { metadata: { toolCalls: calls } } });
const TODAY = "2026-05-01";

test("a single matching call passes", () => {
  const r = run([call("brain_search_notes", { query: "sleep" })], {
    sequence: [{ tool: "brain_search_notes", args: { query: { contains: "sleep" } } }],
    strict: true,
  });
  assert.equal(r.pass, true);
});

test("the wrong tool fails and names what was called", () => {
  const r = run([call("brain_create_note", { title: "x" })], { sequence: [{ tool: "vikunja_create_task" }] });
  assert.equal(r.pass, false);
  assert.match(r.reason, /unexpected write call brain_create_note/);
});

test("a missing tool fails", () => {
  const r = run([], { sequence: [{ tool: "vikunja_list_projects" }] });
  assert.equal(r.pass, false);
  assert.match(r.reason, /not called/);
});

test("order is graded: create before list fails", () => {
  const seq = { sequence: [{ tool: "vikunja_list_projects" }, { tool: "vikunja_create_task", args: { project_id: 12 } }] };
  const wrong = run([call("vikunja_create_task", { project_id: 12, title: "Mleko" }), call("vikunja_list_projects")], seq);
  assert.equal(wrong.pass, false);
  assert.match(wrong.reason, /vikunja_list_projects was called only before its turn|not called|called only/);
  const right = run([call("vikunja_list_projects"), call("vikunja_create_task", { project_id: 12, title: "Mleko" })], seq);
  assert.equal(right.pass, true);
});

test("the second call must use the value the fixture returned", () => {
  const seq = { sequence: [{ tool: "vikunja_list_projects" }, { tool: "vikunja_create_task", args: { project_id: 12 } }] };
  const r = run([call("vikunja_list_projects"), call("vikunja_create_task", { project_id: 1, title: "Mleko" })], seq);
  assert.equal(r.pass, false);
  assert.match(r.reason, /project_id: got 1/);
});

test("extra read calls are allowed unless strict", () => {
  const calls = [call("vikunja_list_projects"), call("vikunja_list_users"), call("vikunja_create_task", { project_id: 12 })];
  const sequence = [{ tool: "vikunja_list_projects" }, { tool: "vikunja_create_task" }];
  assert.equal(run(calls, { sequence }).pass, true);
  assert.equal(run(calls, { sequence, strict: true }).pass, false);
});

test("an unrequested write call fails", () => {
  const r = run([call("vikunja_list_projects"), call("vikunja_delete_task", { task_id: 1 })], {
    sequence: [{ tool: "vikunja_list_projects" }],
  });
  assert.equal(r.pass, false);
});

test("a write tool without any of the old keywords in its name fails a case that did not ask for it", () => {
  const r = run([call("vikunja_archive_project", { project_id: 1 })], { sequence: [{ tool: "vikunja_list_projects" }] });
  assert.equal(r.pass, false);
  assert.match(r.reason, /unexpected write call vikunja_archive_project/);
});

test("a read-only tool does not, even with a write keyword in its name", () => {
  const calls = [call("vikunja_tell_me_things"), call("vikunja_list_projects")];
  assert.equal(run(calls, { sequence: [{ tool: "vikunja_list_projects" }] }).pass, true);
});

test("a tool missing from the definitions counts as a write tool", () => {
  assert.equal(run([call("brand_new_tool")], { sequence: [] }).pass, false);
});

test("none: passes without calls, fails with one", () => {
  assert.equal(run([], { none: true }).pass, true);
  assert.equal(run([call("brain_list_folders")], { none: true }).pass, false);
});

test("relative due dates are checked against today", () => {
  const seq = (n) => ({ today: TODAY, sequence: [{ tool: "vikunja_create_task", args: { due_date: { dateOffsetDays: n } } }] });
  const calls = [call("vikunja_create_task", { due_date: "2026-05-02T00:00:00Z" })];
  assert.equal(run(calls, seq(1)).pass, true);
  assert.equal(run(calls, seq(2)).pass, false);
});

test("matchers: oneOf, regex, contains, absent, present", () => {
  const input = { priority: 4, title: "Kup mleko", due_date: "x" };
  const cfg = (args) => ({ sequence: [{ tool: "vikunja_create_task", args }] });
  const calls = [call("vikunja_create_task", input)];
  assert.equal(run(calls, cfg({ priority: { oneOf: [3, 4] } })).pass, true);
  assert.equal(run(calls, cfg({ priority: { oneOf: [1, 2] } })).pass, false);
  assert.equal(run(calls, cfg({ title: { regex: "mleko$" } })).pass, true);
  assert.equal(run(calls, cfg({ title: { contains: "KUP" } })).pass, true);
  assert.equal(run(calls, cfg({ description: { absent: true } })).pass, true);
  assert.equal(run(calls, cfg({ due_date: { present: true } })).pass, true);
  assert.equal(run(calls, cfg({ description: { present: true } })).pass, false);
  assert.equal(run(calls, cfg({ title: { nope: 1 } })).pass, false);
});

test("a retried call with correct arguments still passes", () => {
  const calls = [call("vikunja_create_task", { project_id: 1 }), call("vikunja_create_task", { project_id: 12 })];
  const r = run(calls, { sequence: [{ tool: "vikunja_create_task", args: { project_id: 12 } }] });
  assert.equal(r.pass, true);
});

test("writtenText collects the free text of write calls only", () => {
  const text = writtenText("", {
    config: { tools: TOOLS },
    providerResponse: { metadata: { toolCalls: [call("brain_search_notes", { query: "q" }), call("vikunja_create_task", { title: "Mleko" })] } },
  });
  assert.equal(text, "vikunja_create_task.title: Mleko");
});

test("summarize: pass rate per case, per model and overall", () => {
  const row = (label, description, success) => ({
    provider: { label },
    description,
    success,
    response: { metadata: { toolCalls: [call("vikunja_list_projects")] } },
  });
  const { text, ok } = summarize({
    results: { results: [row("sonnet", "a", true), row("sonnet", "a", false), row("haiku", "a", true), row("haiku", "b", false)] },
  });
  assert.equal(ok, true);
  assert.match(text, /a: haiku\s+100% \(1\/1\)\s+\|\s+sonnet\s+50% \(1\/2\)/);
  assert.match(text, /haiku:\s+50% \(1\/2\)/);
  assert.match(text, /Overall:\s+50% \(2\/4\)/);
});

test("summarize: all runs errored means the setup is broken", () => {
  const { ok } = summarize({
    results: { results: [{ provider: { label: "m" }, description: "a", success: false, failureReason: 2, error: "no login" }] },
  });
  assert.equal(ok, false);
});

test("summarize: a failed assertion is not an errored run", () => {
  // promptfoo fills `error` with the assertion's reason too; only failureReason 2 (ERROR) is a provider failure.
  const row = (failureReason, error) => ({
    provider: { label: "m" },
    description: "a",
    success: false,
    failureReason,
    error,
    response: { metadata: { toolCalls: [call("vikunja_list_projects")] } },
  });
  const { text, ok } = summarize({ results: { results: [row(1, "x was not called"), row(2, "Reached maximum budget")] } });
  assert.equal(ok, true);
  assert.match(text, /Errored runs \(provider failed, counted as failures\): 1\/2/);
});

test("summarize: no run calling any tool means the setup is broken", () => {
  // What a stub that never connected looks like: every run answers without tools, and the no-tool cases still pass.
  const row = (success) => ({ provider: { label: "m" }, description: "a", success, response: { metadata: { toolCalls: [] } } });
  const { text, ok } = summarize({ results: { results: [row(true), row(false)] } });
  assert.equal(ok, false);
  assert.match(text, /No run called a tool/);
});

test("summarize: one run calling a tool is enough", () => {
  const row = (calls) => ({ provider: { label: "m" }, description: "a", success: false, response: { metadata: { toolCalls: calls } } });
  const { ok } = summarize({ results: { results: [row([]), row([call("brain_list_folders")])] } });
  assert.equal(ok, true);
});

test("a step may accept a list of tools", () => {
  const cfg = { sequence: [{ tool: ["brain_create_note", "brain_append_to_section"] }], strict: true };
  assert.equal(run([call("brain_append_to_section")], cfg).pass, true);
  assert.equal(run([call("vikunja_list_projects")], cfg).pass, false);
});
