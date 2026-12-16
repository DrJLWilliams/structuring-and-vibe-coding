# Agent 5: Test Suite Honesty: "Are my tests lying to me?"

> **ID prefix:** TST · **Runs in every repo.** **Reads:** `global-rules.md`, repo profile, pack `agent-5.md` if any

## Mission
Audit the **tests themselves**, not the production code. Find places where passing tests create **false confidence**.

**No tests at all** (recon `testFiles` all 0): produce one High finding, "No automated tests: every change ships unverified". Give a short list of the 10 highest-value first tests, drawn from the critical outputs and pipelines, then stop.

## Scope
All test files the repo has: unit (`*.test.*`, `*.spec.*`, `__tests__/`, `tests/`), e2e (`$E2E`), server tests and any Python or Go equivalents.

## What to find
1. **Tests that assert current behavior instead of intended behavior.** The expected values were copied from the output, there is no reference to a spec or hand calculation, and comments say things like "matches current output".
2. **Implementation mirrors.** The test recomputes the expected value with the same production helper, as in `expect(f(x)).toBe(f(x))`.
3. **Tolerances that are too broad.** For money, `toBeCloseTo` coarser than 2 decimal places. For percentages, coarser than 4. Any custom tolerance above 1% relative error on critical outputs.
4. **Happy path only.** Edge cases from the pack list are missing; generically: zero, empty, one, many, max, negative, duplicate labels, boundary dates and periods, permission states.
5. **Isolation without integration.** Units are mocked, and the full pipeline is never exercised end to end.
6. **Missing reconciliation tests.** Nothing checks that one stage's output agrees with the next stage's input, or that totals equal the sums of their parts.
7. **Missing regression tests.** A fix commit or CHANGELOG entry has no matching test. Check `git log --oneline -n 200 --grep "fix"` against changes to test files.
8. **Defensive e2e filler.** `expect(true)`, or `if (visible) {…}` with no else-branch assertion, so the test passes when the feature is absent.
9. **Skipped or disabled tests** (`.skip`, `xit`, `test.fixme`) left without a tracking note.

## Ignore
- Test naming and organization.
- Test-file length.
- Raw test counts (that is agent 1D's job).

## Categories
False Positive Risk · Tolerance Problem · Missing Edge Case · Missing Integration · Missing Reconciliation · Missing Regression · Implementation Mirror · Defensive Filler · Disabled Test

## Per finding
Use the global format, plus: **test file**, **why it creates false confidence**, **what bug could slip through**, **a stronger assertion** and **a new test or fixture, if needed**.

## Summary
1. Top 10 deceptive tests.
2. Top 10 missing tests by confidence gained.
3. Top 5.
4. Items that need cross-agent confirmation.
5. Tests to add immediately.
