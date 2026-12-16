# Structural check catalog (22 numbered checks)

This catalog was generalized from a production app's audit spec. The checks are deterministic and repeatable, so results compare across runs.

## Variables

Resolve these from the profile `layout`, falling back to recon. Run every command from `$REPO`.

| Var | Meaning | Example value |
|---|---|---|
| `$SRC` | Front-end / main source dirs | `src` |
| `$SERVER` | Server dirs (may be empty) | `server` |
| `$DOMAINS` | Domain-module root (may be empty) | `src/domains` |
| `$SHARED` | Shared layer (may be empty) | `src/shared` |
| `$ENGINE` | Calculation / business core dirs (may be empty) | `src/engine` |
| `$COMPONENTS` | UI component globs | `src/domains/*/components/**/*.tsx` |
| `$E2E` | E2E dir | `e2e` |
| `$MAXLINES` | `thresholds.maxFileLines` | `300` |
| `$TSGLOB` | `-g '*.{ts,tsx}'` (or `-g '*.{js,jsx,ts,tsx,mjs,cjs}'` in JS-only repos) | |

**Tooling.** Prefer `rg`. If it's missing, use the Grep tool or `grep -rn`. Don't use `rg --type tsx`: that isn't a built-in ripgrep type, and the original spec's use of it could error. Use `$TSGLOB` instead. Outside tools (cloc, madge, jscpd, license-checker) run through `npx` **at the exact versions shown**, so the audit never downloads whatever happens to be newest. If the repo has a tool as a dev dependency, run it with `npx --no -- <tool>` instead. **Before the first download in a run, ask the human once**, naming the tools and versions; if they decline, mark those sub-checks `UNAVAILABLE (download declined)`. Don't drop or loosen the version. To upgrade one, change it here deliberately (vet the new version with `repo-safety-audit` first). If the target repo already has the tool as a dev dependency, its own version is fine. A tool that can't run (offline, blocked by the repo's `.npmrc`) marks the sub-check `UNAVAILABLE (reason)`; keep going.

## Applicability

Each check has an **applies-when** tag. If the precondition is false, the check is **N/A (reason)**. It is excluded from both sides of the score: **Checks passing: N / N applicable**. Never mark an N/A check as PASS.

Statuses are **PASS** (0 violations, or within documented exceptions), **FAIL**, **WARN** (where a threshold defines it), **INFO** (tracking only, never scored), **N/A** and **UNAVAILABLE**.

## Codebase overview (1B runs this first)

```bash
npx --yes -- cloc@2.12.0-cloc $SRC $SERVER <migrationsDir> --exclude-dir=node_modules,dist,build,.next,coverage   # "Code" = primary LOC
# source files by main language, e.g.:
rg --files $SRC $TSGLOB | wc -l
[ -n "$DOMAINS" ] && ls -d $DOMAINS/*/ | wc -l
```

Never use `wc -l` for LOC. Report: total LOC (cloc Code), files, lines per language, source-file count and domain count (or "n/a").

---

### Check 1: File size (`$MAXLINES`-line rule). Applies: always
Count code files in `$SRC` and `$SERVER` longer than `$MAXLINES` lines. Test files (`*.test.*`, `*.spec.*`, `__tests__/`) and generated files are exempt. Count by files.
```bash
for d in $SRC $SERVER; do rg --files "$d" $TSGLOB -g '!*.test.*' -g '!*.spec.*' -g '!**/__tests__/**' -g '!*.d.ts' | while read f; do n=$(wc -l < "$f"); [ "$n" -gt $MAXLINES ] && echo "$n $f"; done; done | sort -rn
```
**Report:** counts per dir, the total over `$MAXLINES`, the total over `$MAXLINES+100` (critical), a table of every critical file and a collapsed table of the rest.

### Check 2: TypeScript `any`. Applies: TypeScript present
Count occurrences of four patterns separately: `: any`, `as any`, `any[]`, `<any>`.
```bash
for p in ': any\b' 'as any\b' 'any\[\]' '<any>'; do echo "$p $(rg "$p" $SRC $TSGLOB -g '!*.d.ts' -c | awk -F: '{s+=$2} END {print s+0}')"; done
```
**Report:** pattern | occurrences | files, the grand total and the top 10 files.

### Check 3: Cross-domain imports. Applies: `$DOMAINS` set
A domain must not import from another domain. Look for `@domains/<other>` aliases, or relative paths that climb into a sibling domain. The profile may sanction an orchestrator domain (for example a `dashboard` domain): track it, but don't fail on it. Count by files.
**Report:** the total number of files, a table (source domain | target domain | file), and circular pairs.

### Check 4: Legacy / unsanctioned top-level dirs. Applies: `$DOMAINS` set
Code must live in `$DOMAINS` or `$SHARED`, except for `layout.sanctionedTopLevel`, `$ENGINE`, entry files (`main.*`, `App.*`, `index.*`, `vite-env.d.ts`) and framework dirs (`app/` and `pages/` in Next.js).
```bash
for d in hooks services models calculations modules contexts constants config lib utils; do [ -d "$SRC/$d" ] && echo "$d $(rg --files "$SRC/$d" $TSGLOB | wc -l)"; done
```
**Report:** dir | files | where they should move, and the total.

### Check 5: Console logging. Applies: JS/TS
Count `console.log(` and `console.warn(` outside tests, `.d.ts` files and the repo's own debug or logger module (the profile exception). `console.error` is allowed.
```bash
rg 'console\.(log|warn)\(' $SRC $TSGLOB -g '!*.test.*' -g '!*.spec.*' -g '!*.d.ts' -g '!**/debug.*' -g '!**/logger.*' -c
```

### Check 6: React key violations. Applies: React
Bare index keys only: `key={index}`, `key={i}`, `key={idx}`, `key={j}`. A template key such as `` key={`row-${i}`} `` is fine.
```bash
rg 'key=\{(index|i|idx|j)\}' $SRC $TSGLOB -n
```

### Check 7: Logic-in-UI ("Engine-in-GUI"). Applies: `$ENGINE` set and `$COMPONENTS` set
All business calculations belong in the engine or controller layer; components only display. Count by locations, where one location is one block of calculation logic. Manually review the `$COMPONENTS` files for these six patterns:
1. `.reduce()` computing business totals;
2. arithmetic on business values (growth factors, per-unit division, rate math);
3. hard-coded magic numbers in calculations (rates, percentages, amounts);
4. functions that duplicate logic in `$ENGINE`;
5. loops that build calculated data arrays;
6. calls to calculation methods during render: `rg "\.(calculate|compute|getMonthly|getRem)\w*\(" <component files> -n`.

These are **not** violations: UI math (widths, lengths, CSS), formatting (`toFixed`, `toLocaleString`), conditional display and event wiring. Packs may add domain patterns (see `packs/README.md`).
**Report:** every location individually, as a table of severity (CRITICAL / HIGH / MEDIUM) | file:line | what's calculated, plus separate lists of magic numbers and of method calls.

### Check 8: Test coverage (agent 1D). Applies: always
| Sub | What | How |
|---|---|---|
| 8a | Unit test cases | Run `commands.unitTest` (e.g. `npx vitest run`, never watch mode) and read the totals from its summary. |
| 8b | Unit suites | `rg --files $SRC -g '*.{test,spec}.{ts,tsx,js,jsx}' \| wc -l` (or the language's equivalent) |
| 8c | E2E suites | spec files in `$E2E` |
| 8d | E2E cases | `rg "^\s*(test|it)(\.\w+)?\(" $E2E -c` summed |
| 8e | Engine file coverage (only if `$ENGINE`) | Each logic file in `$ENGINE` (excluding index, types and `.d.ts`) needs a matching `*.test.*` file somewhere under `$ENGINE` |
| 8f | Server suites (only if `$SERVER`) | `rg --files $SERVER -g '*.test.*' \| wc -l` |

Use the profile thresholds `[PASS>=, WARN>=]`. The defaults are unit 800/500, e2e 200/100 and engine 100%/90%. Small apps should set smaller values. **A repo with zero tests is FAIL ("no test suite")**, not an error and not N/A.

### Check 9: Domain barrel exports. Applies: `$DOMAINS` set and JS/TS
Every domain needs an `index.ts` (or `index.js`).
```bash
for d in $DOMAINS/*/; do [ -f "$d/index.ts" ] || [ -f "$d/index.js" ] || echo "MISSING $(basename $d)"; done
```

### Check 10: TypeScript migration. Applies: TypeScript present and JS files present in `$SRC`
List the remaining `.js`/`.jsx` files in `$SRC`, marking each as production or test/config.

### Check 11: CSS `!important`. Applies: CSS present. INFO
`rg '!important' $SRC -g '*.{css,scss}' -c | sort -t: -k2 -rn`. Report the total and the top 10 files.

### Check 12: Hook dependency suppressions. Applies: React
`rg 'eslint-disable.*exhaustive-deps' $SRC $TSGLOB -n`. Report the total and a table of file | line.

### Check 13: Hooks/helpers misplaced inside domains. Applies: `$DOMAINS` set and React
Hooks belong in `{domain}/hooks/` and helpers in `{domain}/utils/`, never in `components/`.
```bash
rg --files $DOMAINS | rg '/components/(use[A-Z]\w*\.(ts|tsx)|[^/]*[Hh]elpers?[^/]*)$'
```

### Check 14: Circular dependencies. Applies: JS/TS
`npx --yes -- madge@8.0.0 --circular --extensions ts,tsx $SRC`. If madge fails, report `UNAVAILABLE`. List each chain.

### Check 15: ESLint errors. Applies: ESLint config present
Run `commands.lint`, or `npx eslint $SRC`, with `--format json`, and sum `errorCount` and `warningCount`. If it takes longer than about 2 minutes, narrow the scope and say so. Report errors, warnings and the top 5 files.

### Check 16: TODO/FIXME/HACK. Applies: always. INFO
Count each marker separately in non-test source.

### Check 17: Dead files (orphans). Applies: JS/TS. INFO
`npx --yes -- madge@8.0.0 --orphans --extensions ts,tsx $SRC`. Exclude tests, `.d.ts` files, barrels, entry files and framework-routed files (Next.js `app/**/page.tsx`, `layout.tsx`, `route.ts`, …).

### Check 18: DRY violations. Applies: always (18a is JS/TS)
- **18a:** `npx --yes -- jscpd@5.4.3 $SRC --min-lines 25 --min-tokens 50 --reporters console --ignore "**/node_modules/**,**/*.test.*,**/*.spec.*,**/*.d.ts"`. Thresholds come from the profile `jscpdClones`; the default is 0 PASS, 1–5 WARN, 6+ FAIL.
- **18b:** the same exported helper name defined in 2 or more non-test files:
  `rg "export (function|const) (\w+)" $SRC $TSGLOB -g '!*.test.*' -o -r '$2' | sort | uniq -c | awk '$1>1'`. Inspect each one; only real duplicates count.
- **18c:** duplicated formatting helpers, such as currency, percent or date formatters implemented locally in 2 or more places.
- **18d:** the same `localStorage` / `sessionStorage` key read or written in 3 or more files.
- **18e** (`$DOMAINS` only): CSS files imported from outside their own domain.
- **Pack patterns:** packs may replace 18b–18d with known repo patterns (for example, helper names your repo is known to duplicate).

**Report:** the jscpd summary (clones, duplicated lines, %), each clone pair, the files for each sub-check, and the total of distinct patterns.

### Check 19: Unused imports and orphaned exports. Applies: JS/TS
- **19a:** files with an ESLint `no-unused-vars` or `@typescript-eslint/no-unused-vars` message.
- **19b:** named exports never imported anywhere (verify the top 20 by grep).
- **19c** (`$DOMAINS` only): imports between unrelated domains.

Total = the file counts of 19a + 19b + 19c.

### Check 20: Server file organization. Applies: `$SERVER` set
- Server-only code living in `$SRC`.
- Helpers or clients scattered in route dirs instead of a utils dir.
- Server files importing from `$SRC` (`rg "from ['\"](\.\./)+src/|require\(.*src/" $SERVER -l`).

**Report:** a table of file | current location | recommended location.

### Check 21: Shared utility reuse. Applies: `$SHARED` set
Domains that reimplement something `$SHARED` already provides:
- **21a:** local currency, percent or number formatting (`toLocaleString(...currency`, `toFixed(` in components) when a shared formatter exists;
- **21b:** local `useDebounce`, `useLocalStorage`, `useClickOutside`, … when a shared one exists;
- **21c:** local modal, portal or tooltip implementations (`createPortal`) when a shared dialog exists.

Only flag cases where a shared utility really exists. Name it in the finding.

### Check 22: License compliance. Applies: always
- **22a:** a root `LICENSE` file exists.
- **22b:** the `package.json` `license` field, or the language equivalent.
- **22c:** copyleft dependencies: `npx --yes -- license-checker@25.0.1 --production --excludePrivatePackages --summary`, falling back to scanning `node_modules/*/package.json`.

Scoring depends on `license.expected`:
- **Proprietary (`UNLICENSED`):** PASS needs a LICENSE file, a matching field and zero copyleft (GPL, AGPL, LGPL, SSPL, EUPL) production deps. A missing file or field is WARN; any copyleft dep is FAIL.
- **Open-source license:** PASS needs a LICENSE file whose field matches. Copyleft deps are reported as INFO.
- **Empty:** report the findings and score INFO.

---

## Output format: `AUDIT-<RUN>.md`

```markdown
# <Project> Codebase Audit — <RUN>

**Date:** YYYY-MM-DD · **Branch:** <branch> · **Commit:** <sha7><dirty? " (+N uncommitted)">
**Previous audit:** <RUN or "N/A — first run">
**Models:** <line from model-receipts.mjs>

## Codebase Overview
| Metric | Count |
|---|---|
| Total lines of code (cloc Code) | N |
| Total files (cloc) | N |
| <per-language lines> | N |
| Source files | N |
| Domains | N or n/a |

## Summary Scorecard
| # | Check | Applies | Status | Count | Previous | Delta |
|---|---|---|---|---|---|---|
| 1 | File size (<=$MAXLINES) | yes | PASS/FAIL | N files | N | ±N |
| … | … | … | … | … | … | … |
| 22 | License compliance | yes | PASS/WARN/FAIL | N violations | N | ±N |

**Checks passing: N / N applicable** (N/A: #3 no domains dir, …)

## Detailed Findings
<each check's report per its section above>

## Priority Fixes
| # | Fix | Check | Files | Impact |
|---|---|---|---|---|
<top 10, specific file paths>
```

**Completeness gate** (check before finishing):
- all 22 checks are present, each with an Applies value;
- every applicable check has a findings section;
- the overview is filled in;
- Priority Fixes has at least 5 rows, or every applicable check passed;
- Previous and Delta are filled in, or "N/A".
