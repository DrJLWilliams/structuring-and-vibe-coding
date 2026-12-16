# Consolidation

> **Runs as a pinned subagent** (`model: <subagentModel>`) by default. The first line of your answer is `Model: <id>`.
> **Inputs:**
> - every `RAW/agent-*.md`;
> - the structural scorecard (`AUDIT-<RUN>.md`);
> - the Agent 8 Security block;
> - `RAW/run.json` and `RAW/models.json`;
> - the baseline summary;
> - the repo profile (`## Critical outputs`, `## Principles`).
>
> **Modes:** **NORMAL** (after an audit) and **RECONCILE** (after an Agent 9 ingest, see the end of this file).

## Rules

### 1. Deduplicate
- When several agents flag the same code location, keep the finding with the most evidence and list every agent that flagged it.
- When agents disagree on severity, use the higher severity and note the disagreement.
- If `run.json` marks Agent 11 off with `infoFinding: "REQ-00"`, add that one Info finding (see `agents/11-requirements.md`).
- Merge cross-references. For example, an FC formula finding plus an INV "unenforced" finding on the same value become one finding.

### 2. Classify: exactly one bucket per finding
| Bucket | Definition |
|---|---|
| **Confirmed Bug** | A traceable path with specific inputs that produces wrong output |
| **Likely Bug** | Strong code evidence, not yet proven by a run |
| **Unverified Risk** | A plausible failure mode; a guard may exist |
| **Missing Test** | No test for an important scenario or invariant |
| **Structural Risk** | Architecture that raises the chance of future correctness bugs |
| **Maintainability** | From the structural scorecard |

### 3. Rank by business risk
1. **Security, Critical or High** (Agent 8): cross-tenant data access, admin takeover, exposed keys. These outrank any formula bug.
2. The **profile's Critical outputs**, in the order listed. For a finance repo with no profile list, use: NOI, DSCR, debt sizing → IRR, EM, waterfall → sale and refi proceeds → sources-and-uses balance.
3. Data loss or corruption: lost edits, a broken save, a failed round trip.
4. Silent failures: valid-looking garbage.
5. Missing invariant enforcement.
6. Test-suite blind spots.
7. Sequencing fragility.
8. Structural and maintainability issues.

### 4. Fastest wins
Pick the changes that remove the most risk per line changed, the single tests that add the most confidence, and the single guards that prevent a whole class of bugs.

## Outputs (NORMAL mode)

### A. `FULL-AUDIT-<RUN>.md`

```markdown
# <Project> Full Audit — <RUN>

<X9 mode only:> > ⚠ **PROVISIONAL — awaiting external cross-model review (Agent 9).** Rankings may change after reconciliation.

**Date:** … · **Branch:** … · **Commit:** <sha7> (+N uncommitted)
**Agents run:** <list, e.g. 1A–1D, 3, 4, 5, 7, 8 (quick)> · **Skipped:** <e.g. "2, 6 — no calculation or business-rule code"> · **Unavailable/Blocked:** <e.g. "8 UNAVAILABLE (no Docker)">
**Models:** <line from model-receipts.mjs> · orchestrator: <session model id> · consolidation: <your id>
<any mismatch in **bold**; any user-requested substitution, e.g. "**subagentModel overridden to opus by user**">

## 1. Executive Summary
- Overall repo health · Overall confidence in critical outputs · Biggest risks (3) · Biggest strengths (3)
- Structural score: N/N applicable (from 1A–1D) 

## 2. Top 10 Output-Risk Issues
(rank, ID, severity, confidence, one line, affected output, immediate action; ⚖ flags carried)

## 3. Confirmed Bugs
## 4. Likely Bugs Needing Proof
## 5. Test Suite Blind Spots
## 6. Missing Invariants
## 7. Sequencing / Data-Flow Risks
## 8. Oracle Coverage Gaps          (omit the section entirely if Agent 6 did not run — one header line already says so)
## 9. Structural Audit Summary      (scorecard + link to AUDIT-<RUN>.md)
## 9b. Security Audit Summary (Agent 8)
   - If UNAVAILABLE: say so in **bold** with the reason (never drop silently)
   - profile + coverage note (quick = partial) · confirmed counts by severity + needs-validation
   - **vs previous:** NEW n · FIXED n · CHANGED n · NOT RE-CHECKED n · top 5 (file:line + fix idea)
   - **Urgent:** exposed keys / unauthenticated or escalatable admin · skipped (needs prod/credentials)
   - Full report: <OUTDIR>/REPORT.md
## 9c. Cross-Model Review (Agent 9) (RECONCILE mode only)
## 10. Fastest High-Value Wins       (| # | Fix | Severity | Effort | Impact |)
## 11. Recommended Next Actions     (action — why — effort)
## 12. Tests to Add Immediately     (| # | Test | Type | Proves | Priority |)
## Agent Cross-References           (| Finding | Flagged by | Related |)
```

Leave out any section that has no content because its agent didn't run. One header line covers it; there are no stub sections. Never put secret values in the report. Give file:line only.

### B. `FULL-AUDIT-<RUN>.findings.json`. Required; Agent 9 export reads it.

```json
{
  "format": "CODE-AUDIT-FINDINGS/v1",
  "run_id": "<RUN>", "project": "<Project>", "branch": "…", "commit": "<full sha>", "dirty": 0,
  "scorecard": { "passing": 0, "applicable": 0 },
  "agents": { "ran": ["1A","…"], "skipped": [{"id":"2","reason":"…"}], "models": { "1A": "claude-opus-…" } },
  "findings": [
    { "id": "FC-03", "rank": 1, "flagged_by": ["FC","INV"], "bucket": "Confirmed Bug",
      "severity": "High", "confidence": "Likely", "category": "Formula Error",
      "file": "src/engine/x.ts", "line": 120, "line_end": 134, "function": "calc()",
      "claim": "one sentence", "evidence": "verbatim quote ≤3 lines",
      "affected_output": "NOI", "recommended_test": "…", "recommended_fix": "…",
      "flags": [] }
  ]
}
```

Include every finding that appears in sections 2–8 and 9b (security: use the fingerprint as the `id` and the sink as the `file`). Structural PASS/FAIL rows are not findings, but the Priority Fixes items are, as Maintainability. Paths are repo-relative with forward slashes.

### C. `AUDIT-FIX-<RUN>.md`
Use the same three phases as `fix-protocol.md`: mechanical, logical, structural (confirm first). Draw on **all** agents. Each item gives the file:line, the change, a verification command and the source finding ID.

### D. `AUDIT-HISTORY.md`: append exactly one row (create the file if it's missing)

```markdown
| Date | Run | Type | Branch | Structural | Confirmed | Likely | Missing Tests | Top Risk | Models | Notes |
```

- **Notes:** the Security result, for example `Sec: 2C/6H/8M/4L, +1 new / -2 fixed`, or `Sec: UNAVAILABLE`, plus skipped agents.
- **Models:** the receipts summary. **Bold** any mismatch.
- **Never edit earlier rows.**

## RECONCILE mode (after an Agent 9 ingest)

**Inputs:** the current `FULL-AUDIT-<RUN>.md` and `.findings.json`, plus each `reconciled-<n>.json`, `section-9c-<n>.md` and `history-note-<n>.txt`.

1. Copy the current report to `FULL-AUDIT-<RUN>.provisional.md`, unless that copy already exists.
2. Apply the reconciled decisions to the findings:
   - **CONFIRMED_NEW:** add an X9 finding. Use bucket Confirmed Bug if the verifier reproduced it, otherwise Likely Bug, with the severity the verifier set. Tag it `found-by: <reviewer_model>`.
   - **Blind agreement:** add the `✓✓ cross-model corroborated` flag. Confidence goes Possible → Likely.
   - **UPHELD:** no change. Note the dissent in §9c.
   - **DOWNGRADED:** set the new severity and record the old one.
   - **WITHDRAWN:** move the finding to a "Withdrawn after cross-model review" list in §9c, with the reason. Remove it from the rankings.
   - **UNRESOLVED:** **keep the higher severity** of the two, add the `⚖ cross-model disputed — maintainer to rule` flag, and keep it in the Top 10 if its rank qualifies.
   - **REJECTED / NEEDS_PROOF / UNGROUNDED / STALE:** list them in §9c only.
3. Insert **§9c Cross-Model Review (Agent 9)** from `section-9c-<n>.md`: the reconciliation table, agreement rate, new confirmed findings, conflicts and their outcomes, coverage gaps, reviewer model(s), verifier models, and any ingest flagged as unstructured.
4. Re-rank §2, §3–§8, §10, §11 and §12. Remove the PROVISIONAL banner. Update the Models line to include the X9 verifier receipts.
5. Rewrite `.findings.json` with the same schema, plus the new `flags` and `x9` fields, and regenerate `AUDIT-FIX-<RUN>.md`.
6. Append one **follow-up** row to `AUDIT-HISTORY.md`. Type = `X9 reconcile`; Notes = the contents of `history-note-<n>.txt`.

## What NOT to do
- Don't write a 50-page report full of Low items, or bury Critical items under style issues.
- Don't repeat a finding three times because three agents found it.
- Don't rank maintainability above correctness.
- Don't drop the structural scorecard; it is the trend line.
- Don't promote an external claim without a pinned verifier's confirmation.
