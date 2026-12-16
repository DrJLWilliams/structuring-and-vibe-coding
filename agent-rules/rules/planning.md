# Plan before you code

AI is fast at writing code and slow to notice it solved the wrong problem. For anything bigger than a
small, obvious fix, write the plan down first and get the human's OK. The plan is also what the work is
checked against later: without it, "done" means whatever the AI decided it meant.

## When a written plan is required

- A new feature, page, endpoint, table or integration.
- Any change to auth, payments, permissions, data models, migrations or business rules.
- Anything touching more than about 3 files, or that you can't describe in one sentence.

Small, obvious fixes (a typo, one failing test, a lint error) don't need one. When unsure, write a short one.

## What the plan contains

Keep it short: a few lines per heading. Save it in `docs/plans/<yyyy-mm-dd>-<topic>.md` (preferred:
the requirements audit reads that folder to check the finished code against your acceptance
criteria) or in the pull request description.

1. **Problem:** what's wrong or missing, and who it affects.
2. **Done looks like:** acceptance criteria the human can check. Include edge cases (empty, huge,
   duplicate, wrong user, offline) and **what is explicitly out of scope**.
3. **Reuse:** existing code, helpers and patterns this builds on. Search first.
4. **Impact:** the files, callers, database tables, integrations and screens this change touches, and
   what could break. List the tests that cover them, and the ones you'll add.
5. **Data:** anything created, changed or deleted, and whether a migration is needed.
6. **Risks:** security, privacy, cost (API calls, AI tokens, database reads) and performance.
7. **Rollback:** how to undo it if it goes wrong. See `agent-integrity.md`.
8. **Steps:** small, ordered, each one testable on its own.

Big or irreversible decisions (a new database, a new auth provider, a new major dependency) also get an
architecture decision record: see `docs/decisions/`.

## Scope control

- **Do what was asked.** A request to fix a button is not permission to rewrite the form, rename files
  or upgrade packages.
- **Found something else wrong?** Write it down and tell the human. Don't fix it in the same change.
- **No new dependencies** without asking (see `security.md`).
- **If the plan turns out wrong mid-way, stop and say so.** Don't quietly change the goal to fit what
  was easy to build.
