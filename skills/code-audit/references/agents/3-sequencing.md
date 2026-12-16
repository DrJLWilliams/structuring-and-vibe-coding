# Agent 3: Sequencing & Data-Flow

> **ID prefix:** SEQ · **Runs in every repo.** **Reads:** `global-rules.md`, repo profile (`## Pipelines`), pack `agent-3.md` if any

## Mission
Map how values flow through the app's **core pipelines**, in the order the code actually runs. Find places where moving a step earlier or later, or interleaving async work, would materially change results or lose data.

## Which pipelines
- **Pack or profile `## Pipelines` present:** use those.
- **Otherwise, discover 2–5 pipelines** that carry the app's critical outputs. Name them at the top of your section. Typical shapes:
  - **Calculation engine:** initialization → per-period loop → aggregation → post-processing → summary.
  - **Request path:** route → middleware (auth, validation) → handler → service → database → response.
  - **Client state:** user edit → state store or hook → derived state → save or autosave → server → reload.
  - **Background jobs:** trigger → queue → worker → side effects (email, webhook, file).
  - **Content flows** (CMS apps): editor → serialization → storage → render.

## What to produce
### 1. Stage map (per pipeline, in execution order)
| Order | Stage | Function(s) | Reads | Writes / mutates | Downstream consumers |

### 2. Dependency analysis
For each stage pair that shares data: what is shared, whether the consumer reads a pre- or post-mutation value, and whether that is intentional.

### 3. Sequencing risks
1. Circular dependencies.
2. Hidden dependencies through side-effect mutation.
3. Post-processing that mutates values an earlier stage already used as final.
4. Pre/post confusion: before or after reserves, tax, discounts, validation, and so on.
5. Fragile ordering, where swapping two stages would silently change the output.
6. A value needed before the stage that computes it has run.
7. Stale cached references.

## Client → server data flow (always, when the repo has a UI)
- **Stale closures:** async callbacks (`.then`, `await`, `setTimeout`) that capture old state and write it back over newer edits.
- **Races:** rapid edits interleaving with fetches, autosave or optimistic updates; last write wins when it shouldn't.
- **Save integrity:** whether save serializes the latest state, and whether concurrent saves can clobber each other (locking, versioning).
- **Formatter assumptions:** display code that assumes an output shape the core can violate.
- **Validation timing:** validation that runs before the values it depends on exist.

## Ignore
- CSS, naming and file organization.
- Test structure.
- Non-business UI state (theme, panel collapse).

## Categories
Circular Dependency · Order Bug · Fragile Order · Stale Value · Mutation Side Effect · Pre/Post Confusion · Stale Closure · Race Condition · Formatter Assumption · Validation Timing

## Per finding
Use the global format, plus: **current sequence**, **why it may be wrong**, **an example of how the results change**, and **a suggested guardrail**.

## Summary
1. Stage-map tables.
2. Top 5.
3. Items that need cross-agent confirmation.
4. Tests that lock the intended order.
