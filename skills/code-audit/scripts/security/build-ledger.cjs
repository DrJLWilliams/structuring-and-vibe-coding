// Parent-side: seed coverage-ledger.json from a units spec. Usage: node build-ledger.cjs <spec.json>
const fs = require('fs');
const OUT = process.env.SA_RUN || (() => { throw new Error('set SA_RUN to the run dir'); })();
const enc = (s) => { s = s.normalize('NFC'); return [...Buffer.from(s, 'utf8')].map(b => { const c = String.fromCharCode(b); return /[A-Za-z0-9\-._~]/.test(c) ? c : '%' + b.toString(16).toUpperCase().padStart(2, '0'); }).join(''); };
const spec = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const PROFILE = process.env.SA_PROFILE || 'quick';
const SUB = 'profile/' + PROFILE + '/all-in-scope-subsystems';
const units = spec.map(u => {
  const refs = { surface: u.surface_ref, boundary: u.boundary_ref, subsystem: SUB, attack_class: u.attack_class_ref };
  return {
    coverage_id: [refs.surface, refs.boundary, refs.subsystem, refs.attack_class].map(enc).join('::'),
    canonical_refs: refs,
    surface: u.surface, boundary: u.boundary, subsystem: 'All in-scope subsystems (' + PROFILE + ' profile)', attack_class: u.attack_class,
    starting_paths: u.starting_paths,
    ordinary_attack_class_block: u.ordinary ?? null,
    selected_companion_blocks: u.companions || [],
    excluded_blocks: u.excluded || [],
    prior_status: 'none', attempts: [], wave: 1, status: 'planned', agent_id: null,
    reviewed_paths: [], local_checks: [], result_fingerprints: [], unresolved: [],
    priority: u.priority,
  };
}).sort((a, b) => a.coverage_id < b.coverage_id ? -1 : a.coverage_id > b.coverage_id ? 1 : 0);
const seen = new Set(); for (const u of units) { if (seen.has(u.coverage_id)) throw new Error('dup ' + u.coverage_id); seen.add(u.coverage_id); }
fs.writeFileSync(OUT + '/coverage-ledger.json', JSON.stringify(units, null, 2));
console.log(units.length + ' units'); units.forEach(u => console.log(u.priority, u.coverage_id.slice(0, 140)));
