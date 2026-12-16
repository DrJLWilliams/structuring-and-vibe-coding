#!/usr/bin/env node
// model-receipts.mjs: check that every dispatched agent reported the requested model.
// Usage: node model-receipts.mjs <rawDir> --expect opus [--extra-dir <dir> ...] [--orchestrator <id>] [--json]
//   <rawDir>/agent-*.md       : first non-empty line must be "Model: <id>"
//   any *.result.json / result.json under --extra-dir (recursive): top-level "model" field
// Writes <rawDir>/models.json, prints the one-line "Models:" summary. Exit 3 on any mismatch/missing receipt.
import fs from 'node:fs';
import path from 'node:path';
import { args as parseArgs, posix } from './lib.mjs';

const A = parseArgs(process.argv.slice(2));
const RAW = A._[0]; const EXPECT = String(A.expect || 'opus').toLowerCase();
if (!RAW || !fs.existsSync(RAW)) { console.error('usage: model-receipts.mjs <rawDir> --expect <alias>'); process.exit(2); }
const matches = (id) => !!id && id.toLowerCase().includes(EXPECT);
const rows = [];

for (const f of fs.readdirSync(RAW).filter(f => /^agent-.*\.md$/i.test(f)).sort()) {
  const txt = fs.readFileSync(path.join(RAW, f), 'utf8');
  const first = txt.split(/\r?\n/).find(l => l.trim() !== '') || '';
  const m = first.trim().match(/^\**Model:\**\s*`?([^`\s]+)`?/i);
  const id = m ? m[1] : null;
  rows.push({ agent: f.replace(/^agent-/, '').replace(/-\d{4}-\d{2}-\d{2}[a-z]?\.md$|\.md$/i, ''), source: f, reported: id, ok: matches(id) });
}
function scanJson(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!['scratch', 'artifacts', 'node_modules'].includes(e.name)) scanJson(p); continue; }
    if (!/(^|\.)result\.json$/.test(e.name)) continue;
    let j; try { j = JSON.parse(fs.readFileSync(p, 'utf8')); } catch { rows.push({ agent: posix(path.relative(dir, p)), source: posix(p), reported: null, ok: false, note: 'unparseable' }); continue; }
    const id = typeof j.model === 'string' ? j.model : null;
    rows.push({ agent: path.basename(path.dirname(p)) + '/' + e.name, source: posix(p), reported: id, ok: matches(id) });
  }
}
for (const d of [].concat(A['extra-dir'] || [])) if (fs.existsSync(d)) scanJson(d);

const bad = rows.filter(r => !r.ok);
const ids = [...new Set(rows.filter(r => r.ok).map(r => r.reported))];
const orch = A.orchestrator ? ` · orchestrator ${A.orchestrator}` : '';
const line = !rows.length
  ? `Models: **NO RECEIPTS FOUND** in ${posix(RAW)} (requested ${EXPECT})`
  : bad.length
    ? `Models: **MISMATCH** — requested ${EXPECT}; ` + bad.map(r => `${r.agent} reported ${r.reported || 'no receipt'}`).join('; ') + ` · ${rows.length - bad.length}/${rows.length} ok${orch}`
    : `Models: requested ${EXPECT} · ${rows.length}/${rows.length} agents reported ${ids.join(', ')}${orch}`;
fs.writeFileSync(path.join(RAW, 'models.json'), JSON.stringify({ expected: EXPECT, orchestrator: A.orchestrator || null, ok: !bad.length && rows.length > 0, rows, line }, null, 2));
console.log(A.json ? JSON.stringify({ line, bad }, null, 2) : line);
process.exit(!rows.length || bad.length ? 3 : 0);
