#!/usr/bin/env node
/**
 * diff-findings.cjs — compare two Cloudflare security-audit runs so NEW and FIXED findings stand out.
 *
 * ADDED (2026-11-10): The security-audit skill was made part of the normal
 * "run an audit" command, with each run compared against the previous findings.json.
 * The skill itself has no cross-run diff, and its fingerprints are agent-chosen strings,
 * so the same bug can come back under a slightly different name. This script therefore
 * matches in two passes: (1) exact fingerprint, (2) same sink file + overlapping trace files
 * (flagged "matched by location" so a human can glance at it).
 *
 * A finding that disappears is only called FIXED if the new run actually re-reviewed its
 * files (they appear in the new coverage-ledger's reviewed_paths). Otherwise it is
 * NOT RE-CHECKED — quick mode covers part of the app, and absence is not proof of a fix.
 *
 * Usage:
 *   node diff-findings.cjs <prev-dir> <new-dir> [out.md]
 *   (each dir holds findings.json and coverage-ledger.json)
 * Read-only on both inputs. Writes only <out.md> (default: <new-dir>/DIFF-vs-<prev-name>.md).
 */
const fs = require('fs');
const path = require('path');

const [prevDir, newDir, outArg] = process.argv.slice(2);
if (!prevDir || !newDir) {
  console.error('usage: node diff-findings.cjs <prev-dir> <new-dir> [out.md]');
  process.exit(2);
}
const load = (d, f) => {
  const p = path.join(d, f);
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
};
const prev = load(prevDir, 'findings.json');
const next = load(newDir, 'findings.json');
if (!prev || !next) { console.error('findings.json missing in one of the dirs'); process.exit(2); }
const ledger = load(newDir, 'coverage-ledger.json') || [];

const sev = f => (f.verdict === 'confirmed' && f.severity ? f.severity.overall_severity : f.verdict);
const files = f => new Set([...(f.trace || []), ...(f.evidence || [])].map(t => t.file).filter(Boolean));
const sink = f => { const t = f.trace || []; return t.length ? t[t.length - 1].file : null; };
const reviewed = new Set(ledger.flatMap(u => u.reviewed_paths || []));
const order = { critical: 0, high: 1, medium: 2, low: 3, needs_validation: 4, rejected: 5 };
const bySev = (a, b) => (order[sev(a)] ?? 9) - (order[sev(b)] ?? 9) || (a.fingerprint < b.fingerprint ? -1 : 1);

const unmatchedPrev = new Set(prev);
const pairs = []; // {old, cur, how}
const fresh = [];
for (const cur of next) {
  let old = prev.find(p => unmatchedPrev.has(p) && p.fingerprint === cur.fingerprint);
  let how = 'fingerprint';
  if (!old) {
    const cf = files(cur);
    old = prev.find(p => unmatchedPrev.has(p) && sink(p) && sink(p) === sink(cur) && [...files(p)].some(x => cf.has(x)));
    how = 'location';
  }
  if (old) { unmatchedPrev.delete(old); pairs.push({ old, cur, how }); } else fresh.push(cur);
}
const gone = [...unmatchedPrev];
const fixed = gone.filter(f => [...files(f)].some(x => reviewed.has(x)));
const unchecked = gone.filter(f => !fixed.includes(f));
const changed = pairs.filter(p => sev(p.old) !== sev(p.cur));
const same = pairs.filter(p => sev(p.old) === sev(p.cur));

const row = f => `| ${sev(f)} | ${String(f.title || '').replace(/\|/g, '\\|')} | \`${sink(f) || '-'}\` | \`${f.fingerprint}\` |`;
const hdr = '| Severity | Finding | Sink file | Fingerprint |\n|---|---|---|---|';
const tbl = list => (list.length ? [hdr, ...list.slice().sort(bySev).map(row)].join('\n') : '_none_');
const count = list => {
  const c = {}; list.forEach(f => { c[sev(f)] = (c[sev(f)] || 0) + 1; });
  return Object.keys(order).filter(k => c[k]).map(k => `${c[k]} ${k}`).join(', ') || '0';
};

const out = [
  `# Security audit diff — ${path.basename(path.resolve(newDir))} vs ${path.basename(path.resolve(prevDir))}`,
  '',
  `- Previous: ${prev.length} records (${count(prev)})`,
  `- Current: ${next.length} records (${count(next)})`,
  `- **NEW:** ${fresh.length} · **FIXED:** ${fixed.length} · **severity/verdict changed:** ${changed.length} · still open: ${same.length} · not re-checked this run: ${unchecked.length}`,
  '',
  '## 🆕 New findings', '', tbl(fresh), '',
  '## ✅ Fixed (gone, and the new run re-reviewed their files)', '', tbl(fixed), '',
  '## ↕️ Severity or verdict changed', '',
  changed.length ? ['| Was | Now | Finding | Fingerprint |', '|---|---|---|---|',
    ...changed.map(p => `| ${sev(p.old)} | ${sev(p.cur)} | ${p.cur.title} | \`${p.cur.fingerprint}\` |`)].join('\n') : '_none_', '',
  '## ⏸️ Not re-checked (gone, but their files were outside this run\'s coverage — NOT proof of a fix)', '', tbl(unchecked), '',
  '## Still open', '', tbl(same.map(p => p.cur)), '',
  pairs.some(p => p.how === 'location')
    ? '> Matched by location (fingerprint renamed between runs — eyeball these):\n' + pairs.filter(p => p.how === 'location').map(p => `> - \`${p.old.fingerprint}\` → \`${p.cur.fingerprint}\``).join('\n')
    : '',
].join('\n');

const outPath = outArg || path.join(newDir, `DIFF-vs-${path.basename(path.resolve(prevDir))}.md`);
fs.writeFileSync(outPath, out + '\n');
console.log(`NEW ${fresh.length} | FIXED ${fixed.length} | CHANGED ${changed.length} | OPEN ${same.length} | NOT-RECHECKED ${unchecked.length}`);
console.log('wrote', outPath);
