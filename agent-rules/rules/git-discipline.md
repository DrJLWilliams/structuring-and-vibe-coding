# Git discipline

Fixes "vanish" most often because several sessions or worktrees write the same files.

## Committing

- **Stage by explicit filename. Never `git add .` or `git add -A`.** A blanket add sweeps in another
  session's half-finished work and buries yours.
- **Quiesce before committing:** stop dev servers and watchers, and make sure no other AI session is
  mid-edit in the same checkout.
- **Conventional messages:** `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`.

  ```
  fix: carry auto-sized loan amount into the summary table

  The summary read loan.amount, which is 0 for auto-sized loans.
  It now reads the engine's computed amount. Adds a regression test.
  ```

- **Ask before committing or pushing** unless the human has said otherwise.
- **New repos are private by default.** Make something public on purpose, never by accident.

## Before assuming something is unfixed

Uncommitted work is invisible to `git log`. Check first:

```bash
git status --short
git stash list
git worktree list
git log --oneline main..HEAD
```

## When something "regressed" or "is back"

Search history **before** re-solving it. It has very likely been fixed already and lost.

```bash
git log --all --oneline -S'<function or variable name>'
git log --all --oneline --grep='<keyword>'
```

Re-deriving a fix that already exists is the single most expensive mistake on a busy repo.

## Done means landed

A fix isn't done until it's committed, merged to the main branch, and verified in the running app.
