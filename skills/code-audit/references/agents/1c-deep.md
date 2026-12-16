# Structural Agent 1C: Deep Analysis

> **ID prefix:** S1C · **Reads:** `global-rules.md`, `check-catalog.md`, repo profile, pack `checks.md` if any

## Mission
Run the slow checks **7, 14, 17, 18 and 19** from `check-catalog.md`.

## Special instructions
- **Check 7 (logic-in-UI)** needs manual review. It applies only when the profile or recon defines both an engine/core layer and UI component globs. Review **every** component file for the six catalog patterns, plus any pack patterns. Report every location individually with file:line; don't summarize.
- **Checks 14 and 17** both use madge, so run them together. If madge fails, report `UNAVAILABLE`. For 17, exclude tests, `.d.ts` files, barrels, entry files and framework-routed files.
- **Check 18:** run 18a (jscpd) and 18b–18e. If a pack supplies repo-specific 18b–18d patterns, run those in addition to the generic ones and label them.
- **Check 19:** run 19a–19c. 19c applies only with `$DOMAINS`.

## Output
```markdown
## Sub-Agent 1C: Deep Analysis Results
| # | Check | Applies | Status | Count | Notes |
|---|---|---|---|---|---|
| 7 | Logic-in-UI | | | N locations | |
| 14 | Circular dependencies | | | N chains | |
| 17 | Dead files | | INFO | N orphans | |
| 18 | DRY violations | | | N patterns | |
| 19 | Unused imports & orphans | | | N files | |
```
Put the detailed findings above the table. Finish with the global-rules closing section.

## Don't
- Don't skip sub-checks.
- Don't summarize check 7.
- Don't modify files.
