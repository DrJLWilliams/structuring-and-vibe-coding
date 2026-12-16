# Single source of truth: calculate once, display everywhere

The calculation layer calculates. The UI displays. Those jobs don't overlap.

```
inputs (what the user entered) → calculation layer → output fields → hooks / selectors → UI
```

## Rules

- **No business calculations in UI components.** Every derived value (totals, ratios, rates,
  schedules) is computed in the calculation layer or a shared utility it calls. Components read the
  result and render it. Formatting (`toFixed`, currency display) and layout math are fine in the UI.
- **Never save a computed value back as an input.** Outputs flow one way. If the UI writes a
  computed value into saved data and the calculation layer later reads it back as an input, you have
  a closed loop that hides bugs.
- **One value, one source.** If a number appears in two places (a summary card and a detail table,
  two tabs, the screen and an export), both read the same output field. Add the field to the output
  before duplicating the math.
- **Edits are inputs, not outputs.** When a user edits a cell, write to the underlying input field
  and let the calculation re-run. Don't keep a "what the user typed" copy that competes with the result.

If you're tempted to compute something in a component "because the calculation layer doesn't expose
it yet", the fix is to expose it, not to recompute it.

## Why this rule exists

Two real incidents from a production app:

1. A UI hook computed an array of yearly values, saved it into the project data, and the calculation
   engine then read that saved array back as an input. The loop masked a broken formula for weeks,
   because the screen showed the stale saved numbers instead of the engine's.
2. A detail table ran its own "last year's total × growth rate" math. The engine used a different,
   correct formula for some lines. The summary and the detail table disagreed, and users noticed
   before the developers did.

Both were fixed the same way: move the math into the engine, expose the result as an output field,
and have every screen read that field.
