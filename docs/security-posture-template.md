# Security posture (template)

One file that says how your app is protected today, what's planned, and what changed.
Update it every time a security-relevant change lands. Your AI assistant should read it before
touching auth, data access or secrets.

## Current posture

| Concern | Mechanism | Where in the code |
|---|---|---|
| User authentication | e.g. hosted auth provider, signed sessions, MFA available | `src/domains/auth/…` |
| Transport encryption | HTTPS forced, HSTS header in production | middleware file |
| Data isolation between users or teams | every query filters by owner/workspace id, membership checked before read/write | `src/domains/*/queries.ts` |
| Database row-level security | RLS enabled on every table (deny-all baseline until policies exist) | migration file |
| Stored third-party API keys | encrypted at rest (e.g. AES-256-GCM), versioned master key | `src/…/encryption.ts` |
| Server secrets | environment variables only, never logged, never in the client bundle | `.env.example` |
| Scheduled jobs / cron endpoints | bearer-token check on every call | `src/shared/cron/auth.ts` |
| Webhooks | signature verified before any write | webhook route |

## Planned hardening

| Item | Why it matters | When |
|---|---|---|
| e.g. per-table RLS policies | today only server code can read; needed before any client-side queries | before feature X |
| e.g. audit log table | who changed what, tamper-evident | before paying customers |
| e.g. MFA required for admins | admin accounts are the highest-value target | before launch |

## Change log

| Date | Change | Commit / PR |
|---|---|---|
| YYYY-MM-DD | Enabled RLS on all tables | `abc1234` |
