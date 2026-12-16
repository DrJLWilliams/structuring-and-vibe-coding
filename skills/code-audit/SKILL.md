---
name: code-audit
description: Portable multi-agent code audit for any repo. It spawns parallel specialist auditors on a pinned model (Opus by default; configurable): structural checks 1A–1D, sequencing, invariants, test-suite honesty, adversarial scenarios, the Cloudflare security audit, guardrail and agent integrity, requirements compliance, and release readiness (data integrity, privacy, production). Business-rule correctness and oracle agents switch on automatically when the repo has calculation or business-rule code, and gated agents skip quietly when they don't apply. It consolidates everything into a ranked report, a fix plan and a history row. It can also export a two-part package for an external cross-model reviewer (ChatGPT etc., "Agent 9") and ingest that review back, reconciling it rather than appending it. Use when the user says "run an audit", "code audit", "audit my repo", "structural / logic / test / security / pre-merge audit", "run an audit with external review", "export the audit for ChatGPT", "ingest external review", or "fix the audit".
---

# Code Audit (portable)

`$SKILL` means the folder that holds this file (Claude Code shows it as the skill's base directory when the skill loads). `$REPO` means the git root of the repo being audited (`git rev-parse --show-toplevel` run from the current working directory). Every path in this skill is built from those two values. **There are no hardcoded project paths.**

## Hard rules (read first)

1. **Audit only.**
   - Agents never edit, commit, push or deploy.
   - Writes go only to the resolved report dir, the security output dir and `~/security-audit-skill/` scratch. The one exception is "fix the audit" (see `references/fix-protocol.md`).
2. **Pin the model on every dispatch.** Read `references/model-policy.md` before spawning anything. Every Agent call passes `model: <subagentModel>` (default `opus`; set `subagentModel` in your profile to change it). That covers:
   - 1A–1D;
   - 2 and 6 when enabled;
   - 3, 4, 5, 7 and 10;
   - 11 and 12 when enabled;
   - each Agent 8 hunter and verifier;
   - each Agent 9 verifier and judge;
   - consolidation (it runs as a subagent).

   Use `subagent_type: "general-purpose"`, **never `fork`**, because a fork ignores `model`.
3. **Never swap models silently.**
   - Run the model preflight (Step 1b). If the pinned model is unavailable, or an agent reports a different model, apply `onModelUnavailable` (default `halt`).
   - Fall back only when the user explicitly names another model ("run an audit on opus"). Record the substitution in the report header.
4. **Model receipts.**
   - Every agent's final answer starts with `Model: <exact model id>`.
   - `scripts/model-receipts.mjs` compares receipts to the requested model.
   - Mismatches go **in bold** in the report header and the history row.
5. **Degrade, don't block.**
   - A missing tool (madge, jscpd, Docker, a dev server) marks that check or agent `UNAVAILABLE` / `BLOCKED` with the reason, and the run continues.
   - A model mismatch is **not** a degrade case (see rule 3).
6. **Secrets.** Cite file:line only. Never print a secret value in any report, export, or chat message.
7. **No questions mid-run.** Don't use AskUserQuestion during an audit. Use the profile and defaults, and state the choices in the report.
8. **Exact numbers only.** No estimates, rounding or letter grades.

## Modes (pick from the user's words)

| User says | Mode | Agents |
|---|---|---|
| "run an audit", "code audit", "audit my repo" | **full** | 1A–1D, 2*, 3, 4, 5, 6*, 7, 8 (quick), 10, 11*, 12*, consolidation |
| "…with full security" / "…with deep security" | full | same; Agent 8 at `standard` / `deep` (say the cost first) |
| "…with external review", "…with ChatGPT review" | full + **X9 export** | same, then consolidation marks the report PROVISIONAL and the Agent 9 export runs |
| "run a structural audit" | structural | 1A–1D + scorecard (no FULL-AUDIT) |
| "run a logic audit" | logic | 2*, 3, 4 + consolidation |
| "run a test audit" | test | 5, 6* + consolidation |
| "quick audit" | quick | 1A, 1B, 2* (or 3 when 2 is off) + consolidation |
| "pre-merge audit" | pre-merge | 2*, 3, 4, 5, 10, 11*. Correctness, regression and guardrail risk only; focused report, no scorecard |
| "guardrail audit", "did the AI weaken anything" | guardrail | 10 + consolidation |
| "release audit", "ready to ship?", "production readiness" | release | 10, 11*, 12 (forced on), 8 (quick) + consolidation |
| "security audit" / "full security audit" / "deep security audit" | security | 8 only |
| "export audit [run-id] for ChatGPT" / "export for external review" | **X9 export** | no new audit; see `references/agents/9-cross-model.md` |
| "ingest external review" / "here's ChatGPT's review" (pasted text or a path) | **X9 ingest** | see `references/agents/9-cross-model.md` |
| "fix the audit" (+ optional scope) | fix | `references/fix-protocol.md` |
| "… on opus" / "… on sonnet" (suffix) | model override | same agents, with `subagentModel` overridden for this run and recorded |

`*` = gated agents. Each runs when the profile says `on`, or says `auto` and recon finds what it needs. Otherwise it is skipped with **one line** in the report header, never an error or an empty section:

- **Agent 2** (business-rule correctness) and **Agent 6** (oracle): `auto` runs when recon detects finance signals, **or** the profile lists `layout.engineDirs`, **or** the profile's *Critical outputs* section is filled in. Any app with business rules (pricing, scheduling, eligibility, inventory, grading) qualifies, not only finance. Skip line: `Agents 2/6 skipped: no calculation or business-rule code identified (see run.json)`.
- **Agent 11** (requirements): `auto` runs when written requirements exist (see its agent file). When it doesn't run, consolidation records one **Info** finding (`REQ-00`), not a silent skip: nobody could check the app against what was intended.
- **Agent 12** (release readiness): each of its four sections (data integrity, privacy, production, metered services) has its own trigger, so apps without a database still get the privacy or cost checks they need. Skip line only when none trigger.

**Small projects:** set `agents.*: off` in the profile for anything that doesn't fit (a weekend tool doesn't need Agent 12). The audit is meant to be comprehensive but selectively enforced.

## Run protocol

### Step 0: Recon (always)

Follow `references/recon.md`. In short:

```bash
REPO=$(git rev-parse --show-toplevel)
node "$SKILL/scripts/detect-stack.mjs" "$REPO" > "$TMP/recon.json"   # stack, tests, finance signals, layout guesses
node "$SKILL/scripts/resolve-report-dir.mjs" "$REPO"                 # prints the report dir it chose and why
```

- **Profile.** Load `$REPO/.claude/audit-profile.md` (schema: `references/profile-schema.md`).
  - If it's missing, write a draft profile from `recon.json` to the run dir as `audit-profile.draft.md`, use it for this run, and tell the user how to adopt it.
  - Never write into `$REPO/.claude/` without being asked.
- **Repo rules.** Read the repo's own rules files: the profile's `rulesFiles`, or by default `CLAUDE.md`, `AGENTS.md`, `.claude/rules.md`, `.claude/architecture.md`, `.claude/coding-standards.md`, `.claude/design-principles.md`, `CONTRIBUTING.md`, whichever exist. These define "correct" for this repo.
- **Domain packs.** Load the packs named in the profile's `domainPacks`. Look in `$REPO/.claude/audit/packs/<name>/` first, then `$SKILL/packs/<name>/`.
- **Run ID.** `RUN = YYYY-MM-DD`. If `FULL-AUDIT-<RUN>.md` or `AUDIT-<RUN>.md` already exists in the report dir, append `b`, `c`, ….
- **Run dir.** `RAW = <reportDir>/<RUN>-agent-raw/`. Write `run.json` there: recon, profile path, mode, enabled and skipped agents with reasons, requested model, and branch/commit/dirty state.

### Step 1: Baseline

- Find the newest `AUDIT-*.md` and `FULL-AUDIT-*.md` in the report dir.
- Read **only** their scorecard and summary sections, to fill in the Previous and Delta columns. Never read detailed findings, because that biases the agents.

### Step 1b: Model preflight

Spawn one probe:

```
Agent(subagent_type="general-purpose", model="<subagentModel>",
      description="model preflight",
      prompt="Reply with exactly one line: `Model: <your exact model id>` taken from your system prompt. Nothing else.")
```

- **Pass:** the reply matches the requested model (`opus` → the id contains `opus`). Record the id in `run.json` and continue.
- **Fail** (an error, or a different id): apply `onModelUnavailable`.
  - `halt` (default): stop and tell the user which model was requested, what came back, and how to override ("run an audit on opus").
  - `ask`: tell the user and wait.
  - Never continue on a different model without a user instruction.

### Step 2: Spawn the agents in parallel (one message, many Agent calls)

Use this prompt template for every agent. Fill in the angle-bracket slots, and keep the receipt line verbatim:

```
You are audit agent <ID> — <name> — auditing the repository at <REPO> (branch <branch>, commit <sha>).
FIRST LINE of your final answer must be exactly: Model: <your exact model id from your system prompt>
Read, in order:
  1. <SKILL>/references/global-rules.md
  2. <SKILL>/references/agents/<agent-file>
  3. <SKILL>/references/check-catalog.md            (structural agents 1A–1D only)
  4. The repo profile: <profile path>              (layout, commands, thresholds, principles, exceptions)
  5. Repo rules files: <list>
  6. Pack addenda: <pack files for this agent, or "none">
Recon summary (from detect-stack): <compact JSON: layout, stack, test runners, finance signals>
Report dir for any machine output (test JSON etc.): <RAW>   — never write inside the repo.
Rules: read-only on the repo; exact counts; every finding uses the global finding format.
Return your complete section as your final message (it is saved verbatim).
```

- **Pack addenda** (file-name convention inside each pack folder):
  - `checks.md` → 1A, 1B, 1C and 1D;
  - `agent-<N>.md` → agent N (2–7, 10–12);
  - `security-*.md` / `security-units*.json` → Agent 8.

  Give each agent only its own addenda.
- Dispatch each agent with `subagent_type: "general-purpose"` and `model: <subagentModel>`.
- **Concurrency limit:** keep 20 or fewer subagents running at once, Agent 8 included.
- **Saving output:** as each agent returns, save its full text verbatim to `RAW/agent-<ID>-<RUN>.md`.

| ID | Agent file | Runs in |
|---|---|---|
| 1A | `agents/1a-lint.md` | full, structural, quick |
| 1B | `agents/1b-architecture.md` | full, structural, quick |
| 1C | `agents/1c-deep.md` | full, structural |
| 1D | `agents/1d-tests.md` | full, structural |
| 2 | `agents/2-domain-correctness.md` (gated) | full, logic, quick, pre-merge |
| 3 | `agents/3-sequencing.md` | full, logic, pre-merge (quick, if 2 is off) |
| 4 | `agents/4-invariants.md` | full, logic, pre-merge |
| 5 | `agents/5-test-suite.md` | full, test, pre-merge |
| 6 | `agents/6-oracle.md` (gated) | full, test |
| 7 | `agents/7-adversarial.md` | full |
| 10 | `agents/10-guardrail-integrity.md` | full, pre-merge, guardrail, release |
| 11 | `agents/11-requirements.md` (gated) | full, pre-merge, release |
| 12 | `agents/12-release-readiness.md` (gated) | full, release |

### Step 2b: Agent 8, security (run by the orchestrator itself)

Start this right after Step 2 is dispatched. Follow `references/agents/8-security.md`.

- **Why it isn't a subagent:** Agent 8 spawns its own hunters and verifiers, and a subagent can't spawn agents.
- **Models:** every hunter and verifier it dispatches is pinned to `subagentModel` as well.
- **When it can't run:** if Docker or the images are missing, mark it `UNAVAILABLE` loudly and continue.
- **When it runs:** only in full and security modes, and never when the profile has `agents.security: off`.

### Step 3: Model receipts

```bash
node "$SKILL/scripts/model-receipts.mjs" "$RAW" --expect <subagentModel>
```

- The script writes `RAW/models.json` and prints the Models line for the report header.
- Any mismatch: bold flag in the report header and history row. If the profile has `onModelUnavailable: halt`, also stop before consolidating, and tell the user which agents ran on what.

### Step 4: Structural scorecard (only in modes that ran 1A–1D)

- Merge 1A–1D into the scorecard from `references/check-catalog.md` → *Output format*.
  - Score it as **N passing / N applicable**, and list N/A checks with the reason.
- Write `<reportDir>/AUDIT-<RUN>.md`.
- **Structural mode only:** also append the history row and write `AUDIT-FIX-<RUN>.md`. In other modes, consolidation writes both, **once**.

### Step 5: Consolidation (as a pinned subagent)

When `consolidateOn: subagent` (the default), spawn one more agent with `model: <subagentModel>`. It needs these inputs:

- `references/consolidation.md` and `references/global-rules.md`;
- every file in `RAW/`, the scorecard and the Agent 8 security block;
- `run.json` and the baseline summary.

That agent writes:

- `FULL-AUDIT-<RUN>.md`
- `FULL-AUDIT-<RUN>.findings.json` (machine-readable; Agent 9 needs it)
- `AUDIT-FIX-<RUN>.md`
- the `AUDIT-HISTORY.md` row

In X9 mode, the report carries the **PROVISIONAL** banner (see `consolidation.md`).

- **Fallback:** if `consolidateOn: session`, consolidate in the main session and say so in the header.
- **Post-audit hooks:** if the profile lists `postAuditHooks` (for example, a docs or dashboard refresh), run them after consolidation, passing `RAW` as the raw-output location.

### Step 6: Agent 9 export (X9 mode only)

Follow `references/agents/9-cross-model.md` → *Export*. Run `scripts/xmodel/export.mjs`, then give the user the exact paste order.

### Step 7: Report to the user

1. Codebase overview.
2. Scorecard (N/N applicable).
3. Top 10 output-risk issues.
4. Confirmed bugs.
5. Missing invariants (top 5).
6. Test blind spots (top 5).
7. Oracle gaps (top 3, if Agent 6 ran).
7b. Guardrails weaker than the baseline, or checking nothing (Agent 10).
7c. Requirements not met (Agent 11, if it ran) and the release recommendation (Agent 12, if it ran).
8. Fastest wins (top 5).
9. Next actions (top 5).
10. Security: counts, NEW/FIXED, top 5, urgent items, and what was skipped. Say so if it was UNAVAILABLE.
11. **Models line:** requested vs reported, plus any substitutions.
12. Skipped or gated agents, one line each.
13. Every report path.
14. In X9 mode: the package path and paste steps.

Lead with what's wrong. Don't smooth over issues under context pressure.

## What NOT to do

- Don't ask which agents to run, and don't run them one after another. Spawn them all in one message.
- Don't read previous detailed findings before the agents finish.
- Don't let style findings dilute correctness findings, or let Agent 7 repeat Agent 2's formula findings.
- Don't add checks beyond the catalog. Don't skip an enabled agent because "coverage looks fine".
- Don't treat an external reviewer's claim as fact. It is a claim until Agent 9's grounding and a pinned verifier confirm it.
