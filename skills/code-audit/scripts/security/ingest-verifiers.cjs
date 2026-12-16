// Parent-side Phase 3/4: ingest verifier results, promote artifacts, attach verifier checks to ledger units,
// and write findings.json sorted by fingerprint. Usage: node ingest-verifiers.cjs
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const OUT = process.env.SA_RUN || (() => { throw new Error('set SA_RUN to the run dir'); })();
const TOOLS = __dirname;
const map = JSON.parse(fs.readFileSync(OUT + '/verifier-map.json', 'utf8'));
const L = JSON.parse(fs.readFileSync(OUT + '/coverage-ledger.json', 'utf8'));
const findings = []; const status = [];
const relOk = p => typeof p === 'string' && p && !path.isAbsolute(p) && !p.includes('\\') && !p.split('/').some(c => c === '' || c === '.' || c === '..');
for (const m of map) {
  const dir = `${OUT}/agents/${m.vid}`;
  const src = `${dir}/scratch/result.json`;
  if (!fs.existsSync(src)) { status.push(`${m.vid} PENDING ${m.fingerprint}`); continue; }
  let R; try { R = JSON.parse(fs.readFileSync(src, 'utf8')); } catch { status.push(`${m.vid} MALFORMED`); continue; }
  if (!fs.existsSync(`${dir}/result.json`)) fs.copyFileSync(src, `${dir}/result.json`);
  const rec = R.record; const dec = R.decision;
  if (!rec || rec.verdict !== dec || !['confirmed', 'needs_validation', 'rejected'].includes(dec)) { status.push(`${m.vid} MALFORMED decision/verdict`); continue; }
  if (rec.fingerprint !== m.fingerprint) status.push(`${m.vid} NOTE fingerprint changed ${m.fingerprint} -> ${rec.fingerprint}`);
  // promote declared artifacts once
  const promoted = [];
  for (const f of (R.promote || []).slice(0, 4)) {
    const dest = `${dir}/artifacts/${f}`;
    if (fs.existsSync(dest)) { promoted.push(`agents/${m.vid}/artifacts/${f}`); continue; }
    try { execFileSync('node', [path.join(TOOLS, 'promote.cjs'), m.vid, f], { stdio: 'pipe' }); promoted.push(`agents/${m.vid}/artifacts/${f}`); }
    catch (e) { status.push(`${m.vid} promotion failed ${f}`); }
  }
  // attach verifier check to every linked unit (independently owned; unit owner unchanged)
  const files = [...new Set([...(rec.trace || []), ...(rec.evidence || [])].map(t => t.file).filter(relOk))].sort();
  const outFile = promoted.find(p => p.endsWith('.out'));
  for (const u of L.filter(u => u.result_fingerprints.includes(m.fingerprint))) {
    u.local_checks = u.local_checks.filter(c => c.agent_id !== m.vid);
    const clean = s => [...s].map(ch => { const c = ch.codePointAt(0); return (c < 32 || (c >= 127 && c <= 159) || c === 0x2028 || c === 0x2029 || c === 0xFEFF || c === 0x200B) ? ' ' : ch; }).join('').replace(/s+/g, ' ').trim();
    const summary = clean((rec.reason || rec.description || '').slice(0, 300));
    u.local_checks.push({ agent_id: m.vid, reviewed_paths: files.length ? files : u.reviewed_paths.slice(0, 1), invariant: `Independent verification of ${m.fingerprint}`, method: outFile ? 'local' : 'source', result: clean(`Verifier decision: ${dec}. ${summary}`), artifact: outFile || null });
    u.reviewed_paths = [...new Set(u.local_checks.flatMap(c => c.reviewed_paths))].sort();
    u.verifier_decisions = Object.assign(u.verifier_decisions || {}, { [m.fingerprint]: { verifier: m.vid, decision: dec } });
  }
  // Non-material structural normalization: schema allows exactly one terminal sink; earlier sinks become propagation.
  if (Array.isArray(rec.trace) && rec.trace.length > 1) {
    rec.trace.forEach((t, i) => { if (i > 0 && i < rec.trace.length - 1 && t.kind !== 'propagation') { status.push(`${m.vid} normalized trace[${i}] ${t.kind}->propagation`); t.kind = 'propagation'; } });
  }
  findings.push(rec);
  status.push(`${m.vid} ${dec.padEnd(16)} ${rec.severity ? rec.severity.overall_severity.padEnd(8) : '        '} ${rec.fingerprint}`);
}
findings.sort((a, b) => a.fingerprint < b.fingerprint ? -1 : a.fingerprint > b.fingerprint ? 1 : 0);
fs.writeFileSync(OUT + '/coverage-ledger.json', JSON.stringify(L, null, 2));
fs.writeFileSync(OUT + '/findings.json', JSON.stringify(findings, null, 2));
console.log(status.join('\n'));
const c = { confirmed: 0, needs_validation: 0, rejected: 0 }; findings.forEach(f => c[f.verdict]++);
const sev = {}; findings.filter(f => f.verdict === 'confirmed').forEach(f => sev[f.severity.overall_severity] = (sev[f.severity.overall_severity] || 0) + 1);
console.log(JSON.stringify(c), JSON.stringify(sev));
