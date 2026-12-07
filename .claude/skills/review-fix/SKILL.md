---
name: review-fix
description: "Review a branch with /code-review, fix the findings a standard or the spec dictates, and re-review the fixes in rounds until no High is left; returns a grouped report. Use when implement-issue or implement reaches its review step, or the user wants a branch reviewed and fixed."
---

Review the branch, fix what needs no discussion, re-review the fixes, and repeat. `$ARGUMENTS` names the **fixed point** (the base branch, `master` when not given) and the **spec source** (an issue number or a path). The output is the report in step 6; the caller decides where it goes.

Every review round runs `/code-review`. Everything this skill needs from it (severity tags, a narrower starting point, a different spec) goes in through its arguments.

## Severity

Every finding carries exactly one:

- **High**: wrong behaviour or a bug, a missed acceptance criterion, a hard violation of a written standard, a security problem, or a broken contract (API shape, types, tests that pass but test nothing).
- **Medium**: a judgement-call standard or smell with an obvious fix.
- **Low**: a nitpick (wording, ordering, style no linter catches).

## Sorting

Every finding goes to exactly one group. **In scope** means inside the spec's scope. **Dictated** means a standard or the spec already names the fix, so applying it takes no choice.

| Finding | Group | Causes another round? |
|---|---|---|
| In scope, dictated, High | fixed | yes |
| In scope, dictated, Medium | fixed | no |
| In scope, Low | **Accepted**: left in the code, reported | no |
| In scope, needs a choice (any severity) | **Needs a decision** | no |
| A real problem, outside the scope | **Follow-up** | no |
| Wrong | **Dismissed**, with a one-line reason | no |

Two rules come before the table, so the loop never goes in circles:

- **Fix once.** A finding is fixed automatically at most once. When a later round raises it again because the fix did not take, it moves to Needs a decision.
- **Flip.** A finding that undoes an earlier fix (extract, then inline) moves to Needs a decision, naming both directions and noting it went back and forth.

Keep a **ledger** in `<scratchpad>/review-fix-ledger.md`: one line per finding with its round, severity, group, file(s) and the proposed solution. The two rules are checked against it.

## 1. Pin the inputs

Resolve the fixed point (`git rev-parse <fixed-point>`) and the spec source. Read the root `Makefile` and the touched areas' `AGENTS.md` for the typecheck, lint and test commands of every project the diff touches.

Done when the fixed point resolves, the spec is read, and the check commands are written down.

## 2. Review

Run `/code-review` with these arguments:

- **Round 1**: the fixed point, and the spec source.
- **Round 2 and later**: the commit from before the previous round's fixes as the fixed point, and `<scratchpad>/review-fix-round-<n-1>.md` (the previous round's fixed findings) as the spec. The Spec axis checks that each fix did what its finding asked; the Standards axis checks only the code the fixes added. Tell it this spec replaces any issue the commits reference.
- **Every round**: paste the [Severity](#severity) section and ask for one severity tag per finding.

Done when every finding of the round carries a severity tag.

## 3. Sort

Apply the two rules, then the table, to every finding of the round, and add each one to the ledger.

On round 5, the last round, in-scope dictated High findings stay unfixed: no round is left to re-review their fixes. They go to **Unresolved high**.

Done when every finding of the round sits in the ledger in exactly one group.

## 4. Fix

Record `git rev-parse HEAD` as this round's **pre-fix commit**, then fix every finding sorted as fixed.

Group the findings by the files they touch, joining any two groups that share a file. Under 3 groups, fix them yourself one after another. With 3 or more groups, fix them in parallel: one sub-agent per group, all in this checkout. Each sub-agent gets its findings, its files, and the standards they cite; it edits only those files and commits nothing.

Then run typecheck, lint and the full suite for every touched project. Repair what a fix broke. A fix that cannot be made green is reverted, and its finding moves to Needs a decision.

Commit once: `fix(<scope>): address review round <n>`. Write the round's fixed findings, one line each, to `<scratchpad>/review-fix-round-<n>.md`.

Done when the checks pass and the round has one commit, or the round fixed nothing and has none.

## 5. Next round or stop

Run another round from step 2 only when this round fixed at least one High and fewer than 5 rounds have run. Otherwise stop.

Done when the loop has stopped.

## 6. Report

Write the report to `<scratchpad>/review-fix-report.md` and return it. Sections in this order, empty ones left out:

1. **Unresolved high**
2. **Needs a decision**
3. **Follow-up**
4. **Accepted**
5. **Dismissed**

Each finding is one line: severity, the file(s) where it applies, the problem, and the proposed solution. A Follow-up line stands on its own, so it can be copied into an issue as it is. A Dismissed line ends with its one-line reason. Close with one line counting the rounds run and the findings fixed. Issues are created by the user, from the Follow-up lines.

Done when every ledger entry not sorted as fixed appears in exactly one section.
