# Codebase discipline: respect the structure, keep it DRY

**The failure this prevents:** a feature or fix added as a one-off that ignores the existing
structure, duplicates logic, and doesn't consider what else depends on it. Repeat that a few dozen
times and you get the same change needed in 25 places, because there is no single source of truth.
Every one-off that drifts from the structure adds entropy.

## Before writing code (every feature, every fix)

1. **Place it right.** New code goes in the correct feature folder, not at the root or wherever is
   convenient. Read `architecture.md` first.
2. **Find the single source of truth.** Search for an existing helper, type or constant before
   writing a new one. Reuse, don't reinvent.
3. **Fix at the source, not the symptoms.** If a fix tempts you to change the same thing in several
   places, stop. That is the signal that a single source of truth is missing. Consolidate into one
   place, then fix it once. "Change it in 25 places" is a smell, not a task.
4. **Think about ripple effects first.** What depends on this? What else must change? What has to
   stay true? A local fix that breaks a distant assumption is worse than no fix.
5. **Refactor toward the pattern, not away from it.** Leave the code more consistent than you found it.

## The balance (don't overcorrect)

This is **not** a license for premature abstraction. Remove duplication that genuinely exists or is
about to. Put new code in the right place. But don't invent speculative layers for things that aren't
duplicated (see `dont-over-engineer.md`). When a one-off really is necessary, flag it in a comment
and name the debt, so the codebase doesn't drift silently.
