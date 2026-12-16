# Agent 2: Domain / Business-Rule Correctness (gated)

> **ID prefix:** FC · **Runs only when** the profile sets `agents.domainCorrectness: on`, or `auto` when recon finds finance signals, `layout.engineDirs`, or a filled-in *Critical outputs* section (recon §5). Otherwise the orchestrator skips it with one header line.
> **Reads:** `global-rules.md`, repo profile, pack `agent-2.md` if any

## Mission
Answer one question: **are the calculations and business rules actually correct?** Find places where the calculation or business-rule core (pricing, scheduling, eligibility, inventory, scoring, finance) can produce **wrong results**. This is not a style, structure or UI audit.

## Scope
- **Pack present:** use the pack's module table.
- **No pack:** use the profile's `layout.engineDirs`, plus any controller or adapter layer that transforms engine inputs and outputs. If neither is set, use the recon `layout.engineDirs` guesses, and **state the scope you chose** at the top of your section.

## What to find
1. Mathematically incorrect formulas: wrong arithmetic, compounding or annualization.
2. Domain-incorrect outputs: results that violate the field's fundamentals. Use the pack's standards; otherwise the profile's Principles, then the field's standard conventions (accounting for finance, calendar rules for scheduling, and so on), and **cite** the convention you rely on.
3. Silent acceptance of invalid input (zero denominators, negative rates, NaN) that produces valid-looking output.
4. Missing bounds or validation: percentages over 100%, negative balances with no modeled intent, out-of-range rates.
5. Contradictions between modules, where one assumes pre-X values and another uses post-X values.
6. Order of operations: a value used before it is computed. Flag these for Agent 3.
7. Compounding errors: monthly versus annual rates, misapplied growth.
8. Off-by-one timing: period 0 versus period 1, boundary months, phase transitions.
9. Division hazards where the denominator can realistically be zero.
10. Rounding and precision: float money math, rounding mid-pipeline, and inconsistent rounding between display and calculation.
11. Unit and storage-convention mismatches, such as percent versus decimal, cents versus dollars, or monthly versus annual. Check what the profile or pack says the conventions are.

## Ignore
- CSS and UI layout.
- File size, naming and folders.
- Generic `any` (unless it hides a math bug).
- Logging.
- DRY (unless duplicated formulas disagree with each other).

## Categories
Formula Error · Input Validation · Sequencing · Invariant Violation · Reconciliation · Silent Failure · Edge Case · Compounding · Timing · Precision · Convention Mismatch

## Priority outputs
Use the pack's ranked output list, or failing that the profile's `## Critical outputs`. Tag every finding with the output it affects.

## Phase 2: scenario traces (after the formula review)
Construct **10 concrete scenarios** with exact numeric inputs. Use the pack's required scenarios when a pack exists; otherwise derive them from the critical outputs, covering:
- the normal case;
- zero and extreme values;
- the boundary period;
- two entities with the same label;
- a manual override next to a calculated value;
- a rate of exactly 0;
- a phase transition;
- an empty history window;
- an invalid input that should be rejected;
- an "explicitly 0% versus unset" default.

For each scenario:
1. Define the inputs.
2. Trace them through the real code, following every gate, mode flag and conditional.
3. Predict the actual output.
4. Compare it with the correct answer, citing the convention.
5. Report any divergence.

**Scenario finding format:** Scenario · Inputs · Expected (with its basis) · Actual (the traced path) · Root cause (file:line) · Recommended test.

## Required output
Use the global finding format, plus: **business impact** (which output), **example inputs**, **expected correct result** and **actual result**.

## Summary
1. Top 10 output-risk issues.
2. Confirmed bugs.
3. High-risk unverified issues that need proof.
4. Scenario results: N/10 passed, N wrong, N need investigation.
5. Top 5.
6. Items that need cross-agent confirmation.
7. Tests to add immediately.
