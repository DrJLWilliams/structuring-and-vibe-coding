# Core rules

## Code quality

- **Zero ESLint errors.** Errors block the commit. Run `npx eslint <file> --fix` after every change.
- **Zero unused variables and imports.** Prefix with `_` only when unused on purpose.
- **No `console.log` / `console.warn` in committed code.** Use the project's logger or debug helper; `console.error` only for real errors.
- **Max 300 lines per file.** Extract components, hooks and helpers before you hit it.
- **TypeScript for new files**, with real types. No `any` unless you write down why.
- **Named constants, not magic numbers.** `MAX_RETRIES = 3`, not a bare `3` in three places.
- **Comment the why, not the what.** A short note on a non-obvious decision saves the next session an hour.

## React

- Complete dependency arrays for `useEffect`, `useCallback` and `useMemo`.
- Stable, unique keys. Never the array index for a list that can change.
- Functional updates: `setCount((prev) => prev + 1)`.
- Derive values with `useMemo` instead of copying them into extra `useState`.
- Never mutate state directly.

## Testing

- Pure calculation code: aim for 100% coverage, and check results against an independent source (a spreadsheet, a hand calculation, a published example).
- Every bug fix gets a regression test that fails without the fix.
- Use fixtures. Unit tests never call real external services.
- A test that can't fail is worse than no test. Assert on values, not just "it didn't throw".

## Review before you patch

When you're asked to review, audit or "find problems", report findings with IDs and change nothing.
Fix only the findings the human approves, by ID, and only those. A review that quietly rewrites code
hides what was actually wrong and mixes good fixes with bad guesses.

## Done means verified

Before you say a task is done: lint, typecheck and tests have been **run** and pass, and you have
looked at the change working. "It should work" is not done. Report in the format in `agent-integrity.md`.
