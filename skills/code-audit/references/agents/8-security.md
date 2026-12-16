# Agent 8: Security audit (Cloudflare `security-audit` skill)

> **Run by the orchestrator itself**, never as a subagent. The skill spawns hunters and verifiers, and a subagent cannot spawn agents.
> **Vendored skill:** `$SKILL/vendor/security-audit/` (MIT, pinned upstream commit in its `UPSTREAM.md`).
> **Harness:** `$SKILL/scripts/security/` (Docker sandboxes, validators, run-to-run diff). It was generalized from a production app's first security run.

## Profile (depth)

| User wording | Skill profile |
|---|---|
| default, "security audit" | **quick**: one hunter wave, one critic, one verifier per candidate. About 50 agents. **Partial coverage:** the report lists the deferred units, and a quick ledger never implies "the rest is fine". |
| "full security" | **standard**: repeated waves until the coverage critic is clean, plus independent verification. Several times the cost; **say so before starting**. |
| "deep security" | **deep**: only when explicitly asked. |

The profile's `securityProfile` sets the default. Record the profile used in `run-metadata.json`.

## Rules (non-negotiable)

1. **Audit only.**
   - Never fix anything, commit or deploy.
   - Write only to `SA_RUN` and `OUTDIR`.
2. **Headless.** No browser, no GUI.
3. **No production.**
   - Never contact the app's deployed domains or any provider: database, auth, hosting, payments, cloud.
   - Anything that needs credentials or production access is **skipped and listed as skipped**: live endpoints, migrations applied in production, hosting env vars, auth token templates, provider key status.
4. **No secret values** anywhere. Cite file:line only, and run the secret scan in step 8.
5. **Degrade, don't block.**
   - If Docker or the images are missing, mark the step **`UNAVAILABLE`** loudly in the full report and the history row, then continue.
   - **Never `docker pull` without asking.**
6. **Model pinning.** Dispatch every hunter, critic and verifier with `Agent(subagent_type="general-purpose", model=<subagentModel>, …)`. Each result JSON carries a top-level `"model"` receipt, which the builders demand.
7. **Concurrency.** No more than **20** subagents running at once, counting the main agents (1A–7, 10–12) that are still running.

## Steps

### 0. Preflight

```bash
docker info >/dev/null 2>&1 && echo docker-ok
docker image inspect node:20 >/dev/null 2>&1 && echo node20-ok
docker image inspect "${SA_PG_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.016}" >/dev/null 2>&1 && echo pg-ok   # only if layout.migrationsDir is Supabase/Postgres
docker ps --filter name=ica- -q        # must be empty (no leftover sandboxes)
node "$SKILL/scripts/security/check-upstream.cjs"   # vendored skill still has the sections the builders quote
```

- If Postgres or `migrationsDir` is missing, run without the DB sandbox, keep DB findings at `needs_validation`, and say so.
- If `check-upstream` reports INCOMPATIBLE, Agent 8 is `UNAVAILABLE (vendored skill changed; builders need updating)`.

### 1. Set up the run

```bash
PROJECT=<profile.project or repo folder name>
export SA_REPO="$REPO"                                          # Git Bash on Windows: scripts normalize to D:/ form
export SA_RUN="${SA_RUN_BASE:-$HOME/security-audit-skill}/$PROJECT/$RUN"   # OUTSIDE the repo (write isolation); the human can set SA_RUN_BASE
export SA_SKILL="$SKILL/vendor/security-audit"
export SA_PROFILE=quick                                         # or standard / deep
export SA_MIGRATIONS="<layout.migrationsDir>"                   # e.g. supabase/migrations
export SA_NO_CONTACT="<the app's prod domains>, <providers from recon: e.g. Supabase, Clerk, Railway, Stripe, AWS>"
export SA_NO_IMPORT="<server entry files that boot the app, e.g. server/index.js,server/routes.js>"
OUTDIR="<securityOutDir or <reportDir>/security>/audit-$RUN"    # add -2, -3 if it exists
mkdir -p "$SA_RUN" "$OUTDIR"
git -C "$REPO" rev-parse HEAD; git -C "$REPO" status --short     # record in run-metadata.json
```

Shell state does not persist between tool calls, so pass the `SA_*` variables inline on **every** harness call.

### 2. Run the skill

- Read `$SA_SKILL/SKILL.md` and follow its phases at the chosen profile:
  1. recon / `architecture.md`
  2. coverage-ledger hunting
  3. candidate validation
  4. `findings.json`
  5. record verification
  6. reports
- **Follow the skill's own text, not this summary.**
- **The previous run is the skill's prior run:** the newest other `<securityOutDir>/audit-*/`, with its `findings.json` and `coverage-ledger.json`. Carry prior confirmed records and unit status exactly as the skill describes. Write the carried records to `SA_RUN/prior-carry.md`; `build-hunter-prompt.cjs` inlines that file.
- **Units:** build `units.json` from **this** repo's recon (routes, handlers, migrations, functions). A pack's prior unit map is a starting point to refresh, never something to reuse blindly.

### 3. Harness scripts (reuse them, don't rebuild them)

| Script | Purpose |
|---|---|
| `sandbox.sh <agent-id> <harness.mjs> <label>` | Runs target code in node:20 with `--network none`, a read-only rootfs and the repo at `/src` read-only. **Every `.env*`, key, cert and service-account file is auto-discovered and masked.** It also uses `env -i`, tmpfs-only writes and resource caps. Output goes to `scratch/<label>.out`. |
| `pg-start.sh` / `pg-run.sh` / `pg-stop.sh <agent-id>` | A throwaway Postgres with no network, built from `SA_MIGRATIONS`. **Always stop it.** Put the migrations that fail to apply in `SA_RUN/pg-known-failures.txt`, so the verifier prompts mention them. |
| `promote.cjs` | Trusted promotion from scratch to artifacts. It refuses links and caps sizes. |
| `validate.sh ledger\|findings` | Runs the vendored validators inside Linux. Windows lacks no-follow opens, so they won't run natively. |
| `build-ledger.cjs <units.json>` | Seeds the coverage ledger, using `SA_PROFILE`. |
| `build-hunter-prompt.cjs <aid> <coverage_id…>` | Compiles a verbatim hunter prompt to `SA_RUN/agents/<aid>/PROMPT.md`. |
| `consolidate.cjs <aid>` | Merges a hunter's `result.json` into the ledger. |
| `build-verifier-prompts.cjs` | Writes one fresh verifier per candidate (`SA_DB_REGEX` picks the DB-sandbox ones). |
| `ingest-verifiers.cjs` | Merges verifier verdicts into `findings.json`. |
| `diff-findings.cjs <prev-dir> <new-dir>` | Writes the run-to-run diff (step 7). |
| `check-upstream.cjs` | The compatibility check from preflight. |

**Dispatching a hunter or verifier** (always pinned):

```
Agent(subagent_type="general-purpose", model="<subagentModel>", description="sec hunter <aid>",
      prompt="Read <SA_RUN>/agents/<aid>/PROMPT.md and follow it exactly. Your final message is the JSON object it specifies, including the top-level \"model\" receipt.")
```

Save the returned JSON verbatim to `SA_RUN/agents/<aid>/result.json`. Verifiers also write `scratch/result.json` themselves.

### 4. Validate

```bash
SA_RUN="$SA_RUN" bash "$SKILL/scripts/security/validate.sh" ledger
SA_RUN="$SA_RUN" bash "$SKILL/scripts/security/validate.sh" findings
```

Both must pass. If they fail, fix the run artifacts, **never** the validators.

### 5. Reports and deliverables

- Write `REPORT.md`, `FINDINGS-DETAIL.md` and `NEEDS-VALIDATION.md` per the skill's VALIDATION-AND-REPORTING rules. There is no template script; the original `build-reports.cjs` was run-specific and was intentionally not ported.
- Copy these into `OUTDIR`: `REPORT.md`, `FINDINGS-DETAIL.md`, `NEEDS-VALIDATION.md`, `findings.json`, `coverage-ledger.json`, `architecture.md` and `run-metadata.json` (with `profile` and `models` fields).

### 6. Known issues

For each item in the profile's or pack's known security issues, re-confirm it or mark it changed. A known issue that disappears counts as FIXED only if this run re-reviewed its file.

### 7. Diff against the previous run

```bash
PREV=$(ls -d "<securityOutDir>"/audit-*/ | grep -v "audit-$RUN" | sort | tail -1)
[ -n "$PREV" ] && node "$SKILL/scripts/security/diff-findings.cjs" "$PREV" "$OUTDIR"
```

The diff sorts findings into:
- 🆕 NEW
- ✅ FIXED (re-reviewed and gone)
- ↕️ severity changed
- ⏸️ NOT RE-CHECKED (outside coverage; **never** reported as fixed)
- still open

Put NEW and FIXED at the top of `REPORT.md` and of the user report.

### 8. Secret scan (before reporting)

Run `node "$SKILL/scripts/xmodel/secret-scan.mjs" "$OUTDIR" --repo "$REPO"`. It uses the same pattern set as the first run (`sk_live|sk_test|rk_live|AKIA|-----BEGIN|eyJhbGci`, long base64 and hex runs), plus an in-memory comparison against literal `.env` values that are never printed. **It must find 0.**

### 9. Clean up and hand off

- Confirm `docker ps --filter name=ica- -q` is empty.
- Give consolidation a **Security block** containing:
  - counts by severity (confirmed) plus the needs-validation count;
  - NEW / FIXED / CHANGED / NOT-RE-CHECKED counts;
  - the top 5 with file:line;
  - urgent items (exposed keys, unauthenticated admin);
  - what was skipped for lack of production access;
  - the path to `OUTDIR/REPORT.md`;
  - the model receipts summary.
