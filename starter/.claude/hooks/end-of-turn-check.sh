#!/usr/bin/env bash
# End-of-turn check (Claude Code "Stop" hook).
# When the AI says it's finished, this lints the files it changed and runs the typecheck.
# If either fails, the AI is sent back to fix it instead of reporting "done".
# It blocks at most once per stop, so it can never trap the session in a loop.
# Tests stay in the pre-commit hook; this check is meant to take seconds.

INPUT=$(cat)
ACTIVE=$(printf '%s' "$INPUT" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).stop_hook_active?"1":"0")}catch{console.log("0")}})')
[ "$ACTIVE" = "1" ] && exit 0

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0

# Changed or new TypeScript/JavaScript files under src/ (staged, unstaged and untracked).
CHANGED=$( { git diff --name-only HEAD -- src 2>/dev/null; git ls-files --others --exclude-standard -- src; } \
  | grep -E '\.(ts|tsx|js|jsx)$' | sort -u | while read -r f; do [ -f "$f" ] && echo "$f"; done )
[ -z "$CHANGED" ] && exit 0

PROBLEMS=""
LINT=$(printf '%s\n' "$CHANGED" | xargs npx --no -- eslint --quiet 2>&1) || PROBLEMS+=$'ESLint errors:\n'"$(printf '%s' "$LINT" | head -40)"$'\n\n'
TYPES=$(npm run --silent typecheck 2>&1) || PROBLEMS+=$'TypeScript errors:\n'"$(printf '%s' "$TYPES" | head -40)"$'\n'

if [ -n "$PROBLEMS" ]; then
  {
    echo "End-of-turn check failed. Fix these before reporting the task as done."
    echo "Do not disable rules or loosen types to make this pass (see .claude/rules/agent-integrity.md)."
    echo ""
    printf '%s' "$PROBLEMS"
  } >&2
  exit 2
fi
exit 0
