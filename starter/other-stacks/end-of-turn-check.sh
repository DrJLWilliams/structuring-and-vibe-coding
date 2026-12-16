#!/usr/bin/env bash
# Claude Code "Stop" hook for non-JS projects: when the AI says it's done, check the files it
# changed (format, static analysis, size, complexity) and that the project still builds. On
# failure, exit 2 sends the AI back to fix it instead of reporting "done".
# Uses the same .githooks/guardrails.conf. Checks all uncommitted changes, not only the AI's.
# Does nothing when no source or build file changed.
INPUT=$(cat)
# Never loop: if this hook already sent the AI back once this turn, let it stop.
if printf '%s' "$INPUT" | grep -q '"stop_hook_active": *true'; then exit 0; fi

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
. .githooks/guardrails.conf
[ -f .githooks/guardrails.local.conf ] && . .githooks/guardrails.local.conf

PATTERN=$(printf '%s' "$SOURCE_EXT" | sed 's/ /|/g')
in_scope() { grep -E "\.($PATTERN)\$" | { if [ -n "${INCLUDE_PATHS:-}" ]; then grep -E "$INCLUDE_PATHS"; else cat; fi; }; }
# Every uncommitted change (the AI's and anyone else's), staged or not, plus new untracked files.
ALL=$( { git diff --name-only HEAD 2>/dev/null; git ls-files --others --exclude-standard; } | sort -u)
CHANGED=$( { git diff --name-only --diff-filter=ACMR HEAD 2>/dev/null; \
  git ls-files --others --exclude-standard; } | in_scope | sort -u)
BUILD_NEEDED=0
if printf '%s\n' "$ALL" | in_scope | grep -q .; then BUILD_NEEDED=1; fi
if [ -n "${BUILD_TRIGGERS:-}" ] && printf '%s\n' "$ALL" | grep -Eq "$BUILD_TRIGGERS"; then BUILD_NEEDED=1; fi
[ "$BUILD_NEEDED" = 1 ] || exit 0   # nothing to check: don't spend a build on a docs-only turn

PROBLEMS=""
for cmd in "$FORMAT_CHECK" "$LINT" "$COMPLEXITY"; do
  [ -n "$cmd" ] && [ -n "$CHANGED" ] || continue
  if ! command -v "${cmd%% *}" >/dev/null 2>&1; then
    PROBLEMS+="'${cmd%% *}' is not installed or not on PATH (tell the human; don't work around it)"$'\n'; continue
  fi
  # shellcheck disable=SC2086
  OUT=$(printf '%s\n' "$CHANGED" | tr '\n' '\0' | xargs -0 $cmd 2>&1) || PROBLEMS+="$cmd:"$'\n'"$(printf '%s' "$OUT" | head -n 30)"$'\n'
done
while IFS= read -r f; do
  limit=$(awk -v f="$f" '$1 == f { print $2 }' .githooks/long-files.txt 2>/dev/null); limit=${limit:-$MAX_FILE_LINES}
  n=$(wc -l < "$f"); [ "$n" -le "$limit" ] || PROBLEMS+="$f has $n lines (max $limit)"$'\n'
done < <(printf '%s\n' "$CHANGED" | grep .)
if [ -n "$BUILD" ]; then
  OUT=$(sh -c "$BUILD" 2>&1) || PROBLEMS+="Build failed ($BUILD):"$'\n'"$(printf '%s' "$OUT" | tail -n 30)"$'\n'
fi

if [ -n "$PROBLEMS" ]; then
  printf 'Not done yet. Fix these before finishing:\n%s' "$PROBLEMS" >&2
  exit 2
fi
exit 0
