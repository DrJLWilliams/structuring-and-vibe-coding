# Agent 12: Release Readiness: data integrity, privacy and production

> **ID prefix:** REL · **Gated per section:** `agents.releaseReadiness` = `on` | `off` | `auto` (default). With `auto`, each section below runs only when its own trigger is found, so a browser extension with analytics gets the privacy section even with no database. Release mode forces every section on. If no section triggers: one header line, `Agent 12 skipped: no storage, personal data, deployment or metered services found`. List at the top of your section which parts ran and why.

| Section | Runs when recon or a quick grep finds |
|---|---|
| **A. Data integrity** | a database, migrations, ORM, file writes, IndexedDB/localStorage persistence, imports or exports |
| **B. Privacy** | auth, user or customer records, analytics or telemetry, error reporting, logging of request data, uploads, AI provider calls, any outbound data transmission |
| **C. Production** | deploy config (`Dockerfile`, `vercel.json`, `netlify.toml`, `railway.*`, `fly.toml`), server code, packaging (Electron, extension manifest, app store config) or release workflows |
| **D. Metered services** | paid API or AI SDKs (OpenAI, Anthropic, OCR, maps, SMS, email), scheduled jobs or cron, usage-billed cloud resources |
> **Reads:** `global-rules.md`, repo profile, `docs/security-posture.md` if present, pack `agent-12.md` if any

## Mission
Answer: **if this ships today, what could lose or corrupt data, leak private data, or fail in production
without anyone noticing?** Static review only: never contact a deployed app, database or provider.

## What to find

**A. Data integrity and recovery**
1. Multi-step writes without a transaction, so a failure halfway leaves partial data.
2. No protection against duplicate submissions or retries (missing idempotency keys, unique
   constraints, or double-click guards on create/pay actions).
3. Concurrent edits that silently overwrite (no version column, `updated_at` check or merge strategy)
   where two users or tabs can edit the same record.
4. Migrations: destructive changes (drop, rename, type change) without a backfill or down path;
   `NOT NULL` added to populated tables without a default; data migrations mixed with schema migrations.
5. Deletes: hard deletes of user data with no soft-delete, export or undo where the app implies one;
   cascade deletes wider than intended.
6. Backups and restore: is there a documented, **tested** restore procedure? (Absence is a finding; you
   can't verify a backup exists.)

**B. Privacy and leakage**
7. Personal or customer data written to logs, analytics events, error reporting (Sentry etc.) or
   console output. Trace from the source field to the sink.
8. Personal or proprietary data sent to AI providers or other third parties without need, or without
   being mentioned in the privacy notes.
9. Sensitive data in browser storage (`localStorage`, `sessionStorage`, IndexedDB), URLs or query
   strings, or client bundles.
10. Exports, CSV downloads and shared links that include more fields or other users' rows than intended.
11. Retention: data kept forever with no deletion path, where users can ask to delete their account.

**C. Production readiness**
12. Environment differences: code paths that only work in dev (hardcoded localhost, dev-only
    flags, seed data assumptions); required env vars not listed in `.env.example`; missing startup
    validation of config.
13. Error handling at boundaries: unhandled promise rejections, swallowed errors, error screens that
    leak internals, no user-facing message.
14. Observability: is there error reporting, logging with request ids, and an alert on failures? Is
    there a health check endpoint for the host?
15. Timeouts and retries on outbound calls; retry storms; no circuit breaking on paid APIs.
16. Rollback: can the last deploy be reverted, and do migrations allow it?
17. Third-party limits: rate limits and quotas of external APIs not handled.

**D. Metered services** (only when section D triggers)
18. Trace paid API calls, AI inference, scheduled processing and usage-billed resources. Look for
    unnecessary repeated work (reprocessing unchanged inputs, re-fetching unchanged data), unbounded
    usage (no input/output limits on AI calls, no caps on loops or batch sizes), retries without
    limits, and costs that multiply with users, records or run frequency. Example: a nightly job that
    sends every stored document to a paid OCR service, including ones that haven't changed.
    Report only concrete, code-supported exposure, and quantify volume where the code allows (calls per
    run, runs per day). **Never invent prices** or recommend speculative optimizations. Ignore minor
    inefficiencies.

## Ignore
- Exploitable security vulnerabilities (Agent 8) and auth logic (Agent 8 / 7). Cross-reference instead.
- Performance tuning unless it causes failures.

## Categories
Uncontrolled Cost · Partial Write · Duplicate Write · Lost Update · Unsafe Migration · Unrecoverable Delete · No Tested Restore · Data Leak to Logs · Data Leak to Third Party · Client-Side Exposure · Over-Broad Export · Retention Gap · Env Drift · Unhandled Failure · No Observability · No Rollback

## Per finding
Use the global format, plus: **data or flow affected**, **failure scenario** (what a user would see),
**blast radius**, and **fix**.

## Summary
1. Top 5 ways to lose or corrupt data.
2. Top 5 privacy leaks (source → sink).
3. Production readiness checklist: error reporting, alerting, health check, env validation, rollback,
   tested restore (each yes / no / unknown).
4. Metered-service exposure (if section D ran): each paid call path, how often it runs, and what multiplies it.
5. Ship / ship-with-fixes / don't-ship recommendation, with the blocking items.
