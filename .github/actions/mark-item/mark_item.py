#!/usr/bin/env python3
"""Append a done / left-as-is / won't-fix mark to an open item in a PR description or comment.

The only way marks are written (weekly follow-up triage run, local and pickup sessions alike).
It appends the mark right after the item's exact text and changes nothing else, so a table row
stays valid. It does nothing when the item already has a mark, and refuses when the text's
author is not the bot account, or when the item's text is missing or matches more than once.
GitHub calls use the REST API through `gh api`.
Docs: docs/agents/weekly-followup-triage.md

Usage: mark_item.py <location> <kind> <issue> --text <exact item text> [--repo owner/name]
  <location>  pr:<number> (the PR description) or comment:<id> (a PR conversation comment)
  <kind>      done | left-as-is | wont-fix
  <issue>     the weekly issue (or the item's own issue) the mark links
Env: GH_TOKEN, BOT_LOGIN (default WalleMP), GITHUB_REPOSITORY (default for --repo)
Exit: 0 marked or already marked, 1 refused, 2 bad usage
"""

import argparse
import json
import os
import subprocess
import sys

MARKS = {
    "done": " - done ✅ (#{issue})",
    "left-as-is": " - done ✅ (left as is, #{issue})",
    "wont-fix": " - won't fix 🚫 (#{issue})",
}
# What every mark starts with, up to its issue number: derived, so a changed mark text needs one edit.
MARK_PREFIXES = tuple(sorted({mark.split("(")[0].rstrip() for mark in MARKS.values()}))


class Refused(Exception):
    pass


def gh_api(*args: str, stdin: str | None = None) -> dict:
    result = subprocess.run(["gh", "api", *args], input=stdin, capture_output=True, text=True)
    if result.returncode != 0:
        raise Refused(f"gh api failed: {result.stderr.strip()}")
    try:
        return json.loads(result.stdout) if result.stdout.strip() else {}
    except ValueError as error:
        raise Refused(f"gh api returned invalid JSON: {error}") from error


def apply_mark(body: str, text: str, mark: str) -> str | None:
    """Return the body with the mark appended, or None when the item is already marked."""
    if not text.strip():
        raise Refused("the item text is empty")
    count = body.count(text)
    if count == 0:
        raise Refused("the item text is not in the body")
    if count > 1:
        raise Refused(f"the item text matches {count} times; pass more of the line to make it unique")
    end = body.index(text) + len(text)
    if body[end:].startswith(MARK_PREFIXES):
        return None
    return body[:end] + mark + body[end:]


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("location")
    parser.add_argument("kind", choices=sorted(MARKS))
    parser.add_argument("issue", type=int)
    parser.add_argument("--text", required=True)
    parser.add_argument("--repo", default=os.environ.get("GITHUB_REPOSITORY", ""))
    args = parser.parse_args(argv)
    bot = os.environ.get("BOT_LOGIN", "WalleMP")
    kind, _, ident = args.location.partition(":")
    if kind not in ("pr", "comment") or not ident.isdigit() or "/" not in args.repo:
        print("location must be pr:<number> or comment:<id>, and --repo owner/name is required", file=sys.stderr)
        return 2
    path = (
        f"repos/{args.repo}/pulls/{ident}" if kind == "pr" else f"repos/{args.repo}/issues/comments/{ident}"
    )
    try:
        item = gh_api(path)
        if not isinstance(item, dict) or (item.get("user") or {}).get("login") != bot:
            raise Refused(f"the text's author is not {bot}")
        new = apply_mark(item.get("body") or "", args.text, MARKS[args.kind].format(issue=args.issue))
        if new is None:
            print("Already marked: nothing to do.")
            return 0
        gh_api("--method", "PATCH", path, "--input", "-", stdin=json.dumps({"body": new}))
    except Refused as error:
        print(f"mark_item: refused: {error}", file=sys.stderr)
        return 1
    print(f"Marked {args.location} as {args.kind} (#{args.issue}).")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
