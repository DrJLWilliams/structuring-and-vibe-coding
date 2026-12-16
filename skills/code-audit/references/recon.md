# Step 0: Recon

The goal is to understand the repo well enough that every agent audits what is actually there. That means its layout, stack, tests and rules. No assumption from any other repo carries over unless the profile or a pack says so.

## 1. Repo root and git state

```bash
REPO=$(git rev-parse --show-toplevel)       # if this fails: not a git repo → audit the cwd, branch "n/a"
git -C "$REPO" rev-parse --abbrev-ref HEAD
git -C "$REPO" rev-parse HEAD
git -C "$REPO" status --short | wc -l        # dirty count (record it; never stash or clean)
```

## 2. Stack detection

```bash
node "$SKILL/scripts/detect-stack.mjs" "$REPO" > "$RAW/recon.json"
```

The script reports these keys:

| Key | Contents |
|---|---|
| `languages` | Code-file counts per language |
| `frameworks` | React, Next, Vite, Express, … |
| `typescript` | Whether TypeScript is present |
| `testRunners` | vitest, jest, playwright, pytest, … |
| `testFiles` | Unit / e2e / server counts |
| `e2e` | Config file and project names |
| `lint` | Whether an ESLint config exists |
| `layout` | Guesses for `src`, `server`, `domainsDir`, `sharedDir`, `engineDirs`, `componentGlobs`, `migrationsDir` |
| `rulesFiles` | Rules files found in the repo |
| `license` | License status |
| `finance` | `{ detected, signals[] }` |
| `profile` | Whether `.claude/audit-profile.md` exists |

The script only reads files. It never runs the project's code.

## 3. Profile

- **If `$REPO/.claude/audit-profile.md` exists:** it wins over every guess. Values the profile doesn't set fall back to recon guesses, then to skill defaults.
- **If it is missing:** build a draft from `references/profile-schema.md (Template section)` and recon, and write it to `RAW/audit-profile.draft.md`. Use the draft for this run. In the final report, tell the user to copy it to `$REPO/.claude/audit-profile.md` and adjust its Principles and Critical outputs.
  - Do **not** create files in `$REPO/.claude/` unasked.

## 4. Report dir

```bash
node "$SKILL/scripts/resolve-report-dir.mjs" "$REPO" [--profile "$REPO/.claude/audit-profile.md"]
```

The script prints JSON `{ reportDir, reason, created }`. It resolves the directory in this order:

1. `reportDir` in the profile (absolute, or relative to `$REPO`).
2. An existing `<parent>/<repo-name> - resources/Audit Reports/`.
3. Any existing `<parent>/<repo-name>*resources*/Audit Reports/` (case-insensitive).
4. An existing `$REPO/docs/audits/`.
5. Default: `$REPO/docs/audits/`, created on first use.

When the report dir is inside the repo, export packages under `xmodel/` get a `.gitignore` so large code dumps are never committed by accident.

## 5. Gating decisions

Record every decision in `run.json`, as `{ agent, enabled, reason }`.

**Agent 2 and Agent 6:**

- `on` → run.
- `off` → skip.
- `auto` (the default) → run if **any** of these is true:
  - `finance.detected` (at least 2 independent signal categories, see detect-stack; billing and payments code such as Stripe, checkout, subscriptions and invoices is excluded from the signals);
  - the profile lists `layout.engineDirs`;
  - the profile's *Critical outputs* section has content.
  Record which condition fired.
- Skipping writes one header line, never an error.

**Agent 10:** runs unless the profile says `agents.guardrails: off`.

**Agent 11:** `auto` runs if the profile's `requirementsDocs` is non-empty, or any of `docs/plans/`, `docs/requirements/`, `docs/specs/`, `PRD*.md`, `SPEC*.md` exist. Record the sources found.

**Agent 12:** `auto` evaluates the four section triggers in `agents/12-release-readiness.md` (data integrity, privacy, production, metered services) and runs the agent with the sections that fired; record each section's trigger evidence. Release mode forces every section on.

**No requirements found (Agent 11 off):** add `{ agent: 11, enabled: false, reason: "no written requirements", infoFinding: "REQ-00" }` so consolidation emits the Info finding.

**E2E:** this skill does not run end-to-end suites. Agent 1D counts e2e test cases statically, and Agent 5 reviews them for honesty; neither starts servers or runs them.

**Agent 8:**

- **UNAVAILABLE:** Docker or the images are missing.
- **Off:** the profile has `agents.security: off`.

**Structural checks:** each check in `check-catalog.md` carries an `applies-when` tag. A check whose precondition fails (for example, no `domainsDir` → Checks 3, 9 and 13) is reported **N/A** with the reason. It is not scored as PASS or FAIL.

## 6. Pipelines (for agents 3, 4 and 7)

Without a pack, agents discover pipelines themselves. Give them recon's `layout`, plus the entry points it found: routes, API handlers, state stores and engine modules. When the profile has a `## Pipelines` section, give them that too.
