#!/usr/bin/env bash
# Claude Code "Stop" hook for non-JS projects: when the AI says it's done, check the files it
# changed (format, static analysis, size, complexity) and that the project still builds. On
# failure, exit 2 sends the AI back to fix it instead of reporting "done".
# Uses the same .githooks/guardrails.conf. Does nothing when no source file changed.
INPUT=$(cat)
# Never loop: if this hook already sent the AI back once this turn, let it stop.
if printf '%s' "$INPUT" | grep -q '"stop_hook_active": *true'; then exit 0; fi

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
. .githooks/guardrails.conf
[ -f .githooks/guardrails.local.conf ] && . .githooks/guardrails.local.conf

PATTERN=$(printf '%s' "$SOURCE_EXT" | sed 's/ /|/g')
CHANGED=$( { git diff --name-only --diff-filter=ACM HEAD 2>/dev/null; \
  git ls-files --others --exclude-standard; } | grep -E "\.($PATTERN)\$" | sort -u)
if [ -n "${INCLUDE_PATHS:-}" ]; then CHANGED=$(printf '%s\n' "$CHANGED" | grep -E "$INCLUDE_PATHS"); fi
[ -n "$CHANGED" ] || exit 0   # nothing to check: don't spend a build on a docs-only turn

PROBLEMS=""
for cmd in "$FORMAT_CHECK" "$LINT" "$COMPLEXITY"; do
  [ -n "$cmd" ] || continue
  if ! command -v "${cmd%% *}" >/dev/null 2>&1; then
    PROBLEMS+="'${cmd%% *}' is not installed or not on PATH (tell the human; don't work around it)"$'\n'; continue
  fi
  # shellcheck disable=SC2086
  OUT=$(printf '%s\n' "$CHANGED" | tr '\n' '\0' | xargs -0 $cmd 2>&1) || PROBLEMS+="$cmd:"$'\n'"$(printf '%s' "$OUT" | head -n 30)"$'\n'
done
while IFS= read -r f; do
  limit=$(awk -v f="$f" '$1 == f { print $2 }' .githooks/long-files.txt 2>/dev/null); limit=${limit:-$MAX_FILE_LINES}
  n=$(wc -l < "$f"); [ "$n" -le "$limit" ] || PROBLEMS+="$f has $n lines (max $limit)"$'\n'
done <<< "$CHANGED"
if [ -n "$BUILD" ]; then
  OUT=$(sh -c "$BUILD" 2>&1) || PROBLEMS+="Build failed ($BUILD):"$'\n'"$(printf '%s' "$OUT" | tail -n 30)"$'\n'
fi

if [ -n "$PROBLEMS" ]; then
  printf 'Not done yet. Fix these before finishing:\n%s' "$PROBLEMS" >&2
  exit 2
fi
exit 0
