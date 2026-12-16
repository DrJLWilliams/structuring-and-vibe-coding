# Domain packs

A pack holds the parts of an audit that only make sense for one kind of app, so the generic agent
prompts stay generic. Name packs in your profile's `domainPacks`; the skill looks in
`<repo>/.claude/audit/packs/<name>/` first, then here.

A pack can contain any of:

| File | Used by |
|---|---|
| `checks.md` | Extra patterns for the structural checks (e.g. helper names your repo tends to duplicate) |
| `agent-2.md` | Domain-correctness rules (formulas, units, rounding conventions) |
| `agent-4.md` | Invariants that must always hold (e.g. "sources equal uses", "balances never go negative") |
| `agent-6.md` | Where independent "oracle" values come from (spreadsheets, published examples) |
| `agent-7.md` | Realistic scenarios to trace end to end |
| `security-known-issues.md` | Known, accepted security issues to re-check each run |

**Keep packs that describe your own product's weaknesses (known security issues, unit maps) in your
private repo**, under `.claude/audit/packs/`. Never publish them.
