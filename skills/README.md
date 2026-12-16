# Skills

Two Claude Code skills. Install either by copying its folder to `~/.claude/skills/`.

| Skill | Use it when |
|---|---|
| [`repo-safety-audit`](repo-safety-audit/SKILL.md) | **Before** you install, run or copy code from someone else's repo, package, skill or MCP server |
| [`code-audit`](code-audit/SKILL.md) | To score **your own** repo's structure, correctness, tests and security, and get a fix plan |

## `repo-safety-audit`

A single-file skill that vets a third-party repo statically (it never installs or runs it) for
malicious or obfuscated code, credential theft, data exfiltration, destructive steps, AI prompt
injection and supply-chain risks, then gives a GO / CAUTION / NO-GO verdict with evidence.

```bash
cp -r skills/repo-safety-audit ~/.claude/skills/repo-safety-audit
```

Then ask: *"Is https://github.com/someone/something safe to install?"* or *"Audit this repo before we borrow from it."*

## `code-audit`

A multi-agent code audit for Claude Code. It spawns parallel specialist reviewers and merges their
findings into one ranked report, a fix plan, and a history row so you can track the trend.

| Agent | Looks at |
|---|---|
| 1A to 1D | 22 structural checks: lint, file size, `any` usage, cross-feature imports, circular deps (madge), copy-paste (jscpd), dead code, test coverage, license compliance |
| 2 | Domain correctness (only for calculation-heavy apps) |
| 3 | Sequencing: does data flow through the steps in the right order? |
| 4 | Invariants: things that must always be true |
| 5 | Test honesty: "are my tests lying to me?" |
| 6 | Oracle coverage: are results checked against an independent source? (calculation-heavy apps) |
| 7 | Adversarial scenarios traced end to end |
| 8 | Security, using Cloudflare's `security-audit` skill (MIT, vendored) |
| 9 | Optional: export a package for a second AI model to review, then reconcile its findings |

### Requirements

- Claude Code (CLI or desktop) with subagents
- Node 18+ and git
- Docker for the full security step (it degrades to "unavailable" without it)
- Plan for the cost: a full run spawns 10+ agents. Start with `"run a structural audit"` or `"quick audit"`.

### Install

```bash
# user-level, so it works in every repo
cp -r skills/code-audit ~/.claude/skills/code-audit
node ~/.claude/skills/code-audit/scripts/security/check-upstream.cjs   # should print COMPATIBLE
```

Optionally copy `profiles/example.audit-profile.md` to `<your repo>/.claude/audit-profile.md` and fill it in.
Without a profile, the skill drafts one from what it finds in the repo.

Then, in a new Claude Code session inside your repo: **"run a structural audit"**, **"quick audit"**,
**"run an audit"**, or **"fix the audit"**.

### Models

Every subagent is pinned to `subagentModel` (default `opus`) and must report which model it ran on.
A mismatch stops the run rather than silently switching models. Change the model in your profile, or
say "run an audit on sonnet" for a single run.
