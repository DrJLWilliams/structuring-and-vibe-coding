#!/usr/bin/env bash
# ADDED (code-audit skill): Docker on Windows needs D:/-style paths; normalize when cygpath exists (Git Bash).
win() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf %s "$1"; fi; }
[ -n "${SA_REPO:-}" ] && SA_REPO="$(win "$SA_REPO")"
[ -n "${SA_RUN:-}" ] && SA_RUN="$(win "$SA_RUN")"
# pg-run.sh <agent-id> <sql-file-in-scratch> <label>
# Pipes a SQL file from the agent's scratch into its disposable Postgres container (ica-pg-<agent-id>,
# started with pg-start.sh <agent-id>) as superuser psql; the SQL may SET ROLE authenticated / set request.jwt.claims.
# Trusted host code captures output (<=256 KiB) to scratch/<label>.out.
AID="$1"; F="$2"; L="$3"
[[ "$AID" =~ ^[a-z0-9][a-z0-9_-]{0,63}$ && "$F" =~ ^[A-Za-z0-9._-]+$ && "$L" =~ ^[A-Za-z0-9_-]{1,40}$ ]] || { echo bad args; exit 2; }
S="${SA_RUN:?set SA_RUN to the run dir}/agents/$AID/scratch"; [ -f "$S/$F" ] || { echo no sql; exit 2; }
timeout 120 docker exec -i "ica-pg-$AID" psql -U supabase_admin -h localhost -d postgres -v ON_ERROR_STOP=0 -e < "$S/$F" 2>&1 | head -c 262144 > "$S/$L.out"
echo "captured scratch/$L.out ($(wc -c < "$S/$L.out") bytes)"; head -c 15000 "$S/$L.out"
