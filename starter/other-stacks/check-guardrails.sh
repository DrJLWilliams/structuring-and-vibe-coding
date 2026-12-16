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
# Only ever delete the exact files this script created.
NAMES="big build fmt lint cx"
for n in $NAMES; do
  [ ! -e "${TMP}_$n.$EXT" ] || { echo "${TMP}_$n.$EXT already exists. Move it and re-run."; exit 1; }
done
cleanup() { for n in $NAMES; do f="${TMP}_$n.$EXT"; git reset -q -- "$f" 2>/dev/null; rm -f "$f"; done; }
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

# 2. A clean, formatted file passes the whole hook (proves the checks aren't just always failing).
# The build test below reuses this same file name, so the only difference is the syntax error.
F="${TMP}_build.$EXT"; write "$F" "$CLEAN_SNIPPET"
[ -n "$FORMAT_FIX" ] && sh -c "$FORMAT_FIX \"$F\"" >/dev/null 2>&1
git add -f "$F"
if OUT=$(sh .githooks/pre-commit 2>&1); then record ok "A clean file passes the hook"
else record fail "A clean file passes the hook" "$(printf '%s' "$OUT" | grep 'COMMIT BLOCKED' | head -1)"; fi
# 3. A partly staged file is blocked (the checks read the working copy; git commits the staged one)
printf '%s\n' "$COMMENT unstaged edit" >> "$F"
if sh .githooks/pre-commit 2>&1 | grep -q "unstaged changes"; then record ok "A partly staged file is blocked"
else record fail "A partly staged file is blocked" "hook didn't report it"; fi
cleanup

# 4-7. Each check on its own. An empty check is a SKIP; a configured tool that isn't installed is a FAIL.
check_one() { # $1 = name, $2 = var name, $3 = command, $4 = snippet, $5 = file suffix
  F="${TMP}_$5.$EXT"; write "$F" "$4"
  if [ -z "$3" ]; then record skip "$1" "$2 not set: nothing checks this"
  elif ! command -v "${3%% *}" >/dev/null 2>&1; then record fail "$1" "'${3%% *}' is not installed or not on PATH"
  elif fails "$3 \"$F\""; then record ok "$1"
  else record fail "$1" "$3 passed it"; fi
  cleanup
}
check_one "Unformatted code is blocked" FORMAT_CHECK "$FORMAT_CHECK" "$UNFORMATTED_SNIPPET" fmt
check_one "Static analysis catches a real bug" LINT "$LINT" "${LINT_SNIPPET:-}" lint
check_one "Overly complex function is blocked" COMPLEXITY "$COMPLEXITY" "$COMPLEX_SNIPPET" cx
F="${TMP}_build.$EXT"; write "$F" "$BROKEN_SNIPPET"
if [ -z "$BUILD" ]; then record skip "Broken code fails the build" "BUILD not set"
elif fails "$BUILD"; then record ok "Broken code fails the build"
else record fail "Broken code fails the build" "$BUILD passed with a syntax error in $F"; fi

# 8. End-of-turn hook (Claude Code), with the broken file still present
HOOK=.claude/hooks/end-of-turn-check.sh
if [ -f "$HOOK" ]; then
  printf '{"stop_hook_active": false}' | CLAUDE_PROJECT_DIR=$PWD bash "$HOOK" >/dev/null 2>&1; s=$?
  [ $s -eq 2 ] && record ok "End-of-turn hook sends the AI back on errors" || record fail "End-of-turn hook sends the AI back on errors" "exit $s"
  printf '{"stop_hook_active": true}' | CLAUDE_PROJECT_DIR=$PWD bash "$HOOK" >/dev/null 2>&1; s=$?
  [ $s -eq 0 ] && record ok "End-of-turn hook never loops" || record fail "End-of-turn hook never loops" "exit $s"
else record skip "End-of-turn hook" "not installed"; fi
cleanup

# 9. Hook scripts keep LF line endings (CRLF breaks them under bash)
if grep -l $'\r' .githooks/pre-commit "$HOOK" 2>/dev/null | grep -q .; then
  record fail "Hook scripts use LF line endings" "add .gitattributes, then re-checkout"
else record ok "Hook scripts use LF line endings"; fi
# 10. The hook is actually wired into git
if [ "$(git config core.hooksPath)" = ".githooks" ]; then record ok "Git uses .githooks"
else record fail "Git uses .githooks" "run: git config core.hooksPath .githooks"; fi

# 11. Tests run and pass (the self-test can't invent a failing test for your project)
if [ -z "$TEST" ]; then record skip "Tests run and pass" "TEST not set"
elif sh -c "$TEST" >/dev/null 2>&1; then record ok "Tests run and pass ($TEST)"
else record fail "Tests run and pass" "$TEST failed"; fi

echo ""; echo "$PASS passed, $FAIL failed, $SKIP skipped"
[ $SKIP -eq 0 ] || echo "Each SKIP is a check that isn't protecting you yet. List them for the human."
[ $FAIL -eq 0 ]
