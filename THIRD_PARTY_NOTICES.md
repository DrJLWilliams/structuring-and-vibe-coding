# Third-party notices

## Included in this repository

### Cloudflare `security-audit` skill

- **Where:** `skills/code-audit/vendor/security-audit/`
- **Source:** https://github.com/cloudflare/security-audit-skill, pinned at commit `c1c8a8c1471069fb0e188eeaff69b8e8db6564a8`
- **License:** MIT, Copyright (c) 2025-2026 Cloudflare, Inc. The full license text is in
  `skills/code-audit/vendor/security-audit/LICENSE`. The files are unchanged; `UPSTREAM.md` is our addition.

## Ideas and references (no code copied)

- **bulletproof-react**, https://github.com/alan2207/bulletproof-react, MIT License, Copyright (c) 2024
  Alan Alickovic. The feature-folder layout, the one-way import rule (shared → features → app) and the
  no-barrel-files advice in `agent-rules/rules/architecture.md` and `starter/eslint.config.mjs` are adapted
  from its project-structure guide. No files were copied; the wording and config here are our own.

## Tools the configs call (not redistributed)

These are installed from npm or run in CI by the configs in `starter/` and the audit skill. Their code is not
included here; each is under its own license.

| Tool | Used for |
|---|---|
| ESLint, typescript-eslint, eslint-plugin-react, eslint-plugin-react-hooks, eslint-plugin-react-refresh, eslint-plugin-import, eslint-plugin-jsx-a11y, eslint-config-prettier | Linting |
| eslint-plugin-sonarjs (SonarSource) | Complexity and duplication rules |
| Prettier | Formatting |
| Husky, lint-staged | Git hooks |
| Vitest | Unit tests |
| Knip | Dead-code detection |
| Gitleaks (and `gitleaks/gitleaks-action`) | Secret scanning in CI |
| jscpd, madge, cloc, license-checker | Used by the audit skill's structural checks via `npx` |

## Ideas borrowed (no code copied)

- [buddhika886/ai-dev-guardrails](https://github.com/buddhika886/ai-dev-guardrails) (MIT): the
  ideas of an npm `.npmrc` supply-chain policy, Claude Code ask-before-commit/push permission rules,
  an end-of-turn check hook, and SHA-pinned GitHub Actions. The files here were written independently.
