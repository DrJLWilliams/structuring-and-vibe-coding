# Agent 9: External cross-model review (optional)

Agent 9 is a **different model family**, for example ChatGPT, reviewing the same code. It offsets the anchoring and positive bias that one model family brings to its own audit. It is **never** part of a normal audit. It runs only on these phrases:

| Phrase | What happens |
|---|---|
| "run an audit **with external review**" / "…with ChatGPT review" | A full audit, then consolidation writes FULL-AUDIT with the **PROVISIONAL** banner, then **Export** |
| "export audit [RUN] for ChatGPT" / "export for external review" | **Export** from an existing run. No re-audit. |
| "ingest external review" / "here's ChatGPT's review" + pasted text or a file path | **Ingest** → verify → **Reconcile** |

The user does the upload. This skill **only writes files** and never sends anything to an external service.

## Design decisions

1. **Blind, then informed.** The package has two parts that are pasted in order:
   - **Part 1** is code and context only, so the reviewer forms independent findings.
   - **Part 2** is the internal findings, so the reviewer gives verdicts on them.

   An issue both model families find independently is the strongest signal the system produces.
2. **A disagreement that persists** after the pinned-model judge is **kept at the higher severity, with a flag**: "⚖ cross-model disputed — maintainer to rule". It stays eligible for the Top 10.
3. **Test fixtures are excluded** from the export by default. The profile's `exportFixtureAllow` lists fixtures to include.

## Export

### Inputs
- `<reportDir>/FULL-AUDIT-<RUN>.findings.json` (written by consolidation). **If it is missing** (for example, a run that predates this skill), spawn one pinned agent to extract it from `FULL-AUDIT-<RUN>.md`, following the schema in `consolidation.md`. Save it, then continue.
- The repo profile: `criticalPaths`, `exportExclude`, `exportFixtureAllow`, `exportSecretAllow`, `exportBudgetChars`, `exportPartChars`.
- **Optional:** `RAW/xmodel-context.md`, a **finding-free** description that the orchestrator writes before export. It contains:
  - the stage maps from Agent 3 (stages only, no risks);
  - the invariant **statements** from Agent 4 (no enforced/tested status);
  - the pipeline names.

  Never put internal findings, severities or "this is broken" language in it, because that would break the blind pass.

### Command
```bash
node "$SKILL/scripts/xmodel/export.mjs" --repo "$REPO" --report-dir "<reportDir>" --run <RUN> \
     [--profile "$REPO/.claude/audit-profile.md"] [--context "$RAW/xmodel-context.md"] [--diff-base main]
```

The script is deterministic. The model doesn't hand-assemble anything. It:

1. **Builds the code slice**, in priority order:
   - files cited by findings;
   - the profile's `criticalPaths`;
   - the diff against `--diff-base`, for pre-merge runs;
   - the direct relative imports of cited files.
2. **Applies exclusions**, always:
   - secret-bearing files (`.env*`, `*.pem`, `*.key`, `*.crt`, `*.p12`, `*service-account*.json`, `id_rsa*`, `function.zip`);
   - `node_modules`, `.git`, build output and lockfiles;
   - binaries;
   - **fixtures**: `**/fixtures/**`, `**/__fixtures__/**`, `**/*.fixture.*`, `**/testdata/**`, `**/test-data/**`, `**/seed*/**`, `**/*.seed.*`, plus the profile's `exportExclude`. Fixtures listed in `exportFixtureAllow` are let back in.
3. **Runs the secret scan** over every byte it is about to write. It looks for key patterns, long base64 and hex runs, and literal `.env` values (compared in memory, never printed). **If anything matches, it writes nothing:** it prints file:line plus the pattern name and exits with code 2.
   - **Fix:** exclude the file, or have a human review the hit and add `path:line` to `exportSecretAllow`.
4. **Enforces the size budget.** Lower-priority files are dropped first, and each dropped file is listed in the manifest and in the context file.
5. **Writes the package** to `<reportDir>/xmodel/<RUN>/`. When `reportDir` is inside the repo, it also writes a `.gitignore` of `*` there.

| File | Part | Contents |
|---|---|---|
| `PASTE-ORDER.md` | for the user | The exact steps (below) |
| `00-REVIEWER-INSTRUCTIONS.md` | 1 | The role, rules and reply format (from `references/xmodel/reviewer-instructions.md`) |
| `01-context.md` | 1 | Stack, the profile's Principles and Critical outputs, the pipelines, the slice file tree, omitted files |
| `02-code-part-N.md` | 1 | Line-numbered files, each with a `=== FILE: path · lines 1–N · sha256:… ===` header |
| `03-internal-findings.md` + `.json` | **2** | The internal findings and a one-line scorecard summary |
| `manifest.json` | none | Run id, commit, dirty flag, file hashes, size estimate, excluded and omitted lists, redaction counts, agent models |

### Paste order (give this to the user)
1. Open a **new** ChatGPT conversation, with the strongest reasoning model available.
2. Paste or upload `00-REVIEWER-INSTRUCTIONS.md`, `01-context.md` and every `02-code-part-*.md`. Ask for the **Pass 1** reply: independent findings only.
3. **After** that reply, paste or upload `03-internal-findings.md`. Ask for the final reply: one fenced JSON block, `AGENT9-REVIEW/v1`, holding the Pass 1 findings unchanged, plus verdicts and coverage gaps.
4. Save the final reply, or copy it, and say "ingest external review" with the text or the file path.

ChatGPT's upload and context limits change over time. The budget defaults (about 300k tokens in total, about 45k per part) are a guess, not something we verified. If an upload is refused, lower `exportPartChars` or `exportBudgetChars` and export again.

## Ingest → verify → reconcile

### 1. Parse and ground (deterministic)
```bash
node "$SKILL/scripts/xmodel/ingest.mjs" parse --package "<reportDir>/xmodel/<RUN>" --reply <file-or--> --repo "$REPO"
```
The script:
- **Saves the reply verbatim** as `reply-<n>.md`.
- **Parses it**, trying in order:
  1. the fenced JSON block with `"format": "AGENT9-REVIEW/v1"`;
  2. any JSON block holding `independent_findings` or `verdicts`;
  3. Markdown (`X9-NN` blocks, `<ID>: AGREE|DISAGREE|PARTIAL|CANNOT_ASSESS` lines).

  If all three fail, it records `unstructured`. The orchestrator then extracts the reply by hand, still under the grounding rule, and labels the ingest "unstructured" in §9c.
- **Validates.** It checks `package_run_id` against the manifest, records the commit drift between export and now, and marks any finding on a file whose sha256 has changed since export as **STALE**.
- **Grounds every quote against the live repo** (not the package):
  - `GROUNDED`: verbatim within ±10 lines of the cited lines;
  - `GROUNDED_ELSEWHERE`: verbatim, but at another line;
  - `GROUNDED_FUZZY`: at least 80% of the quote's tokens fall in the window;
  - `UNGROUNDED`: the quote isn't in the file;
  - `FILE_MISSING`;
  - `NOT_IN_PACKAGE`: the reviewer cited code it was never shown.
- **Matches** each X9 finding against the internal findings. A match needs the same file, plus either overlapping lines (±5) or a claim-token overlap of at least 0.3.
- **Classifies:**

| Class | Rule |
|---|---|
| **AGREEMENT (blind)** | A Pass 1 finding matches an internal finding. Mark it *cross-model corroborated*. Confidence goes **Possible → Likely**. **Likely stays Likely** with a ✓✓ tag, because Confirmed still requires a reproduction. |
| **ENDORSED (informed)** | A verdict of AGREE without an independent match. Note it; no confidence change. |
| **EXTERNAL-ONLY** | A grounded (or fuzzy-grounded) X9 finding with no internal match. It goes to **verify**. |
| **CONFLICT** | A verdict of DISAGREE or PARTIAL, or an opinion one or more severity levels away from the internal finding. It goes to **adjudicate**. |
| **COVERAGE GAP** | A verdict of CANNOT_ASSESS, or a `coverage_gaps` entry. Record it and suggest it for the next export's `criticalPaths`. |
| **UNGROUNDED / STALE** | Listed, not actioned. An ungrounded claim never enters any bucket. |

The script writes `reconcile-<n>.json` and the verifier prompts `verify/v9-NN.prompt.md`.

### 2. Verify and adjudicate (pinned-model agents)
For each `verify/v9-NN.prompt.md`, dispatch (in parallel, 20 or fewer at a time):
```
Agent(subagent_type="general-purpose", model="<subagentModel>", description="X9 verify v9-NN",
      prompt="Read <package>/verify/v9-NN.prompt.md and follow it exactly.")
```
Each agent:
- is **fresh**;
- has the full repo, read-only;
- re-checks the claim from the code;
- writes `verify/v9-NN.result.json` with a `"model"` receipt;
- returns the same JSON.

The decisions are:
- **External-only:** `CONFIRMED_NEW` / `REJECTED` (with a reason) / `NEEDS_PROOF`.
- **Conflict:** `UPHELD` (internal stands) / `DOWNGRADED` (to the stated severity) / `WITHDRAWN` (the internal finding was wrong) / `UNRESOLVED`.

### 3. Finalize (deterministic)
```bash
node "$SKILL/scripts/xmodel/ingest.mjs" finalize --package "<reportDir>/xmodel/<RUN>" --n <n> --repo "$REPO"
```
The script:
- applies the decisions;
- applies design rule 2: `UNRESOLVED` → **keep the higher severity**, flagged `⚖ cross-model disputed — maintainer to rule`;
- **runs the model-receipt check** on the verifier results;
- writes `reconciled-<n>.json`, `section-9c-<n>.md` and `history-note-<n>.txt`.

**Nothing reaches Confirmed Bugs without a pinned-model verifier's `CONFIRMED_NEW`.**

### 4. Reconcile the report (consolidation in RECONCILE mode)
Spawn the consolidation agent again, pinned, in **RECONCILE** mode (see `consolidation.md`). It:
- keeps `FULL-AUDIT-<RUN>.provisional.md` as a copy;
- rewrites `FULL-AUDIT-<RUN>.md`: removes the PROVISIONAL banner, adds §9c from `section-9c-<n>.md`, and re-ranks §2 Top 10, §3, §11 and §12;
- regenerates `AUDIT-FIX-<RUN>.md`;
- appends a follow-up row to `AUDIT-HISTORY.md` (it never edits earlier rows), using `history-note-<n>.txt`. For example: `X9 (gpt-5.x): 14 agree · 3 new confirmed · 2 conflicts (1 upheld, 1 unresolved)`.

### More than one reviewer
The slot doesn't care which reviewer it is. Ingest each reply separately (`reply-1` ChatGPT, `reply-2` Gemini, …), using its `reviewer_model`. Finalize each one, then reconcile once with every `reconciled-*.json`.

## Rules
- **The external review is a claim, not a fact.** Ground it mechanically, then verify it with a pinned agent.
- **Never paste internal findings into Part 1.** Never edit the reviewer's reply. It is stored verbatim.
- The skill never uploads anything. The user does.
- Run the secret scan on every write, the ingest outputs included.
