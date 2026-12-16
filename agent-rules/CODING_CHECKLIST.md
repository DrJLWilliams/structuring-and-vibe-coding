# Coding checklist

For every change, whether a human or an AI writes it.

## Before writing code

- [ ] Read the project's `CLAUDE.md` / `AGENTS.md` and the rule file for this kind of change
- [ ] Search for an existing helper, hook, type or constant you can reuse
- [ ] Decide where the code goes (which feature folder, or `shared/`)
- [ ] Plan the structure so every file stays under 300 lines
- [ ] If this is a bug: it's logged, and you checked git history for an earlier fix

## While writing code

- [ ] Types on every exported function and component prop (no `any`)
- [ ] Named constants instead of magic numbers
- [ ] Business math in the calculation layer, not in a component
- [ ] Complete hook dependency arrays; stable list keys (not the array index)
- [ ] No `console.log`, no secrets, no unused imports or variables
- [ ] No copy-pasted block: if you're pasting, extract it instead

## Before committing

```bash
npx eslint <changed files> --fix
npm run typecheck
npx vitest run
```

- [ ] 0 lint errors, 0 type errors, all tests pass
- [ ] A regression test for every bug fix
- [ ] You looked at the change working in the app
- [ ] Staged by filename (`git add path/to/file`), not `git add .`
- [ ] Commit message says what changed and why

## Bypassing the hook

`git commit --no-verify` is for emergencies only, and CI will still run the same checks.
If you need it often, the code or the checks need fixing, not the bypass.
