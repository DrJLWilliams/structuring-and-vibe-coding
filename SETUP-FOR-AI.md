# Setup instructions for AI coding assistants

> **Human:** you don't need to read this file. Point your assistant at it:
> *"Read SETUP-FOR-AI.md from github.com/&lt;owner&gt;/structuring-and-vibe-coding and set it up in this repo."*
> It is written so an AI can follow it step by step, and so you can follow along and check its work.

**Assistant:** you are installing the guardrails from this guide into the user's project (the
*target repo*). Follow the steps in order. Each step says what to do, how to verify it, and when to
stop and ask the human. Do not skip verification. Do not commit or push unless the human says so.

## Ground rules for this setup

- **Read before writing.** Inspect the target repo first. Never overwrite an existing file without
  showing the human the difference and getting a yes.
- **Ratchet, don't break.** If the target repo is existing and messy, install rules as warnings
  first (see Step 5). The goal is a passing hook today and a stricter one next week, not a wall of
  errors that teaches everyone to use `--no-verify`.
- **Stage by filename.** Never `git add .` or `git add -A`.
- **Never print secrets.** Don't `cat` or `grep` any `.env` file. Check whether a variable is set, not its value.
- **Report honestly.** If a step fails or you skip it, say so and say why.

## Step 0: Understand the target repo (read-only)

Find out and write down for the human:

1. Language and framework (`package.json`, `tsconfig.json`, `pyproject.toml`, `go.mod`, …).
2. Package manager (npm, pnpm, yarn, bun) from the lockfile.
3. Node and TypeScript versions (`node -v`, `typescript` in `package.json`).
4. Existing lint, format, test and git-hook setup (ESLint, Biome, oxlint, Prettier, Vitest, Jest,
   Husky, Lefthook, `.github/workflows/`).
5. Folder layout of `src/`: is there already a feature-based structure?
6. Whether it uses Supabase (`supabase/migrations/`).
7. Existing `CLAUDE.md`, `AGENTS.md`, `.cursorrules` or `.claude/`.

**Stop and ask** if the project is not TypeScript + React/Next.js. The starter kit targets that stack;
for other stacks, offer to adapt the *ideas* (hook runs linter → type checker → tests; file-size and
complexity limits; one-way imports) to the project's own tools instead of copying files.

## Step 1: Agent rules (safe for any stack)

1. Copy `agent-rules/rules/*.md` to `<target>/.claude/rules/`.
2. If the target has **no** `CLAUDE.md`: copy `agent-rules/CLAUDE.md` and fill in the "Project facts"
   section from what you learned in Step 0. If it **has** one: don't replace it. Append the "Hard
   rules" list and the "Read these when…" table, removing duplicates, and show the human the diff.
3. If the target has no `AGENTS.md`, copy `agent-rules/AGENTS.md` (it points other assistants to `CLAUDE.md`).
4. Copy `agent-rules/CODING_CHECKLIST.md` to `<target>/.github/CODING_CHECKLIST.md`.

**Verify:** every file path mentioned in the target's `CLAUDE.md` exists.

## Step 2: Tools

Install dev dependencies with the project's package manager (npm shown):

```bash
npm install -D eslint@9 @eslint/js@9 globals typescript-eslint \
  eslint-plugin-import eslint-plugin-jsx-a11y eslint-plugin-react \
  eslint-plugin-react-hooks eslint-plugin-react-refresh eslint-plugin-sonarjs \
  eslint-config-prettier prettier vitest husky lint-staged knip
```

- If npm fails with a `typescript-eslint` peer-dependency error and the project uses TypeScript 7+,
  **stop and ask** the human whether to pin `typescript@~5.9` (what this guide was tested with).
- If the project already uses Jest instead of Vitest, keep Jest: skip `vitest` and use the project's
  test command everywhere this guide says `vitest run`.
- If the project uses Biome or oxlint, **stop and ask** whether to switch to ESLint or keep theirs
  and only adopt the hook, CI and rules.

## Step 3: Config files

Copy from `starter/` into the target root, keeping folder structure:
`.husky/pre-commit`, `eslint.config.js`, `.prettierrc`, `knip.json`, `.github/workflows/ci.yml`,
`.github/workflows/gitleaks.yml`, `.github/workflows/knip.yml`, `.github/dependabot.yml`,
`.npmrc`, `.claude/settings.json`.

- **Existing file with the same name:** show the human both versions and ask before replacing.
- Merge `starter/package.fragment.json` into the target's `package.json` (`scripts` and
  `lint-staged`). Don't overwrite existing scripts with the same name; ask.
- Edit `knip.json` `entry` to the project's real entry file (`src/main.tsx`, `src/app/layout.tsx`, …).
- `eslint.config.js` discovers domains from the folders under `src/domains/`. If the project uses
  `src/features/` instead, change `DOMAINS_DIR` and the paths in the zones to match.
- If the project does **not** use Supabase, delete the "Database security (Supabase)" block from
  `.husky/pre-commit`.
- `.npmrc` sets `strict-allow-scripts=true`, so the next `npm install` fails until packages with
  install scripts are approved. Run `npm approve-scripts --allow-scripts-pending`, show the human the
  list, and approve only the ones they OK (`npm approve-scripts <name>`). Never use `--all` or
  `--dangerously-allow-all-scripts`.
- `.npmrc` needs npm 11.16+ for install-script approval and 11.10+ for the rest (`npm -v`). If the project is on older npm, still copy it, and tell the
  human the supply-chain settings only take effect after upgrading to Node 24.
- `.claude/settings.json`: if the target already has one, **merge** the `permissions.deny` and
  `permissions.ask` lists into it; never drop the human's existing rules. Show the human the result.
- Copy `docs/decisions/` (README and template) to `<target>/docs/decisions/`.
- Copy `docs/security-posture-template.md` to `<target>/docs/security-posture.md` and fill in what
  you learned in Step 0. Mark anything you couldn't confirm as "unknown", not as protected.
- If the project's typecheck is not `tsc -b --noEmit` (for example Next.js with a single
  `tsconfig.json`), confirm `npm run typecheck` actually reports a deliberate type error (Step 6).

## Step 4: Turn on the hook

```bash
npm run prepare      # runs husky; wires .husky/pre-commit into git
```

On macOS/Linux, make sure the hook is executable: `chmod +x .husky/pre-commit`.

## Step 5: First run and ratchet

Run each check and record the counts for the human:

```bash
npx eslint . --fix
npx eslint .
npm run typecheck
npx vitest run
npx knip
```

- If ESLint reports **errors** you can't fix safely in this session (for example, many files over
  300 lines), **stop and ask the human** before changing any rule. Show the rule, the count and the
  worst files. Only with their OK, change those rules to `'warn'`.
- Record every downgraded rule and its starting count in `<target>/docs/guardrail-baseline.md`
  (rule, count, date, who approved, target date to return to `'error'`). From then on the count may go
  down or stay flat, never up. Do not refactor large files without asking.
- Fix only mechanical issues automatically (formatting, unused imports, `rel="noreferrer"`).

## Step 6: Prove the guardrails work (required)

A guardrail that has never failed hasn't been tested. In a scratch branch or with throwaway files
that you then remove, confirm each of these **fails** the commit, and that a normal change **passes**:

1. A `.ts` file over 300 lines → `max-lines` error.
2. `export const bad: number = "x"` → typecheck error.
3. A test that asserts the wrong value → test failure.
4. With two throwaway folders under `src/domains/`: one domain importing another → `import/no-restricted-paths` error. If it
   doesn't fail, the import resolver isn't resolving the project's files or aliases: install
   `eslint-import-resolver-typescript` and set `'import/resolver': { typescript: true }`.

Remove every throwaway file and unstage everything when done. Report the four results to the human.

## Step 7: Optional skills

Ask the human if they want either Claude Code skill (see `skills/README.md`):

- `repo-safety-audit`: vet third-party repos and packages before installing them. If the human
  publishes their own app on GitHub, also run it on **their** repo before each release, and suggest
  a README line inviting users to audit it (see `docs/security.md` section 6).
- `code-audit`: periodic multi-agent audit of their own repo (heavier; costs more to run).

If yes, copy the folder to `~/.claude/skills/<name>/`.

## Step 8: Hand back

Tell the human, in plain language:

- what you installed and where;
- what you changed from the defaults and why (rules downgraded to warnings, Jest kept, etc.);
- the counts from Step 5 and the results from Step 6;
- the files ready to commit, staged by name, and a suggested commit message.

Then **wait** for the human to say commit.
