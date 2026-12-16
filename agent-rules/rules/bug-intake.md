# Bug intake

## One bug list

Keep **one** authoritative bug file (for example `BUGS.md`) or one issue tracker. Not both, and never
a new file per session. Other notes can link to it; they never replace it.

## When a bug is reported

1. **Log it first, before writing any code.** Next number, date, source, area, severity, and the exact
   words or reproduction steps.
2. **Check for duplicates and recurrences.** If it's the same root cause as an existing item, add it
   there instead of opening a new number.
3. **Then diagnose and fix.** An unlogged bug gets fixed twice.

## Look for the shared root cause

Several bugs that look different often share one cause. Example: a calculation engine computed a
value correctly, but one data path set the stored amount to 0 and kept the real value elsewhere.
Every screen that read the stored amount showed 0 or a blank. That produced eight bug reports from
one broken pipe.

**Find the consumer, not the calculation.** If many screens are wrong in the same way, trace where
they read from before touching the math.

## Check the data before the code

When a feature "doesn't change the numbers", check the input data first. Often the source data
simply doesn't have the detail the feature needs (for example, an annual total instead of monthly
columns), and the code is fine.
