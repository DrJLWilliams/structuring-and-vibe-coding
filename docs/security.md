# Security: the layers, and where each one lives

AI assistants write working code fast. They also write code that trusts the client, forgets to
check who owns a record, and prints your API key into a chat log. No single tool catches all of
that, so this guide stacks several cheap layers. Each one catches what the others miss.

**For an AI reading this:** set up every layer marked *starter*, copy the rule file, and fill in
the posture file. Stop and ask the human before changing anything that touches production,
billing or a hosting provider.

| # | Layer | What it stops | Where it lives | When it runs |
|---|---|---|---|---|
| 1 | Rules the AI reads | Insecure code being written in the first place | [`agent-rules/rules/security.md`](../agent-rules/rules/security.md), [`secrets.md`](../agent-rules/rules/secrets.md) | Every session |
| 2 | AI agent permissions | The agent reading `.env`, force-pushing, or installing packages without asking | [`starter/.claude/settings.json`](../starter/.claude/settings.json) | Every tool call |
| 3 | Pre-commit hook | Broken code, and unsafe database migrations | [`starter/.husky/pre-commit`](../starter/.husky/pre-commit) | Every commit |
| 4 | Secret scanning | API keys committed to git | [`starter/.github/workflows/gitleaks.yml`](../starter/.github/workflows/gitleaks.yml) | Every push and PR |
| 5 | Supply chain | Malicious or freshly hijacked packages, tampered CI actions | [`starter/.npmrc`](../starter/.npmrc), SHA-pinned actions, [`dependabot.yml`](../starter/.github/dependabot.yml), `npm audit` in CI | Every install, push and week |
| 6 | Vetting other people's code | Installing a repo, skill or MCP server that hides something | [`skills/repo-safety-audit/`](../skills/repo-safety-audit/SKILL.md) | Before you install anything new |
| 7 | Periodic deep audit | Logic bugs a linter can't see: missing auth, cross-tenant reads, injection | [`skills/code-audit/`](../skills/code-audit/) Agent 8, using Cloudflare's vendored [`security-audit`](../skills/code-audit/vendor/security-audit/SKILL.md) skill | Before launch, then monthly or before big releases |
| 8 | Posture file | Forgetting how the app is protected, and the AI guessing | [`docs/security-posture-template.md`](security-posture-template.md) | Updated with every security change |

## 1. Rules the AI reads

[`agent-rules/rules/security.md`](../agent-rules/rules/security.md) is the app-security baseline:
auth on every route, ownership checks, row-level security, input validation, webhook signatures,
headers, uploads, and treating LLM output as untrusted. The `CLAUDE.md` template points to it
whenever the AI touches auth, data access, payments or user input.

[`agent-rules/rules/secrets.md`](../agent-rules/rules/secrets.md) covers the most common AI-specific
leak: a secret printed into the session transcript.

## 2. AI agent permissions

Claude Code checks every tool call against `.claude/settings.json`: **deny** first, then **ask**,
then **allow**. The starter file:

- **denies** reading `.env*` (this also covers `.env.example`: permission rules have no "except"), `*.pem`, `*.key`, `~/.ssh`, `~/.aws` and
  `~/.npmrc`; denies `git push --force`, `printenv` and `env`; and denies every way of skipping
  the hook (`--no-verify`, `HUSKY=0`, `SKIP_DB_ADVISOR`);
- **asks** before `git commit`, `git push`, `git reset --hard`, `git clean`, `rm -rf`,
  `npm install`, `npm publish`, `supabase db push`, deploy CLIs, and `curl`/`wget`;
- **asks before editing the guardrails themselves**: `eslint.config.mjs`, `tsconfig*.json`, the hook,
  CI workflows, `.npmrc`, `knip.json`, `CLAUDE.md`, `AGENTS.md`, the rule files and this settings
  file. An AI that hits a failing check can't quietly loosen it (see
  [`agent-integrity.md`](../agent-rules/rules/agent-integrity.md));
- **runs an end-of-turn check** (a `Stop` hook): when the AI says it's finished, the files it changed
  are linted and the project is typechecked, and any error sends it back to work;
- **turns on the Bash sandbox** (`"sandbox": {"enabled": true}`), which limits where the AI's shell
  commands can write and which hosts they can reach. Three honest limits:
  - It runs on macOS, Linux (needs `bubblewrap` and `socat`) and WSL2, **not on native Windows**.
    Where it can't start, Claude Code runs commands unsandboxed without stopping you. Type `/status`
    to check for a **Sandbox not running** line. On macOS, Linux and WSL2, add
    `"sandbox": {"failIfUnavailable": true}` to your own `~/.claude/settings.json` to make that a hard
    stop. On native Windows, use WSL2 if you want the sandbox; everything else in this guide still works.
  - Claude's file tools (Read, Edit, Write) and **hooks** (including this guide's own) run outside the
    sandbox, with your access. That's why the setup asks before installing any hook.
  - Anthropic says plainly that it [isn't a security boundary](https://code.claude.com/docs/en/sandboxing):
    a command can be retried outside it with your approval. Treat it as a seatbelt, not a vault.

Rules are a safety net, not a sandbox. A determined command can still find another route, which is
why the other layers exist. If you use another assistant, set up its equivalent (most have an
allow/ask list).

## 3. Pre-commit hook

The hook blocks the commit on lint errors, type errors or failing tests. When a database migration
is staged, it applies it to your **local** Supabase stack (never the hosted project) and runs the
security advisor on the result, which flags tables without row-level security and functions with
unsafe settings. If the check can't run, the commit is blocked as **unverified** rather than waved
through. `SKIP_DB_ADVISOR=1` overrides it; the AI's permission rules deny that override, but an
environment variable can't prove a human set it. So the authoritative check runs in CI
(`db-check.yml`): it builds a brand-new database from exactly the committed migrations and runs the
advisor there, separating "couldn't run" from "found a problem". Not on Supabase? Swap in your
database's equivalent or delete that step and that workflow.

## 4. Secret scanning

Gitleaks scans every push and pull request. It is the net under the "never commit secrets" rule.
If it fires, follow the rotation steps in `secrets.md`: deleting the commit is not enough, because
the key has already left your machine.

## 5. Supply chain

- **`.npmrc`**: `min-release-age=7` refuses package versions less than 7 days old, which is when
  most hijacked releases get caught and pulled. `allow-git=none` and `allow-remote=none` block
  dependencies fetched from git URLs or raw tarballs. These settings need npm 11.16 or newer
  (`npm install -g npm@11`). Older npm ignores them, so check with `npm -v`. To let one urgent fix through
  sooner, list the package in `min-release-age-exclude` in a reviewed change.
- **Actions pinned to a commit SHA**: a tag like `@v5` can be moved to malicious code; a SHA can't.
  Dependabot's `github-actions` entry keeps the pins up to date.
- **Install scripts need approval** (`strict-allow-scripts=true`, npm 11.16+). Install scripts are
  how most malicious packages run code on your machine. `npm install` fails until a human reviews
  and approves each package that has them (`npm approve-scripts <name>`).
- **Dependabot** opens grouped weekly PRs for minor and patch updates.
- **`npm audit` blocks CI** on high or critical advisories in production dependencies, and reports
  (without blocking) on dev tools. When no fix exists yet, pin a patched transitive version with
  `overrides` in `package.json`, or add a dated, human-approved entry to `audit-exceptions.json`
  (`scripts/audit-gate.mjs` honors it until it expires, then fails again). Never silence it with
  `continue-on-error`.
- **CI upgrades npm and runs `npm run test:guardrails`**, which fails if the installed npm is too old
  to enforce `.npmrc`. A setting npm ignores is no protection at all.
- **Rule:** the AI asks before adding a dependency, and says why the standard library or an existing
  dependency won't do.

## 6. Vetting other people's code

Before you install a repo, a Claude skill, an MCP server or a GitHub Action you haven't used before,
run [`skills/repo-safety-audit`](../skills/repo-safety-audit/SKILL.md). It reads the code without
running it and looks for network callbacks, obfuscated blobs, credential reads, install-time scripts
and destructive commands, then gives a GO / CAUTION / NO-GO verdict with evidence.

**Publishing your own app on GitHub? Make it auditable, then audit it yourself.**

- **Ship the source, not just a binary or installer.** If people can't read the code, they can't
  check it, and they shouldn't trust it. Make sure every file a user runs (scripts, installers,
  release builds) is built from source that is in the repo, so anyone can rebuild and compare.
- **Run `repo-safety-audit` on your own repo before you share it**, and again before each release.
  It catches what you'd hate a stranger to find first: a leftover debug callback, a hardcoded key,
  an unpinned dependency, an install script that does more than it says.
- **Tell your users how to verify it.** Add a line to your README such as "Before installing, run
  any repo auditor (for example `skills/repo-safety-audit` from *A Guide to Structuring and Vibe
  Coding*) on this repo." Saying "go ahead, check my work" is the fastest way to earn trust for
  AI-assisted code.

## 7. Periodic deep audit

Linters can't tell that `/api/invoices/:id` returns anyone's invoice. The
[`code-audit`](../skills/code-audit/) skill's **Agent 8** runs Cloudflare's MIT-licensed
`security-audit` skill: hunter agents look for specific attack classes, a critic checks coverage,
and verifiers try to confirm each finding before it reaches the report. The attack-class guides it
uses are worth reading on their own:

- [Web protocol and auth](../skills/code-audit/vendor/security-audit/WEB-PROTOCOL-AND-AUTH.md)
- [Data isolation](../skills/code-audit/vendor/security-audit/DATA-ISOLATION-AND-LIFECYCLE.md)
- [Client side](../skills/code-audit/vendor/security-audit/CLIENT-SIDE.md)
- [AI and LLM](../skills/code-audit/vendor/security-audit/AI-AND-LLM.md)
- [Supply chain and release](../skills/code-audit/vendor/security-audit/SUPPLY-CHAIN-AND-RELEASE.md)
- [Cloud and deployment](../skills/code-audit/vendor/security-audit/CLOUD-AND-DEPLOYMENT.md)
- [Resource exhaustion](../skills/code-audit/vendor/security-audit/RESOURCE-EXHAUSTION-AND-AVAILABILITY.md)

The audit never touches production and never prints secret values. Run the quick profile before
launch, then monthly or before any release that touches auth, payments or data access.

## 8. Posture file

Copy [`security-posture-template.md`](security-posture-template.md) to `docs/security-posture.md` in
your project. It records how each concern is handled today, what's planned, and a change log. Your
AI reads it before touching auth or data access, so it follows what you built instead of guessing.

## What this does not cover

Penetration testing, infrastructure hardening, compliance (SOC 2, HIPAA, PCI) and incident response.
If you handle payments, health data or other people's money, get a human security review before
launch. These layers make that review shorter; they don't replace it.
