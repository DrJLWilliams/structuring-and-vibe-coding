# Copy-paste audit prompts (for any AI tool)

**The [`code-audit`](../skills/code-audit/SKILL.md) skill runs these checks as parallel agents in Claude
Code. If you use Cursor, Copilot, Codex, ChatGPT or anything else, paste these prompts instead.** They
cover the same ground in a lighter form: one pass at a time, in a fresh chat each, with the repo (or
the relevant files) attached.

The prompts are only as good as what you do with the output. Two rules matter more than any prompt:

1. **Review first, patch later.** Every pass below is read-only. Nothing gets changed until you have
   read the findings and picked which ones to fix, by ID. An AI told to "find and fix" will happily
   rewrite half the repo to address a finding that turns out to be wrong.
2. **Evidence settles it.** A finding without a file, a line and a way to prove it is a guess. Ask for
   the test that would confirm it, and run that test before you believe it.

For the strongest results, run the passes with one model and give the findings to a second model from
a different vendor to challenge. See [cross-model review](cross-model-review.md).

## The order

```text
finish the feature → freeze it → structure → single source of truth → tests → real-user scenarios
→ security → supply chain → release gate → you approve finding IDs → fix pass → re-run what failed
```

You don't need every pass every time. Structure and tests after every few features; security, supply
chain and the release gate before anything goes public.

## Shared preamble (paste at the top of every pass)

```text
You are reviewing this repository. This is a READ-ONLY review: do not modify, create or delete any
file, and do not propose a patch yet.

For every finding give:
- ID (use the prefix for this pass, then a number: STR-01, STR-02, ...)
- Severity: critical / high / medium / low
- Location: file path, function, line
- What is wrong, in one or two plain sentences
- Evidence: the exact code or output that shows it
- How to prove it: the test, command or input that would confirm it
- Confidence: high / medium / low

Rules:
- Ground every finding in actual code. No generic advice.
- Separate confirmed problems from possible ones.
- If something looks fine, say what you checked. Never say "looks good" without evidence.
- End with the top 5 findings in priority order and anything a human must confirm.
```

## 1. Structure and duplication (`STR`)

```text
Act as the developer who has to maintain this codebase for the next two years.

Find:
- files over 300 lines and functions over 150 lines
- logic that lives in more than one place (the same calculation, validation, formatting or parsing
  written two or more times), with every location listed
- features or modules that import each other's internals instead of going through a shared layer
- business logic sitting inside UI components or API handlers
- config, constants and magic numbers scattered across files
- dead code: unused exports, files nothing imports, commented-out blocks
- names that no longer match what the code does, and comments that are stale or wrong
```

## 2. Single source of truth (`SST`)

```text
Act as an auditor checking that every number the app shows has exactly one source.

For each important value the app calculates or displays:
- trace where it is computed, stored and displayed
- flag any value computed in more than one place, or computed differently on two screens
- flag any output that is saved and later read back as an input (a loop that can hide a wrong formula)
- flag rounding or formatting that happens before a calculation instead of only at display time
- flag two different storage conventions for the same kind of value (percent as 5 vs 0.05, cents vs
  dollars, local time vs UTC)
```

## 3. Test honesty (`TST`)

```text
Act as a skeptic asking: are these tests lying to me?

Find:
- tests that can't fail: no assertions, only "it renders" or "it didn't throw", or expected values
  copied from the code's own output
- calculation tests that aren't checked against an independent source (a hand calculation, a
  spreadsheet, a published example)
- important behavior with no test at all, listed by file and function
- skipped, focused (.only) or commented-out tests
- mocks so broad that the test no longer exercises the real code

Then list the minimum set of tests that must exist before the next release, and say which of them
should block a release if they fail.
```

## 4. Real-user scenarios (`ADV`)

```text
Act as a real user trying to break this app without meaning to.

First learn what users actually do: read the routes, pages, forms, settings and README.

Then write 15 realistic but unusual scenarios and trace each one through the code:
- unusual combinations of settings, manual overrides next to automatic values
- duplicates: two items with the same name, replacing one of several, the maximum count
- empty, zero, negative, 100%, over 100%, very long text, unicode, a huge paste
- the first or last period, the same start and end date, time zones and DST
- double-click submit, editing while a save is in flight, navigating away mid-save, offline then online
- a removed member's open session, data left behind after a plan downgrade

For each: what the user did, what they expected, what the code actually does. Anything that silently
gives a wrong answer or loses data is critical, even if every function looks correct on its own.
```

## 5. Security (`SEC`)

```text
Act as an application security reviewer who assumes this app is on the public internet.

Map the trust boundaries first: where outside input enters, where it is stored, and where it reaches
something sensitive (the database, the file system, a shell, another service, the page as HTML).

Then find:
- missing or bypassable authentication, and missing authorization checks on reads as well as writes
- one user reaching another user's data by changing an ID (IDOR)
- injection: SQL, NoSQL, command, path traversal, template, HTML/XSS
- unsafe file upload or download handling
- server-side requests to URLs a user controls (SSRF)
- secrets in code, in logs, in error messages, or shipped to the browser
- weak session, cookie, JWT, OAuth or CORS settings
- debug, admin or dev-only routes reachable in production
- missing rate limits on login, signup, password reset and anything that costs money

Then do a second, hostile pass: assume your first pass missed something. List only new issues and
the single highest-risk attack path, step by step.
```

## 6. Supply chain (`SUP`)

```text
Act as a supply-chain reviewer. Read package.json (or the equivalent), the lockfile, install scripts,
Dockerfiles and CI config.

Find:
- dependencies that aren't used, or that duplicate something already installed
- packages that look abandoned, very new, low-download, or one typo away from a popular name
- install or postinstall scripts that run code
- a missing or ignored lockfile
- Docker images and CI actions not pinned to a version or digest
- CI steps that expose secrets to pull requests from forks
- build steps that download and run remote code
```

## 7. Release gate (`REL`)

```text
Act as the person deciding whether this can ship.

Check: open critical and high findings from earlier passes, secrets or test credentials in the repo,
debug routes and verbose errors, TODO/FIXME/HACK left in critical paths, missing setup and environment
docs, missing backup and rollback steps, missing logs or monitoring, and whether lint, typecheck and
tests have actually been run and pass.

Give a decision: SHIP, SHIP WITH CONDITIONS, or DO NOT SHIP. Then list the blocking issues, the
conditions, and what a human must check by hand.
```

## 8. The fix pass (only after you have picked findings)

Read the findings. Throw out the ones you can't confirm. Then paste this into a **new** chat:

```text
Fix ONLY the findings listed below. Nothing else.

Approved findings:
[paste the IDs and their full text here]

Rules:
- Make the smallest change that fixes each finding. No refactoring beyond it.
- Don't change behavior that isn't part of a finding.
- Don't change a formula, rounding, default, threshold or permission unless the finding is about it.
- Don't disable, skip or weaken a lint rule, type check or test to make something pass.
- Don't add a dependency without asking.
- Every fix to a bug or a security issue gets a test that fails without the fix.
- If a finding turns out to be wrong, or the fix touches more than 2 files, stop and tell me instead.

When done, report: each finding ID and what changed (file and line), the tests added, the exact
commands you ran with their results (lint, typecheck, tests), and anything you didn't fix and why.
```

Then re-run the pass that produced the findings, to check they are gone and nothing new appeared.
