#!/usr/bin/env bash
# Standards check: gitleaks finds no secret in the working tree (default rules, no config).
set -euo pipefail

gitleaks dir --no-banner --redact .
