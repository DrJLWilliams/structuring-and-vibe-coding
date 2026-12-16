---
profileVersion: 1
project: MyApp
reportDir: ""                 # "" = auto (docs/audits if nothing else is configured)
subagentModel: opus           # fable | opus | sonnet | haiku
onModelUnavailable: halt
consolidateOn: subagent
domainPacks: []

agents:
  domainCorrectness: auto     # Agents 2/6: run if recon finds finance signals, engineDirs, or Critical outputs
  oracle: auto
  security: on
  guardrails: on              # Agent 10
  requirements: auto          # Agent 11: runs when docs/plans, docs/requirements, PRD.md etc. exist
  releaseReadiness: auto      # Agent 12: runs when there's a database, migrations or deploy config
requirementsDocs: []          # e.g. [docs/plans, PRD.md]
securityProfile: quick
securityOutDir: ""

layout:
  src: [src]
  server: []
  domainsDir: src/domains
  sharedDir: src/shared
  engineDirs: []
  componentGlobs: ["src/domains/*/components/**/*.tsx"]
  e2eDir: e2e
  migrationsDir: ""
  sanctionedTopLevel: []

commands:
  unitTest: "npx vitest run"
  lint: "npx eslint ."

thresholds:
  maxFileLines: 300
  unitCases: [150, 50]
  e2eCases: [40, 15]
  engineCoverage: [100, 90]
  jscpdClones: [0, 5]

license:
  expected: ""

rulesFiles: [CLAUDE.md, AGENTS.md]
postAuditHooks: []

criticalPaths: []
exportExclude: []
exportFixtureAllow: []
exportSecretAllow: []
---

## Principles
- (the 3 to 8 rules that define "correct" for this app, usually taken from CLAUDE.md)

## Critical outputs
- (what a Critical bug damages: e.g. wrong money amounts, lost user data, a permission leak, broken sign-in)

## Pipelines
- (the main data flows, e.g. form → save → database → dashboard)

## Documented exceptions
- (folders or patterns that break the rules on purpose, and why)
