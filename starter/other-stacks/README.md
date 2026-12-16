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
| `settings.json` | `.claude/settings.json` | Claude Code permissions: blocks flashing and hook bypasses, asks before editing the guardrails |
| `ci.yml` | `.github/workflows/ci.yml` | The same checks in CI, on every tracked file |

No npm, no Node. The hooks are plain shell (Git Bash on Windows, which Claude Code and git already use).

## Install

The step-by-step version for an AI assistant is in
[SETUP-FOR-AI.md](../../SETUP-FOR-AI.md#other-stacks-c-firmware-python). By hand:

1. Copy the files as above, plus `../.gitattributes` (keeps the hooks on LF line endings), and
   create empty `.githooks/long-files.txt` and `.githooks/complexity-baseline.txt`.
2. Install the tools your preset uses, at pinned versions, and write the versions in your README.
3. Baseline existing code: run `GUARDRAILS_ALL=1 sh .githooks/pre-commit` (what CI runs) and fix
   or baseline each failure until it passes.
4. Check for existing hooks (`git config core.hooksPath`, `.git/hooks/`, `.pre-commit-config.yaml`,
   `.husky/`), which the next step would silently turn off. Then turn the hook on yourself:
   `git config core.hooksPath .githooks` (once per clone; tell collaborators). The AI is blocked
   from running it.
5. Prove it: `bash .githooks/check-guardrails.sh`. Every configured check should say PASS.

Four knobs for real-world repos:

- **`INCLUDE_PATHS`** (in `guardrails.conf`): a regex of the paths to check, so forked or vendored
  code in the same repo is left alone.
- **`.githooks/long-files.txt`**: files already over the line cap when you adopt this, one
  `path lines` pair per line. A listed file can't grow past its number; lower the number as it
  shrinks and remove the line once the file is split.
- **`.githooks/complexity-baseline.txt`**: existing functions over the complexity limits, one
  `file:function` per line (lizard's whitelist). New functions are always checked. Shrink it as you
  refactor.
- **`.githooks/guardrails.local.conf`**: per-machine settings such as a tool's full path (for
  example clang-format inside ufbt's toolchain on Windows). Add it to `.gitignore`.

Build and tests run when a source file or a build file (`BUILD_TRIGGERS`, e.g. `application.fam`,
`CMakeLists.txt`) is staged, and always in CI, so docs-only commits stay fast. The hook blocks a
partly staged file, since the checks read the working copy. The end-of-turn hook checks all
uncommitted changes, not only the AI's, and does nothing when no source or build file changed.

## Firmware and hardware projects

- **Hooks and CI only build; flashing is left to you.** Flashing, writing to a device, burning eFuses or
  transmitting RF are human steps. Add a rule saying so to the project's `CLAUDE.md`.
- `settings.json` denies the common flash commands (`ufbt launch`/`flash`, `idf.py flash`,
  `esptool write_flash`, `espefuse`, PlatformIO upload, `arduino-cli upload`, `hackrf_spiflash`).
  Add your own tool's flash command if it isn't there.
- `ufbt` rewrites each app's `.vscode/compile_commands.json` on every build: untrack it and ignore it.
- Pin the toolchain and SDK (ufbt SDK channel or version, ESP-IDF version, PlatformIO platform
  version), so a build that passes today means the same thing next month.
- Before you build or flash anyone else's firmware or app, run the
  [`repo-safety-audit`](../../skills/repo-safety-audit/SKILL.md) skill on it.
