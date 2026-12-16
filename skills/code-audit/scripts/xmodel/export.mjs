#!/usr/bin/env node
// export.mjs: Agent 9 EXPORT. Builds a self-contained, two-part (blind → informed) review package for an
// external model (ChatGPT etc.). Deterministic: no model assembles the package by hand.
//
// Usage:
//   node export.mjs --repo <repo> --report-dir <dir> --run <RUN>
//        [--profile <audit-profile.md>] [--findings <FULL-AUDIT-RUN.findings.json>] [--context <finding-free context.md>]
//        [--diff-base main] [--out <pkgDir>] [--dry-run]
// Exit: 0 written · 2 secret-scan hit (nothing written) · 1 other error.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  args as parseArgs, repoRoot, gitState, git, loadProfile, profileSection, posix, walk, matchAny,
  SECRET_FILE_GLOBS, SKIP_DIRS, envLiterals, scanText, sha256, isBinary,
} from '../lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKILL = path.resolve(HERE, '../..');
const A = parseArgs(process.argv.slice(2));
const die = (msg, code = 1) => { console.error('EXPORT FAILED: ' + msg); process.exit(code); };
if (!A.run || !A['report-dir']) die('need --run <RUN> and --report-dir <dir>');
const REPO = repoRoot(A.repo || process.cwd());
const REPORT_DIR = path.resolve(A['report-dir']);
const RUN = String(A.run);
const prof = loadProfile(A.profile || path.join(REPO, '.claude/audit-profile.md'));
const P = prof.data || {};
const BUDGET = Number(P.exportBudgetChars) || 1_200_000;
const PART = Number(P.exportPartChars) || 180_000;
const MAX_FILE = 400_000;

// ---------- findings ----------
const findingsPath = A.findings || path.join(REPORT_DIR, `FULL-AUDIT-${RUN}.findings.json`);
if (!fs.existsSync(findingsPath)) die(`findings file not found: ${posix(findingsPath)} — run consolidation (it writes FULL-AUDIT-<RUN>.findings.json) or extract it from the FULL-AUDIT markdown first`);
const FJ = JSON.parse(fs.readFileSync(findingsPath, 'utf8'));
if (!Array.isArray(FJ.findings)) die('findings file has no "findings" array (expected format CODE-AUDIT-FINDINGS/v1)');
const normRel = (f) => posix(String(f || '').trim()).replace(/^\.\//, '').replace(/^\/+/, '').replace(/:\d+(-\d+)?$/, '').replace(new RegExp('^' + posix(REPO).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/', 'i'), '');
const existsRel = (r) => { try { return fs.statSync(path.join(REPO, r)).isFile(); } catch { return false; } };

// ---------- exclusions ----------
const FIXTURE_GLOBS = ['**/fixtures/**', '**/__fixtures__/**', '**/*.fixture.*', '**/*.fixtures.*', '**/testdata/**', '**/test-data/**', '**/seed/**', '**/seeds/**', '**/*.seed.*', '**/__snapshots__/**', '**/*.snap'];
const LOCKFILES = ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lockb', 'Cargo.lock', 'poetry.lock', 'Gemfile.lock', 'composer.lock'];
const exclude = [].concat(P.exportExclude || []);
const fixtureAllow = [].concat(P.exportFixtureAllow || []);
const excluded = { secretFile: 0, fixture: 0, profileExclude: 0, lockOrBuild: 0, binary: 0, tooLarge: [], missing: [] };
function exclusionReason(rel) {
  if (matchAny(rel, SECRET_FILE_GLOBS) || /(^|\/)\.env(\.|$)/.test(rel)) return 'secretFile';
  if (rel.split('/').some(seg => SKIP_DIRS.has(seg)) || LOCKFILES.includes(path.basename(rel))) return 'lockOrBuild';
  if (matchAny(rel, exclude)) return 'profileExclude';
  if (matchAny(rel, FIXTURE_GLOBS) && !matchAny(rel, fixtureAllow)) return 'fixture';
  return null;
}

// ---------- candidate files (priority order) ----------
const cand = new Map(); // rel -> {priority, reasons:Set}
const add = (rel, priority, reason) => {
  rel = normRel(rel); if (!rel) return;
  if (!existsRel(rel)) { if (!excluded.missing.includes(rel)) excluded.missing.push(rel); return; }
  const r = exclusionReason(rel); if (r) { if (!cand.has(rel)) excluded[r]++; return; }
  const c = cand.get(rel); if (c) { c.priority = Math.min(c.priority, priority); c.reasons.add(reason); }
  else cand.set(rel, { priority, reasons: new Set([reason]) });
};
const cited = [...new Set(FJ.findings.map(f => normRel(f.file)).filter(Boolean))];
cited.forEach(r => add(r, 1, 'cited by finding'));
const crit = [].concat(P.criticalPaths || []);
if (crit.length) { const all = walk(REPO); for (const r of all) if (matchAny(r, crit)) add(r, 2, 'profile criticalPaths'); }
if (A['diff-base']) {
  const base = String(A['diff-base']);
  const changed = [...git(REPO, ['diff', '--name-only', `${base}...HEAD`]).split('\n'), ...git(REPO, ['diff', '--name-only']).split('\n')].filter(Boolean);
  changed.forEach(r => add(r, 3, `changed vs ${base}`));
}
// direct imports of cited files (relative + tsconfig paths aliases)
function tsAliases() {
  for (const f of ['tsconfig.json', 'tsconfig.app.json', 'jsconfig.json']) {
    try {
      const raw = fs.readFileSync(path.join(REPO, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:"'])\/\/.*$/gm, '$1').replace(/,(\s*[}\]])/g, '$1');
      const j = JSON.parse(raw); const base = j.compilerOptions?.baseUrl || '.'; const paths = j.compilerOptions?.paths || {};
      return Object.entries(paths).map(([k, v]) => [k.replace(/\*$/, ''), posix(path.join(base, String(v[0] || '').replace(/\*$/, '')))]);
    } catch { /* next */ }
  }
  return [];
}
const ALIASES = tsAliases();
const EXTS = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.vue', '.svelte', '/index.ts', '/index.tsx', '/index.js', '/index.jsx'];
function resolveSpec(fromRel, spec) {
  let base = null;
  if (spec.startsWith('./') || spec.startsWith('../')) base = posix(path.normalize(path.join(path.dirname(fromRel), spec)));
  else for (const [pre, target] of ALIASES) if (pre && spec.startsWith(pre)) { base = posix(path.normalize(path.join(target, spec.slice(pre.length)))); break; }
  if (!base) return null;
  for (const e of EXTS) { const r = (base + e).replace(/^\.\//, ''); if (existsRel(r)) return r; }
  return null;
}
for (const rel of cited) {
  if (!cand.has(rel)) continue;
  let txt; try { txt = fs.readFileSync(path.join(REPO, rel), 'utf8'); } catch { continue; }
  const specs = [...txt.matchAll(/(?:import\s[^'"]*?from\s*|import\s*\(\s*|require\s*\(\s*|import\s+|export\s[^'"]*?from\s*)['"]([^'"]+)['"]/g)].map(m => m[1]);
  for (const s of new Set(specs)) { const r = resolveSpec(rel, s); if (r) add(r, 4, 'imported by a cited file'); }
}

// ---------- read, secret-scan, budget ----------
const lits = envLiterals(REPO);
const allowHits = new Set([].concat(P.exportSecretAllow || []).map(String));
const ordered = [...cand.entries()].sort((a, b) => a[1].priority - b[1].priority || a[0].localeCompare(b[0]));
const files = []; const omitted = []; const hits = []; let total = 0;
for (const [rel, meta] of ordered) {
  const buf = fs.readFileSync(path.join(REPO, rel));
  if (isBinary(buf)) { excluded.binary++; continue; }
  if (buf.length > MAX_FILE) { excluded.tooLarge.push(rel); continue; }
  const text = buf.toString('utf8').replace(/\r?\n$/, ''); // drop the final newline so 'lines N of N' matches the editor
  for (const h of scanText(text, lits)) if (!allowHits.has(`${rel}:${h.line}`)) hits.push(`${rel}:${h.line}  ${h.pattern}`);
  const cost = text.length + text.split('\n').length * 7 + 200;
  if (total + cost > BUDGET) { omitted.push({ file: rel, reason: `size budget (${meta.priority === 1 ? 'cited' : [...meta.reasons].join(', ')})` }); continue; }
  total += cost; files.push({ rel, text, sha: sha256(buf), lines: text.split('\n').length, priority: meta.priority, reasons: [...meta.reasons] });
}
if (hits.length) {
  console.error('SECRET SCAN BLOCKED THE EXPORT — nothing was written. Hits (values never shown):');
  hits.forEach(h => console.error('  ' + h));
  console.error('Fix: add the file to exportExclude, or (after a human checks it is not a secret) add "path:line" to exportSecretAllow in the profile.');
  process.exit(2);
}

// ---------- render ----------
const st = gitState(REPO);
const runId = `X9-${RUN}-${st.commit.slice(0, 7)}-${crypto.randomBytes(2).toString('hex')}`;
const project = P.project || FJ.project || path.basename(REPO);
const langOf = (r) => ({ ts: 'ts', tsx: 'tsx', js: 'js', jsx: 'jsx', mjs: 'js', cjs: 'js', py: 'python', sql: 'sql', css: 'css', scss: 'scss', json: 'json', md: 'markdown', go: 'go', rs: 'rust', vue: 'vue', svelte: 'svelte', sh: 'bash', yml: 'yaml', yaml: 'yaml' }[r.split('.').pop().toLowerCase()] || '');
function renderFile(f, from = 1, to = f.lines, partLabel = '') {
  const lines = f.text.split('\n'); const w = String(f.lines).length;
  const body = lines.slice(from - 1, to).map((l, i) => String(from + i).padStart(w, ' ') + '| ' + l).join('\n');
  const fence = body.includes('```') ? '````' : '```';
  return `=== FILE: ${f.rel} · lines ${from}–${to} of ${f.lines}${partLabel} · sha256:${f.sha.slice(0, 16)} ===\n${fence}${langOf(f.rel)}\n${body}\n${fence}\n`;
}
const blocks = [];
for (const f of files) {
  const whole = renderFile(f);
  if (whole.length <= PART) { blocks.push(whole); continue; }
  const per = Math.max(50, Math.floor(f.lines * (PART * 0.9) / whole.length)); let k = 0;
  for (let s = 1; s <= f.lines; s += per) { k++; blocks.push(renderFile(f, s, Math.min(f.lines, s + per - 1), ` (segment ${k})`)); }
}
const parts = []; let cur = '';
for (const b of blocks) { if (cur && cur.length + b.length > PART) { parts.push(cur); cur = ''; } cur += (cur ? '\n' : '') + b; }
if (cur) parts.push(cur);
const nParts = parts.length;
const partFiles = parts.map((p, i) => [`02-code-part-${i + 1}.md`, `# Code — part ${i + 1} of ${nParts} (package ${runId})\n\nLine numbers are prefixed as \`N| \`. Quote code WITHOUT that prefix.\n\n${p}`]);

// context (finding-free)
let stack = {}; try { stack = JSON.parse(execFileSync(process.execPath, [path.join(SKILL, 'scripts/detect-stack.mjs'), REPO], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })); } catch { /* optional */ }
const sec = (t) => profileSection(prof.body || '', t);
const extraCtx = A.context && fs.existsSync(A.context) ? fs.readFileSync(A.context, 'utf8').trim() : '';
const tree = files.map(f => `- \`${f.rel}\` (${f.lines} lines) — ${f.reasons.join('; ')}`).join('\n');
const context = `# Context — ${project} (package ${runId})

**Commit:** ${st.commit}${st.dirty ? ` (+${st.dirty} uncommitted changes at export time)` : ''} · **Branch:** ${st.branch}
**Stack:** ${[...(stack.frameworks || []), ...Object.keys(stack.languages || {})].join(', ') || 'see code'}
**Test runners:** ${(stack.testRunners || []).join(', ') || 'none detected'}

## Principles (what "correct" means in this repo)
${sec('Principles') || '_Not specified in the repo profile._'}

## Critical outputs (what a Critical bug damages)
${sec('Critical outputs') || '_Not specified — use generic severity (wrong results reaching users, data loss)._'}

## Pipelines
${sec('Pipelines') || '_Not specified._'}

${extraCtx ? '## Additional context (finding-free)\n' + extraCtx + '\n' : ''}
## Files in this package (${files.length})
${tree}

## Not in this package
- ${omitted.length} file(s) omitted for size: ${omitted.map(o => '`' + o.file + '`').join(', ') || 'none'}
- ${excluded.tooLarge.length} file(s) over ${MAX_FILE} chars: ${excluded.tooLarge.map(r => '`' + r + '`').join(', ') || 'none'}
- Excluded by policy: ${excluded.secretFile} secret-bearing file(s), ${excluded.fixture} test fixture(s), ${excluded.profileExclude} profile-excluded, ${excluded.binary} binary.
- Code comments that mention IDs like "FC-09" or "ADV-04" refer to EARLIER, already-handled audits — they are not this audit's findings.
- Everything else in the repository is also not included. If you need a file, say NOT IN PACKAGE and list it under coverage_gaps.
`;
const tpl = fs.readFileSync(path.join(SKILL, 'references/xmodel/reviewer-instructions.md'), 'utf8');
const instructions = tpl.replaceAll('{{PROJECT}}', project).replaceAll('{{RUN_ID}}', runId).replaceAll('{{COMMIT}}', st.commit);
const internal = FJ.findings.map(f => ({ id: f.id, severity: f.severity, confidence: f.confidence, bucket: f.bucket, category: f.category, file: normRel(f.file), line: f.line ?? null, line_end: f.line_end ?? null, function: f.function ?? null, claim: f.claim, evidence: f.evidence ?? '', affected_output: f.affected_output ?? null, flagged_by: f.flagged_by ?? [] }));
const sc = FJ.scorecard ? `Structural scorecard: ${FJ.scorecard.passing}/${FJ.scorecard.applicable} applicable checks passing` : '';
const findingsMd = `# Part 2 — Internal findings (package ${runId})

Paste this ONLY after you have given your independent Pass-1 findings.
The internal audit (${(FJ.agents?.ran || []).join(', ') || 'multi-agent'}) produced ${internal.length} finding(s). ${sc}

For EACH finding below give a verdict (AGREE / DISAGREE / PARTIAL / CANNOT_ASSESS) with a reason, then send the final AGENT9-REVIEW/v1 JSON block (see 00-REVIEWER-INSTRUCTIONS.md).

${internal.map(f => `## ${f.id} — ${f.severity} / ${f.confidence} — ${f.bucket || ''}
- **File:** \`${f.file || 'n/a'}\`${f.line ? ` lines ${f.line}${f.line_end ? '–' + f.line_end : ''}` : ''}${f.function ? ` · \`${f.function}\`` : ''}
- **Category:** ${f.category || 'n/a'} · **Affects:** ${f.affected_output || 'n/a'}
- **Claim:** ${f.claim}
${f.evidence ? '- **Evidence:**\n```\n' + f.evidence + '\n```' : ''}`).join('\n\n')}
`;
const pasteOrder = `# How to run the external review (package ${runId})

1. Open a NEW ChatGPT conversation (strongest reasoning model available).
2. Upload/paste, in order: \`00-REVIEWER-INSTRUCTIONS.md\`, \`01-context.md\`, ${partFiles.map(p => '`' + p[0] + '`').join(', ')}.
   Then say: "Do Pass 1 now — independent findings only."
3. AFTER its Pass-1 reply, upload/paste \`03-internal-findings.md\` and say:
   "Now do Pass 2 and send the final reply as one fenced JSON block in AGENT9-REVIEW/v1 format."
4. Save the final reply to a file (or copy it) and tell Claude: "ingest external review" + the text or file path.

Size: ~${Math.round((instructions.length + context.length + parts.reduce((s, p) => s + p.length, 0)) / 4).toLocaleString()} tokens for Part 1 (estimate, chars/4); ~${Math.round(findingsMd.length / 4).toLocaleString()} for Part 2.
If an upload is refused for size, lower exportPartChars / exportBudgetChars in the profile and export again.
Nothing in this folder has been sent anywhere — you do the upload.
`;
const outputs = [['PASTE-ORDER.md', pasteOrder], ['00-REVIEWER-INSTRUCTIONS.md', instructions], ['01-context.md', context], ...partFiles, ['03-internal-findings.md', findingsMd], ['03-internal-findings.json', JSON.stringify({ format: 'AGENT9-INTERNAL/v1', package_run_id: runId, findings: internal }, null, 2)]];

// final scan over everything we are about to write (findings/context could carry a secret)
const outHits = [];
// 02-code-part-* were already scanned line-by-line at the source (with the human-reviewed exportSecretAllow applied);
// here we scan everything else — instructions, context (profile body / --context), findings — at full strength.
for (const [name, text] of outputs) if (!name.startsWith('02-code-part-')) for (const h of scanText(text, lits, { skipLongRuns: true })) outHits.push(`${name}:${h.line}  ${h.pattern}`);
if (outHits.length) { console.error('SECRET SCAN BLOCKED THE EXPORT (rendered output) — nothing written:'); outHits.forEach(h => console.error('  ' + h)); process.exit(2); }

const manifest = {
  format: 'AGENT9-MANIFEST/v1', package_run_id: runId, audit_run: RUN, project, created: new Date().toISOString(),
  repo_name: path.basename(REPO), commit: st.commit, branch: st.branch, dirty: st.dirty,
  findings_source: posix(path.relative(REPORT_DIR, findingsPath)), internal_findings: internal.length,
  agents: FJ.agents || null,
  files: files.map(f => ({ path: f.rel, sha256: f.sha, lines: f.lines, priority: f.priority, reasons: f.reasons })),
  omitted, excluded: { ...excluded, missing: excluded.missing }, parts: partFiles.map(p => p[0]),
  size_estimate_tokens: { part1: Math.round((instructions.length + context.length + parts.reduce((s, p) => s + p.length, 0)) / 4), part2: Math.round(findingsMd.length / 4) },
  secret_scan: { file_hits_blocking: 0, allowlisted: allowHits.size, env_literals_compared: lits.size },
  budget: { exportBudgetChars: BUDGET, exportPartChars: PART },
};

if (A['dry-run']) { console.log(JSON.stringify({ dryRun: true, runId, files: files.length, parts: nParts, omitted: omitted.length, excluded, tokens: manifest.size_estimate_tokens }, null, 2)); process.exit(0); }

let OUT = path.resolve(A.out || path.join(REPORT_DIR, 'xmodel', RUN));
if (!A.out) { let k = 1; const base = OUT; while (fs.existsSync(OUT)) OUT = `${base}-${++k}`; }
fs.mkdirSync(OUT, { recursive: true });
for (const [name, text] of outputs) fs.writeFileSync(path.join(OUT, name), text);
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
const relOut = path.relative(REPO, OUT);
if (!relOut.startsWith('..') && !path.isAbsolute(relOut)) fs.writeFileSync(path.join(path.dirname(OUT), '.gitignore'), '# Agent 9 export packages contain code dumps; never commit them.\n*\n');
console.log(JSON.stringify({ written: posix(OUT), runId, files: files.length, parts: nParts, omitted: omitted.length, excluded: { secretFile: excluded.secretFile, fixture: excluded.fixture, profileExclude: excluded.profileExclude, binary: excluded.binary, tooLarge: excluded.tooLarge.length, missing: excluded.missing.length }, tokens: manifest.size_estimate_tokens, pasteOrder: posix(path.join(OUT, 'PASTE-ORDER.md')) }, null, 2));
