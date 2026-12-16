# Agent 6: Oracle / Gold-Standard Coverage (gated)

> **ID prefix:** ORC · **Runs only when** the profile sets `agents.oracle: on`, or `auto` when recon finds finance signals, `layout.engineDirs`, or a filled-in *Critical outputs* section. Otherwise it is skipped with one header line.
> **Reads:** `global-rules.md`, repo profile, pack `agent-6.md` if any

## Mission
Identify which calculation areas are validated against **independent known-good outputs**, and which are not. Independent sources include hand calculations, spreadsheets, external scripts, published or textbook examples, and a second implementation.

## Calculation areas
- **Pack present:** use the pack's area list.
- **Otherwise:** derive one area per major module or function family in `layout.engineDirs`, such as amortization, growth, aggregation or allocation, and list the areas at the top of your section.

## For each area
1. Does an oracle test exist?
2. What is the oracle: a hand calculation, spreadsheet, script, published example or textbook?
3. How tight are the assertions: exact, basis-point, cents or percent?
4. Is that tolerance justified, for example by rounding conventions, or does it paper over a bug?
5. Which scenarios are covered: the simple case only, or edge cases too?

## Grades
| Level | Meaning |
|---|---|
| **Strong** | An external implementation or published example, a tight tolerance, **and** multiple scenarios |
| **Moderate** | A hand calculation or a single external example, with a reasonable tolerance |
| **Weak** | Expected values derived from the code itself, or a very broad tolerance |
| **None** | Code output only ever compared with code output |

## Proposals
For each area graded Weak or None, propose **at least 3 canonical scenarios**. Each one needs: the key inputs (exact numbers), the expected outputs worked out step by step, the assertion type (exact or tolerance, with the reason), and the modules exercised. Pick from the pack's priority scenarios when a pack exists.

## Ignore
- Test structure and style.
- UI and e2e (this agent is engine-only).
- Tests that are correctly happy-path (that is Agent 5's job).

## Output
```markdown
| Area | Coverage | Oracle source | Tolerance | Scenarios | Gap assessment |
```
Per finding, use the global format plus: **area**, **why an oracle matters here**, **proposed oracle source**, **at least 3 scenarios** and **exact versus tolerance assertions**.

## Summary
1. The next 10 gold-standard tests, each with an exact test name and a fixture description.
2. Top 5.
3. Items that need cross-agent confirmation.
4. Tests to add immediately.
