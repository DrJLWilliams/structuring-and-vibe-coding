#!/usr/bin/env node
// ingest.mjs: Agent 9 INGEST. Reconcile an external reviewer's reply against the internal findings.
//
//   parse    --package <pkgDir> --reply <file|-> [--repo <repo>] [--expect opus]
//            → saves reply-<n>.md verbatim, parses, grounds every quote against the LIVE repo, matches and
//              classifies, writes reconcile-<n>.json + verify/v9-NN.prompt.md (for pinned-model verifiers)
//   finalize --package <pkgDir> --n <n> [--repo <repo>] [--expect opus] [--allow-pending]
//            → reads verify/v9-NN.result.json, applies decisions (+ design rule: UNRESOLVED ⇒ keep higher
//              severity, flagged), checks model receipts, writes reconciled-<n>.json, section-9c-<n>.md,
//              history-note-<n>.txt
import fs from 'node:fs';
import path from 'node:path';
import {
  args as parseArgs, repoRoot, gitState, posix, sha256, jaccard, tokens, SEV, sevIdx, scanText, envLiterals,
} from '../lib.mjs';

const A = parseArgs(process.argv.slice(2));
const cmd = A._[0];
const die = (m, c = 1) => { console.error('INGEST FAILED: ' + m); process.exit(c); };
if (!['parse', 'finalize'].includes(cmd)) die('usage: ingest.mjs parse|finalize --package <dir> ...');
const PKG = path.resolve(A.package || die('need --package'));
const manifest = JSON.parse(fs.readFileSync(path.join(PKG, 'manifest.json'), 'utf8'));
const REPO = repoRoot(A.repo || process.cwd());
const EXPECT = String(A.expect || 'opus').toLowerCase();
const internal = JSON.parse(fs.readFileSync(path.join(PKG, '03-internal-findings.json'), 'utf8')).findings;
const inPkg = new Map(manifest.files.map(f => [f.path, f]));
const normRel = (f) => posix(String(f || '').trim()).replace(/^\.\//, '').replace(/^\/+/, '').replace(/:\d+(-\d+)?$/, '');
const lits = envLiterals(REPO);
function safeWrite(file, text) {
  const hits = scanText(text, lits, { skipLongRuns: true });
  if (hits.length) die(`secret scan hit in ${path.basename(file)} at line(s) ${hits.map(h => h.line + ' (' + h.pattern + ')').join(', ')} — not written`, 2);
  fs.writeFileSync(file, text);
}

// ---------------- grounding ----------------
const stripPrefix = (q) => String(q || '').split(/\r?\n/).map(l => l.replace(/^\s*\d+\|\s?/, '')).join('\n');
const norm = (s) => stripPrefix(s).replace(/\s+/g, ' ').trim();
function parseLines(v) {
  if (v == null) return null; const m = String(v).match(/(\d+)(?:\s*[-–—:]\s*L?(\d+))?/); if (!m) return null;
  const a = +m[1], b = m[2] ? +m[2] : a; return [Math.min(a, b), Math.max(a, b)];
}
function ground(file, lines, quote) {
  const rel = normRel(file); const res = { file: rel, in_package: inPkg.has(rel), stale: false };
  const abs = path.join(REPO, rel);
  if (!rel || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) return { ...res, status: 'FILE_MISSING' };
  const buf = fs.readFileSync(abs); const pk = inPkg.get(rel);
  if (pk && pk.sha256 !== sha256(buf)) res.stale = true;
  const q = norm(quote);
  if (!q) return { ...res, status: 'NO_QUOTE' };
  const all = buf.toString('utf8').split(/\r?\n/); const lr = parseLines(lines);
  const win = lr ? [Math.max(1, lr[0] - 10), Math.min(all.length, lr[1] + 10)] : [1, all.length];
  const winText = norm(all.slice(win[0] - 1, win[1]).join('\n'));
  if (winText.includes(q)) return { ...res, status: res.in_package ? 'GROUNDED' : 'NOT_IN_PACKAGE', lines_checked: win };
  const whole = norm(all.join('\n'));
  if (whole.includes(q)) {
    const first = q.slice(0, 40); const at = all.findIndex(l => norm(l).includes(first.split(' ').slice(0, 4).join(' ')));
    return { ...res, status: res.in_package ? 'GROUNDED_ELSEWHERE' : 'NOT_IN_PACKAGE', found_near_line: at >= 0 ? at + 1 : null };
  }
  const qt = tokens(q), wt = tokens(winText); let n = 0; for (const t of qt) if (wt.has(t)) n++;
  if (qt.size && n / qt.size >= 0.8) return { ...res, status: res.in_package ? 'GROUNDED_FUZZY' : 'NOT_IN_PACKAGE', token_overlap: +(n / qt.size).toFixed(2) };
  return { ...res, status: 'UNGROUNDED', token_overlap: qt.size ? +(n / qt.size).toFixed(2) : 0 };
}
const actionable = (g) => ['GROUNDED', 'GROUNDED_ELSEWHERE', 'GROUNDED_FUZZY'].includes(g.status) && !g.stale;

// ---------------- parsing the reply ----------------
function parseReply(text) {
  const blocks = [...text.matchAll(/```(?:json|JSON)?\s*\n([\s\S]*?)\n```/g)].map(m => m[1]);
  const cands = [...blocks, text.trim()];
  const parsed = cands.map(c => { try { return JSON.parse(c); } catch { return null; } }).filter(Boolean);
  const exact = parsed.find(j => j && j.format === 'AGENT9-REVIEW/v1');
  if (exact) return { mode: 'json', data: exact };
  const loose = parsed.find(j => j && (Array.isArray(j.independent_findings) || Array.isArray(j.verdicts)));
  if (loose) return { mode: 'json-loose', data: loose };
  // markdown fallback
  const data = { independent_findings: [], verdicts: [], coverage_gaps: [] };
  const fBlocks = text.split(/\n(?=\s*(?:#+\s*)?\**X9-\d+)/);
  for (const b of fBlocks) {
    const id = b.match(/X9-\d+/); if (!id) continue;
    const field = (k) => { const m = b.match(new RegExp('\\**' + k + '\\**\\s*[:=]\\s*(.+)', 'i')); return m ? m[1].trim().replace(/^`|`$/g, '') : ''; };
    const quote = (b.match(/```[a-z]*\n([\s\S]*?)\n```/) || [])[1] || field('evidence(?:_quote)?');
    data.independent_findings.push({ id: id[0], severity: (b.match(/\b(Critical|High|Medium|Low)\b/) || [])[1] || '', confidence: (b.match(/\b(Confirmed|Likely|Possible)\b/) || [])[1] || '', file: field('file'), lines: field('lines?'), claim: field('claim') || b.split('\n')[0].replace(/[#*]/g, '').trim(), evidence_quote: quote, why: field('why'), suggested_test: field('(?:suggested_)?test') });
  }
  const ids = internal.map(f => f.id).filter(Boolean).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (ids.length) for (const m of text.matchAll(new RegExp('(' + ids.join('|') + ')\\W{1,8}(AGREE|DISAGREE|PARTIAL|CANNOT_ASSESS)\\b([^\\n]*)', 'g'))) data.verdicts.push({ ref: m[1], verdict: m[2], reason: m[3].trim(), severity_opinion: (m[3].match(/\b(Critical|High|Medium|Low)\b/) || [])[1] || null, evidence_quote: '' });
  if (data.independent_findings.length || data.verdicts.length) return { mode: 'markdown', data };
  return { mode: 'unstructured', data };
}

// ---------------- prompts for pinned-model verifiers ----------------
const SEVDEF = `Severity: Critical = wrong result in a critical output reaches users, or data loss/corruption · High = likely under realistic edge cases, or bad input silently accepted · Medium = future-risk fragility · Low = maintainability.
Confidence: Confirmed = you traced concrete inputs to the wrong output (or ran it) · Likely = strong code evidence · Possible = risky pattern, guard may exist.`;
function verifyPrompt(item, resultPath) {
  const common = `# Agent 9 verifier ${item.vid} — fresh, independent

FIRST: your final message is ONE JSON object (no prose) whose first key is "model": "<your exact model id from your system prompt>".
Repository (read-only — never edit, never commit): ${REPO}
Rules: decide from the CODE, not from either side's say-so. Cite repo-relative file:line and quote code verbatim (≤3 lines). Never print secret values. Do not contact any network service.
${SEVDEF}
Write the identical JSON to: ${resultPath}
`;
  if (item.kind === 'external_only') return common + `
## Task: verify a finding that ONLY the external reviewer (${item.reviewer_model || 'external model'}) reported${item.post_disclosure ? ' (raised AFTER seeing the internal findings)' : ''}

\`\`\`json
${JSON.stringify(item.external, null, 2)}
\`\`\`
Mechanical grounding of its quote against the live repo: **${item.grounding.status}**${item.grounding.found_near_line ? ` (found near line ${item.grounding.found_near_line})` : ''}.

Read the cited code and everything needed around it (callers, guards, tests). Decide:
- "CONFIRMED_NEW" — the defect is real. Give your own severity/confidence and evidence. Use confidence "Confirmed" only if you traced concrete inputs to the wrong output.
- "REJECTED" — not a defect (guard elsewhere, misread, intended behavior). Say exactly why, with evidence.
- "NEEDS_PROOF" — plausible but undecidable from source; state the test that would decide it.

Output schema:
{"model":"…","vid":"${item.vid}","kind":"external_only","ref":"${item.external.id}","decision":"CONFIRMED_NEW|REJECTED|NEEDS_PROOF","severity":"Critical|High|Medium|Low|null","confidence":"Confirmed|Likely|Possible|null","file":"…","line":0,"claim":"one sentence in your words","evidence":"verbatim quote","reason":"…","recommended_test":"…"}
`;
  return common + `
## Task: adjudicate a disagreement between the internal audit and the external reviewer (${item.reviewer_model || 'external model'})

Internal finding:
\`\`\`json
${JSON.stringify(item.internal, null, 2)}
\`\`\`
External verdict on it:
\`\`\`json
${JSON.stringify(item.verdict, null, 2)}
\`\`\`
${item.verdict.evidence_quote ? `Grounding of the external quote: **${item.grounding?.status || 'n/a'}**.` : 'The external reviewer gave no code quote.'}

Neither side is presumed right. Re-derive from the code. Decide:
- "UPHELD" — the internal finding stands as stated (severity unchanged).
- "DOWNGRADED" — real, but lower severity (give it).
- "WITHDRAWN" — the internal finding is wrong (explain with evidence).
- "UNRESOLVED" — you cannot decide from source; state the exact test that would decide it.

Output schema:
{"model":"…","vid":"${item.vid}","kind":"conflict","ref":"${item.internal.id}","decision":"UPHELD|DOWNGRADED|WITHDRAWN|UNRESOLVED","severity":"Critical|High|Medium|Low","confidence":"Confirmed|Likely|Possible","evidence":"verbatim quote","reason":"…","recommended_test":"…"}
`;
}

// ================= parse =================
if (cmd === 'parse') {
  const reply = A.reply === '-' || A.reply === true ? fs.readFileSync(0, 'utf8') : fs.readFileSync(A.reply || die('need --reply <file|->'), 'utf8');
  let n = 1; while (fs.existsSync(path.join(PKG, `reply-${n}.md`))) n++;
  fs.writeFileSync(path.join(PKG, `reply-${n}.md`), reply); // verbatim, never edited
  const { mode, data } = parseReply(reply);
  const now = gitState(REPO);
  const notes = [];
  if (data.package_run_id && data.package_run_id !== manifest.package_run_id) notes.push(`package_run_id mismatch: reply says ${data.package_run_id}, package is ${manifest.package_run_id}`);
  if (!data.package_run_id) notes.push('reply did not state package_run_id');
  if (now.commit !== manifest.commit) notes.push(`commit drift: exported at ${manifest.commit.slice(0, 7)}, repo now at ${now.commit.slice(0, 7)}`);
  const reviewer = data.reviewer_model || 'unknown';
  const byId = new Map(internal.map(f => [f.id, f]));

  const ext = [];
  for (const [list, post] of [[data.independent_findings || [], false], [data.post_disclosure_findings || [], true]]) {
    for (const f of list) {
      const g = ground(f.file, f.lines, f.evidence_quote);
      const lr = parseLines(f.lines);
      // match = same file AND (line ranges overlap within ±5 lines OR claim-token Jaccard ≥ 0.3)
      const overlaps = (i) => !!(lr && i.line) && (lr[0] - 5) <= (i.line_end || i.line) && i.line <= (lr[1] + 5);
      const match = post ? null : internal.find(i => normRel(i.file) === normRel(f.file) && (overlaps(i) || jaccard(f.claim + ' ' + (f.why || ''), i.claim) >= 0.3));
      ext.push({ external: f, post_disclosure: post, grounding: g, matched_internal: match ? match.id : null });
    }
  }
  const verdicts = (data.verdicts || []).map(v => ({ ...v, verdict: String(v.verdict || '').toUpperCase(), known: byId.has(v.ref), grounding: v.evidence_quote && byId.get(v.ref) ? ground(byId.get(v.ref).file, byId.get(v.ref).line ? `${byId.get(v.ref).line}-${byId.get(v.ref).line_end || byId.get(v.ref).line}` : null, v.evidence_quote) : null }));

  const classes = { agreement_blind: [], endorsed_informed: [], external_only: [], conflict: [], coverage_gap: [], ungrounded: [], stale: [], unknown_ref: [] };
  for (const e of ext) {
    if (e.grounding.stale) { classes.stale.push(e); continue; }
    if (e.matched_internal && actionable(e.grounding)) classes.agreement_blind.push(e);
    else if (e.matched_internal) classes.ungrounded.push({ ...e, note: 'matched an internal finding but its quote did not ground' });
    else if (actionable(e.grounding)) classes.external_only.push(e);
    else classes.ungrounded.push(e);
  }
  const blindIds = new Set(classes.agreement_blind.map(e => e.matched_internal));
  for (const v of verdicts) {
    if (!v.known) { classes.unknown_ref.push(v); continue; }
    const i = byId.get(v.ref); const sevGap = v.severity_opinion && sevIdx(v.severity_opinion) >= 0 && sevIdx(i.severity) >= 0 ? Math.abs(sevIdx(v.severity_opinion) - sevIdx(i.severity)) : 0;
    if (v.verdict === 'DISAGREE' || v.verdict === 'PARTIAL' || (v.verdict === 'AGREE' && sevGap >= 1)) classes.conflict.push({ internal: i, verdict: v, grounding: v.grounding, reason: v.verdict === 'AGREE' ? `severity gap (${i.severity} vs ${v.severity_opinion})` : v.verdict });
    else if (v.verdict === 'CANNOT_ASSESS') classes.coverage_gap.push({ ref: v.ref, why: v.reason || '' });
    else if (v.verdict === 'AGREE' && !blindIds.has(v.ref)) classes.endorsed_informed.push({ ref: v.ref, reason: v.reason || '' });
  }
  for (const g of data.coverage_gaps || []) classes.coverage_gap.push({ needed: g.needed, why: g.why });

  // verifier work items
  const vdir = path.join(PKG, 'verify'); fs.mkdirSync(vdir, { recursive: true });
  const items = []; let k = 0;
  const vid = () => `v9-${n}-${String(++k).padStart(2, '0')}`;
  for (const e of classes.external_only) items.push({ vid: vid(), kind: 'external_only', reviewer_model: reviewer, external: e.external, post_disclosure: e.post_disclosure, grounding: e.grounding });
  for (const c of classes.conflict) items.push({ vid: vid(), kind: 'conflict', reviewer_model: reviewer, internal: c.internal, verdict: c.verdict, grounding: c.grounding });
  for (const it of items) safeWrite(path.join(vdir, `${it.vid}.prompt.md`), verifyPrompt(it, posix(path.join(vdir, `${it.vid}.result.json`))));

  const rec = { format: 'AGENT9-RECONCILE/v1', n, package_run_id: manifest.package_run_id, reviewer_model: reviewer, parse_mode: mode, notes, repo_commit_now: now.commit, counts: Object.fromEntries(Object.entries(classes).map(([k2, v]) => [k2, v.length])), classes, work_items: items.map(i => ({ vid: i.vid, kind: i.kind, ref: i.kind === 'conflict' ? i.internal.id : i.external.id })) };
  safeWrite(path.join(PKG, `reconcile-${n}.json`), JSON.stringify(rec, null, 2));
  console.log(JSON.stringify({ reply: `reply-${n}.md`, parse_mode: mode, reviewer_model: reviewer, notes, counts: rec.counts, verifier_prompts: items.map(i => posix(path.join(vdir, i.vid + '.prompt.md'))), next: items.length ? `dispatch ${items.length} pinned verifier(s) (model ${EXPECT}), then: ingest.mjs finalize --package "${posix(PKG)}" --n ${n}` : `no verification needed; run: ingest.mjs finalize --package "${posix(PKG)}" --n ${n}` }, null, 2));
  if (mode === 'unstructured') console.error('WARNING: reply was unstructured — the orchestrator must extract findings by hand (still grounded) and label the ingest "unstructured" in §9c.');
  process.exit(0);
}

// ================= finalize =================
const n = Number(A.n) || die('need --n <reply number>');
const rec = JSON.parse(fs.readFileSync(path.join(PKG, `reconcile-${n}.json`), 'utf8'));
const vdir = path.join(PKG, 'verify');
const results = {}; const pending = []; const receipts = [];
for (const w of rec.work_items) {
  const p = path.join(vdir, `${w.vid}.result.json`);
  if (!fs.existsSync(p)) { pending.push(w.vid); continue; }
  let j; try { j = JSON.parse(fs.readFileSync(p, 'utf8')); } catch { pending.push(w.vid + ' (unparseable)'); continue; }
  results[w.vid] = j; receipts.push({ vid: w.vid, model: j.model || null, ok: !!(j.model && String(j.model).toLowerCase().includes(EXPECT)) });
}
if (pending.length && !A['allow-pending']) die(`verifier results missing for: ${pending.join(', ')} — dispatch them (or pass --allow-pending to treat them as NEEDS_PROOF/UNRESOLVED)`);
const badModel = receipts.filter(r => !r.ok);

const out = { format: 'AGENT9-RECONCILED/v1', n, package_run_id: rec.package_run_id, reviewer_model: rec.reviewer_model, parse_mode: rec.parse_mode, notes: rec.notes,
  corroborated: [], endorsed: rec.classes.endorsed_informed, new_findings: [], rejected: [], needs_proof: [], upheld: [], downgraded: [], withdrawn: [], disputed: [],
  ungrounded: rec.classes.ungrounded.map(e => ({ id: e.external.id, file: e.grounding.file, status: e.grounding.status, claim: e.external.claim, note: e.note || '' })),
  stale: rec.classes.stale.map(e => ({ id: e.external.id, file: e.grounding.file })), coverage_gaps: rec.classes.coverage_gap, unknown_refs: rec.classes.unknown_ref.map(v => v.ref),
  verifier_receipts: receipts, model_mismatch: badModel.map(r => r.vid), pending };
const confUp = (c) => (String(c).toLowerCase() === 'possible' ? 'Likely' : c);
for (const e of rec.classes.agreement_blind) {
  const i = internal.find(x => x.id === e.matched_internal);
  out.corroborated.push({ id: i.id, external_id: e.external.id, confidence_before: i.confidence, confidence_after: confUp(i.confidence), flag: '✓✓ cross-model corroborated' });
}
for (const w of rec.work_items) {
  const r = results[w.vid];
  if (w.kind === 'external_only') {
    const e = rec.classes.external_only.find(x => x.external.id === w.ref);
    const d = r ? r.decision : 'NEEDS_PROOF';
    const base = { external_id: w.ref, vid: w.vid, post_disclosure: e?.post_disclosure || false, reviewer_claim: e?.external.claim, reason: r?.reason || (r ? '' : 'verifier result pending') };
    if (d === 'CONFIRMED_NEW') out.new_findings.push({ ...base, id: `X9-${n}-${w.ref.replace(/^X9-/, '')}`, severity: r.severity, confidence: r.confidence, file: r.file || e?.grounding.file, line: r.line ?? null, claim: r.claim, evidence: r.evidence, recommended_test: r.recommended_test, found_by: rec.reviewer_model, verified_by: r.model });
    else if (d === 'REJECTED') out.rejected.push(base);
    else out.needs_proof.push({ ...base, recommended_test: r?.recommended_test || '' });
  } else {
    const c = rec.classes.conflict.find(x => x.internal.id === w.ref);
    const d = r ? r.decision : 'UNRESOLVED';
    const iSev = c.internal.severity; const xSev = c.verdict.severity_opinion;
    const base = { id: w.ref, vid: w.vid, internal_severity: iSev, external_verdict: c.verdict.verdict, external_severity: xSev || null, reason: r?.reason || (r ? '' : 'verifier result pending') };
    if (d === 'UPHELD') out.upheld.push(base);
    else if (d === 'DOWNGRADED') out.downgraded.push({ ...base, new_severity: r.severity });
    else if (d === 'WITHDRAWN') out.withdrawn.push(base);
    else { // UNRESOLVED → design rule: keep the higher severity, flag it, stay Top-10 eligible
      const hi = [iSev, xSev, r?.severity].filter(s => sevIdx(s) >= 0).sort((a, b) => sevIdx(b) - sevIdx(a))[0] || iSev;
      out.disputed.push({ ...base, final_severity: hi, flag: '⚖ cross-model disputed — maintainer to rule', recommended_test: r?.recommended_test || '' });
    }
  }
}
const indep = rec.counts.agreement_blind + rec.counts.external_only + rec.counts.ungrounded + rec.counts.stale;
out.metrics = {
  reviewer_independent_findings: indep,
  blind_agreement: rec.counts.agreement_blind,
  agreement_rate: indep ? +(rec.counts.agreement_blind / indep).toFixed(2) : null,
  internal_findings: internal.length,
  internal_with_verdict: new Set([...rec.classes.conflict.map(c => c.internal.id), ...rec.classes.endorsed_informed.map(e => e.ref), ...rec.classes.coverage_gap.filter(g => g.ref).map(g => g.ref), ...out.corroborated.map(c => c.id)]).size,
  new_confirmed: out.new_findings.length, rejected: out.rejected.length, needs_proof: out.needs_proof.length,
  conflicts: rec.counts.conflict, upheld: out.upheld.length, downgraded: out.downgraded.length, withdrawn: out.withdrawn.length, unresolved: out.disputed.length,
  ungrounded: out.ungrounded.length, stale: out.stale.length,
};
const M = out.metrics;
const tbl = (rows, cols) => rows.length ? `| ${cols.join(' | ')} |\n|${cols.map(() => '---').join('|')}|\n` + rows.map(r => '| ' + cols.map(c => String(r[c] ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')).join(' | ') + ' |').join('\n') : '_none_';
const md = `## 9c. Cross-Model Review (Agent 9)

**Reviewer:** ${rec.reviewer_model} · **Package:** ${rec.package_run_id} · **Parse:** ${rec.parse_mode}${rec.parse_mode === 'unstructured' ? ' — **unstructured ingest** (extracted by hand)' : ''}
**Verifiers:** ${receipts.length} pinned (${EXPECT}) — ${badModel.length ? `**MODEL MISMATCH: ${badModel.map(r => r.vid).join(', ')}**` : 'all receipts ok'}${pending.length ? ` · **pending: ${pending.join(', ')}**` : ''}
${rec.notes.length ? '**Notes:** ' + rec.notes.join(' · ') : ''}

| Metric | Value |
|---|---|
| Reviewer independent findings (blind pass) | ${M.reviewer_independent_findings} |
| Independently matched internal findings | ${M.blind_agreement} (agreement rate ${M.agreement_rate ?? 'n/a'}) |
| Internal findings given a verdict | ${M.internal_with_verdict}/${M.internal_findings} |
| New findings confirmed by pinned verifier | ${M.new_confirmed} (rejected ${M.rejected}, needs proof ${M.needs_proof}) |
| Conflicts | ${M.conflicts}: upheld ${M.upheld} · downgraded ${M.downgraded} · withdrawn ${M.withdrawn} · **unresolved ${M.unresolved}** |
| Ungrounded / stale claims (not actioned) | ${M.ungrounded} / ${M.stale} |

### Cross-model corroborated (✓✓)
${tbl(out.corroborated, ['id', 'external_id', 'confidence_before', 'confidence_after'])}

### New findings (external-only, confirmed by pinned verifier)
${tbl(out.new_findings, ['id', 'severity', 'confidence', 'file', 'line', 'claim', 'post_disclosure'])}

### Conflicts and outcomes
${tbl([...out.upheld.map(x => ({ ...x, outcome: 'UPHELD' })), ...out.downgraded.map(x => ({ ...x, outcome: 'DOWNGRADED → ' + x.new_severity })), ...out.withdrawn.map(x => ({ ...x, outcome: 'WITHDRAWN' })), ...out.disputed.map(x => ({ ...x, outcome: `UNRESOLVED → kept ${x.final_severity} ⚖` }))], ['id', 'internal_severity', 'external_verdict', 'external_severity', 'outcome', 'reason'])}

### Rejected / needs proof
${tbl([...out.rejected.map(x => ({ ...x, decision: 'REJECTED' })), ...out.needs_proof.map(x => ({ ...x, decision: 'NEEDS_PROOF' }))], ['external_id', 'decision', 'reviewer_claim', 'reason'])}

### Ungrounded / stale (claims whose quotes did not match the repo — not actioned)
${tbl([...out.ungrounded, ...out.stale.map(s => ({ ...s, status: 'STALE (file changed since export)' }))], ['id', 'file', 'status', 'claim'])}

### Coverage gaps (suggest adding to criticalPaths for the next export)
${tbl(out.coverage_gaps.map(g => ({ item: g.ref || g.needed, why: g.why })), ['item', 'why'])}
`;
const note = `X9 (${rec.reviewer_model}): ${M.blind_agreement} agree · ${M.new_confirmed} new confirmed · ${M.conflicts} conflicts (${M.upheld} upheld, ${M.downgraded} downgraded, ${M.withdrawn} withdrawn, ${M.unresolved} unresolved)${badModel.length ? ' · **verifier model mismatch**' : ''}${pending.length ? ' · pending ' + pending.length : ''}`;
safeWrite(path.join(PKG, `reconciled-${n}.json`), JSON.stringify(out, null, 2));
safeWrite(path.join(PKG, `section-9c-${n}.md`), md);
safeWrite(path.join(PKG, `history-note-${n}.txt`), note + '\n');
console.log(JSON.stringify({ written: [`reconciled-${n}.json`, `section-9c-${n}.md`, `history-note-${n}.txt`].map(f => posix(path.join(PKG, f))), note, model_mismatch: out.model_mismatch, pending }, null, 2));
process.exit(badModel.length ? 3 : 0);
