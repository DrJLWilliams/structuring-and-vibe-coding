#!/usr/bin/env bash
# ADDED (code-audit skill): Docker on Windows needs D:/-style paths; normalize when cygpath exists (Git Bash).
win() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf %s "$1"; fi; }
[ -n "${SA_REPO:-}" ] && SA_REPO="$(win "$SA_REPO")"
[ -n "${SA_RUN:-}" ] && SA_RUN="$(win "$SA_RUN")"
# validate.sh ledger|findings  — runs the skill's validators in Linux (POSIX no-follow available)
K=ledger; [ "${1:-ledger}" = findings ] && K=findings
S="$(win "${SA_SKILL:-$(cd "$(dirname "$0")/../../vendor/security-audit" && pwd)}")"; O="${SA_RUN:?set SA_RUN to the run dir}"
if [ $K = ledger ]; then V=validate-coverage-ledger.cjs; F=coverage-ledger.json; else V=validate-findings.cjs; F=findings.json; fi
MSYS_NO_PATHCONV=1 docker run --rm --pull never --network none --read-only --cap-drop ALL --user 1000:1000 \
  -v "$S:/skill:ro" -v "$O:/run:ro" node:20 node /skill/$V /run/$F
