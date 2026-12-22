# Setup instructions for AI coding assistants

> **Human:** you don't need to read this file. Point your assistant at it:
> *"Read SETUP-FOR-AI.md from github.com/DrJLWilliams/structuring-and-vibe-coding and set it up in this repo."*
> It is written so an AI can follow it step by step, and so you can follow along and check its work.

**Assistant:** you are installing the guardrails from this guide into the user's project (the
*target repo*). Follow the steps in order. Each step says what to do, how to verify it, and when to
stop and ask the human. Do not skip verification. Do not commit or push unless the human says so.

## Ground rules for this setup

- **Read before writing.** Inspect the target repo first. Never overwrite an existing file without
  showing the human the difference and getting a yes.
- **Ratchet, don't break.** If the target repo is existing and messy, ask the human whether to start
  some rules as warnings (see Step 5). The goal is a passing hook today and a stricter one next week, not a wall of
  errors that teaches everyone to use `--no-verify`.
- **Nothing runs automatically without a yes.** This setup can add three things that run on their
  own: a git pre-commit hook, a Claude Code end-of-turn hook, and (optionally) skills. Hooks run with
  the human's full access, outside any sandbox. Before Step 3, list each one, what it runs and when,
  and get an explicit yes for each. Skip whatever they decline and record it in the hand-back.
- **Stage by filename.** Never `git add .` or `git add -A`.
- **Never print secrets.** Don't `cat` or `grep` any `.env` file. Check whether a variable is set, not its value.
- **Report honestly.** If a step fails or you skip it, say so and say why.

## Step 0: Understand the target repo (read-only)

Find out and write down for the human:

1. Language and framework (`package.json`, `tsconfig.json`, `pyproject.toml`, `go.mod`, …).
2. Package manager (npm, pnpm, yarn, bun) from the lockfile, and whether a lockfile exists yet
   (no lockfile = a brand-new scaffold; see Step 2).
3. Node, npm and TypeScript versions (`node -v`, `npm -v`, `typescript` in `package.json`).
4. Existing lint, format, test and git-hook setup (ESLint, Biome, oxlint, Prettier, Vitest, Jest,
   Husky, Lefthook, `.github/workflows/`).
5. Folder layout of `src/`: is there already a feature-based structure?
6. Whether it uses Supabase (`supabase/migrations/`).
7. Existing `CLAUDE.md`, `AGENTS.md`, `.cursorrules` or `.claude/`.

**Not TypeScript + React/Next.js?** (C, C++, firmware such as Flipper Zero apps, ESP32 or Arduino
sketches, Python, ...) Don't force npm, ESLint or Husky into it. Follow
**[Other stacks](#other-stacks-c-firmware-python)** below instead.

## Other stacks (C, firmware, Python)

Order: do Step 0 with the questions below instead of the JavaScript ones, then Step 1 with the
changes in the first list, then the numbered list here, then Steps 7 and 8. Skip Steps 2-6; this
section replaces them.

**Step 0 for these projects** (read-only): find the build system (`application.fam` + `ufbt`,
`platformio.ini`, `CMakeLists.txt`, `pyproject.toml`, ...), the target and its SDK or firmware
version, which folders are the human's own code and which are forks or vendored code, any existing
`.clang-format` or ruff config, existing tests, and tracked files that the build rewrites (for
`ufbt`, every app's `.vscode/compile_commands.json`).

What carries over **with edits**, whatever the language:

- **Step 1, agent rules.** `CLAUDE.md`, `AGENTS.md`, the rule files and `CODING_CHECKLIST.md` are
  written for JavaScript, so adapt each one, don't copy it as is:
  - `CLAUDE.md`: edit "Project facts", replace the JS commands with the ones from the preset, and
    rewrite hard rule 1 ("Zero ESLint errors") as "the pre-commit hook passes".
  - **Rewrite the "Where code goes" line and `.claude/rules/architecture.md` for the project's real
    layout** (the bulletproof-react folders are web-specific). The ideas still hold: one place per
    responsibility, hardware or I/O access behind one small module, no business logic in UI or
    callback code, one-way dependencies.
  - `core-rules.md` and `CODING_CHECKLIST.md`: keep the language-neutral rules (file size, one
    source of truth, no copy-paste, git discipline); delete the ESLint, React, TypeScript, npx and
    vitest lines, or swap in the preset's tools.
  - `security.md`: keep secrets, dependencies and supply chain; drop the web and database sections
    if the project has neither.
- **For firmware, add this hard rule to `CLAUDE.md`:** *"Never flash, write to a device, burn fuses or
  transmit RF yourself. Build only, then tell the human exactly what to flash, how to go back to the
  previous version, and which steps can't be undone."*
- `.gitattributes`, `docs/decisions/`, `docs/security-posture.md`, `.github/workflows/gitleaks.yml`,
  `.github/dependabot.yml` (keep only its `github-actions` entry unless the project uses npm), and the
  skills in Step 7. `repo-safety-audit` matters most here: run it on any third-party firmware, app or
  library **before** building or flashing it. `code-audit`'s tools assume JavaScript; skip it.

What gets **rebuilt with the language's own tools**, from `starter/other-stacks/`
([README](starter/other-stacks/README.md)):

1. Ask the human (ground rules) before installing the hooks, as for JS. Also ask which folders are
   their own code: that becomes `INCLUDE_PATHS`, so forks and vendored code are left alone.
2. Copy `pre-commit`, `check-guardrails.sh` and one preset into `.githooks/` (the preset becomes
   `.githooks/guardrails.conf`), create empty `.githooks/long-files.txt` and
   `.githooks/complexity-baseline.txt`, copy `end-of-turn-check.sh` into `.claude/hooks/`,
   `starter/other-stacks/settings.json` to `.claude/settings.json`, `ci.yml` into
   `.github/workflows/`, and `starter/.gitattributes`. Add `.githooks/guardrails.local.conf` to
   `.gitignore`.

   | Project | Preset | Format | Static analysis | Build ("typecheck") | Tests |
   |---|---|---|---|---|---|
   | Flipper Zero app (`application.fam`, built with `ufbt`) | `c-flipper.conf` | clang-format | cppcheck | `ufbt` | usually none |
   | Other C/C++: ESP-IDF, PlatformIO, Arduino CLI, CMake | `c-generic.conf` (set `BUILD`) | clang-format | cppcheck | the project's build | host tests if any |
   | Python | `python.conf` | `ruff format` | `ruff check` | `mypy` | `pytest` |

   All presets also enforce the 300-line file cap and a complexity cap (lizard: complexity 15,
   80-line functions, 6 parameters). **A repo with several apps:** set `BUILD` to build each one
   (the preset shows the loop) and `SAMPLE_DIR` to one app folder. Build only; never flash.
3. **Use the project's existing style.** If it has a `.clang-format` or ruff config, keep it. A
   Flipper app with none should copy the `.clang-format` from the firmware it targets.
4. Check which tools are installed. Don't install system tools or change global settings yourself:
   list what's missing with the install command (for example `pip install lizard==1.26.1`,
   `winget install Cppcheck.Cppcheck`, `apt install cppcheck`) and let the human run it. Leave a check
   empty until its tool exists; never fake it with `true`. A tool that is installed but not on PATH
   (on Windows, clang-format inside ufbt's toolchain) goes in `.githooks/guardrails.local.conf` as a
   full path, e.g. `FORMAT_CHECK='C:/Users/me/.ufbt/toolchain/x86_64-windows/bin/clang-format.exe --dry-run --Werror'`.
   Use a path without spaces.
5. **Baseline against what CI sees, not what's staged.** Run `GUARDRAILS_ALL=1 sh .githooks/pre-commit`
   and fix each existing failure the agreed way, or CI is red on its first push. Do it in this
   order, because formatting changes line counts:
   1. unformatted files: ask the human. Recommended: one formatting-only commit before anything
      else. The alternative is leaving `FORMAT_CHECK` empty for now.
   2. files the build rewrites (e.g. `compile_commands.json`): `git rm --cached` them and add them to
      `.gitignore`, with the human's yes.
   3. **after** formatting, files over 300 lines: add `path lines` to `.githooks/long-files.txt`
      (they can't grow past that number; lower it when the file shrinks);
   4. functions over the complexity limits: add `file:function` lines to
      `.githooks/complexity-baseline.txt`.
   Record each baseline and who approved it in `docs/guardrail-baseline.md`. Repeat until the
   `GUARDRAILS_ALL=1` run passes.
6. **Hand the switch to the human.** First check for hooks the repo already has (`git config
   core.hooksPath`, non-sample files in `.git/hooks/`, a `.pre-commit-config.yaml`, `.husky/`):
   pointing git at `.githooks` silently turns those off. If there are any, stop and ask how to
   combine them. Otherwise ask the human to run `git config core.hooksPath .githooks` themselves;
   `settings.json` blocks the AI from changing it.
7. Fill in the "Install tools" step in `ci.yml` with pinned versions (clang-format from PyPI at the
   same version as the local one, lizard and its dependencies in a requirements file) and set the
   branch. For `ufbt`, pin the SDK with `ufbt update --branch <release> --index-url <firmware's
   update server>` and fail CI if `ufbt status version` isn't that release (the preset and `ci.yml`
   show Momentum's).
8. **Prove it:** `bash .githooks/check-guardrails.sh`. Every check that's configured must PASS; a
   SKIP means nothing is protecting that check yet, so report it. Then two blocked commits: an
   **unformatted** file (proves the format gate) and a **formatted file with a syntax error**
   (proves the build gate; an unformatted one stops at the format check before the build runs).
   Also run `GUARDRAILS_ALL=1 sh .githooks/pre-commit` once more: it's what CI will run.

**Windows:** run the hooks in **Git Bash**, not PowerShell's `bash` (often the WSL launcher). Mark the
scripts executable for Mac and Linux teammates after `git add`:
`git update-index --chmod=+x .githooks/pre-commit .githooks/check-guardrails.sh .claude/hooks/end-of-turn-check.sh`.
The sandbox setting does nothing on native Windows (see the sandbox note in Step 8).

In the hand-back (Step 8), list every check that's still empty or baselined, and why.

## Step 1: Agent rules (safe for any stack)

1. Copy `agent-rules/rules/*.md` to `<target>/.claude/rules/`.
2. If the target has **no** `CLAUDE.md`: copy `agent-rules/CLAUDE.md` and fill in the "Project facts"
   section from what you learned in Step 0. If it **has** one: don't replace it. Append the "Hard
   rules" list and the "Read these when…" table, removing duplicates, and show the human the diff.
3. If the target has no `AGENTS.md`, copy `agent-rules/AGENTS.md` (it points other assistants to `CLAUDE.md`).
   If it **has** one (Next.js writes one, with its own agent rules between
   `<!-- BEGIN:nextjs-agent-rules -->` markers), keep it: add the line `@AGENTS.md` at the end of
   `CLAUDE.md` so Claude Code loads it too, and add one line **below** the markers in `AGENTS.md`:
   "Also follow the project rules in `CLAUDE.md` and `.claude/rules/`." Never edit inside the
   markers; `next dev` rewrites that block.
4. Copy `agent-rules/CODING_CHECKLIST.md` to `<target>/.github/CODING_CHECKLIST.md`.

**Verify:** every rule and checklist file that the target's `CLAUDE.md` links to exists. (The
`src/domains/`, `src/shared/` and `src/app/` folders it describes don't need to exist yet: they're
created as features are added. Fill in the "Stack" line after Step 2, once the TypeScript version is
settled.)

## Step 2: Supply-chain policy first, then tools

The install policy must be in force **before** this guide installs anything.

1. Check `npm -v`. The policy needs **11.16 or later**. If it's older, tell the human and suggest
   `npm install -g npm@11`. An option npm doesn't know is silently ignored, so don't claim
   protection the installed npm can't give.
2. Copy `starter/.npmrc` to the target root (if one exists, merge and show the human).
3. **Brand-new scaffold with no lockfile** (`package-lock.json`)? Lock the template's own packages
   now, with the policy already in force except the age rule:

   ```bash
   npm install --min-release-age=0
   ```

   Fresh templates often require versions released in the last few days, which the 7-day rule
   would refuse. This one command relaxes only that rule; install scripts still need approval and
   git or tarball dependencies are still refused. Once the versions are in the lockfile, the age
   rule no longer affects them. (For Next.js, scaffold with `create-next-app --skip-install` so this
   is the first install.)
4. Install the guardrail tools at the **exact versions this guide was tested with** (npm shown; use
   the project's package manager). Don't drop the versions: an unpinned install gets whatever is
   newest that day. Dependabot (`.github/dependabot.yml`) proposes upgrades later, one reviewed
   pull request at a time.

```bash
npm install -D --save-exact eslint@10.16.0 @eslint/js@10.0.1 globals@17.15.0 \
  typescript-eslint@8.75.0 eslint-plugin-import-x@4.19.0 eslint-import-resolver-typescript@4.4.6 \
  @eslint-react/eslint-plugin@5.30.8 eslint-plugin-jsx-a11y-x@0.2.1 eslint-plugin-react-hooks@7.1.1 \
  eslint-plugin-react-refresh@0.5.8 eslint-plugin-sonarjs@4.2.3 eslint-config-prettier@10.2.0 \
  prettier@3.10.2 vitest@5.1.2 husky@9.1.7 lint-staged@17.7.0 knip@6.55.0
```

If it fails:

- **`ERESOLVE` on `typescript`** (typescript-eslint supports TypeScript up to 6.0.x):
  - *New project* on the template's TypeScript 7: **ask the human** whether to use the guide's tested
    stack, `typescript@5.9.3`. Nothing depends on TypeScript 7 yet in a fresh app.
  - *Existing project* on TypeScript 7: **don't downgrade their compiler.** Stop and explain the choice:
    wait for typescript-eslint to support TS 7, or adopt only the rules, hook (typecheck + tests), CI
    and audits for now. Record the gap in the hand-back.
- **`ERESOLVE` on a version that's only days old:** that's the 7-day rule. See the troubleshooting
  note in `.npmrc`. Prefer the previous release; exclude one package only with the human's OK.
- **Install-script approval:** with `strict-allow-scripts=true`, an install fails if a package wants to
  run install scripts nobody has reviewed. Run `npm approve-scripts --allow-scripts-pending`. For each
  package, tell the human what it is, why it needs a script (usually downloading a native binary) and
  your recommendation; approve only what they OK (`npm approve-scripts <name>`). Never use `--all` or
  `--dangerously-allow-all-scripts`, and don't treat any package name as automatically safe.

Other cases:

- If the project already uses Jest instead of Vitest, keep Jest: skip `vitest` and use the project's
  test command everywhere this guide says `vitest run`.
- **New Vite projects ship oxlint** (an `oxlint` dev dependency, a `.oxlintrc.json` and `"lint": "oxlint"`).
  If that config is still the untouched template default, recommend switching: the anti-spaghetti rules
  (duplicate code, cognitive complexity, import boundaries) need ESLint plugins. With the human's OK,
  `npm uninstall oxlint`, delete `.oxlintrc.json`, and let the fragment's `lint` script replace theirs.
- If the project has a **customized** Biome or oxlint setup, **stop and ask** whether to switch to
  ESLint or keep theirs and only adopt the hook, CI and rules.
- **Next.js (create-next-app):** three differences, all tested on Next.js 16.5:
  - Add `@next/eslint-plugin-next@16.5.1` to the install (tested; use the version matching your
    `next` if it's at least 7 days old). `eslint.config.mjs` turns on Next's
    `core-web-vitals` rules automatically when it finds a `next.config.*` file.
  - Next.js generates some types (such as `LayoutProps`) only when it runs, so a fresh clone or CI
    fails the typecheck. Set the `typecheck` script to `next typegen && tsc -b --noEmit`.
  - The template's `@types/node@^20` conflicts with Vitest (`ERESOLVE` on `@types/node`). Add
    `@types/node@24.19.4` to the same install command.
  - The template ships its own `eslint.config.mjs` and the `eslint-config-next` package. If that
    config is still the untouched default, show the human and, with their OK, replace it with this
    guide's file and `npm uninstall eslint-config-next` (it bundles `eslint-plugin-react`, `eslint-plugin-import` and
    `eslint-plugin-jsx-a11y`, which only declare support up to ESLint 9 even though the template
    installs ESLint 10; this config uses their maintained replacements).
    If they customized it, stop and ask.
- If the project already has an ESLint 9 config with `eslint-plugin-import`, `eslint-plugin-react` or
  `eslint-plugin-jsx-a11y`, show the human that ESLint 9 has been end-of-life since August 2026 and
  those three plugins don't support ESLint 10; this guide's config uses their maintained replacements.

## Step 3: Config files

Copy from `starter/` into the target root, keeping folder structure:
`.husky/pre-commit`, `.gitattributes`, `eslint.config.mjs`, `.prettierrc`, `knip.json`, `.github/workflows/ci.yml`,
`.github/workflows/gitleaks.yml`, `.github/workflows/knip.yml`, `.github/dependabot.yml`,
`.github/workflows/db-check.yml` (Supabase only), `.claude/settings.json`,
`.claude/hooks/end-of-turn-check.sh`, `scripts/test-guardrails.mjs`, `scripts/audit-gate.mjs`,
and the whole `examples/bad/` folder.

- **`examples/bad/` is wrong on purpose.** The self-test in Step 6 needs every file in it. Copy it
  unchanged, keep the `.txt` endings (they keep lint, typecheck, tests and the build from seeing it),
  and never "fix" it.

- **Existing file with the same name:** show the human both versions and ask before replacing.
- Merge `starter/package.fragment.json` into the target's `package.json` (`scripts` and
  `lint-staged`). Don't overwrite existing scripts with the same name; ask.
- Edit `knip.json` `entry` to the project's real entry file (`src/main.tsx` for Vite). For **Next.js**,
  delete the `entry` line (Knip's Next.js plugin finds the routes under `src/app/` by itself) and the
  `ignoreDependencies` line (it only exists so non-Next projects don't get a warning), and, if
  it uses Tailwind, change `project` to `src/**/*.{ts,tsx,css}` so Knip sees Tailwind is in use.
- **Path aliases.** The architecture rule tells the AI to import with `@app/*`, `@domains/*` and
  `@shared/*`. If the project has no such aliases, add them, or the AI will write imports that don't
  resolve. In `tsconfig.app.json` (Vite) or `tsconfig.json` (Next.js), under `compilerOptions`:
  `"paths": { "@app/*": ["./src/app/*"], "@domains/*": ["./src/domains/*"], "@shared/*": ["./src/shared/*"] }`.
  Vite 8 also needs `resolve: { tsconfigPaths: true }` in `vite.config.ts`; Next.js reads `paths` on
  its own. The boundary rules understand the aliases (tested). If the project already uses another
  alias scheme, keep it and update the bullet in `.claude/rules/architecture.md` to match.
- **CI branch.** The workflows run on pushes and pull requests to `main`. Check the default branch
  (`git branch --show-current`, or the repo's settings). If it's something else, such as `master`,
  change `branches: [main]` in every copied workflow, or CI and secret scanning silently never run.
- `eslint.config.mjs` discovers domains from the folders under `src/domains/`. If the project uses
  `src/features/` instead, change `DOMAINS_DIR` and the paths in the zones to match.
- If the project does **not** use Supabase, delete the lines from `# >>> SUPABASE` to `# <<< SUPABASE`
  in `.husky/pre-commit`, and don't copy `db-check.yml`. If it does, make sure `supabase` (CLI 3.x) is a
  dev dependency so the hook and CI use the same version.
- `.claude/hooks/end-of-turn-check.sh` runs when the AI finishes a turn: it lints the files it changed
  and runs the typecheck, and sends the AI back to fix any errors before it reports "done". It is
  registered under `hooks.Stop` in `.claude/settings.json`. **Only with the human's yes** (see the
  ground rules): if they decline, don't copy the script and remove the `hooks` block from
  `settings.json`. On macOS, Linux and WSL run `chmod +x .claude/hooks/end-of-turn-check.sh`.
- `.husky/pre-commit` runs on every `git commit` once Step 4 wires it in. Same rule: only with a yes.
- **Native Windows** (tested with PowerShell 5.1 and Git for Windows):
  - Claude Code and Husky run hooks through **Git Bash**. Plain `bash` in PowerShell is often WSL's
    launcher instead, so don't use it to test the hooks; `npm run test:guardrails` finds Git Bash itself.
  - `.gitattributes` keeps the hook scripts on LF line endings. If the target already has one, merge
    these lines into it. If the scripts were checked out before it existed, re-copy them.
  - Windows can't set the executable bit, so mark the scripts for teammates on Mac and Linux:
    `git update-index --chmod=+x .claude/hooks/end-of-turn-check.sh .husky/pre-commit` (after `git add`).
  - Merge `package.json` by editing the file. Don't use `node -e '...'` one-liners: PowerShell strips
    the inner quotes.
- `.claude/settings.json`: if the target already has one, **merge** the `permissions.deny` and
  `permissions.ask` lists into it; never drop the human's existing rules. Show the human the result.
- Copy `docs/decisions/` (README and template) to `<target>/docs/decisions/`.
- Copy `docs/security-posture-template.md` to `<target>/docs/security-posture.md` and fill in what
  you learned in Step 0. Mark anything you couldn't confirm as "unknown", not as protected.
- `tsc -b --noEmit` also works on a single `tsconfig.json` such as Next.js's (tested; Next.js needs
  `next typegen` first, see Step 2). If the
  project already has a different typecheck script, confirm it actually reports a deliberate type
  error (Step 6 does this for you).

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
npx vitest run --passWithNoTests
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

A guardrail that has never failed hasn't been tested. Run the self-test:

```bash
npm run test:guardrails
```

It copies the bad example from `examples/bad/` into throwaway folders under `src/`, checks that each guardrail fires (three import boundaries,
the 300-line cap, hook rules, missing keys, unsafe links, accessibility, duplicate code, complexity,
typecheck, tests, LF line endings on the hook scripts, the end-of-turn hook, and that npm is really
enforcing `.npmrc`), then deletes the copies. Every line must say PASS. On native Windows, the end-of-turn
hook check needs Git for Windows; it SKIPs if Git Bash can't be found. A FAIL means that guardrail is configured but not working: fix it, don't
skip it. If a boundary test fails, the import resolver isn't resolving the project's files or aliases.

Then prove the hook itself blocks a commit: stage a throwaway file containing
`export const bad: number = "x"`, run `git commit`, confirm **COMMIT BLOCKED**, then unstage and delete it.

Then run `node scripts/audit-gate.mjs` once: it should end with "no unexcepted high or critical
advisories" (or list real ones for the human).

Report the self-test output, the commit result and the audit result to the human.

## Step 7: Optional skills

Ask the human if they want either Claude Code skill (see `skills/README.md`):

- `repo-safety-audit`: vet third-party repos and packages before installing them. If the human
  publishes their own app on GitHub, also run it on **their** repo before each release, and suggest
  a README line inviting users to audit it (see `docs/security.md` section 6).
- `code-audit`: periodic multi-agent audit of their own repo (heavier; costs more to run).

Not using Claude Code? Skip the skills and point the human at `docs/audit-prompts.md`: the same
audits as copy-paste prompts for any AI tool.

If yes, install it **for this project only** by default: copy the folder to
`<target>/.claude/skills/<name>/`. Copy it to `~/.claude/skills/<name>/` (every project on this
machine) only if the human asks for that by name. Either way, tell them the path you used.

## Step 8: Hand back

Tell the human, in plain language:

- what you installed and where;
- what you changed from the defaults and why (rules downgraded to warnings, Jest kept, etc.);
- the counts from Step 5 and the results from Step 6;
- whether the Claude Code sandbox is actually running: ask the human to type `/status` in Claude
  Code and look for a **Sandbox not running** line. It works on macOS, Linux (with `bubblewrap` and
  `socat`) and WSL2, not on native Windows. Where it can't start, Claude Code **silently runs commands
  unsandboxed**. On native Windows, say plainly that `"sandbox": {"enabled": true}` gives no
  protection there; the permission rules, hooks, CI and npm policy still apply. Suggest WSL2 for the
  sandbox. On macOS, Linux and WSL2, suggest adding `"sandbox": {"failIfUnavailable": true}` to
  `~/.claude/settings.json` so Claude Code refuses to start rather than run unsandboxed. That is a
  personal setting: don't put it in the project's file, or it would stop teammates on native
  Windows from starting Claude Code at all;
- any gaps you couldn't close (old npm, TypeScript 7, a kept Biome/oxlint setup), in plain words;
- the files ready to commit, staged by name, and a suggested commit message.

Then **wait** for the human to say commit.
