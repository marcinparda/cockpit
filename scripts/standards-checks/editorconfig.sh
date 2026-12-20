#!/usr/bin/env bash
# Standards check: every file follows .editorconfig (UTF-8, final newline, no trailing whitespace).
set -euo pipefail

editorconfig-checker
