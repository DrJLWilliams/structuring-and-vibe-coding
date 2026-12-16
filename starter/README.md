# Starter kit: hooks, lint rules and CI

Copy-in configuration for a **TypeScript + React** repo (Vite, Next.js or similar).
Tested on a fresh `npm create vite@latest -- --template react-ts` app in December 2026.

| File | What it does |
|---|---|
| `.husky/pre-commit` | Blocks a commit unless staged files lint clean, the project typechecks, and unit tests pass. When database migrations are staged, also runs the Supabase security advisor (delete that block if you don't use Supabase) |
| `eslint.config.js` | The anti-spaghetti rules: 300-line files, complexity caps, duplicate-code detection, domain boundaries |
| `.prettierrc` | One formatting style, so diffs show logic changes instead of whitespace noise |
| `knip.json` | Finds dead files, exports and dependencies |
| `package.fragment.json` | Scripts and `lint-staged` config to merge into your `package.json` |
| `.github/workflows/ci.yml` | Same checks in CI, plus a build and `npm audit` |
| `.github/workflows/gitleaks.yml` | Fails a push or PR that contains a secret |
| `.github/workflows/knip.yml` | Dead-code report on every PR (non-blocking) |
| `.github/dependabot.yml` | Weekly grouped updates for npm packages and the SHA-pinned GitHub Actions |
| `.npmrc` | Supply-chain policy: skip package versions under 7 days old, registry-only dependencies (npm 11.10+ / Node 24) |
| `.claude/settings.json` | Claude Code permissions: deny reading `.env` and keys, ask before commit, push, installs and deploys |

All GitHub Actions are pinned to a commit SHA, not a tag, so a hijacked tag can't change what runs. See [`../docs/security.md`](../docs/security.md) for how these fit with the other security layers.

## Install (about 10 minutes)

1. **Install the tools:**

   ```bash
   npm install -D eslint@9 @eslint/js@9 globals typescript-eslint \
     eslint-plugin-import eslint-plugin-jsx-a11y eslint-plugin-react \
     eslint-plugin-react-hooks eslint-plugin-react-refresh eslint-plugin-sonarjs \
     eslint-config-prettier prettier vitest husky lint-staged knip
   ```

   > **TypeScript 7 note (Dec 2026):** `typescript-eslint` supports TypeScript up to 6.0.x.
   > New Vite templates now ship TypeScript 7, and `npm install` will refuse with a peer-dependency error.
   > Until `typescript-eslint` catches up, add `typescript@~5.9` to the command above.

2. **Copy the files** in this folder into your repo root (keep the folder structure).
3. **Merge `package.fragment.json`** into your `package.json` (`scripts` and `lint-staged`), then delete the fragment.
4. **Turn on the hook:** `npm run prepare` (this runs `husky`, which wires `.husky/pre-commit` into git).
5. **Run everything once** and fix what it finds:

   ```bash
   npx eslint . --fix
   npm run typecheck
   npx vitest run
   npx knip
   ```

6. **Domains are automatic.** `eslint.config.js` reads the folder names under `src/domains/`. If you use `src/features/`, change `DOMAINS_DIR` and the zone paths.
7. **Approve install scripts.** `.npmrc` sets `strict-allow-scripts=true`, so the first `npm install` fails until you review packages that run install scripts: `npm approve-scripts --allow-scripts-pending` lists them, `npm approve-scripts <name>` approves one. Vite projects usually need `esbuild`.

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
- **The architecture rule can silently check nothing.** `eslint-plugin-import` only resolves `.js` by
  default, so in a TypeScript repo `import/no-restricted-paths` skips every import it can't resolve and
  reports zero violations. The starter sets an `import/resolver` for `.ts`/`.tsx`. If you use path
  aliases, install `eslint-import-resolver-typescript` and switch to `{ typescript: true }`. Test it once:
  make one feature import another and confirm the lint fails.
- **Long E2E suites don't belong in pre-commit.** Ours started timing out and the step had to be
  turned off. Keep pre-commit to things that finish in well under a minute, and run E2E in CI or by hand.
- **`--no-verify` is a smell.** If your AI assistant keeps suggesting it, tell it no. CI runs the
  same checks anyway, so bypassing only moves the failure somewhere slower.
