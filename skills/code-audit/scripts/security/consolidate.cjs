// Parent-side Phase 2 consolidation. Usage: node consolidate.cjs <agent-id>
// Reads <out>/agents/<aid>/result.json (hunter's JSON, saved verbatim by parent),
// promotes declared files, updates only that hunter's assigned ledger units.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const OUT = process.env.SA_RUN || (() => { throw new Error('set SA_RUN to the run dir'); })();
const TOOLS = __dirname;
const aid = process.argv[2];
const R = JSON.parse(fs.readFileSync(`${OUT}/agents/${aid}/result.json`, 'utf8'));
const L = JSON.parse(fs.readFileSync(`${OUT}/coverage-ledger.json`, 'utf8'));
const mine = L.filter(u => u.agent_id === aid && u.status === 'in_progress');
const idOk = s => /^[a-z0-9][a-z0-9_-]{0,63}$/.test(s) && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(s);
const relOk = p => typeof p === 'string' && p && !path.isAbsolute(p) && !p.includes('\\') && !p.split('/').some(c => c === '' || c === '.' || c === '..');

// 1. promotion of declared scratch files (trusted parent code)
const promoted = new Set();
const decl = (R.promote || []).slice(0, 4);
for (const f of decl) {
  try { execFileSync('node', [path.join(TOOLS, 'promote.cjs'), aid, f], { stdio: 'pipe' }); promoted.add(`agents/${aid}/artifacts/${f}`); }
  catch (e) { console.log('PROMOTION FAILED', f, String(e.stderr || e.message).slice(0, 200)); }
}
// 2. per-unit update
const seen = new Set(); const log = [];
for (const r of R.units || []) {
  const u = mine.find(x => x.coverage_id === r.coverage_id);
  if (!u) { log.push('REJECT unknown/foreign unit ' + String(r.coverage_id).slice(0, 80)); continue; }
  if (seen.has(u.coverage_id)) { log.push('REJECT duplicate ' + u.coverage_id.slice(0, 60)); continue; }
  seen.add(u.coverage_id);
  const checks = (r.checks || []).filter(c => {
    if (!idOk(c.agent_id || '') || !Array.isArray(c.reviewed_paths) || !c.reviewed_paths.length || !c.reviewed_paths.every(relOk)) { log.push('drop bad check'); return false; }
    if (c.method === 'source' && c.artifact !== null) { log.push('drop source check w/ artifact'); return false; }
    if (c.method === 'local' && !(promoted.has(c.artifact) && c.artifact.startsWith(`agents/${c.agent_id}/artifacts/`))) { log.push('drop local check w/o promoted artifact: ' + c.artifact); return false; }
    return c.method === 'source' || c.method === 'local';
  });
  const union = [...new Set(checks.flatMap(c => c.reviewed_paths))].sort();
  const disp = r.disposition;
  const fps = r.candidate_fingerprints || [];
  const unres = r.unresolved || [];
  const valid = checks.length && union.length && (
    (disp === 'covered' && !fps.length && !unres.length) ||
    (disp === 'candidate' && fps.length) ||
    (disp === 'blocked' && !fps.length && unres.length));
  if (!valid) { log.push(`LEAVE planned (malformed ${disp}) ` + u.coverage_id.slice(0, 60)); u.status = 'planned'; u.agent_id = null; continue; }
  Object.assign(u, { status: disp, reviewed_paths: union, local_checks: checks, result_fingerprints: fps, unresolved: unres });
  log.push(`${disp} ${u.coverage_id.slice(0, 70)} fps=${fps.join(',')}`);
}
for (const u of mine) if (!seen.has(u.coverage_id)) { u.status = 'planned'; u.agent_id = null; log.push('LEAVE planned (absent) ' + u.coverage_id.slice(0, 60)); }
// hardening bookkeeping on this hunter's units
for (const u of mine) u.hardening_notes = R.hardening || [];
fs.writeFileSync(`${OUT}/coverage-ledger.json`, JSON.stringify(L, null, 2));
fs.mkdirSync(`${OUT}/candidates`, { recursive: true });
fs.writeFileSync(`${OUT}/candidates/${aid}.json`, JSON.stringify({ candidates: R.candidates || [], uncovered: R.uncovered || [] }, null, 2));
console.log(log.join('\n'));
console.log(`candidates=${(R.candidates || []).length} uncovered=${(R.uncovered || []).length} hardening=${(R.hardening || []).length}`);
