---
name: review-fix
description: "Review a branch with /code-review, fix what a standard or the spec dictates, and re-review the fixes in rounds. Use when implement-issue or implement reaches its review step, or the user wants a branch reviewed and fixed."
---

Review the branch, fix what needs no discussion, re-review the fixes, and repeat. `$ARGUMENTS` names the **fixed point** (the base branch, `master` when not given) and the **spec source**: an issue number, a path, or a spec given in the conversation. The output is the report in step 6; the caller decides where it goes.

`/code-review` runs every review round as it stands; this skill steers it only through its arguments.

## Severity

Every finding carries exactly one:

- **High**: wrong behaviour or a bug, a missed acceptance criterion, a hard violation of a written standard, a security problem, or a broken contract (API shape, types, tests that pass but test nothing).
- **Medium**: a judgement-call standard or smell with an obvious fix.
- **Low**: a nitpick (wording, ordering, style no linter catches).

## Sorting

Two rules come first, so the loop never goes in circles:

- **Fix twice.** A finding is fixed automatically at most twice. When a third round raises it again because neither fix took, it moves to Needs a decision.
- **Flip.** A finding that undoes an earlier fix (extract, then inline) moves to Needs a decision, naming both directions and noting it went back and forth.

Every other finding goes to exactly one group: the first row it matches. **In scope** means inside the spec's scope. **Dictated** means a standard or the spec already names the fix, so applying it takes no choice.

| Finding | Group | Causes another round? |
|---|---|---|
| Wrong | **Dismissed**, with a one-line reason | no |
| A real problem, outside the scope | **Follow-up** | no |
| In scope, Low | **Skipped**: left in the code, reported | no |
| In scope, needs a choice (any severity) | **Needs a decision** | no |
| In scope, dictated, High | fixed | yes |
| In scope, dictated, Medium | fixed | no |

The loop runs while it keeps fixing Highs, and stops on the first High that needs a decision (step 5). The **round cap** is 6 rounds in total, round 1 included.

## Source and rule

Every finding carries one **source**, read from the axis that raised it, and the **rule** it breaks:

| Source | When | Rule |
|---|---|---|
| **Spec** | raised by the Spec axis | the spec line or acceptance criterion it breaks, quoted short |
| **Standard** | raised by the Standards axis, citing a doc | the doc and its rule |
| **Other** | a baseline smell, or a bug, security problem or broken contract no doc names | the smell's name, or `—` |

## Finding lines

The scratchpad files this skill writes hold findings as **finding lines**: severity, source, rule, the file(s) where it applies, the problem, and the proposed solution, on one line.

The **ledger**, `<scratchpad>/review-fix-ledger.md`, holds one finding line per finding, prefixed with its round and group. A fixed finding also carries its **applied fix**: what changed, and in which round. When a later round re-raises a finding (Fix twice, Flip), its existing entry moves to the new group, so every finding stays one entry. The Fix-twice and Flip rules are checked against it.

## 1. Pin the inputs

Resolve the fixed point (`git rev-parse <fixed-point>`) and read the spec. A spec given in the conversation is written to `<scratchpad>/review-fix-spec.md`, so `/code-review` can take it as a path.

Done when the fixed point resolves and the spec is a number or a path.

## 2. Review

Run `/code-review` with these arguments:

- **Round 1**: the fixed point, and the spec source.
- **Round 2 and later**: the previous round's pre-fix commit as the fixed point, and `<scratchpad>/review-fix-round-<n-1>.md` (the previous round's fixed findings) as the spec. The Spec axis checks that each fix did what its finding asked; the Standards axis checks only the code the fixes added. Tell it this spec replaces any issue the commits reference.
- **Every round**: paste the [Severity](#severity) section and ask for one severity tag per finding, and for each finding's citation: the doc and rule, or the baseline smell, on the Standards axis; the quoted spec line on the Spec axis.

Done when every finding of the round carries a severity tag and its citation.

## 3. Sort

Apply the two rules, then the table, to every finding of the round, give it its [source and rule](#source-and-rule), and add it to the ledger.

Done when every finding of the round sits in the ledger in exactly one group, with its source and rule.

## 4. Fix

Record `git rev-parse HEAD` as this round's **pre-fix commit**, then fix every finding sorted as fixed, and update any doc the fix makes stale (walk `docs/AGENTS.md`).

Group the findings by the files they touch, joining any two groups that share a file. Under 3 groups, fix them yourself one after another. With 3 or more groups, fix them in parallel: one sub-agent per group, all in this checkout. Each sub-agent gets its findings, its files, the standards they cite, and the instruction to update any doc its fix makes stale; it edits only its own files and leaves every change uncommitted for the round commit.

Then run `make check`. Repair what a fix broke. A fix that cannot make `make check` pass is reverted, and its finding moves to Needs a decision; it no longer counts as fixed.

Commit once: `fix(<scope>): address review round <n>`. Write the round's fixed findings as finding lines to `<scratchpad>/review-fix-round-<n>.md`, and record each one's applied fix in the ledger.

Done when `make check` passes, the round has one commit, `review-fix-round-<n>.md` lists every finding it fixed, and each carries its applied fix in the ledger; or the round fixed nothing and has neither.

## 5. Next round or stop

Run another round from step 2 when this round fixed at least one High, no High sits in Needs a decision, and the round cap is not reached. Otherwise stop: no High is left to fix, a High waits on the user (a choice, a clarification, or a Fix-twice or Flip repeat), or the cap is reached.

When the round cap stopped the loop, every High that last round fixed is **unchecked**: no round is left to re-review its fix. Each one goes to **Unchecked high**, its fix left in the code. A stop on a decision sends nothing there: the Highs this round fixed stay in Fixed.

Done when step 2 has started the next round, or the stop condition holds.

## 6. Report

Write the report to `<scratchpad>/review-fix-report.md` in GitHub markdown and return it. Every ledger entry is one row, in the table of its final group. Parts in this order, empty ones left out:

1. **Questions for you**, only when Needs a decision holds findings: one numbered question per such finding (`Q1`, `Q2`…) stating what is undecided, 2–3 lettered options, and the recommended one, so the user can answer "Q1: b".
2. `## Not fixed yet`: the tables **Needs a decision**, **Follow-up**, **Skipped**, each under a `### <table> (<count>)` heading.
3. `## Fixed`: the tables **Unchecked high** and **Fixed**, each under a `### <table> (<count>)` heading.
4. `## Dismissed (<count>)`: the **Dismissed** table.
5. One closing line counting the rounds run and the findings fixed.

Every table is shown in full; none is collapsed.

Every table has the columns **Severity · Source · Rule · Finding · Where**, then one fix column:

| Table | Fix column | Holds |
|---|---|---|
| Fixed | Applied fix | what changed, prefixed with its round: `R1: …` |
| Unchecked high | Applied fix | `⚠️ unchecked`, then what changed |
| Dismissed | Applied fix | the one-line reason it was dismissed |
| Needs a decision | Recommended fix | `see Q<n>`; for Fix twice, which rounds' fixes did not take; for Flip, both directions |
| Follow-up | Recommended fix | the fix, standing on its own, so the row can be copied into an issue |
| Skipped | Recommended fix | the fix, for anyone who takes it up |

Cells:

- **Finding**: the problem in one sentence.
- **Rule**: a Standard links its doc on GitHub, `[<file>.md › <rule>](https://github.com/marcinparda/cockpit/blob/<branch>/<path>#<heading-anchor>)`, `<branch>` being `git branch --show-current`, the anchor left off when the rule has no heading; a Spec quotes its line; Other names the smell, or `—`.
- **Where**: the file(s) and symbol, in backticks.
- A `|` inside a cell is written `\|`.

Issues are created by the user, from the Follow-up rows. The weekly follow-up triage run (`docs/agents/weekly-followup-triage.md`) tracks rows left open after the merge and asks about them; this skill does not change.

Done when every ledger entry appears as exactly one row, every Needs-a-decision row has its question, and every unchecked High sits in Unchecked high.
