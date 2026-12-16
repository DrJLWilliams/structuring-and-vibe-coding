# Lessons from building a production app with AI

Every guardrail in this repo exists because something went wrong without it. These are the
stories behind them, with the product details removed.

## 1. "Same change in 25 places"

Features and fixes were added wherever was convenient for the session at hand. Months later a simple
change to how one value was rounded needed edits in more than two dozen files, and missing one meant a
visible mismatch. **Guardrail:** `codebase-discipline.md`, the duplicate-code lint rules, and the
audit's copy-paste check (jscpd).

## 2. The loop that hid a broken formula

A UI hook computed a set of yearly values and saved them into the project data. The calculation engine
then read those saved values back as inputs. The real formula in the engine was wrong, but nobody saw
it, because the screen kept showing the stale saved numbers. **Guardrail:** `single-source-of-truth.md`:
outputs flow one way and are never saved back as inputs.

## 3. Two screens, two answers

A detail table did its own simple math while the engine used a more accurate formula. The summary card
and the table disagreed. Users spotted it before the developers did. **Guardrail:** one value, one
source. Every screen reads the same output field.

## 4. Eight bug reports, one cause

Blank summary cards, a 0% ratio, a missing line in a chart, an export with a gap: eight separate reports.
All came from one data path that stored 0 and kept the real value somewhere else. **Guardrail:**
`bug-intake.md`: look for the shared consumer before filing or fixing each symptom.

## 5. Fixes that vanished

Several AI sessions and worktrees edited the same files. `git add .` swept half-finished work from one
session into another's commit, and some fixes were simply lost. Later, the same bugs were re-solved from
scratch. **Guardrail:** `git-discipline.md`: stage by filename, quiesce before committing, and
`git log -S` before re-solving a "regression".

## 6. The typecheck that checked nothing

`tsc --noEmit` passed for weeks while type errors piled up, because the root `tsconfig.json` only listed
project references and contained no files. **Guardrail:** the starter's `typecheck` script uses
`tsc -b --noEmit`, and CI runs the same script as the hook.

## 7. Two API keys in a transcript

A session went looking through `.env` files for a key to test with and printed two real keys, through a
"masking" regex that didn't recognise a new key prefix. **Guardrail:** `secrets.md`: check that a value
is set, never print it, and rotate anything that leaks.

## 8. The 1,500-line file nobody could change

Without a size limit, AI assistants keep appending to whatever file is open. The result is a file that
no human and no model can hold in its head, so every change breaks something. **Guardrail:** the hard
300-line `max-lines` rule in the pre-commit hook.

## 9. Tests that couldn't fail

A suite with hundreds of passing tests still let real calculation bugs through, because many tests only
checked that something rendered, or compared the code against its own output. **Guardrail:** the audit's
test-honesty agent ("are my tests lying to me?") and the rule that calculation tests are checked against
an independent source.

## 10. The boundary rule that never fired

The "features can't import each other" lint rule was configured and passing, so everyone assumed the
architecture was protected. But the import plugin couldn't resolve TypeScript files or path aliases,
and a rule that can't resolve an import silently skips it. **Guardrail:** the starter sets an import
resolver, and the starter README says to prove the rule works by breaking it once on purpose. Every
guardrail should be tested both ways: it must catch the problem, and it must let normal work through.

## 11. The review that contradicted itself

While this guide was being revised, a second AI model from a different family reviewed the first
model's work. One of its recommendations was to keep the guide simple and not add more agents. In the
same reply it proposed four new checklists. The first model pointed out the contradiction, the reviewer
agreed, and the recommendation was revised. It's the kind of slip a model rarely catches in its own
work. **Guardrail:** `docs/cross-model-review.md`: a different model challenges the work, each side
answers with evidence, and tests, primary sources and the human settle what's left.
