# Model policy: pin, verify, never swap silently

## Why this exists

The first version of this harness never named a model, so every subagent silently inherited whatever model the session happened to be running, and reports could not say which model produced them. This skill makes the model an explicit, checked part of every run.

## The setting

| Source (first match wins) | Example |
|---|---|
| A model the user names for this run | "run an audit on opus" → `opus` (recorded as a substitution) |
| `subagentModel` in `$REPO/.claude/audit-profile.md` | `subagentModel: opus` |
| Skill default | `opus` |

The value must be one of the Agent tool's model aliases: `fable`, `opus`, `sonnet` or `haiku`.

## Dispatch rule

**Every** Agent call made by this skill passes `model: <subagentModel>`, plus `subagent_type: "general-purpose"`.

- An explicit `model` on the call takes precedence over agent-definition frontmatter and over any default-subagent-model setting. That is why the skill sets it on each call instead of relying on configuration.
- **Never use `subagent_type: "fork"`.** A fork ignores `model` and inherits the parent's.
- This applies to:
  - the preflight probe;
  - 1A–1D;
  - 2 and 6 when enabled;
  - 3, 4, 5 and 7;
  - every Agent 8 hunter, critic and verifier (about 50 in quick mode);
  - every Agent 9 verifier and judge;
  - consolidation (when `consolidateOn: subagent`).

## What the skill can't pin

The orchestrator is the main session. It has to be, because it spawns agents and runs Agent 8's coordination. Its model is whatever the session runs on. For a single-model run, start the session on the same model. The report header records the orchestrator's own model next to the subagent receipts, so this is visible rather than hidden.

## Receipts

- Every agent prompt requires the first line of the final answer to be `Model: <exact model id>`, self-reported from the agent's system prompt.
- The orchestrator saves each answer verbatim to `RAW/agent-<ID>-<RUN>.md`.
- Agent 8 verifiers and Agent 9 verifiers put a `"model"` field in their result JSON.
- Then run:

```bash
node "$SKILL/scripts/model-receipts.mjs" "$RAW" --expect opus
```

The script checks each `agent-*.md` file, plus any `*.result.json` holding a `model` field, and writes `RAW/models.json`. It prints one of two lines:

- `Models: requested opus · 11/11 agents reported claude-opus-5-5 · orchestrator <id>`
- `Models: **MISMATCH**: 1D reported claude-sonnet-5-5 (requested opus)`

It exits with code 3 when anything mismatches or is missing.

**Caveat:** receipts are self-reported. They catch silent inheritance and misrouted calls, but they are not cryptographic proof. Say so in the report if anyone asks.

## Unavailable model: never swap silently

`onModelUnavailable` controls what happens. Default: `halt`.

| Value | Behavior |
|---|---|
| `halt` (default) | If the preflight probe fails or reports a different model, stop before spawning anything else. Tell the user what was requested, what came back, and the override phrase. If a receipt mismatches later in the run, finish collecting the agents already running, but **don't consolidate**: report the mismatch. |
| `ask` | Same detection, but present the choice to the user and wait. |

There is no value that continues on a different model by itself. Degrade-don't-block applies to tools (Docker, madge, dev servers), never to the model.

## Verifier strength

Anything that checks other work must run on `subagentModel` and never on a cheaper alias. That covers Agent 8 verifiers and critics, the Agent 9 verifier and judge, and consolidation. If a profile sets `subagentModel: haiku`, warn in the report header that verification ran on the weakest model.

## Optional plugin-level enforcement (not required)

Packaged as a plugin, the skill can also ship `agents/audit-agent.md` with frontmatter `model: opus`. A call that forgot `model` would then still land on the pinned model. The per-call `model` remains the primary control, because it overrides frontmatter. See BUILD-NOTES.md.
