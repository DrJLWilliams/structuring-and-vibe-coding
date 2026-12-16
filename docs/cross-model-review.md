# Cross-model peer review: let two AIs argue

**Have a second AI model, from a different vendor, review what your first AI built. Then have the
first one review the review. You decide what stands, and tests and evidence settle the facts.**

One model reviewing its own work tends to agree with itself: it shares the same blind spots, the
same training gaps and the same assumptions about what "done" means. A different model brings a
different set. The value isn't that the second model is smarter. **The value is in the
disagreement**, because every disagreement points at something nobody had checked yet.

## Where it fits

Use it at the stages where a mistake is expensive (see the six-stage workflow in the
[README](../README.md#the-workflow-six-stages)):

- **Strategize / Architect:** a plan, a schema, a folder structure, a security design.
- **Verify / Release:** a finished feature, an audit report, a migration, a release checklist.
- **Guardrails themselves:** your lint config, hooks and CI. (This guide was reviewed this way.)

Skip it for small, reversible changes. The commit hook and CI already cover those.

## The loop

1. **Builder works.** Your main assistant (say Claude Code) builds or writes the thing.
2. **Independent review.** Give the second model (say ChatGPT) the **artifact itself**: the code,
   the document, the diff. Don't give it the builder's explanation of why it's right, or it will
   anchor on that. Ask for specific findings with evidence, not a grade.
3. **Builder reviews the review.** Paste the findings back to the builder and ask it to
   **challenge** each one, not apply it. For each finding it says: agree (and why), disagree (with
   evidence), or can't tell (and what test would settle it).
4. **Take the disagreements back.** Send the builder's pushback to the reviewer. Let them go a round
   or two. Many disagreements dissolve here: one side finds the other's evidence convincing.
5. **Evidence settles facts.** If the dispute is about how something behaves, run it: a test, the
   tool's own output, the official docs. Neither model's confidence counts.
6. **You settle judgment calls.** Where it's a trade-off rather than a fact (how strict, how much
   process, what to skip), you decide. Record the decision and why in a
   [decision record](decisions/), so the next session doesn't relitigate it.

## Rules that make it work

- **Neither model is the authority.** Not the builder, not the reviewer, not the one that sounds
  surest. Reproducible tests, primary sources and your judgment are.
- **Don't let the builder take the review as gospel.** An assistant that applies all 30 suggestions
  without pushing back hasn't reviewed anything. Ask it outright: *"Which of these do you disagree
  with, and why?"*
- **Agreement isn't proof.** Two models agreeing on a claim about a library still means checking
  the library. They can share the same out-of-date training data.
- **Watch for scope creep.** Reviewers love adding things. Every addition has to earn its place for
  *your* audience; "nice to have" is a reason to skip it.
- **Ask for evidence in the format you can check:** file and line, the command and its output, a
  link to the official doc.
- **Mind what you paste.** You're sending your work to another company's service. Never paste
  secrets, `.env` files, customer data or anything under NDA. Strip it first.

## Worked example: how this guide was reviewed

This guide was built with Claude Code, then reviewed by ChatGPT, then debated. What happened:

| Round | What happened | Who turned out right | How it was settled |
|---|---|---|---|
| Review | ChatGPT sent 32 suggestions. The first pass folded many in. | n/a | The human asked: *"did you have a good conversation with ChatGPT on it, or did you just take what it said as gospel?"* That started a real debate. |
| ESLint version | ChatGPT said move from ESLint 9 to 10. | ChatGPT | ESLint 9 reached end of life on 2026-08-06 (official notice). Ported, and the self-test proved every rule still fires. |
| Supabase CLI | Claude said CLI v3 had removed the `--linked` flag. ChatGPT said it was only deprecated. | ChatGPT | Ran the CLI: it prints a deprecation warning and still works. Claude's claim was corrected. |
| Extra checklists | ChatGPT recommended four new checklists while also recommending against adding more audit agents. | Claude | Claude pointed out the inconsistency. ChatGPT agreed, withdrew three and kept one (operational cost). |
| TypeScript 7 | Should the setup force projects back to TypeScript 5.9? | Both, partly | New projects: use the tested stack. Existing projects: never downgrade their compiler. |
| Release-age delay | ChatGPT wanted new npm packages held for 3 days; Claude wanted 7. | Unresolved | A genuine trade-off (speed of fixes vs. time for a hijacked release to be caught). The human decided: 7. |

ChatGPT's own summary afterwards: *"Claude knows your implementation intimately. I bring an
independent perspective and challenge its decisions. Then Claude challenges mine. The value is in
the disagreement."*

Notice what made it work: both sides changed their minds at least once, every factual dispute was
settled by running something, and the one real trade-off went to the human.

## Prompts you can copy

**To the reviewer (step 2):**

> Review the attached [code / plan / config]. It's for [audience and goal]. List concrete problems
> only: for each, say what's wrong, where (file and line or section), why it matters for this
> audience, and the evidence (a doc link, a command and its output, or a reproducible case). Say
> which ones you're unsure about. Don't suggest additions unless leaving them out would cause a real
> failure.

**To the builder (step 3):**

> Here's an independent review of your work. Don't apply anything yet. For each finding, say whether
> you agree, disagree or can't tell. Back each answer with evidence: run it, cite the source, or name
> the test that would settle it. Point out any finding that contradicts another one.

**Back to the reviewer (step 4):**

> The author disagrees with some of your findings. Here is their response with evidence. For each
> one, either show why your original point still stands, with evidence, or withdraw it.

## With the `code-audit` skill

The [`code-audit`](../skills/) skill builds this in as **Agent 9**: say *"run an audit with external
review"* and it exports a package for a second model, then *"ingest external review"* reconciles the
reply against the evidence instead of appending it. An external claim stays a claim until a check
confirms it.
