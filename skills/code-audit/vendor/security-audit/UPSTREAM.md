# Upstream pin: Cloudflare security-audit skill

> This file is not part of the upstream skill. It records where these files came from.

| Field | Value |
|---|---|
| Source | https://github.com/cloudflare/security-audit-skill (the official Cloudflare repo, never a fork) |
| Path in repo | `skills/security-audit/`, plus the top-level `LICENSE` (MIT) |
| **Pinned commit** | `c1c8a8c1471069fb0e188eeaff69b8e8db6564a8` (committed 2026-09-14) |
| Installed | Vendored unchanged into `code-audit/vendor/security-audit/` |
| Local changes | none (this file is the only addition) |

## How to update

Run this from Git Bash. `$SKILL` is the installed code-audit folder, e.g. `.claude/skills/code-audit` in your project, or `~/.claude/skills/code-audit`. The steps compare first and copy only after you have reviewed the diff.

```bash
T=$(mktemp -d) && git clone https://github.com/cloudflare/security-audit-skill.git "$T/sas" \
  && git -C "$T/sas" log -1 --format='%H %cd'                      # new commit to pin
git -C "$T/sas" diff c1c8a8c1471069fb0e188eeaff69b8e8db6564a8 HEAD --stat -- skills/security-audit
diff -rq "$T/sas/skills/security-audit" "$SKILL/vendor/security-audit"
# after review: copy over, keep this file, update the pinned commit above
cp -r "$T/sas/skills/security-audit/." "$SKILL/vendor/security-audit/"
cp "$T/sas/LICENSE" "$SKILL/vendor/security-audit/LICENSE"
node "$SKILL/scripts/security/check-upstream.cjs"                  # must print COMPATIBLE
```

`check-upstream.cjs` verifies that every section the prompt builders quote verbatim still exists:

- `#### Core hunting method`
- `#### Promotion procedure`
- `#### Core validation rules`
- `## Structured hunter result`
- `#### Candidate-verifier prompt`
- the promotion and phase-5 anchors in `VALIDATION-AND-REPORTING.md`
- `report-schema.json` `items.oneOf`

If upstream renamed any of them, Agent 8 reports UNAVAILABLE until the builders are updated.
