#!/usr/bin/env node
// Pass rate per Eval case, per model and overall, from `promptfoo eval --output results.json`.
// Usage: node summarize.js <results.json>
// Exit 1 only when the setup is broken, not the cases: the file is unusable, every run errored, or no run called a
// tool (the models never saw Cockpit's tools, e.g. the stub did not connect; the no-tool cases still pass then).

const fs = require("node:fs");

function rows(results) {
  const list = results?.results?.results ?? results?.results ?? [];
  return list.map((row) => ({
    model: row.provider?.label ?? row.provider?.id ?? "?",
    caseName: row.description ?? row.testCase?.description ?? JSON.stringify(row.vars ?? row.testCase?.vars ?? {}),
    pass: row.success === true,
    // promptfoo's ResultFailureReason: 1 is a failed assertion, 2 a provider error. `row.error` alone cannot tell
    // them apart: promptfoo fills it with the assertion's reason as well.
    error: row.failureReason === 2,
    calledATool: (row.response?.metadata?.toolCalls ?? []).length > 0,
  }));
}

function tally(items, keyOf) {
  const map = new Map();
  for (const item of items) {
    const key = keyOf(item);
    const entry = map.get(key) ?? { pass: 0, total: 0 };
    entry.total += 1;
    if (item.pass) entry.pass += 1;
    map.set(key, entry);
  }
  return map;
}

const pct = ({ pass, total }) => `${((100 * pass) / total).toFixed(0).padStart(3)}% (${pass}/${total})`;

function summarize(results) {
  const items = rows(results);
  if (!items.length) return { text: "No results in the file.", ok: false };
  const lines = [];
  const models = [...tally(items, (i) => i.model).keys()].sort();

  lines.push("Pass rate per case", "");
  const perCase = new Map();
  for (const item of items) perCase.set(item.caseName, [...(perCase.get(item.caseName) ?? []), item]);
  for (const [name, group] of [...perCase].sort(([a], [b]) => a.localeCompare(b))) {
    const byModel = tally(group, (i) => i.model);
    lines.push(`  ${name}: ${models.map((m) => `${m} ${byModel.has(m) ? pct(byModel.get(m)) : "  -"}`).join("  |  ")}`);
  }

  lines.push("", "Pass rate per model", "");
  for (const [model, entry] of [...tally(items, (i) => i.model)].sort()) lines.push(`  ${model}: ${pct(entry)}`);

  lines.push("", `Overall: ${pct(tally(items, () => "all").get("all"))}`);
  const errored = items.filter((i) => i.error).length;
  if (errored) lines.push(`Errored runs (provider failed, counted as failures): ${errored}/${items.length}`);
  const noToolCalls = !items.some((i) => i.calledATool);
  if (noToolCalls) {
    lines.push("", "No run called a tool: the models never saw Cockpit's tools. The setup is broken (did the stub connect?).");
  }
  return { text: lines.join("\n"), ok: errored < items.length && !noToolCalls };
}

module.exports = { summarize };

if (require.main === module) {
  const file = process.argv[2];
  if (!file) {
    console.error("usage: node summarize.js <results.json>");
    process.exit(2);
  }
  const { text, ok } = summarize(JSON.parse(fs.readFileSync(file, "utf8")));
  console.log(text);
  process.exit(ok ? 0 : 1);
}
