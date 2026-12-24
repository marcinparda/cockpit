// Code Graders for the MCP tool-selection Eval (docs/backend/EVALS.md).
//
// promptfoo calls `toolCalls(output, context)` for each `type: javascript` assertion. The Agent SDK provider puts
// every tool call of the run in `context.providerResponse.metadata.toolCalls` as `{name, input, output, is_error}`,
// with Cockpit tools named `mcp__cockpit__<tool>`. `context.config` is the assertion's `config:` block:
//
//   sequence: [{tool, args}]  calls the Agent must make, in this order (other read calls may sit in between);
//                             `tool` may be a list of acceptable tool names
//   strict:   true            the Agent's calls must be exactly the sequence's tools, nothing else
//   none:     true            the Agent must make no tool call at all
//   today:    "YYYY-MM-DD"    pins "today" for dateOffsetDays (tests only)
//
//   tools:    [{name, annotations}]  the tool definitions (tests only; the Eval reads .build/tools.json, the export
//                             the stub server serves)
//
// Whatever the config, a write tool that is not in the sequence fails the case: the Agent must not cause side
// effects the request did not ask for. A tool is a write tool unless its definition says `readOnlyHint: true`;
// a tool missing from the definitions counts as a write tool.
//
// `args` maps an argument name to a matcher: a literal (deep equality) or one of
//   {oneOf: [..]}  {regex: "..", flags?}  {contains: ".."}  {dateOffsetDays: n}  {absent: true}  {present: true}

const fs = require("node:fs");
const path = require("node:path");

const PREFIX = "mcp__cockpit__";
const TOOLS_FILE = process.env.EVAL_TOOLS_FILE ?? path.join(__dirname, ".build", "tools.json");

const readOnlyNames = (tools) => new Set(tools.filter((tool) => tool.annotations?.readOnlyHint === true).map((tool) => tool.name));

let exportedReadOnlyTools = null;

// The names of the tools whose definition says `readOnlyHint: true`. TOOLS_FILE is read once: it does not change
// during an Eval run.
function readOnlyTools(context) {
  if (context?.config?.tools) return readOnlyNames(context.config.tools);
  exportedReadOnlyTools ??= readOnlyNames(JSON.parse(fs.readFileSync(TOOLS_FILE, "utf8")));
  return exportedReadOnlyTools;
}

function cockpitCalls(context) {
  const calls = context?.providerResponse?.metadata?.toolCalls ?? context?.metadata?.toolCalls ?? [];
  return calls.map((call) => ({
    name: String(call.name).startsWith(PREFIX) ? String(call.name).slice(PREFIX.length) : String(call.name),
    input: call.input ?? {},
  }));
}

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function localIsoDate(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// "Today plus n days" as calendar dates; the UTC and the local date are both accepted around midnight.
function datesForOffset(offsetDays, today) {
  const base = today ? new Date(`${today}T12:00:00Z`) : new Date();
  const moved = new Date(base.getTime() + offsetDays * 86400000);
  return [...new Set([isoDate(moved), today ? isoDate(moved) : localIsoDate(moved)])];
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// Returns null when `value` satisfies `matcher`, else a short reason.
function mismatch(value, matcher, today) {
  const isMatcher = matcher !== null && typeof matcher === "object" && !Array.isArray(matcher);
  if (!isMatcher) return deepEqual(value, matcher) ? null : `expected ${JSON.stringify(matcher)}`;
  if ("absent" in matcher) return value === undefined || value === null ? null : "expected it to be left out";
  if ("present" in matcher) return value !== undefined && value !== null ? null : "expected it to be set";
  if ("oneOf" in matcher)
    return matcher.oneOf.some((option) => deepEqual(value, option))
      ? null
      : `expected one of ${JSON.stringify(matcher.oneOf)}`;
  if ("regex" in matcher)
    return typeof value === "string" && new RegExp(matcher.regex, matcher.flags ?? "i").test(value)
      ? null
      : `expected a string matching /${matcher.regex}/`;
  if ("contains" in matcher)
    return typeof value === "string" && value.toLowerCase().includes(String(matcher.contains).toLowerCase())
      ? null
      : `expected a string containing "${matcher.contains}"`;
  if ("dateOffsetDays" in matcher) {
    const accepted = datesForOffset(matcher.dateOffsetDays, today);
    return typeof value === "string" && accepted.includes(value.slice(0, 10))
      ? null
      : `expected a date of ${accepted.join(" or ")}`;
  }
  return `unknown matcher ${JSON.stringify(matcher)}`;
}

function argMismatches(input, args, today) {
  return Object.entries(args ?? {}).flatMap(([key, matcher]) => {
    const reason = mismatch(input[key], matcher, today);
    return reason ? [`${key}: got ${JSON.stringify(input[key])}, ${reason}`] : [];
  });
}

function fail(reason) {
  return { pass: false, score: 0, reason };
}

function toolCalls(_output, context) {
  const config = context?.config ?? {};
  const sequence = config.sequence ?? [];
  const calls = cockpitCalls(context);
  const names = calls.map((call) => call.name);
  const seen = `calls: [${names.join(", ")}]`;

  if (config.none) return names.length ? fail(`expected no tool call, got ${seen}`) : { pass: true, score: 1, reason: "no tool call" };

  const stepTools = (step) => [].concat(step.tool);
  const expectedNames = sequence.flatMap(stepTools);
  const readOnly = readOnlyTools(context);
  const unexpectedWrite = names.find((name) => !readOnly.has(name) && !expectedNames.includes(name));
  if (unexpectedWrite) return fail(`unexpected write call ${unexpectedWrite}; ${seen}`);

  if (config.strict && (names.length !== sequence.length || sequence.some((step, i) => !stepTools(step).includes(names[i]))))
    return fail(`expected exactly [${sequence.map((step) => stepTools(step).join("|")).join(", ")}]; ${seen}`);

  let cursor = 0;
  for (const step of sequence) {
    const candidates = calls.map((call, index) => ({ call, index })).filter(({ call, index }) => index >= cursor && stepTools(step).includes(call.name));
    if (!candidates.length) {
      const earlier = names.slice(0, cursor).some((name) => stepTools(step).includes(name));
      return fail(`${stepTools(step).join("|")} was ${earlier ? "called only before its turn" : "not called"}; ${seen}`);
    }
    const hit = candidates.find(({ call }) => argMismatches(call.input, step.args, config.today).length === 0);
    if (!hit) return fail(`${stepTools(step).join("|")}: ${argMismatches(candidates[0].call.input, step.args, config.today).join("; ")}`);
    cursor = hit.index + 1;
  }
  return { pass: true, score: 1, reason: seen };
}

// For llm-rubric assertions: the free text the Agent wrote into write calls (titles, bodies, notes), so the judge
// reads what was sent to Cockpit instead of the Agent's closing chatter.
function writtenText(_output, context) {
  const parts = [];
  const readOnly = readOnlyTools(context);
  for (const call of cockpitCalls(context)) {
    if (readOnly.has(call.name)) continue;
    for (const key of ["title", "description", "body", "text", "notes", "payee_name"]) {
      if (typeof call.input[key] === "string") parts.push(`${call.name}.${key}: ${call.input[key]}`);
    }
  }
  return parts.join("\n") || "(no write call)";
}

module.exports = { toolCalls, writtenText, mismatch, cockpitCalls };
