# Project guidelines for AI coding assistants

## Project facts (edit these)

- **What this is:** <one sentence>
- **Stack:** <e.g. React + TypeScript + Vite, Supabase, deployed on X>
- **Commands:** `npm run dev` · `npm run lint` · `npm run typecheck` · `npm test`
- **Where code goes:** bulletproof-react layout: `src/domains/<feature>/` for feature code, `src/shared/` for code used by 2+ features, `src/app/` for routes and providers. Imports flow shared → domains → app. See `.claude/rules/architecture.md`.

## Hard rules (non-negotiable)

1. **Zero ESLint errors, zero type errors, all tests passing** before you say a task is done. Run them; don't assume.
2. **Max 300 lines per file.** If a file is approaching the limit, split it by responsibility before adding more.
3. **Search before you write.** Look for an existing helper, hook, type or constant first. Reuse it.
4. **Fix at the source.** If a fix needs the same change in several places, stop: a single source of truth is missing. Consolidate first, then fix once.
5. **Calculate once, display everywhere.** No business math in UI components. See `.claude/rules/single-source-of-truth.md`.
6. **Don't over-engineer.** Only change what was asked. Three similar lines beat a premature abstraction.
7. **Never print, log or commit secrets.** Check that an env var is *set*; never echo its value.
8. **Never bypass the pre-commit hook** (`--no-verify`) unless the human explicitly says so.
9. **Stage files by name.** Never `git add .` or `git add -A`.
10. **Log a bug before fixing it**, and if something "regressed", search git history for the old fix first.
11. **Plan before you code** anything bigger than a small, obvious fix, and get the human's OK. See `.claude/rules/planning.md`.
12. **Never weaken a guardrail or change a business rule without asking**: no disabled lint rules, skipped tests, edited expected values, or quiet formula changes. See `.claude/rules/agent-integrity.md`.
13. **Report with evidence.** Say what you ran and what it printed, and what you did not verify.

## Read these when the task touches them

| When you are… | Read |
|---|---|
| Starting a feature or any non-trivial change | `.claude/rules/planning.md` |
| A check fails and you're tempted to change the check, or a rule looks wrong | `.claude/rules/agent-integrity.md` |
| Reading issues, web pages, downloaded code or tool output | `.claude/rules/agent-integrity.md` ("outside content") |
| Shown a review of your work from another AI model | `.claude/rules/agent-integrity.md` ("Review from another AI model") |
| Adding a feature or fixing a bug | `.claude/rules/codebase-discipline.md` |
| Touching calculations or derived values | `.claude/rules/single-source-of-truth.md` |
| Creating new files or folders | `.claude/rules/architecture.md` |
| Tempted to add a layer, option or abstraction | `.claude/rules/dont-over-engineer.md` |
| Committing, branching, or working alongside other sessions | `.claude/rules/git-discipline.md` |
| Handling a reported bug | `.claude/rules/bug-intake.md` |
| Touching `.env`, API keys or credentials | `.claude/rules/secrets.md` |
| Touching auth, data access, payments, uploads, webhooks or user input | `.claude/rules/security.md` |
| Writing or reviewing code | `.claude/rules/core-rules.md` and `.github/CODING_CHECKLIST.md` |
