#!/usr/bin/env bash
# Proves each guardrail actually fails when it should, using throwaway files it deletes afterwards.
# Run from the project root:  bash .githooks/check-guardrails.sh
# A guardrail that has never failed hasn't been tested.
set -u
CONF=.githooks/guardrails.conf
[ -f "$CONF" ] || { echo "Run from the project root (no $CONF here)."; exit 1; }
. "$CONF"
[ -f .githooks/guardrails.local.conf ] && . .githooks/guardrails.local.conf
if ! git diff --cached --quiet; then
  echo "You have staged changes. Commit or unstage them first; this test stages its own files."; exit 1
fi

EXT=${SOURCE_EXT%% *}
DIR=${SAMPLE_DIR:-.}
TMP="$DIR/guardrail_selftest"
PASS=0; FAIL=0; SKIP=0
record() { # $1 ok|fail|skip, $2 name, $3 detail
  case $1 in ok) PASS=$((PASS+1)); echo "PASS  $2";; skip) SKIP=$((SKIP+1)); echo "SKIP  $2  ($3)";;
    *) FAIL=$((FAIL+1)); echo "FAIL  $2  ($3)";; esac
}
cleanup() { git reset -q -- "$TMP"_* 2>/dev/null; rm -f "$TMP"_*; }
trap cleanup EXIT
write() { printf '%b\n' "$2" > "$1"; }
fails() { sh -c "$1" >/dev/null 2>&1 && return 1 || return 0; }  # true if the command fails

# 1. File-size cap, through the real pre-commit hook
F="${TMP}_big.$EXT"
{ for i in $(seq 1 "$MAX_FILE_LINES"); do echo "$COMMENT line $i"; done; printf '%b\n' "$CLEAN_SNIPPET"; } > "$F"
[ -n "$FORMAT_FIX" ] && sh -c "$FORMAT_FIX \"$F\"" >/dev/null 2>&1
git add -f "$F"
OUT=$(sh .githooks/pre-commit 2>&1)
if printf '%s' "$OUT" | grep -q "lines (max"; then record ok "File over $MAX_FILE_LINES lines is blocked"
else record fail "File over $MAX_FILE_LINES lines is blocked" "hook didn't report it"; fi
cleanup

# 2. A clean, formatted file passes the whole hook (proves the checks aren't just always failing)
F="${TMP}_clean.$EXT"; write "$F" "$CLEAN_SNIPPET"
[ -n "$FORMAT_FIX" ] && sh -c "$FORMAT_FIX \"$F\"" >/dev/null 2>&1
git add -f "$F"
if OUT=$(sh .githooks/pre-commit 2>&1); then record ok "A clean file passes the hook"
else record fail "A clean file passes the hook" "$(printf '%s' "$OUT" | grep 'COMMIT BLOCKED' | head -1)"; fi
cleanup

# 3-5. Each check on its own
F="${TMP}_fmt.$EXT"; write "$F" "$UNFORMATTED_SNIPPET"
if [ -z "$FORMAT_CHECK" ]; then record skip "Unformatted code is blocked" "FORMAT_CHECK not set"
elif fails "$FORMAT_CHECK \"$F\""; then record ok "Unformatted code is blocked"
else record fail "Unformatted code is blocked" "$FORMAT_CHECK passed it"; fi
cleanup
F="${TMP}_cx.$EXT"; write "$F" "$COMPLEX_SNIPPET"
if [ -z "$COMPLEXITY" ]; then record skip "Overly complex function is blocked" "COMPLEXITY not set"
elif fails "$COMPLEXITY \"$F\""; then record ok "Overly complex function is blocked"
else record fail "Overly complex function is blocked" "$COMPLEXITY passed it"; fi
cleanup
F="${TMP}_broken.$EXT"; write "$F" "$BROKEN_SNIPPET"
if [ -z "$BUILD" ]; then record skip "Broken code fails the build" "BUILD not set"
elif fails "$BUILD"; then record ok "Broken code fails the build"
else record fail "Broken code fails the build" "$BUILD passed with a syntax error in $F"; fi

# 6. End-of-turn hook (Claude Code), with the broken file still present
HOOK=.claude/hooks/end-of-turn-check.sh
if [ -f "$HOOK" ]; then
  printf '{"stop_hook_active": false}' | CLAUDE_PROJECT_DIR=$PWD bash "$HOOK" >/dev/null 2>&1; s=$?
  [ $s -eq 2 ] && record ok "End-of-turn hook sends the AI back on errors" || record fail "End-of-turn hook sends the AI back on errors" "exit $s"
  printf '{"stop_hook_active": true}' | CLAUDE_PROJECT_DIR=$PWD bash "$HOOK" >/dev/null 2>&1; s=$?
  [ $s -eq 0 ] && record ok "End-of-turn hook never loops" || record fail "End-of-turn hook never loops" "exit $s"
else record skip "End-of-turn hook" "not installed"; fi
cleanup

# 7. Hook scripts keep LF line endings (CRLF breaks them under bash)
if grep -l $'\r' .githooks/pre-commit "$HOOK" 2>/dev/null | grep -q .; then
  record fail "Hook scripts use LF line endings" "add .gitattributes, then re-checkout"
else record ok "Hook scripts use LF line endings"; fi
# 8. The hook is actually wired into git
if [ "$(git config core.hooksPath)" = ".githooks" ]; then record ok "Git uses .githooks"
else record fail "Git uses .githooks" "run: git config core.hooksPath .githooks"; fi

echo ""; echo "$PASS passed, $FAIL failed, $SKIP skipped"
[ $FAIL -eq 0 ]
