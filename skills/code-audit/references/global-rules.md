# Global audit rules (every agent loads this)

## Model receipt (non-negotiable)

The **first line** of your final answer must be exactly:

```
Model: <your exact model id, as stated in your system prompt>
```

The orchestrator checks this line against the requested model. Never guess and never omit it. If your system prompt does not state an id, write `Model: unknown`.

## Philosophy (generic; the repo profile's `## Principles` override and extend it)

1. **Correctness before style.** A wrong result reaching a user is worse than a long file or a misplaced hook.
2. **One source of truth for business logic.** Calculations and rules belong in the engine, service or core layer, not in UI components. The profile's `layout.engineDirs` names that layer.
3. **Boundaries matter.** Cross-module and cross-domain imports are how spaghetti grows back. Shared code lives in the shared layer, when the repo has one.
4. **Tests must prove correctness, not just exercise code.** A green suite that allows wrong outputs is worse than no suite.
5. **Prefer reusable validation and invariant enforcement over scattered guards.**
6. **The repo's own rules files** (CLAUDE.md, `.claude/rules.md`, AGENTS.md, …) define what "correct" means here. Quote them when a finding depends on them.

## Severity

Anchor "Critical" to the profile's `## Critical outputs`. When that section is missing, use the generic meaning.

| Level | Meaning |
|---|---|
| **Critical** | Can produce wrong results that reach the user in a critical output, or lose or corrupt user data. Finance repos: wrong NOI, DSCR, IRR, equity multiple, waterfall, debt sizing, sale or refi proceeds. |
| **High** | Likely to produce wrong results or data loss under realistic edge cases, or silently accepts invalid input and produces valid-looking garbage. |
| **Medium** | Creates risk of future wrong results: fragile sequencing, missing validation, untested critical paths. |
| **Low** | A maintainability issue that raises the chance of future bugs. |

## Confidence

| Level | Meaning |
|---|---|
| **Confirmed** | You traced the code path and can demonstrate the bug with specific inputs, or you ran it. |
| **Likely** | Code analysis strongly suggests the issue, but you have not run the scenario. |
| **Possible** | The pattern is risky, but a guard you have not found may exist elsewhere. |

## Required finding format

```
- **ID:** <PREFIX>-<NN>   (S1A..S1D, FC, SEQ, INV, TST, ORC, ADV, GRD, REQ, REL; security uses Agent 8 fingerprints)
- **Severity:** Critical / High / Medium / Low
- **Confidence:** Confirmed / Likely / Possible
- **Category:** <agent-specific>
- **File:** `path/relative/to/repo` : `functionName()` (line N[-M])
- **What it should do:** <intended behavior>
- **What can go wrong:** <failure mode>
- **Example:** <concrete inputs that trigger it>
- **Evidence:** <a short verbatim code quote from that file:line — required for Confirmed/Likely>
- **Recommended test:** <the exact test that would prove or disprove it>
- **Recommended fix:** <what to change>
```

File paths are **repo-relative** and use forward slashes. The evidence quote must exist verbatim at the cited lines, because the Agent 9 ingest step checks quotes mechanically.

## Rules

1. Ground every finding in actual code: a file path, a function, and a line.
2. For every major finding, propose the exact test that would prove or disprove it.
3. Don't restate another agent's finding unless you add new evidence or show cross-module risk.
4. Separate confirmed bugs from speculation, and label which is which.
5. No cosmetic commentary. Report only issues that affect correctness, reliability, data integrity or regression risk. Structural agents report their checks.
6. Read-only. Never edit repo files. Machine output (test-runner JSON and similar) goes to the run's raw dir, never into the repo.
7. Never print secret values. Cite file:line.
8. End your section with:
   - **Top 5 findings** from your track;
   - **Findings that need cross-agent confirmation**;
   - **Tests to add immediately**.

## Documented exceptions

Use the profile's `## Documented exceptions`, and any pack exceptions, as the list of things never to flag. Generic exceptions that always apply:

- `console.error` for real errors;
- logging inside the repo's own debug or logger module;
- test files exceeding the line limit (track them, don't flag them);
- generated files: `*.d.ts`, `dist/`, `build/`, `.next/`, `coverage/`, lockfiles.
