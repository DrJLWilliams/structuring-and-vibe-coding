#!/usr/bin/env bash
# ADDED (code-audit skill): Docker on Windows needs D:/-style paths; normalize when cygpath exists (Git Bash).
win() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf %s "$1"; fi; }
[ -n "${SA_REPO:-}" ] && SA_REPO="$(win "$SA_REPO")"
[ -n "${SA_RUN:-}" ] && SA_RUN="$(win "$SA_RUN")"
# Usage: sandbox.sh <agent-id> <harness-file-in-scratch> [<run-label>]
# Runs `node /scratch/<harness>` inside node:20 with:
#   --network none, read-only rootfs, target mounted read-only at /src with every
#   secret-bearing file (.env*, *.pem, *.crt, function.zip) masked by an empty file,
#   agent scratch mounted READ-ONLY (harness source only), all writes confined to
#   size-capped tmpfs (/work 64 MiB, /tmp 32 MiB), env -i with explicit allowlist,
#   512 MiB memory, 1 CPU, 128 pids, 50 MiB per-file, 120 s wall clock, no caps.
# Output: trusted HOST code captures stdout+stderr (truncated to 256 KiB) into
#   scratch/<run-label>.out, so the container never writes the host filesystem.
set -u
AID="$1"; H="$2"; LABEL="${3:-run}"
[[ "$AID" =~ ^[a-z0-9][a-z0-9_-]{0,63}$ ]] || { echo "bad agent id"; exit 2; }
[[ "$H" =~ ^[A-Za-z0-9._-]+$ ]] || { echo "harness must be a plain file name in scratch"; exit 2; }
[[ "$LABEL" =~ ^[A-Za-z0-9_-]{1,40}$ ]] || { echo "bad label"; exit 2; }
OUT="${SA_RUN:?set SA_RUN to the run dir}/agents/$AID/scratch"
[ -f "$OUT/$H" ] || { echo "harness not found in scratch"; exit 2; }
EMPTY="${SA_RUN:?set SA_RUN to the run dir}/.sandbox-empty"; : > "$EMPTY"
MASK=()
# UPDATED (2026-11-10): mask list is discovered, not hard-coded, so any new .env*/key/cert
# file (including copies inside .claude/worktrees) is hidden from the sandbox automatically.
while IFS= read -r f; do
  MASK+=(-v "$EMPTY:/src/${f#./}:ro")
done < <(cd "${SA_REPO:?set SA_REPO to the target repo}" && find . \( -name node_modules -o -name .git \) -prune -o -type f   \( -name '.env*' -o -name '*.pem' -o -name '*.key' -o -name '*.crt' -o -name '*.p12' -o -name 'function.zip' -o -name '*service-account*.json' \) -print)
NAME="ica-$AID-$$"
MSYS_NO_PATHCONV=1 timeout --kill-after=5 120 docker run --rm --name "$NAME" --pull never --network none --read-only \
  --tmpfs /work:rw,size=64m,mode=1777 --tmpfs /tmp:rw,size=32m,mode=1777 \
  --memory 512m --memory-swap 512m --cpus 1 --pids-limit 128 \
  --ulimit fsize=52428800:52428800 --ulimit nofile=256:256 --cap-drop ALL --security-opt no-new-privileges \
  --user 1000:1000 --entrypoint /usr/bin/env \
  -v "${SA_REPO}:/src:ro" "${MASK[@]}" -v "$OUT:/scratch:ro" -w /work \
  node:20 -i PATH=/usr/local/bin:/usr/bin:/bin HOME=/work NODE_ENV=test CI=1 node "/scratch/$H" 2>&1 | head -c 262144 > "$OUT/$LABEL.out"
RC=${PIPESTATUS[0]}
docker rm -f "$NAME" >/dev/null 2>&1
echo "exit=$RC; output captured by host in scratch/$LABEL.out ($(wc -c < "$OUT/$LABEL.out") bytes)"
cat "$OUT/$LABEL.out" | head -c 20000
