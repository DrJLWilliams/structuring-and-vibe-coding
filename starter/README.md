# Starter kit: hooks, lint rules and CI

Copy-in configuration for a **TypeScript + React** repo (Vite, Next.js or similar).
Tested in December 2026 on fresh Vite 8 (`npm create vite@latest -- --template react-ts`) and
Next.js 16.5 (`create-next-app`) apps with ESLint 10, TypeScript 5.9, Vitest 5 and npm 11.21, and on
native Windows (PowerShell, Git for Windows). `tools/try-starter.sh` repeats the Vite and Next.js
tests; CI runs both weekly.

| File | What it does |
|---|---|
| `.husky/pre-commit` | Blocks a commit unless staged files lint clean, the project typechecks, and unit tests pass. When database migrations are staged, also runs the Supabase security advisor (delete that block if you don't use Supabase) |
| `.gitattributes` | Keeps the hook scripts on LF line endings, so they still run after a Windows checkout |
| `eslint.config.mjs` | The anti-spaghetti rules: 300-line files, complexity caps, duplicate-code detection, domain boundaries; turns on Next.js's own rules when it finds `next.config.*` |
| `.prettierrc` | One formatting style, so diffs show logic changes instead of whitespace noise |
| `knip.json` | Finds dead files, exports and dependencies |
| `package.fragment.json` | Scripts and `lint-staged` config to merge into your `package.json` |
| `.github/workflows/ci.yml` | Same checks in CI, plus a build and `npm audit` |
| `.github/workflows/gitleaks.yml` | Fails a push or PR that contains a secret |
| `.github/workflows/knip.yml` | Dead-code report on every PR (non-blocking) |
| `.github/workflows/db-check.yml` | Supabase only: builds a clean database from your committed migrations in CI and runs the security advisor (the authoritative check; the hook's local one is a fast preview) |
| `scripts/test-guardrails.mjs` | `npm run test:guardrails`: proves every guardrail actually fires, by running it on the bad example. Run it after any upgrade; CI runs it on every push |
| [`examples/bad/`](examples/bad/) | Code that's wrong on purpose. Each file must be rejected by one guardrail, or `npm run test:guardrails` fails. The files end in `.txt`, so your normal lint, typecheck, tests and build skip them |
| `scripts/audit-gate.mjs` | The CI dependency audit: blocks high/critical advisories in production packages unless `audit-exceptions.json` has a dated, approved, unexpired exception |
| `.github/dependabot.yml` | Weekly grouped updates for npm packages and the SHA-pinned GitHub Actions |
| `.npmrc` | Supply-chain policy: skip package versions under 7 days old, registry-only dependencies, reviewed install scripts (npm 11.16+) |
| `.claude/settings.json` | Claude Code permissions: deny reading `.env` and keys, ask before commit, push, installs, deploys and guardrail edits; sandbox on; registers the end-of-turn check |
| `.claude/hooks/end-of-turn-check.sh` | When the AI finishes a turn, lints the files it changed and runs the typecheck; on errors it sends the AI back to fix them instead of saying "done" |

All GitHub Actions are pinned to a commit SHA, not a tag, so a hijacked tag can't change what runs. See [`../docs/security.md`](../docs/security.md) for how these fit with the other security layers.

## Install (about 10 minutes)

1. **Supply-chain policy first.** Check `npm -v` is 11.16 or later (`npm install -g npm@11` if not).
   Copy `.npmrc` into your repo root. Brand-new project with no `package-lock.json` yet? Run
   `npm install --min-release-age=0` once: it locks the template's own packages (fresh templates often
   need versions from the last few days) with every other rule still on.
2. **Install the tools:**

   Use the exact-version command in [`../SETUP-FOR-AI.md`](../SETUP-FOR-AI.md) Step 2 (one list,
   kept there so it's tested; CI installs from it weekly).

   > **TypeScript 7 note (Dec 2026):** `typescript-eslint` supports TypeScript up to 6.0.x, and new
   > Vite templates ship TypeScript 7. In a **new** project, add `typescript@5.9.3` to the install command
   > (the stack this guide is tested on). In an **existing** project, don't downgrade your compiler:
   > use the hook, CI, rules and audits now, and add the lint config once `typescript-eslint` supports TS 7.

   > **Why ESLint 10 and these plugin names?** ESLint 9 reached end of life on August 6, 2026 (no more
   > security fixes). `eslint-plugin-import`, `eslint-plugin-react` and `eslint-plugin-jsx-a11y` don't
   > support ESLint 10, so the config uses their maintained replacements: `eslint-plugin-import-x`,
   > `@eslint-react/eslint-plugin` and `eslint-plugin-jsx-a11y-x`. `npm run test:guardrails` proves the
   > rules still fire.

   > **Next.js:** also add `@next/eslint-plugin-next@16.5.1 @types/node@24.19.4` (the template's `@types/node@^20`
   > conflicts with Vitest). Replace the template's `eslint.config.mjs` with this one and
   > `npm uninstall eslint-config-next`; this config turns on Next's rules when it sees `next.config.*`.
   > Set the `typecheck` script to `next typegen && tsc -b --noEmit` (Next generates some types at run time).
   > In `knip.json`, delete the `entry` and `ignoreDependencies` lines and add `css` to `project` if you use Tailwind. Details in [`../SETUP-FOR-AI.md`](../SETUP-FOR-AI.md) Step 2.

3. **Copy the other files** in this folder into your repo root (keep the folder structure).
4. **Merge `package.fragment.json`** into your `package.json` (`scripts` and `lint-staged`), then delete the fragment.
5. **Turn on the hook:** `npm run prepare` (this runs `husky`, which wires `.husky/pre-commit` into git).
6. **Run everything once** and fix what it finds:

   ```bash
   npx eslint . --fix
   npm run typecheck
   npx vitest run --passWithNoTests
   npx knip
   ```

7. **Domains are automatic.** `eslint.config.mjs` reads the folder names under `src/domains/`. If you use `src/features/`, change `DOMAINS_DIR` and the zone paths.
8. **Approve install scripts.** `.npmrc` sets `strict-allow-scripts=true`, so the first `npm install` fails until you review packages that run install scripts: `npm approve-scripts --allow-scripts-pending` lists them, `npm approve-scripts <name>` approves one. If it lists nothing (true for a fresh Vite 8 app), there's nothing to approve.
9. **Prove it works:** `npm run test:guardrails`. Every line should say PASS.

## Adding this to an existing, messy repo

Don't turn everything on as `error` on day one, or you'll be tempted to bypass the hook.
Start with `max-lines` as `'warn'`, get the count, and ratchet it down. The rule of thumb that
worked for us: the count can go down or stay flat in every commit, never up. Write the starting counts
in `docs/guardrail-baseline.md` so anyone (or any audit) can see whether they went up.

**A file that should stay over 300 lines?** Occasionally a cohesive module is clearer in one file than
split into five tangled ones. Allow it explicitly, with a reason and the human's OK, at the top of that
file: `/* eslint-disable max-lines -- <reason>, approved by <name> <date> */`. Never as a blanket
config change.

## Things that bit us

- **`tsc --noEmit` can silently check nothing.** If your `tsconfig.json` only has `"references"`
  (the Vite default), plain `tsc --noEmit` exits 0 even with type errors. That's why the hook calls
  `npm run typecheck`, which runs `tsc -b --noEmit`.
- **The architecture rule can silently check nothing.** Without a resolver that understands TypeScript,
  `no-restricted-paths` skips every import it can't resolve and reports zero violations. The starter
  sets `eslint-import-resolver-typescript`, which also reads your tsconfig path aliases.
  `npm run test:guardrails` checks all three boundaries for you.
- **Every guardrail above has failed silently for someone.** That's why `npm run test:guardrails`
  exists, and why CI runs it on every push: an ESLint, TypeScript or npm upgrade can quietly switch a
  check off, and this catches it.
- **Long E2E suites don't belong in pre-commit.** Ours started timing out and the step had to be
  turned off. Keep pre-commit to things that finish in well under a minute, and run E2E in CI or by hand.
- **`--no-verify` is a smell.** If your AI assistant keeps suggesting it, tell it no. CI runs the
  same checks anyway, so bypassing only moves the failure somewhere slower.
