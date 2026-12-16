# Skills

Two Claude Code skills. Install either by copying its folder into **one project's**
`.claude/skills/` (recommended: it only affects that repo), or into `~/.claude/skills/` if you
deliberately want it in every project on your machine. A skill is instructions plus scripts that
Claude can run, so audit any skill you didn't write before installing it (that's what
`repo-safety-audit` is for).

| Skill | Use it when |
|---|---|
| [`repo-safety-audit`](repo-safety-audit/SKILL.md) | **Before** you install, run or copy code from someone else's repo, package, skill or MCP server |
| [`code-audit`](code-audit/SKILL.md) | To score **your own** repo's structure, correctness, tests and security, and get a fix plan |

## `repo-safety-audit`

A single-file skill that vets a third-party repo statically (it never installs or runs it) for
malicious or obfuscated code, credential theft, data exfiltration, destructive steps, AI prompt
injection and supply-chain risks, then gives a GO / CAUTION / NO-GO verdict with evidence.

```bash
# from your project's root; use ~/.claude/skills/ instead for every project
cp -r <path-to-this-guide>/skills/repo-safety-audit .claude/skills/repo-safety-audit
```

Then ask: *"Is https://github.com/someone/something safe to install?"* or *"Audit this repo before we borrow from it."*

## `code-audit`

A multi-agent code audit for Claude Code. It spawns parallel specialist reviewers and merges their
findings into one ranked report, a fix plan, and a history row so you can track the trend.

| Agent | Looks at |
|---|---|
| 1A to 1D | 22 structural checks: lint, file size, `any` usage, cross-feature imports, circular deps (madge), copy-paste (jscpd), dead code, test coverage, license compliance |
| 2 | Business-rule correctness: calculations, pricing, scheduling, eligibility (when the app has such rules) |
| 3 | Sequencing: does data flow through the steps in the right order? |
| 4 | Invariants: things that must always be true |
| 5 | Test honesty: "are my tests lying to me?" |
| 6 | Oracle coverage: are results checked against an independent source? (apps with business rules) |
| 7 | Adversarial scenarios traced end to end |
| 8 | Security, using Cloudflare's `security-audit` skill (MIT, vendored) |
| 9 | Optional: export a package for a second AI model to review, then reconcile its findings |
| 10 | Guardrail and agent integrity: did anyone (or any AI) weaken a lint rule, skip a test, loosen CI, or give the agent too much power? Also dependency policy |
| 11 | Requirements compliance: does the code do what the plan and acceptance criteria say? (when written requirements exist) |
| 12 | Release readiness: data integrity and recovery, privacy leaks, production readiness (when there's a database or deploy config) |

Gated agents switch off on their own when they don't apply, and the audit profile can turn any of them
off, so a weekend project doesn't get audited like a production SaaS. Extra modes: *"guardrail audit"*
(Agent 10 only) and *"release audit"* (10, 11, 12 and a quick security pass before you ship).

### Requirements

- Claude Code (CLI or desktop) with subagents
- Node 18+ and git
- Docker for the full security step (it degrades to "unavailable" without it)
- What it writes: its reports go in your repo's report folder; the security step keeps its scratch
  files in `~/security-audit-skill/<repo>/` (outside your repo, on purpose, so audited code can't
  touch them). Set `SA_RUN_BASE` to use another folder, and delete it whenever you like.
- What it downloads: four measuring tools (cloc, madge, jscpd, license-checker) at exact versions
  through `npx`. It asks you once before downloading any your project doesn't already have; to skip
  the download entirely, add them as dev dependencies so your lockfile and `.npmrc` cover them. The
  security step uses the Docker images `node:20` and a Supabase Postgres image if you already have
  them, and never pulls an image without asking. It doesn't change your code unless you say
  "fix the audit".
- Plan for the cost: a full run spawns 10+ agents. Start with `"run a structural audit"` or `"quick audit"`.

### Install

```bash
# from your project's root; use ~/.claude/skills/ instead for every project
cp -r <path-to-this-guide>/skills/code-audit .claude/skills/code-audit
node .claude/skills/code-audit/scripts/security/check-upstream.cjs   # should print COMPATIBLE
```

Optionally copy `profiles/example.audit-profile.md` to `<your repo>/.claude/audit-profile.md` and fill it in.
Without a profile, the skill drafts one from what it finds in the repo.

Then, in a new Claude Code session inside your repo: **"run a structural audit"**, **"quick audit"**,
**"run an audit"**, or **"fix the audit"**.

### Models

Every subagent is pinned to `subagentModel` (default `opus`) and must report which model it ran on.
A mismatch stops the run rather than silently switching models. Change the model in your profile, or
say "run an audit on sonnet" for a single run.
