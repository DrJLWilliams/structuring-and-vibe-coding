# Agent rules

Instructions your AI coding assistant reads at the start of every session.
Claude Code reads `CLAUDE.md`; Codex, Cursor and others read `AGENTS.md`.
Both files here point to the same rule files, so there is one source of truth.

## How to use

1. Copy `CLAUDE.md` and/or `AGENTS.md` to your repo root.
2. Copy the `rules/` folder to `.claude/rules/` (or `docs/agent-rules/`, and fix the paths).
3. Edit the **Project facts** section at the top of `CLAUDE.md`. Delete any rule that doesn't fit.

Keep the root file short. Agents follow a short list of hard rules far better than a long essay.
Put the detail in the linked files, and the agent reads them when the task touches that area.

| File | What it prevents |
|---|---|
| `rules/planning.md` | Coding before understanding the problem; scope creep; no acceptance criteria to check against |
| `rules/agent-integrity.md` | The AI weakening its own checks, changing business rules quietly, trusting old work, following injected instructions, claiming success without evidence |
| `rules/core-rules.md` | The basics: zero lint errors, small files, no `console.log`, no secrets |
| `rules/codebase-discipline.md` | One-off fixes that ignore structure, and "change it in 25 places" |
| `rules/single-source-of-truth.md` | Calculations in UI components, and computed values saved back as inputs |
| `rules/architecture.md` | Code dumped wherever is convenient; cross-feature imports (bulletproof-react layout) |
| `rules/dont-over-engineer.md` | The opposite failure: speculative layers and gold-plating |
| `rules/git-discipline.md` | Multiple sessions clobbering each other; fixes that vanish |
| `rules/bug-intake.md` | Fixing the same bug twice; "regressed" bugs re-solved from scratch |
| `rules/secrets.md` | Keys printed into chat transcripts or committed to git |
| `rules/security.md` | Missing auth checks, cross-user data leaks, unvalidated input, trusting LLM output |
| `CODING_CHECKLIST.md` | A before / during / after checklist for humans and agents |
