#!/usr/bin/env node
// check-upstream.cjs: verify the vendored Cloudflare security-audit skill still has every section
// the prompt builders quote verbatim. Run it after updating vendor/security-audit (see its UPSTREAM.md).
// Usage: node check-upstream.cjs [skillDir]   → exit 0 = compatible, 1 = a required anchor is missing.
const fs = require('fs'), path = require('path');
const SKILL = process.argv[2] || process.env.SA_SKILL || path.resolve(__dirname, '../../vendor/security-audit');
const need = [
  ['HUNTING.md', '#### Core hunting method'],
  ['HUNTING.md', '#### Promotion procedure'],
  ['HUNTING.md', '#### Core validation rules'],
  ['HUNTING.md', '## Structured hunter result'],
  ['HUNTING.md', '## Parent consolidation'],
  ['VALIDATION-AND-REPORTING.md', '#### Candidate-verifier prompt'],
  ['VALIDATION-AND-REPORTING.md', 'Copy this promotion procedure verbatim'],
  ['VALIDATION-AND-REPORTING.md', 'For `confirmed`, require it to check:'],
  ['VALIDATION-AND-REPORTING.md', 'Each verifier returns exactly one JSON object'],
];
let bad = 0;
for (const [f, anchor] of need) {
  const p = path.join(SKILL, f);
  const ok = fs.existsSync(p) && fs.readFileSync(p, 'utf8').includes(anchor);
  console.log((ok ? 'ok   ' : 'MISS ') + f + ' :: ' + anchor); if (!ok) bad++;
}
try {
  const schema = JSON.parse(fs.readFileSync(path.join(SKILL, 'report-schema.json'), 'utf8'));
  for (const v of ['confirmed', 'needs_validation', 'rejected']) {
    const ok = Array.isArray(schema?.items?.oneOf) && schema.items.oneOf.some(b => b?.properties?.verdict?.const === v);
    console.log((ok ? 'ok   ' : 'MISS ') + 'report-schema.json :: items.oneOf verdict=' + v); if (!ok) bad++;
  }
} catch (e) { console.log('MISS report-schema.json unreadable: ' + e.message); bad++; }
for (const f of ['validate-coverage-ledger.cjs', 'validate-findings.cjs', 'SKILL.md']) {
  const ok = fs.existsSync(path.join(SKILL, f)); console.log((ok ? 'ok   ' : 'MISS ') + f); if (!ok) bad++;
}
console.log(bad ? `INCOMPATIBLE: ${bad} anchor(s) missing — fix the builders before running Agent 8` : 'COMPATIBLE');
process.exit(bad ? 1 : 0);
