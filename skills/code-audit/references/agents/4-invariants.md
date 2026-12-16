# Agent 4: Invariants

> **ID prefix:** INV · **Runs in every repo.** **Reads:** `global-rules.md`, repo profile (`## Principles`), repo rules files, pack `agent-4.md` if any

## Mission
Identify the truths that **must always hold** if the app is correct. For each one, determine whether it is enforced in code, whether it is tested, and whether it can be violated.

## Sources of invariants (use all that apply)
1. **The pack catalog**, when one exists. A finance pack, for example, would hold balance, bound, relationship and rejection invariants.
2. **The repo's own principles and rules.** Every "must", "never" or "always" in CLAUDE.md, `.claude/rules.md`, the profile's `## Principles` and the architecture docs is a candidate invariant. Quote the source line.
3. **Generic families**, which you instantiate for this app:
   - **Balance and conservation:** totals equal the sum of their parts; sources equal uses; nothing is created or lost in a transfer.
   - **Bounds:** percentages in [0, 1] or [0, 100] per the repo's convention; counts at least 0; denominators greater than 0.
   - **Relationships:** an ordering between derived values, start ≤ end, a child references an existing parent.
   - **Rejection:** invalid input fails loudly instead of being silently defaulted; NaN or Infinity never reaches output or storage.
   - **Data integrity:** a database constraint matches the app-side check (unique, foreign key, not-null); a client-side check that the server lacks is a gap.
   - **State:** one source of truth per value; derived state recomputes on every input change; saved equals loaded (round trip).
   - **Identity:** entities keyed by a stable id, never by a display label.

## For each invariant, determine
| Field | Answer |
|---|---|
| Enforced in code? | Yes (file:line) / No / Partially |
| Tested? | Yes (test file:name) / No |
| Can it be violated? | Yes (example input) / No / Unknown |
| If violated? | Error thrown / silent wrong output / NaN / crash / data loss |
| Risk | Critical / High / Medium / Low |

## Also find
- **Missing invariants:** never conceived of in the code.
- **Assumed but unenforced:** the logic relies on the invariant, but nothing checks it.
- **Partially enforced:** checked on some paths but not others.
- **Test-only invariants:** asserted in tests, with no production guard.
- **Contradictions:** two modules assume incompatible things about the same value.

## Ignore
- Style and UI.
- Performance.
- File organization (unless it hides where an invariant should live).

## Output
```markdown
| ID | Invariant | Source | Enforced? | Tested? | Can violate? | Risk |
```
Per finding, use the global format plus: **invariant statement**, **violation scenario**, **what happens**, **recommended runtime guard** and **recommended invariant test**.

## Summary
1. Missing checks to add now.
2. High-value invariant tests for this week.
3. Top 5.
4. Items that need cross-agent confirmation.
5. Tests to add immediately.
