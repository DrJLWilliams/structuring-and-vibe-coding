# Repo audit profile: `$REPO/.claude/audit-profile.md`

The profile holds one repo's answers to "what does correct look like here". It has two parts:

- **Front matter**, read by both the scripts and the agents. It uses a YAML subset: maps, lists, inline `[a, b]` lists, quoted or plain scalars and `#` comments. Anchors and multi-line scalars are not supported.
- **The Markdown body**, read by the agents.

All fields are optional. A missing value falls back to the recon guess, then to the default shown here.

## Template (copy, then edit)

```markdown
---
profileVersion: 1
project: MyApp                      # used in report titles; default = repo folder name
reportDir: ""                       # "" = auto (see recon.md §4). Absolute or repo-relative.
subagentModel: opus                 # fable | opus | sonnet | haiku. Pinned on EVERY dispatched agent.
onModelUnavailable: halt            # halt | ask  — there is no silent-fallback option
consolidateOn: subagent             # subagent (pinned model) | session
domainPacks: []                     # e.g. [mydomain]; looked up in .claude/audit/packs/<name>/ then $SKILL/packs/<name>/

agents:
  domainCorrectness: auto           # Agent 2: auto | on | off   (auto = finance signals, engineDirs, or Critical outputs set)
  oracle: auto                      # Agent 6: auto | on | off
  security: on                      # Agent 8: on | off
  guardrails: on                    # Agent 10: on | off
  requirements: auto                # Agent 11: auto | on | off   (auto = written requirements found)
  releaseReadiness: auto            # Agent 12: auto | on | off   (auto = database / migrations / deploy config found)
requirementsDocs: []                # Agent 11 sources, e.g. [docs/plans, docs/requirements, PRD.md]
securityProfile: quick              # quick | standard | deep (user wording overrides)
securityOutDir: ""                  # "" = <reportDir>/security

layout:                             # "" / [] = use recon guesses
  src: [src]
  server: []                        # e.g. [server]
  domainsDir: ""                    # e.g. src/domains  — enables checks 3, 9, 13, 19c
  sharedDir: ""                     # e.g. src/shared   — enables check 21
  engineDirs: []                    # calculation / business-logic core; enables check 7 + agent 2/6 targeting
  componentGlobs: []                # UI component files for check 7, e.g. ["src/domains/*/components/**/*.tsx"]
  e2eDir: ""                        # e.g. e2e (counted statically by 1D; never run)
  migrationsDir: ""                 # e.g. supabase/migrations (Agent 8 DB sandbox)
  sanctionedTopLevel: []            # dirs allowed outside domains/shared (check 4), e.g. [src/routes]

commands:                           # how THIS repo runs things (agents never invent commands)
  unitTest: ""                      # e.g. "npx vitest run"
  lint: ""                          # e.g. "npx eslint src/"


thresholds:
  maxFileLines: 300
  unitCases: [800, 500]             # [PASS>=, WARN>=]  — scale down for small apps
  e2eCases: [200, 100]
  engineCoverage: [100, 90]         # percent of engine files with a test file
  jscpdClones: [0, 5]               # PASS<=, WARN<=

license:
  expected: ""                      # e.g. UNLICENSED (proprietary → copyleft deps FAIL) or MIT; "" = only report

rulesFiles: []                      # default: CLAUDE.md, AGENTS.md, .claude/rules.md, .claude/architecture.md, ...
postAuditHooks: []                  # e.g. [".claude/update-flowchart-prompt.md#Mode 3"]

# ---- Agent 9 (cross-model export) ----
criticalPaths: []                   # always included in the export slice (files or dir prefixes, globs ok)
exportExclude: []                   # never exported (globs). Fixtures are excluded by default anyway.
exportFixtureAllow: []              # fixtures you explicitly allow into the export (globs)
exportSecretAllow: []               # "path:line" false positives of the secret scan, reviewed by a human
exportBudgetChars: 1200000          # total code chars across all parts (~300k tokens)
exportPartChars: 180000             # per 02-code-part-N.md file
---

## Principles
<!-- 3–8 bullets: what "correct" means here. Agents use these as invariants and severity anchors. -->

## Critical outputs
<!-- What a "Critical" finding damages in THIS app: e.g. wrong NOI/DSCR (finance), lost user content (CMS),
     wrong message delivered (comms). Consolidation ranks by this list. -->

## Pipelines
<!-- Optional: the main data flows, e.g. "editor → autosave hook → /api/save → Supabase". -->

## Documented exceptions
<!-- Things that look like violations but are sanctioned. Agents must not flag them. -->
```

## How each field is used

| Field | Used by |
|---|---|
| `subagentModel`, `onModelUnavailable` | SKILL.md Step 1b and every dispatch (`model-policy.md`) |
| `agents.*` | Gating in recon §5 |
| `layout.*` | Check-catalog variables (`$SRC`, `$DOMAINS`, …), and targeting for agents 2, 3, 6 and 7 |
| `commands.*` | 1A (lint), 1D (unit). **Agents use these exact commands.** |
| `thresholds.*` | Check 1, Check 8 (1D) and Check 18a |
| `license.expected` | Check 22 |
| `criticalPaths`, `export*` | `scripts/xmodel/export.mjs` |
| Body `Principles` / `Critical outputs` | Global-rules severity anchors, consolidation ranking, the Agent 9 context file |
| Body `Documented exceptions` | All structural agents, plus the fix protocol's skip rules |
