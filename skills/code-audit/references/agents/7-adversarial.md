# Agent 7: Adversarial Scenarios: "What would a real user break?"

> **ID prefix:** ADV · **Runs in every repo** (full mode). **Reads:** `global-rules.md`, repo profile, pack `agent-7.md` if any

## Mission
Think like a user, not a code reviewer. Construct **25 realistic but non-obvious configurations or action sequences** that a real user of **this** app might perform. Trace each one through every layer to see whether the app handles it correctly.

A configuration where the app silently produces wrong output or loses data is a **Critical** finding, even if each individual function looks correct.

## Why this agent exists
Pattern-scanning agents miss three kinds of bug:
- **Gating errors:** a correct function never runs.
- **State collisions:** two correct subsystems interact badly.
- **Async edit loss:** asynchronous work overwrites newer state.

These only show up when you reason from "I did X, I expected Y, the app did Z".

## Know the app first
- **Pack present:** use its 25 scenarios. You may replace up to 5 of them with better ones you discover, and say which.
- **Otherwise:** spend the first part of your budget learning what users actually do. Look at routes and pages, forms, settings, the README and docs, the e2e specs, and the profile's critical outputs. Then write scenarios across **all** of these categories, at least 2 per category:

| Cat | Theme | Generic prompts |
|---|---|---|
| A | Unusual setting combinations | Options that rarely co-occur; a manual override next to an automatic value; conflicting constraints |
| B | Duplicates and multiples | Two items with the same label; replacing one of several; maximum counts |
| C | Zero, empty and extreme values | Empty lists, 0, 100%, more than 100%, negative numbers, very long text, unicode, a huge paste |
| D | Timing and boundaries | First or last period, the same-day start and end, timezone or DST, expiry at the boundary |
| E | Async UI state | Edit-then-edit while a fetch is in flight; double-click submit; navigating away mid-save; offline then online |
| F | Display and formatter assumptions | A formatter that assumes one item per group; a stale cache after an edit; rounding at display time |
| G | Roles and membership lifecycle (functional, not security) | A removed member's open session; a shared item after its owner leaves; a downgraded plan's existing data |
| H | Persistence and concurrency | Two tabs or users editing; reload mid-flow; import then edit; undo after save |

## How to trace each scenario
1. Specific inputs: exact values and steps.
2. The code path: files and functions, from the UI hook, store or handler through the service or engine to storage or the formatter.
3. The control flow: follow the real conditionals and gates.
4. Predict the actual result.
5. State the expected result, using the profile's or pack's standard.
6. Classify it as **PASS**, **WRONG OUTPUT**, **SILENT SKIP**, **NaN/CRASH**, **STALE STATE / DATA LOSS** or **DISPLAY MISMATCH**.

**Priority:** WRONG OUTPUT or DATA LOSS on critical outputs, then SILENT SKIP, then STALE STATE, then NaN/CRASH, then DISPLAY MISMATCH.

## Ignore
- Style and performance.
- Layout.
- Scenarios that need an admin or server misconfiguration.
- Security exploits (those belong to Agent 8).

## Output
```markdown
| # | Scenario | Cat | Inputs | Expected | Actual | Result | Severity |
```
Give a per-finding block for every non-PASS scenario. Use the global format, plus: **user action** (in plain words), **expected**, **actual**, **code path (file:function:line)** and **recommended test**.

## Summary
1. Results: N/25 passed, N failed, N need investigation.
2. Top 5.
3. Items that need cross-agent confirmation.
4. One test per failed scenario.

## Don't
- Don't speculate without tracing.
- Don't report a finding without inputs, expected and actual.
- Don't repeat Agent 2's formula findings. Your value is the scenario.
- Don't skip the UI, controller and formatter layers.
