// GENERALIZED (code-audit skill): every project-specific path/provider/fact comes from env:
//   SA_RUN (run dir, required) · SA_REPO (target repo, required) · SA_SKILL (vendored Cloudflare skill; default ../../vendor/security-audit)
//   SA_NO_CONTACT (comma list of hosts/providers never to contact) · SA_NO_IMPORT (comma list of entry files never to import)
//   optional files in SA_RUN: prior-carry.md (carried prior confirmed records), pg-known-failures.txt (migrations that don't apply)
// Parent-side: compile a verbatim hunter prompt per HUNTING.md "Required hunter prompt" order.
// Usage: node build-hunter-prompt.cjs <agent-id> <coverage_id> [<coverage_id> ...]
const fs = require('fs'), path = require('path');
const SKILL = (process.env.SA_SKILL || path.resolve(__dirname, '../../vendor/security-audit')).split(path.sep).join('/');
const REPO = (process.env.SA_REPO || (() => { throw new Error('set SA_REPO to the target repo'); })()).split(path.sep).join('/');
const NO_CONTACT = process.env.SA_NO_CONTACT || 'the app\'s deployed domains and every hosted provider (database, auth, hosting, payments, cloud)';
const NO_IMPORT = (process.env.SA_NO_IMPORT || '').split(',').map(s => s.trim()).filter(Boolean);
const noImportLine = NO_IMPORT.length ? ' Never import ' + NO_IMPORT.join(' or ') + '.' : '';
const OUT = process.env.SA_RUN || (() => { throw new Error('set SA_RUN to the run dir'); })();
const [aid, ...ids] = process.argv.slice(2);
const ledger = JSON.parse(fs.readFileSync(OUT + '/coverage-ledger.json', 'utf8'));
const arch = fs.readFileSync(OUT + '/architecture.md', 'utf8');
const H = fs.readFileSync(SKILL + '/HUNTING.md', 'utf8');
const fenced = (after) => { const i = H.indexOf(after); const s = H.indexOf('```text', i); const e = H.indexOf('```', s + 7); return H.slice(s + 8, e).trimEnd(); };
const method = fenced('#### Core hunting method');
const promo = fenced('#### Promotion procedure');
const gate = fenced('#### Core validation rules');
const hs = H.indexOf('## Structured hunter result'); const he = H.indexOf('## Parent consolidation');
const structured = H.slice(hs, he).trim();
const schema = JSON.parse(fs.readFileSync(SKILL + '/report-schema.json', 'utf8'));
const branch = (v) => schema.items.oneOf.find(b => b.properties.verdict.const === v);

function block(ref) {
  const [file, name] = [ref.slice(0, ref.indexOf('#')), ref.slice(ref.indexOf('#') + 1)];
  const lines = fs.readFileSync(path.join(SKILL, file), 'utf8').split('\n');
  // Section heading form: "## Name" or "## Name (qualifier)"
  let i = lines.findIndex(l => /^#{2,4} /.test(l) && l.replace(/^#{2,4} /, '').replace(/\s*\(.*\)\s*$/, '').trim() === name);
  if (i >= 0) { let j = i + 1; while (j < lines.length && !/^#{1,2} /.test(lines[j])) j++; return lines.slice(i, j).join('\n').trim(); }
  i = lines.findIndex(l => l.startsWith('**' + name + '**'));
  if (i < 0) throw new Error('block not found: ' + ref);
  let j = i + 1; while (j < lines.length && !/^\*\*[^*]+\*\*/.test(lines[j]) && !/^#{1,4} /.test(lines[j])) j++;
  return lines.slice(i, j).join('\n').trim();
}

const units = ids.map(id => { const u = ledger.find(x => x.coverage_id === id); if (!u) throw new Error('no unit ' + id); return u; });
const blocks = new Set(); const excl = new Map();
for (const u of units) { if (u.ordinary_attack_class_block) blocks.add(u.ordinary_attack_class_block); u.selected_companion_blocks.forEach(b => blocks.add(b)); u.excluded_blocks.forEach(e => excl.set(e.block, e.reason)); }
const peers = ledger.filter(u => !ids.includes(u.coverage_id)).map(u => u.coverage_id);

const p = [];
p.push(`# Hunter assignment — agent id \`${aid}\`\n\nYour goal is to find source-grounded security invariant failures in your assigned coverage units of the target repository ${REPO}. You must return exactly one JSON object matching the structured-result contract at the end of this prompt.`);
p.push('## Architecture (architecture.md, verbatim)\n\n' + arch);
p.push('## Assigned coverage units (from coverage-ledger.json)\n\n```json\n' + JSON.stringify(units.map(u => ({ coverage_id: u.coverage_id, surface: u.surface, boundary: u.boundary, subsystem: u.subsystem, attack_class: u.attack_class, starting_paths: u.starting_paths, ordinary_attack_class_block: u.ordinary_attack_class_block, selected_companion_blocks: u.selected_companion_blocks, excluded_blocks: u.excluded_blocks })), null, 2) + '\n```');
p.push('## Selected attack-class blocks (verbatim)\n\n' + [...blocks].map(b => `### ${b}\n\n${block(b)}`).join('\n\n'));
p.push('## Excluded blocks\n\n' + ([...excl].map(([b, r]) => `- ${b}: ${r}`).join('\n') || '- none'));
p.push('## Core hunting method\n\n```text\n' + method + '\n```\n\n```text\n' + promo + '\n```');
p.push('## Core validation rules\n\n```text\n' + gate + '\n```');
p.push('## Exclusions\n\nCarried same-source prior confirmed records: ' + (fs.existsSync(OUT + '/prior-carry.md') ? '\n\n' + fs.readFileSync(OUT + '/prior-carry.md', 'utf8').trim() : 'none (no prior run).') + '\n\nPeer-owned current coverage IDs you must NOT duplicate (return any finding there under `uncovered` only if it is a distinct boundary):\n' + peers.map(x => '- ' + x).join('\n'));
p.push(`## Paths, sandbox, and result contract

- Agent id: \`${aid}\`
- Your only writable path: \`${OUT}/agents/${aid}/scratch/\`. Never write anywhere else; never edit target source.
- Retained artifacts dir (parent-owned, you never write it): \`agents/${aid}/artifacts/\`.
- Approved OS-enforced sandbox (Docker, local image node:20, --network none, read-only rootfs, target mounted read-only at /src with every .env*/.pem/.crt/function.zip masked as an empty file, your scratch dir mounted READ-ONLY at /scratch (harness source only), writes only to size-capped tmpfs /work (64 MiB, cwd) and /tmp (32 MiB), env -i allowlist PATH HOME=/work NODE_ENV=test CI=1, 512 MiB memory, 1 CPU, 128 pids, 50 MiB per file, no capabilities, 120 s wall clock). Run target-controlled code ONLY via:
  \`bash "${__dirname.split(path.sep).join('/')}/sandbox.sh" ${aid} <harness-file-name.mjs> <label>\`
  First write the harness file into your scratch dir with the Write tool (plain file name, e.g. check1.mjs). Inside it, import target modules by absolute path from /src/... (e.g. \`await import('/src/<repo-relative path>.js')\`) and print results to stdout. Trusted host code captures stdout+stderr (<=256 KiB) into \`scratch/<label>.out\`. Repo node_modules were installed on Windows; pure-JS deps usually load, native addons may not. To stub packages such as @supabase/supabase-js or jose, use Node's \`module.register()\` loader hooks from a data: URL or a second harness file in scratch, or stub at the object level (e.g. pass fake clients) — never real secrets. Never run npm install / npx fetches.${noImportLine}
- Promotion allowlist: up to 4 files per agent, each <= 256 KiB, cumulative <= 1 MiB — normally your \`<label>.out\` capture files (and optionally the harness source). Declare them in your result's \`promote\` list; the parent promotes them after your run. Cite them in local checks as \`agents/${aid}/artifacts/<label>.out\`. If you ran no sandboxed check, use method "source" with artifact null.
- Do NOT print secret values (keys, tokens, passwords) anywhere in your output — cite file:line only.
- Do not contact any deployed endpoint (${NO_CONTACT}).

${structured}

### report-schema.json — \`confirmed\` branch (verbatim)

\`\`\`json
${JSON.stringify(branch('confirmed'), null, 1)}
\`\`\`

### report-schema.json — \`needs_validation\` branch (verbatim)

\`\`\`json
${JSON.stringify(branch('needs_validation'), null, 1)}
\`\`\`

Additionally list, at top level of your JSON object, \`"promote": ["scratch-relative file", ...]\` (empty array if none). Also include at top level \`"model": "<your exact model id from your system prompt>"\` (model receipt; the parent checks it). Return ONLY the JSON object as your final message.`);
const dir = `${OUT}/agents/${aid}`; fs.mkdirSync(dir + '/scratch', { recursive: true }); fs.mkdirSync(dir + '/artifacts', { recursive: true });
fs.writeFileSync(dir + '/PROMPT.md', p.join('\n\n---\n\n'));
console.log(dir + '/PROMPT.md', fs.statSync(dir + '/PROMPT.md').size, 'bytes; blocks:', [...blocks].length);
