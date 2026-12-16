#!/usr/bin/env node
// Pass rate per Eval case, per model and overall, from `promptfoo eval --output results.json`.
// Usage: node summarize.js <results.json>
// Exit 1 only when the file is unusable or every run errored (the setup is broken, not the cases).

const fs = require("node:fs");

function rows(results) {
  const list = results?.results?.results ?? results?.results ?? [];
  return list.map((row) => ({
    model: row.provider?.label ?? row.provider?.id ?? "?",
    caseName: row.description ?? row.testCase?.description ?? JSON.stringify(row.vars ?? row.testCase?.vars ?? {}),
    pass: row.success === true,
    error: Boolean(row.error),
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
  return { text: lines.join("\n"), ok: errored < items.length };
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
