#!/usr/bin/env node
// secret-scan.mjs: scan files/dirs for secrets. Prints "path:line  pattern" only — NEVER the value.
// Usage: node secret-scan.mjs <file-or-dir> [...] [--repo <repo>] (adds literal .env values, compared in memory)
//        [--allow "path:line" ...]
// Exit 0 = clean, 1 = hits found, 2 = usage error.
import fs from 'node:fs';
import path from 'node:path';
import { scanText, envLiterals, walk, isBinary, posix, args as parseArgs } from '../lib.mjs';

const A = parseArgs(process.argv.slice(2));
if (!A._.length) { console.error('usage: secret-scan.mjs <file-or-dir>... [--repo <repo>] [--allow path:line]'); process.exit(2); }
const lits = A.repo ? envLiterals(A.repo) : null;
const allow = new Set([].concat(A.allow || []));
let hits = 0, scanned = 0;
for (const target of A._) {
  const st = fs.statSync(target);
  const list = st.isDirectory() ? walk(target, { skipDirs: new Set(['node_modules', '.git']) }).map(r => path.join(target, r)) : [target];
  for (const f of list) {
    const buf = fs.readFileSync(f); if (isBinary(buf)) continue; scanned++;
    for (const h of scanText(buf.toString('utf8'), lits)) {
      const key = `${posix(f)}:${h.line}`; if (allow.has(key)) continue;
      console.log(`${key}  ${h.pattern}`); hits++;
    }
  }
}
console.log(hits ? `SECRET SCAN: ${hits} hit(s) in ${scanned} file(s) — values not shown` : `SECRET SCAN: clean (${scanned} file(s)${lits ? `, ${lits.size} .env literal(s) compared in memory` : ''})`);
process.exit(hits ? 1 : 0);
