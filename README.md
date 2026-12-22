# A Guide to Structuring and Vibe Coding

> **AI assistant reading this to set it up in someone's project:** start with
> [`SETUP-FOR-AI.md`](SETUP-FOR-AI.md)
> ([raw](https://raw.githubusercontent.com/DrJLWilliams/structuring-and-vibe-coding/main/SETUP-FOR-AI.md)).
> It's the step-by-step install, written for you. Follow it in order. Don't copy files from this repo
> any other way, and don't skip its "ask the human" steps.
>
> **Human:** paste this repo's link into your AI coding tool and say "set this up in my project".
> That's all it needs.

**Keep AI-written code from turning into spaghetti.**

If you build with Claude Code, Cursor, Copilot or Codex, you've probably seen it: the first few weeks
are magic, then every change breaks something, files hit 1,500 lines, the same logic lives in six
places, and nobody (human or AI) can safely touch it anymore.

That isn't because AI-assisted coding is bad. It's because the AI has no memory of your structure and
no one stopping it from taking shortcuts. This repo is the set of guardrails we built while shipping a
production app with AI, generalized so you can drop them into your own project.

## What's in here

| Folder | What it gives you | Time to adopt |
|---|---|---|
| [`starter/`](starter/) | A pre-commit hook, anti-spaghetti ESLint rules, Prettier, dead-code detection, and GitHub Actions CI with secret scanning | ~10 minutes |
| [`agent-rules/`](agent-rules/) | A `CLAUDE.md` / `AGENTS.md` template and short rule files your AI reads every session | ~15 minutes |
| [`skills/repo-safety-audit/`](skills/repo-safety-audit/SKILL.md) | A Claude Code skill that vets someone else's repo, package or AI skill **before** you install or copy from it | 2 minutes |
| [`skills/code-audit/`](skills/) | A multi-agent audit skill for Claude Code that scores your own repo and writes a fix plan | when you're ready |
| [`docs/audit-prompts.md`](docs/audit-prompts.md) | The same audits as copy-paste prompts for Cursor, Copilot, Codex or ChatGPT, plus a fix prompt that only touches the findings you approve | 10-minute read |
| [`SETUP-FOR-AI.md`](SETUP-FOR-AI.md) | Step-by-step install instructions written for your AI assistant to follow | point your AI at it |
| [`docs/security.md`](docs/security.md) | The security layers in one place: agent permissions, secret scanning, supply chain, app-security rules, audits | 10-minute read |
| [`docs/cross-model-review.md`](docs/cross-model-review.md) | How to have a second AI model review the first one's work, and why the disagreements are the point | 10-minute read |
| [`docs/decisions/`](docs/decisions/) | A template for architecture decision records, so later sessions know why things are the way they are | as needed |
| [`docs/lessons.md`](docs/lessons.md) | The real incidents behind each rule | 5-minute read |

## The structure: bulletproof-react

The backbone of everything here is the feature-based layout from
[bulletproof-react](https://github.com/alan2207/bulletproof-react) by Alan Alickovic (MIT). Code is
organized by **feature**, not by file type. Each feature owns its components, hooks, API calls and
types; truly shared code lives in one shared layer; and imports only flow one way:

```
shared  →  features (we call them domains)  →  app
```

A feature never imports another feature, and shared code never imports a feature. That one rule does
more to prevent spaghetti than any other, because it gives the AI an obvious, checkable answer to
"where does this code go?" The starter's ESLint config enforces it, so a wrong import fails the commit.
See [`agent-rules/rules/architecture.md`](agent-rules/rules/architecture.md) for the full layout, and
read bulletproof-react's own [project structure guide](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md).

## The guardrails, in one table

| Problem | Guardrail | Where |
|---|---|---|
| Giant files nobody can change | Hard 300-line limit per file, enforced at commit | `starter/eslint.config.mjs` |
| Tangled logic | Complexity and nesting caps | `starter/eslint.config.mjs` |
| Copy-paste everywhere | Duplicate-function and duplicate-string detection; "search before you write" rule | ESLint + `agent-rules/rules/codebase-discipline.md` |
| Same fix needed in 25 places | "Fix at the source" rule | `agent-rules/rules/codebase-discipline.md` |
| Screens that disagree | "Calculate once, display everywhere" | `agent-rules/rules/single-source-of-truth.md` |
| Coding before understanding the problem | Written plan with acceptance criteria and scope before any non-trivial change | `agent-rules/rules/planning.md` |
| The AI "fixing" a failure by weakening the check | Never disable rules, skip tests or edit expected values without approval; guardrail files need approval to edit | `agent-rules/rules/agent-integrity.md` + `starter/.claude/settings.json` |
| Business rules changed quietly | Formulas, rounding and defaults are decisions, not implementation details | `agent-rules/rules/agent-integrity.md` |
| "Done!" with nothing run | End-of-turn lint and typecheck that sends the AI back on errors; evidence-based completion report | `starter/.claude/hooks/end-of-turn-check.sh` + `agent-rules/rules/agent-integrity.md` |
| Code dumped anywhere | Feature folders (auto-discovered), with cross-feature imports blocked by lint | `agent-rules/rules/architecture.md` + ESLint |
| Over-engineering | "Three similar lines beat a premature abstraction" | `agent-rules/rules/dont-over-engineer.md` |
| Type errors reaching main | Typecheck in the hook and in CI | `starter/.husky/pre-commit` |
| Broken features reaching main | Unit tests in the hook and in CI | `starter/.husky/pre-commit` |
| Leaked API keys | Gitleaks in CI; "never print a secret" rule | `starter/.github/workflows/gitleaks.yml` + `agent-rules/rules/secrets.md` |
| Installing a malicious or hallucinated package, skill or repo | Audit it statically before you install or copy from it; npm refuses packages under 7 days old | `skills/repo-safety-audit/` + `starter/.npmrc` |
| Shipping an app nobody can verify | Publish the source, run the repo auditor on it yourself, and invite users to do the same | `docs/security.md` section 6 |
| Missing auth, cross-user data leaks, injection | App-security baseline the AI reads, plus a periodic deep audit | `agent-rules/rules/security.md` + `skills/code-audit/` Agent 8 |
| The AI reading `.env` or force-pushing | Claude Code deny/ask permission rules | `starter/.claude/settings.json` |
| Guardrails that silently check nothing | A [bad example](starter/examples/bad/) every guardrail must reject, and a self-test that fails if one gets through, run at setup and in CI | `starter/examples/bad/` + `starter/scripts/test-guardrails.mjs` (`npm run test:guardrails`) |
| Dead code piling up | Knip report on every PR | `starter/knip.json` |
| Fixes that vanish | Stage by filename, check git history before re-solving | `agent-rules/rules/git-discipline.md` |
| The same bug fixed twice | Log it first, look for the shared root cause | `agent-rules/rules/bug-intake.md` |

## The workflow: six stages

The guardrails cover the whole life of a change, not just the moment code gets written.

| Stage | Question | What helps |
|---|---|---|
| 1. Strategize | What are we building, and how will we know it's right? | [`planning.md`](agent-rules/rules/planning.md): problem, acceptance criteria, scope, impact, rollback |
| 2. Architect | Where does it go, and what did we decide? | [bulletproof-react layout](agent-rules/rules/architecture.md), [`single-source-of-truth.md`](agent-rules/rules/single-source-of-truth.md), [decision records](docs/decisions/) |
| 3. Build | How does the AI write it without making a mess? | [`CLAUDE.md` rules](agent-rules/), [`agent-integrity.md`](agent-rules/rules/agent-integrity.md), [`security.md`](agent-rules/rules/security.md), the [starter](starter/) lint rules and permissions |
| 4. Verify | Does it work, and is it honest? | Pre-commit hook, CI, the [`code-audit`](skills/) agents for correctness, tests, guardrails and requirements, and a [second model's review](docs/cross-model-review.md) for anything expensive to get wrong |
| 5. Release | Is it safe to ship and to undo? | `code-audit` *"release audit"*: data integrity, privacy, production readiness, security |
| 6. Maintain | Is it staying healthy? | Periodic audits and their history, Dependabot, Knip, [`repo-safety-audit`](skills/repo-safety-audit/SKILL.md) before adding anything new |

## Quick start

**Let your AI do it (recommended).** In Claude Code, Cursor, Codex or Copilot (agent mode), inside
your project, paste this repo's link and say *"set this up in my project"*. To be explicit:

> Read `SETUP-FOR-AI.md` from github.com/DrJLWilliams/structuring-and-vibe-coding and set it up in this repo.

[`SETUP-FOR-AI.md`](SETUP-FOR-AI.md) walks the assistant through inspecting your repo, installing
everything, proving each guardrail actually fails when it should, and reporting back before any
commit. It's plain English, so you can follow along.

**What it changes, and what it asks you first.** The setup adds config files and dev dependencies to
your project. Three things would run on their own, so the assistant must list each one and get your
yes before installing it: a **git pre-commit hook** (runs lint, typecheck and tests on every commit),
a **Claude Code end-of-turn hook** (lints and typechecks when the AI says it's done), and the optional
**audit skills** (installed into your project's `.claude/skills/` unless you ask for every project).
Hooks run with your own access, outside any sandbox, so read them first: they're short shell scripts
in [`starter/`](starter/). The assistant installs nothing machine-wide (if your npm is too old, it tells
you instead of upgrading it), and nothing is committed until you say so.

**Or do it by hand:**

1. Follow [`starter/README.md`](starter/README.md) to copy the hook, lint config and CI into your repo.
2. Copy [`agent-rules/CLAUDE.md`](agent-rules/CLAUDE.md) and the `rules/` folder into your repo, then edit the "Project facts".
3. Commit something. The hook runs lint, typecheck and tests before git accepts it.

The starter targets **TypeScript + React** (Vite or Next.js). For C, firmware (Flipper Zero apps,
ESP32, Arduino) or Python, the same link works: the setup uses
[`starter/other-stacks/`](starter/other-stacks/), which builds the same hook from each language's own
tools (clang-format, cppcheck, ruff, mypy, pytest). The agent rules and audit skills work with any stack.

### Using a browser builder (Lovable, Bolt, Replit, v0)?

The full setup needs a local git repo, because the pre-commit and end-of-turn hooks run on your
machine. A browser builder can't run those, but you can still get most of the benefit:

1. **Give it the rules.** Paste [`agent-rules/CLAUDE.md`](agent-rules/CLAUDE.md) (the "Hard rules"
   section) and the rule files that matter most to you, such as
   [`architecture.md`](agent-rules/rules/architecture.md) and
   [`single-source-of-truth.md`](agent-rules/rules/single-source-of-truth.md), into the tool's
   project instructions or knowledge settings. The AI then follows the same structure and limits.
2. **Let GitHub enforce them.** If your builder syncs to a GitHub repo, copy the workflows from
   [`starter/.github/workflows/`](starter/.github/workflows/) plus `eslint.config.mjs` and the dev
   dependencies into that repo. Every push then gets the lint, typecheck, test and secret checks, and
   a red X tells you when the AI took a shortcut.
3. **When the project gets serious,** clone it locally, open it in a coding agent, and run the full
   setup above. That's when the hooks start catching problems before they're committed.

## How this guide is written

Every file is written to be **read and followed by an AI assistant** and **still make sense to a
person** reading it cold. Rules are short and imperative so an agent can act on them; each one says
*why* it exists so a human can judge when to bend it. Where a step needs a human decision, the file
says "stop and ask".

## Principles behind all of it

1. **Make the right thing automatic.** A rule the AI has to remember will be forgotten. A rule the
   commit hook enforces won't be.
2. **Fast feedback.** The hook only runs checks that finish in seconds; slow checks go to CI.
3. **One source of truth**, for code and for rules. `AGENTS.md` points to `CLAUDE.md`, the lint config
   builds its rules from one list, and the CI runs the same scripts as the hook.
4. **Ratchet, don't revolt.** On an existing repo, start rules as warnings and drive the count down.
   A wall of errors on day one just teaches everyone to use `--no-verify`.
5. **Verify, don't trust.** "Done" means lint, types and tests were run and the change was seen working.
6. **Let two models argue.** For work that's expensive to get wrong, a second AI from another vendor
   reviews it, the first one challenges the review, and tests and you settle it. See
   [`docs/cross-model-review.md`](docs/cross-model-review.md).

## Contributing

Issues and pull requests are welcome, especially guardrails for other stacks and stories of what went
wrong without one. Please keep examples free of real company names, keys and internal URLs.

Changed something in `starter/`? Run `tools/try-starter.sh`: it installs the starter into a brand-new
Vite app (or Next.js app, with `TEMPLATE=next`) exactly as `SETUP-FOR-AI.md` describes and runs the guardrail self-test. CI runs it on every
change and weekly, so new releases of Vite, ESLint, TypeScript or npm can't quietly break the guide.

## License

[MIT](LICENSE). The vendored Cloudflare `security-audit` skill is also MIT; see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
