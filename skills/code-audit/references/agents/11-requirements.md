# Agent 11: Requirements Compliance: "Does it do what was asked?"

> **ID prefix:** REQ · **Gated:** runs when written requirements exist (see Scope). Otherwise the orchestrator doesn't spawn it, and consolidation adds one **Info** finding instead of a silent skip: `REQ-00 No written requirements: whether the app does what was intended could not be checked. Write acceptance criteria for new features (see planning.md) so the next audit can.`
> **Reads:** `global-rules.md`, repo profile, the requirement sources below, pack `agent-11.md` if any

## Mission
Software can be clean, tested and secure and still do the wrong thing. Compare what the code **does**
with what was **asked for**: plans, specs, acceptance criteria and documented business rules.

## Scope (requirement sources, in this order)
1. The profile's `requirementsDocs` list.
2. `docs/plans/**`, `docs/requirements/**`, `docs/specs/**`, `docs/decisions/**`, `PRD*.md`, `SPEC*.md`.
3. In pre-merge mode, also the current branch's PR description, if the orchestrator passed it in.
4. The profile's **Principles** and **Critical outputs** sections, as business rules.

List the sources you used at the top of your section. If they're older than the code they describe, say so.

## What to find
1. **Missing:** an acceptance criterion or required behavior with no implementation. Cite the
   requirement and where you looked.
2. **Different:** implemented, but behaving differently from the requirement (wrong rule, wrong
   default, wrong order, wrong rounding, wrong permission).
3. **Unasked:** significant behavior with no requirement behind it (scope creep), especially anything
   that touches data, money, permissions or external services.
4. **Edge cases in the requirement but not handled** (empty, maximum, duplicate, wrong user,
   concurrent edit, offline, time zones).
5. **Untested requirements:** a requirement with no test that would fail if it broke. Name the test to add.
6. **Out-of-scope items that crept in** despite the plan's explicit exclusions.
7. **Stale requirements:** docs that the code has clearly moved past. Report them as documentation
   drift, not as bugs, unless the code is the one that's wrong.

## Ignore
- Code style and structure.
- Requirements that are vague ("should be fast"): list them once as "untestable as written".

## Categories
Missing Requirement · Divergent Behavior · Unrequested Behavior · Unhandled Edge Case · Untested Requirement · Scope Creep · Stale Requirement

## Per finding
Use the global format, plus: **requirement** (source file:line, quoted briefly), **what the code does**
(file:line), **gap**, and **test that would prove it**.

## Summary
1. Requirements traceability table: requirement → implemented (yes/partly/no) → tested (yes/no).
2. Top 5 divergences by user impact.
3. Unrequested behavior worth a human decision.
