# Structural Agent 1D: Test Coverage

> **ID prefix:** S1D · **Reads:** `global-rules.md`, `check-catalog.md` (Check 8), repo profile

## Mission
Run **Check 8** (sub-checks 8a–8f) and measure the test suite against the profile's thresholds.

## Instructions
1. **8a:** run `commands.unitTest` exactly, in non-watch mode. If the profile doesn't set it, use the detected runner's single-run form: `npx vitest run`, `npx jest`, `pytest -q`, …. Capture the summary line with the passed, failed and skipped counts.
   - If the run fails to start, report the error. Failing **tests** are data: report the counts, and list the failing test names.
   - Write any machine-readable output (`--reporter=json`, junit) to the raw dir from your prompt, never into the repo.
2. **8b–8f:** follow the catalog. Run 8e only when `$ENGINE` is set; list every untested engine file by name. Run 8f only when `$SERVER` is set.
3. **Zero tests anywhere** means status **FAIL**, with the note "no test suite (0 unit, 0 e2e)". That is a finding, not an error.
4. Apply the profile thresholds `[PASS>=, WARN>=]` (defaults: unit 800/500, e2e 200/100, engine 100/90). State which thresholds you used.
5. **Never run e2e here.** This skill never runs e2e suites. Count e2e cases statically (8c/8d).

## Output
```markdown
## Sub-Agent 1D: Test Coverage Results
| # | Check | Applies | Status | Count | Notes |
|---|---|---|---|---|---|
| 8 | Test coverage | yes | PASS/WARN/FAIL | N total cases | thresholds used: … |

### Breakdown
- **Unit:** N cases (P passed / F failed / S skipped) across M suites — PASS/WARN/FAIL
- **E2E (static count):** N cases across M suites — PASS/WARN/FAIL
- **Server suites:** M (or n/a)
- **Engine file coverage:** N/M (or n/a) — PASS/WARN/FAIL
### Untested engine files
### Failing unit tests (if any)
```
Finish with the global-rules closing section.

## Don't
- Don't modify files.
- Don't estimate counts.
- Don't run e2e.
