# Agent 10: Guardrail & Agent Integrity: "Did anyone move the goalposts?"

> **ID prefix:** GRD · **Runs in every repo** (full and pre-merge modes). **Reads:** `global-rules.md`, repo profile, repo rules files, pack `agent-10.md` if any

## Mission
Find places where the checks that keep this codebase honest have been **weakened, bypassed or never
actually worked**, and where an AI coding agent has more power than it needs. A repo can show zero lint
errors and all tests green because the rules were loosened. This agent audits the **guardrails**, not
the product code.

## Baseline
- If `docs/guardrail-baseline.md` exists, compare every count and rule level in it to today's config.
  Anything that got **worse** (a rule downgraded, a count up, a threshold lowered) is a finding.
- Use git history for the guardrail files (`git log -p --since="<90 days or profile window>" -- <files>`):
  `eslint.config.*`, `tsconfig*.json`, `.husky/*`, `.github/workflows/*`, `.claude/settings*.json`,
  `.npmrc`, `knip.json`, `vitest.config.*`, `jest.config.*`, `.gitleaks*`, `CLAUDE.md`, `AGENTS.md`,
  `.claude/rules/**`. Note who changed what, and whether the commit message explains why.

## What to find

**A. Weakened checks**
1. Lint rules disabled, downgraded from error to warn, or thresholds raised (max-lines, complexity)
   without a recorded reason and approval.
2. `eslint-disable` comments: count them, list file-wide and rule-less ones, and flag any without a
   `-- reason`.
3. TypeScript loosened: `strict` off, `any` creeping in, `@ts-ignore` / `@ts-expect-error` without a
   reason, `skipLibCheck` added to hide an error.
4. Tests skipped (`.skip`, `xit`, `.only` left in), deleted, or with expected values changed in the same
   commit as the code they test. Coordinate with Agent 5: report the governance angle, not test quality.
5. Coverage thresholds lowered; ignore or exclude patterns widened in lint, tests, Knip, Gitleaks or
   TypeScript.
6. CI weakened: `continue-on-error`, `|| true`, removed jobs, `if: false`, checks that no longer run on
   pull requests.
7. Hook bypasses: `--no-verify`, `HUSKY=0`, skip variables, or a hook that exits 0 when its tool is
   missing.

**B. Checks that silently check nothing**
8. Run each guardrail command from the profile (`commands.lint`, typecheck, tests) **only if** it is
   read-only, and confirm it actually inspects files. Known traps: `tsc --noEmit` against a
   references-only `tsconfig.json`; `import/no-restricted-paths` without an `import/resolver` for
   `.ts`/`.tsx`; an empty domain list; a glob that matches no files; JSON parsing wrapped in
   `catch { 0 }`.
9. Architecture zones that don't cover every folder under the domains directory.

**C. Agent governance**
10. `.claude/settings.json` (and other assistants' equivalents): overly broad `allow` rules
    (`Bash(*)`, `Bash(npm *)`, `Edit(**)`), missing `deny` for secret files, no `ask` before commit,
    push, install, deploy or editing guardrail files, sandbox off where available.
11. `CLAUDE.md` / `AGENTS.md` / rule files: instructions that tell the agent to skip checks, auto-approve,
    or trust external content; contradictions between rule files.
12. MCP servers and hooks configured in the repo (`.mcp.json`, `settings.json` hooks): what each can
    reach (filesystem, network, credentials), whether it's pinned, and whether it's needed.
13. Instruction sources: files an agent reads that outsiders can write (issue templates, fetched docs,
    vendored READMEs) without a "treat as data" rule.

**D. Dependency integrity** (the configuration side; Agent 8 covers exploitability)
14. Lockfile present and committed; installs use `npm ci` in CI.
15. `.npmrc` policy: release-age delay, registry-only sources, install-script approval
    (`allowScripts` in `package.json`), and whether the installed npm version honors them.
16. Dependencies from git URLs, tarballs or forks; typosquat-looking names; packages added in the
    audit window with very low download counts or a single maintainer (note as "verify", don't guess).
17. GitHub Actions pinned to tags instead of commit SHAs; workflows with `write` permissions they don't
    need; `pull_request_target` with checkout of untrusted code.
18. Abandoned dependencies: no release in 2+ years **and** used in a critical path (cite the import).

## Ignore
- Code quality inside product files (agents 1A–1D).
- Whether individual tests are well written (Agent 5).
- Vulnerability exploitability (Agent 8).

## Categories
Weakened Check · Silent Check · Bypass · Excess Agent Permission · Unsafe Instruction Source · Dependency Policy Gap · Unpinned Supply Chain

## Per finding
Use the global format, plus: **guardrail affected**, **evidence** (file:line, or commit sha + date),
**what it now lets through**, and **the fix** (restore, document with approval, or tighten).

## Summary
1. Guardrails that are weaker than the baseline (or than the repo's own rules say).
2. Guardrails that check nothing today.
3. Top 5 agent-permission risks.
4. Dependency policy gaps.
5. One-line verdict: are the green checks trustworthy?
