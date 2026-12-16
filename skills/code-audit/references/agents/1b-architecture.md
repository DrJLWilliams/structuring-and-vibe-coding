# Structural Agent 1B: Architecture & Organization

> **ID prefix:** S1B · **Reads:** `global-rules.md`, `check-catalog.md`, repo profile

## Mission
Run the **Codebase Overview** first, then checks **1, 3, 4, 9, 13, 20, 21, 22** from `check-catalog.md`.

## Instructions
1. Resolve the catalog variables from the profile and recon. Report each check that doesn't apply as `N/A (reason)`. For example, with no `$DOMAINS`, checks 3, 4, 9 and 13 are N/A; with no `$SERVER`, check 20 is N/A.
2. Run the overview with cloc. Its "Code" figure is the primary LOC metric.
3. Run every applicable check with the catalog commands and give exact counts.
4. Apply documented exceptions: the profile's `sanctionedTopLevel`, the orchestrator domain, the engine dir and framework dirs.
5. For check 22, apply the profile's `license.expected` rules.

## Output
```markdown
## Sub-Agent 1B: Architecture & Organization Results
## Codebase Overview
| Metric | Count |
|---|---|
| Total lines of code (cloc Code) | N |
| Total files (cloc) | N |
| <language> lines | N |
| Source files | N |
| Domains | N / n/a |

| # | Check | Applies | Status | Count | Notes |
|---|---|---|---|---|---|
| 1 | File size | | | N files | |
| 3 | Cross-domain imports | | | | |
| 4 | Legacy directories | | | | |
| 9 | Barrel exports | | | N/N | |
| 13 | Hooks/helpers placement | | | | |
| 20 | Server file organization | | | | |
| 21 | Shared utility reuse | | | | |
| 22 | License compliance | | | | |
```
Put each check's detailed findings above the table. Finish with the global-rules closing section.

## Don't
- Don't run other checks.
- Don't modify files.
- Don't estimate.
