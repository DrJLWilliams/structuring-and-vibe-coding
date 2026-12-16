// GENERALIZED (code-audit skill): every project-specific path/provider/fact comes from env:
//   SA_RUN (run dir, required) · SA_REPO (target repo, required) · SA_SKILL (vendored Cloudflare skill; default ../../vendor/security-audit)
//   SA_NO_CONTACT (comma list of hosts/providers never to contact) · SA_NO_IMPORT (comma list of entry files never to import)
//   optional files in SA_RUN: prior-carry.md (carried prior confirmed records), pg-known-failures.txt (migrations that don't apply)
//   SA_DB_REGEX (regex on fingerprints that need the Postgres sandbox; default below)
// Parent-side: one fresh verifier prompt per unique candidate (quick profile: Phase 3 + Phase 5 merged).
const fs = require('fs'), path = require('path');
const SKILL = (process.env.SA_SKILL || path.resolve(__dirname, '../../vendor/security-audit')).split(path.sep).join('/');
const REPO = (process.env.SA_REPO || (() => { throw new Error('set SA_REPO to the target repo'); })()).split(path.sep).join('/');
const NO_CONTACT = process.env.SA_NO_CONTACT || 'the app\'s deployed domains and every hosted provider (database, auth, hosting, payments, cloud)';
const NO_IMPORT = (process.env.SA_NO_IMPORT || '').split(',').map(s => s.trim()).filter(Boolean);
const noImportLine = NO_IMPORT.length ? ' Never import ' + NO_IMPORT.join(' or ') + '.' : '';
const OUT = process.env.SA_RUN || (() => { throw new Error('set SA_RUN to the run dir'); })();
const TOOLS = __dirname.split(path.sep).join('/');
const V = fs.readFileSync(SKILL + '/VALIDATION-AND-REPORTING.md', 'utf8');
const fence = (after) => { const i = V.indexOf(after); const s = V.indexOf('```text', i); const e = V.indexOf('```', s + 7); return V.slice(s + 8, e).trimEnd(); };
const verifierPrompt = fence('#### Candidate-verifier prompt');
const promo = fence('Copy this promotion procedure verbatim');
const p5s = V.indexOf('For `confirmed`, require it to check:'); const p5e = V.indexOf('Each verifier returns exactly one JSON object');
const phase5 = V.slice(p5s, p5e).trim();
const schema = JSON.parse(fs.readFileSync(SKILL + '/report-schema.json', 'utf8'));
const br = (v) => JSON.stringify(schema.items.oneOf.find(b => b.properties.verdict.const === v), null, 1);
const L = JSON.parse(fs.readFileSync(OUT + '/coverage-ledger.json', 'utf8'));
function section(file, name) {
  const lines = fs.readFileSync(path.join(SKILL, file), 'utf8').split('\n');
  const i = lines.findIndex(l => /^#{2,4} /.test(l) && l.replace(/^#{2,4} /, '').replace(/\s*\(.*\)\s*$/, '').trim() === name);
  if (i < 0) return null; let j = i + 1; while (j < lines.length && !/^#{1,2} /.test(lines[j])) j++; return lines.slice(i, j).join('\n').trim();
}
const cands = [];
for (const f of fs.readdirSync(OUT + '/candidates')) for (const c of JSON.parse(fs.readFileSync(OUT + '/candidates/' + f)).candidates) cands.push({ hunter: f.replace('.json', ''), c });
cands.sort((a, b) => a.c.fingerprint < b.c.fingerprint ? -1 : 1);
const map = [];
cands.forEach(({ hunter, c }, idx) => {
  const vid = 'v-' + String(idx + 1).padStart(2, '0');
  const units = L.filter(u => u.result_fingerprints.includes(c.fingerprint));
  const comp = new Set(); units.forEach(u => u.selected_companion_blocks.filter(b => b.endsWith('#Validation rules')).forEach(b => comp.add(b)));
  const isDb = new RegExp(process.env.SA_DB_REGEX || 'supabase|migration|rls|policy|rpc|\\.sql', 'i').test(c.fingerprint);
  const ex = Object.assign({}, c); delete ex.proposed_verdict;
  const p = [];
  p.push(`# Candidate verifier — agent id \`${vid}\` (fresh; you did not hunt this). Quick profile: you perform BOTH Phase 3 candidate validation AND Phase 5 final record verification.`);
  p.push('## Candidate-verifier prompt (verbatim)\n\n```text\n' + verifierPrompt + '\n```\n\n```text\n' + promo + '\n```');
  p.push('## Phase 5 record checks you must also perform (verbatim)\n\n' + phase5);
  p.push(`## The candidate (proposed by hunter \`${hunter}\`; proposed verdict: ${c.proposed_verdict})\n\n\`\`\`json\n${JSON.stringify(ex, null, 1)}\n\`\`\``);
  p.push('## Linked coverage-unit checks and artifacts\n\n```json\n' + JSON.stringify(units.map(u => ({ coverage_id: u.coverage_id, checks: u.local_checks })), null, 1) + '\n```\n\nHunter artifacts (readable, for reference only — you must independently re-check): ' + (units.flatMap(u => u.local_checks.map(k => k.artifact)).filter(Boolean).map(a => `${OUT}/${a}`).filter((v, i, s) => s.indexOf(v) === i).join(', ') || 'none'));
  p.push('## Architecture facts\n\n' + fs.readFileSync(OUT + '/architecture.md', 'utf8'));
  p.push('## Relevant companion validation blocks (verbatim)\n\n' + ([...comp].map(b => `### ${b}\n\n` + section(b.split('#')[0], 'Validation rules')).join('\n\n') || 'No companion selected for the linked unit; apply the core rules above.'));
  p.push(`## Execution boundary and tools

- Target repo: ${REPO} (read-only; never edit). No network to any deployed service. Never print secret values — file:line only.
- Your only writable path: ${OUT}/agents/${vid}/scratch/
- Node sandbox (Docker node:20, --network none, read-only rootfs and target at /src with .env*/keys masked, your scratch mounted read-only at /scratch, writes only to tmpfs /work and /tmp, env -i allowlist, 512 MiB, 1 CPU, 128 pids, 120 s): write a harness .mjs into your scratch, then run
  \`bash "${TOOLS}/sandbox.sh" ${vid} <harness.mjs> <label>\` — host captures stdout/stderr to scratch/<label>.out. Import target modules by absolute /src/... path; stub provider SDKs (jose, @supabase/supabase-js, stripe, @aws-sdk/*) with Node module.register() loader hooks or object-level fakes. ${noImportLine} Never npm install.
${isDb ? `- Postgres sandbox (THIS CANDIDATE INVOLVES DATABASE POLICY/FUNCTION BEHAVIOUR — use it): local image public.ecr.aws/supabase/postgres:17.6.1.016, --network none, tmpfs data, 1 GiB, migrations mounted read-only and applied in timestamp order${fs.existsSync(OUT + '/pg-known-failures.txt') ? ' (known non-applying migrations: ' + fs.readFileSync(OUT + '/pg-known-failures.txt', 'utf8').trim().replace(/\s+/g, ', ') + ' — note if one matters to your candidate)' : ' (pg-start.sh prints which migrations failed to apply — note if one matters to your candidate)'}.
  Start: \`bash "${TOOLS}/pg-start.sh" ${vid}\` (takes ~2-4 min; run with a long timeout). Then write SQL into your scratch and run \`bash "${TOOLS}/pg-run.sh" ${vid} <file.sql> <label>\`. Simulate a browser caller inside the SQL with: \`SET ROLE authenticated; SELECT set_config('request.jwt.claims','{"sub":"user_X","role":"authenticated"}',false);\` (apps that read the caller from request.jwt.claims — e.g. Supabase RLS helpers — see it there). Use RESET ROLE to set up dummy fixtures as superuser. Use only dummy ids. ALWAYS stop it when done: \`bash "${TOOLS}/pg-stop.sh" ${vid}\`.` : ''}
- Promotion allowlist: up to 4 scratch files (normally your <label>.out captures), each <= 256 KiB, cumulative <= 1 MiB. List them in "promote". A local check in your record is evidence only after the parent promotes it to agents/${vid}/artifacts/<name>.
- Deployment/provider facts (hosting env vars, auth-provider token templates, which migrations are applied in prod, provider key status) are NOT observable: keep them as needs_validation blockers where decisive.
- For a confirmed record, execution.observed_result must describe YOUR OWN reproduction (or the hunter's promoted artifact only if you re-ran it yourself and got the same result). Do not confirm on source reading alone.

## Report schema branches (verbatim)

### confirmed
\`\`\`json
${br('confirmed')}
\`\`\`

### needs_validation
\`\`\`json
${br('needs_validation')}
\`\`\`

### rejected
\`\`\`json
${br('rejected')}
\`\`\`

## Output

Return exactly one JSON object and no surrounding prose:
{"model": "<your exact model id>", "decision": "confirmed|needs_validation|rejected", "record": { ...schema-exact record including "verdict" equal to decision and the same fingerprint "${c.fingerprint}" unless you establish a genuinely different root cause... }, "promote": ["scratch-relative files"]}
Also write that identical JSON to ${OUT}/agents/${vid}/scratch/result.json before your final message.`);
  fs.mkdirSync(`${OUT}/agents/${vid}/scratch`, { recursive: true }); fs.mkdirSync(`${OUT}/agents/${vid}/artifacts`, { recursive: true });
  fs.writeFileSync(`${OUT}/agents/${vid}/PROMPT.md`, p.join('\n\n---\n\n'));
  map.push({ vid, fingerprint: c.fingerprint, hunter, proposed: c.proposed_verdict, db: isDb });
});
fs.writeFileSync(OUT + '/verifier-map.json', JSON.stringify(map, null, 1));
map.forEach(m => console.log(m.vid, m.db ? 'DB' : '  ', m.proposed[0], m.fingerprint));
