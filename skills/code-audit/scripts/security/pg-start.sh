#!/usr/bin/env bash
# ADDED (code-audit skill): Docker on Windows needs D:/-style paths; normalize when cygpath exists (Git Bash).
win() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf %s "$1"; fi; }
[ -n "${SA_REPO:-}" ] && SA_REPO="$(win "$SA_REPO")"
[ -n "${SA_RUN:-}" ] && SA_RUN="$(win "$SA_RUN")"
# Start a disposable Supabase Postgres (local image, no network, tmpfs data) and apply target migrations in order.
# Usage: pg-start.sh <name>   -> prints migration apply summary. Container stays up until pg-stop.
N="$1"; [[ "$N" =~ ^[a-z0-9-]{1,40}$ ]] || exit 2
MSYS_NO_PATHCONV=1 docker run -d --name "ica-pg-$N" --pull never --network none \
  --memory 1g --cpus 1 --pids-limit 256 --cap-drop ALL --cap-add CHOWN --cap-add SETUID --cap-add SETGID --cap-add DAC_OVERRIDE --cap-add FOWNER \
  --tmpfs /var/lib/postgresql/data:rw,size=512m --tmpfs /tmp:rw,size=64m --tmpfs /var/run/postgresql:rw,size=8m \
  -e POSTGRES_PASSWORD=sandbox-only -v "${SA_REPO:?set SA_REPO}/${SA_MIGRATIONS:-supabase/migrations}:/migrations:ro" \
  ${SA_PG_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.016} >/dev/null || exit 1
for i in $(seq 1 60); do docker exec "ica-pg-$N" pg_isready -U postgres -h localhost >/dev/null 2>&1 && break; sleep 2; done
sleep 3
MSYS_NO_PATHCONV=1 docker exec "ica-pg-$N" bash -c 'ok=0; bad=0; for f in $(ls /migrations/*.sql | sort); do if psql -U supabase_admin -h localhost -d postgres -v ON_ERROR_STOP=1 -q -f "$f" >/tmp/o 2>&1; then ok=$((ok+1)); else bad=$((bad+1)); echo "FAIL $(basename $f): $(grep -m1 ERROR /tmp/o | cut -c1-160)"; fi; done; echo "applied ok=$ok failed=$bad"'
