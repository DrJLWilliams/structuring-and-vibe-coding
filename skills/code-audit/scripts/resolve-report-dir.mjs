#!/usr/bin/env node
// resolve-report-dir.mjs: decide where this repo's audit reports live. Prints JSON {reportDir, reason, created, inRepo}.
// Usage: node resolve-report-dir.mjs [repoDir] [--profile <path>] [--no-create]
// Order: profile reportDir → "<parent>/<name> - resources/Audit Reports" → "<parent>/<name>*resources*/Audit Reports"
//        → "<repo>/docs/audits" (existing) → default "<repo>/docs/audits" (created).
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot, posix, args as parseArgs, loadProfile } from './lib.mjs';

const A = parseArgs(process.argv.slice(2));
const REPO = repoRoot(A._[0] || process.cwd());
const name = path.basename(REPO);
const parent = path.dirname(REPO);
const prof = loadProfile(A.profile || path.join(REPO, '.claude/audit-profile.md'));
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

let dir = null, reason = '';
const fromProfile = prof.data.reportDir;
if (fromProfile) { dir = path.isAbsolute(fromProfile) ? fromProfile : path.join(REPO, fromProfile); reason = 'profile reportDir'; }
if (!dir) { const p = path.join(parent, `${name} - resources`, 'Audit Reports'); if (isDir(p)) { dir = p; reason = 'existing "<repo> - resources/Audit Reports" next to the repo'; } }
if (!dir) {
  try {
    const cand = fs.readdirSync(parent, { withFileTypes: true })
      .filter(e => e.isDirectory() && e.name.toLowerCase().startsWith(name.toLowerCase()) && /resources/i.test(e.name))
      .map(e => path.join(parent, e.name, 'Audit Reports')).filter(isDir);
    if (cand.length) { dir = cand.sort()[0]; reason = 'existing "<repo>*resources*/Audit Reports" next to the repo'; }
  } catch { /* parent unreadable */ }
}
if (!dir && isDir(path.join(REPO, 'docs', 'audits'))) { dir = path.join(REPO, 'docs', 'audits'); reason = 'existing <repo>/docs/audits'; }
if (!dir) { dir = path.join(REPO, 'docs', 'audits'); reason = 'default <repo>/docs/audits (no profile setting, no resources folder)'; }

let created = false;
if (!A['no-create'] && !isDir(dir)) { fs.mkdirSync(dir, { recursive: true }); created = true; }
const rel = path.relative(REPO, dir);
const inRepo = !rel.startsWith('..') && !path.isAbsolute(rel);
process.stdout.write(JSON.stringify({ reportDir: posix(dir), reason, created, inRepo }, null, 2) + '\n');
