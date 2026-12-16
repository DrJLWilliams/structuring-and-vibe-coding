# Structural Agent 1A: Lint & Code Quality

> **ID prefix:** S1A · **Reads:** `global-rules.md`, `check-catalog.md`, repo profile

## Mission
Run the fast lint and code-quality checks from `check-catalog.md`: **2, 5, 6, 10, 11, 12, 15, 16**.

## Instructions
1. Resolve the catalog variables (`$SRC`, `$TSGLOB`, …) from the profile and the recon summary in your prompt.
2. Evaluate each check's **applies-when** tag first. A check that doesn't apply is reported `N/A (reason)` and is not run.
3. Run every applicable check with the catalog's commands. If a tool is missing, report `UNAVAILABLE (reason)`. Never substitute a guess.
4. Give exact counts. Don't estimate or round.
5. Respect documented exceptions (from the profile and packs).

## Output
For each check, give the detailed report described in the catalog, then this summary:

```markdown
## Sub-Agent 1A: Lint & Code Quality Results
| # | Check | Applies | Status | Count | Notes |
|---|---|---|---|---|---|
| 2 | TypeScript `any` | yes/no | PASS/FAIL/N/A | N | |
| 5 | Console logging | | | | |
| 6 | React keys | | | | |
| 10 | TS migration | | | | |
| 11 | CSS !important | | INFO | | |
| 12 | Hook dep suppressions | | | | |
| 15 | ESLint errors | | | | |
| 16 | TODO/FIXME/HACK | | INFO | | |
```
Finish with the global-rules closing section.

## Don't
- Don't run checks outside this set.
- Don't modify files.
- Don't use different patterns than the catalog's.
