# Guardrails for projects that aren't JavaScript

The same idea as the main starter kit, built from each language's own tools: nothing reaches git
history unless it's formatted, passes static analysis, stays under the file-size and complexity caps,
builds, and passes its tests. Tested on C (Flipper Zero apps built with `ufbt`, plain gcc projects)
and Python.

| File | Copy to | What it does |
|---|---|---|
| `pre-commit` | `.githooks/pre-commit` | The commit gate. Reads its commands from `guardrails.conf` |
| `presets/*.conf` | `.githooks/guardrails.conf` (pick one) | The commands for your stack: `c-flipper`, `c-generic` (ESP-IDF, PlatformIO, CMake, make), `python` |
| `check-guardrails.sh` | `.githooks/check-guardrails.sh` | Self-test: proves each check fails on bad code, using throwaway files |
| `end-of-turn-check.sh` | `.claude/hooks/end-of-turn-check.sh` | Claude Code Stop hook: sends the AI back if what it changed doesn't pass |
| `ci.yml` | `.github/workflows/ci.yml` | The same checks in CI, on every tracked file |

No npm, no Node. The hooks are plain shell (Git Bash on Windows, which Claude Code and git already use).

## Install

1. Copy the files as above, plus `../.gitattributes` (keeps the hooks on LF line endings).
2. Install the tools your preset uses, at pinned versions, and write the versions in your README.
3. Turn the hook on: `git config core.hooksPath .githooks` (once per clone; tell collaborators).
4. Register the Stop hook: copy `../.claude/settings.json` and keep its `hooks.Stop` entry and the
   permission rules; drop the npm-specific `ask` entries you don't need.
5. Prove it: `bash .githooks/check-guardrails.sh`. Every line should say PASS.

Three knobs for real-world repos:

- **`INCLUDE_PATHS`** (in `guardrails.conf`): a regex of the paths to check, so forked or vendored
  code in the same repo is left alone.
- **`.githooks/long-files.txt`**: files already over the line cap when you adopt this, one
  `path lines` pair per line. They may shrink but not grow. Remove a line once the file is split.
- **`.githooks/guardrails.local.conf`**: per-machine settings such as a tool's full path (for
  example clang-format inside ufbt's toolchain on Windows). Add it to `.gitignore`.

## Firmware and hardware projects

- **Hooks and CI build; they never flash.** Flashing, writing to a device, burning eFuses or
  transmitting RF are human steps. Add a rule saying so to the project's `CLAUDE.md`.
- Pin the toolchain and SDK (ufbt SDK channel or version, ESP-IDF version, PlatformIO platform
  version), so a build that passes today means the same thing next month.
- Before you build or flash anyone else's firmware or app, run the
  [`repo-safety-audit`](../../skills/repo-safety-audit/SKILL.md) skill on it.
