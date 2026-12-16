// lib.mjs: shared helpers for the code-audit skill scripts. No dependencies (Node >= 18).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

// ---------- paths ----------
export const posix = (p) => p.split(path.sep).join('/');
export function repoRoot(start = process.cwd()) {
  try { return posix(execFileSync('git', ['-C', start, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()); }
  catch { return posix(path.resolve(start)); }
}
export function git(repo, args) {
  try { return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).trim(); }
  catch { return ''; }
}
export function gitState(repo) {
  const sha = git(repo, ['rev-parse', 'HEAD']);
  return {
    branch: git(repo, ['rev-parse', '--abbrev-ref', 'HEAD']) || 'n/a',
    commit: sha || 'n/a',
    dirty: sha ? git(repo, ['status', '--porcelain']).split('\n').filter(Boolean).length : 0,
  };
}

// ---------- tiny YAML subset (front matter) ----------
// Supports: nested maps by indentation, "- item" lists, inline [a, b] lists, quoted/plain scalars,
// numbers/booleans/null, and # comments. No anchors or multi-line scalars.
function scalar(v) {
  v = v.trim();
  if (v === '' ) return '';
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) return v.slice(1, -1);
  if (v.startsWith('[') && v.endsWith(']')) {
    const inner = v.slice(1, -1).trim(); if (!inner) return [];
    const out = []; let cur = '', q = null;
    for (const ch of inner) {
      if (q) { if (ch === q) q = null; cur += ch; continue; }
      if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
      if (ch === ',') { out.push(scalar(cur)); cur = ''; continue; }
      cur += ch;
    }
    out.push(scalar(cur)); return out;
  }
  if (/^(true|false)$/i.test(v)) return v.toLowerCase() === 'true';
  if (/^(null|~)$/i.test(v)) return null;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  return v;
}
function stripComment(line) {
  let q = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") { q = ch; continue; }
    if (ch === '#' && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i);
  }
  return line;
}
export function parseYamlSubset(text) {
  const lines = text.split(/\r?\n/).map(stripComment).map(l => l.replace(/\s+$/, '')).filter(l => l.trim() !== '');
  let i = 0;
  const indentOf = (l) => l.match(/^ */)[0].length;
  function block(indent) {
    if (i >= lines.length) return null;
    const isList = lines[i].trim().startsWith('- ') || lines[i].trim() === '-';
    if (isList) {
      const arr = [];
      while (i < lines.length && indentOf(lines[i]) === indent && lines[i].trim().startsWith('-')) {
        const rest = lines[i].trim().replace(/^-\s?/, ''); i++;
        if (rest === '') arr.push(block(i < lines.length ? indentOf(lines[i]) : indent + 2));
        else if (/^[\w.-]+:\s/.test(rest) || /^[\w.-]+:$/.test(rest)) {
          // list of maps: "- key: v" — parse first pair, then continuation at deeper indent
          const obj = {}; const [k, ...vv] = rest.split(':'); const v = vv.join(':');
          if (v.trim() === '') obj[k.trim()] = block(i < lines.length ? indentOf(lines[i]) : indent + 2); else obj[k.trim()] = scalar(v);
          while (i < lines.length && indentOf(lines[i]) > indent && !lines[i].trim().startsWith('-')) {
            const sub = block(indentOf(lines[i])); Object.assign(obj, sub);
          }
          arr.push(obj);
        } else arr.push(scalar(rest));
      }
      return arr;
    }
    const obj = {};
    while (i < lines.length && indentOf(lines[i]) === indent && !lines[i].trim().startsWith('-')) {
      const t = lines[i].trim(); const c = t.indexOf(':');
      if (c < 0) { i++; continue; }
      const key = t.slice(0, c).trim(); const val = t.slice(c + 1); i++;
      if (val.trim() === '') {
        if (i < lines.length && (indentOf(lines[i]) > indent || (indentOf(lines[i]) === indent && lines[i].trim().startsWith('- ')))) obj[key] = block(indentOf(lines[i]));
        else obj[key] = null;
      } else obj[key] = scalar(val);
    }
    return obj;
  }
  return lines.length ? block(indentOf(lines[0])) : {};
}
export function loadProfile(file) {
  if (!file || !fs.existsSync(file)) return { data: {}, body: '', path: null };
  const txt = fs.readFileSync(file, 'utf8');
  const m = txt.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: txt, path: file };
  return { data: parseYamlSubset(m[1]) || {}, body: m[2], path: file };
}
export function profileSection(body, title) {
  const re = new RegExp('^##\\s+' + title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'mi');
  const m = re.exec(body); if (!m) return '';
  const rest = body.slice(m.index + m[0].length); const n = rest.search(/^##\s+/m);
  return (n < 0 ? rest : rest.slice(0, n)).replace(/<!--[\s\S]*?-->/g, '').trim();
}

// ---------- globs ----------
export function globToRegExp(glob) {
  let g = posix(glob).replace(/^\.\//, '');
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const ch = g[i];
    if (ch === '*') {
      if (g[i + 1] === '*') { // ** (optionally followed by /)
        i++; if (g[i + 1] === '/') { i++; re += '(?:.*/)?'; } else re += '.*';
      } else re += '[^/]*';
    } else if (ch === '?') re += '[^/]';
    else if (ch === '{') { const e = g.indexOf('}', i); re += '(?:' + g.slice(i + 1, e).split(',').map(s => s.replace(/[.+^$()|[\]\\]/g, '\\$&')).join('|') + ')'; i = e; }
    else re += ch.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + re + '$', 'i');
}
export function matchAny(rel, globs) {
  rel = posix(rel);
  return (globs || []).some(g => {
    if (!g) return false;
    if (!/[*?{]/.test(g)) { const p = posix(g).replace(/\/$/, ''); return rel === p || rel.startsWith(p + '/'); }
    return globToRegExp(g).test(rel);
  });
}

// ---------- file walking ----------
export const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'out', 'coverage', '.turbo', '.cache', '.vercel', '.svelte-kit', 'vendor', '__pycache__', '.venv', 'venv', 'target', '.idea', '.vscode', 'playwright-report', 'test-results', '.claude']);
export function walk(root, { maxFiles = 50000, skipDirs = SKIP_DIRS, include } = {}) {
  const out = []; const stack = [''];
  while (stack.length && out.length < maxFiles) {
    const rel = stack.pop(); let ents;
    try { ents = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) { if (!skipDirs.has(e.name) && !e.name.startsWith('.git')) stack.push(r); }
      else if (e.isFile() && (!include || include(r))) out.push(r);
    }
  }
  return out.sort();
}
export const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
export const isBinary = (buf) => buf.subarray(0, 8000).includes(0);

// ---------- secrets ----------
export const SECRET_FILE_GLOBS = ['**/.env', '**/.env.*', '**/*.pem', '**/*.key', '**/*.crt', '**/*.p12', '**/*.pfx', '**/*service-account*.json', '**/id_rsa*', '**/id_ed25519*', '**/function.zip', '**/*.keystore', '**/credentials.json', '**/.npmrc', '**/.pypirc'];
// Pattern set: the first run's Agent-8 scan (sk_live|sk_test|rk_live|AKIA|-----BEGIN|eyJhbGci + long base64/hex) + common providers.
export const SECRET_PATTERNS = [
  ['stripe-key', /\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{10,}/],
  ['aws-access-key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['private-key-block', /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/],
  ['jwt', /\beyJhbGci[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ['github-token', /\bgh[pousr]_[A-Za-z0-9]{30,}/],
  ['slack-token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['google-api-key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['openai-anthropic-key', /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{24,}/],
  // value must not be an env reference or placeholder (first real run: supabase/config.toml `secret = "env(…)"`)
  ['assigned-secret', /\b(?:api[_-]?key|secret|token|passw(?:or)?d|private[_-]?key|client[_-]?secret)\b["']?\s*[:=]\s*["'](?!env\(|\$\{|<|your[_-]|xxx|changeme|example|placeholder|process\.env)[^"'\s]{16,}["']/i],
  ['long-base64', /(?<![A-Za-z0-9+/=_-])[A-Za-z0-9+/]{80,}={0,2}(?![A-Za-z0-9+/=])/],
  ['long-hex', /(?<![0-9a-fA-F])[0-9a-fA-F]{64,}(?![0-9a-fA-F])/],
];
// literal values from .env files in the repo — kept in memory only, never printed.
export function envLiterals(repo) {
  const vals = new Set();
  for (const rel of walk(repo, { include: r => /(^|\/)\.env(\.[^/]*)?$/.test(r) && !/\.(example|sample|template)$/i.test(r) })) {
    try {
      for (const line of fs.readFileSync(path.join(repo, rel), 'utf8').split(/\r?\n/)) {
        const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/); if (!m) continue;
        const key = m[1]; const v = m[2].trim().replace(/^["']|["']$/g, '');
        // Only compare values that could be secrets. A date/number/word that happens to appear in a code comment
        // is not a leak (first real run: VITE_BETA_END_DATE matched a "(2026-04-28)" comment).
        const secretName = /(KEY|SECRET|TOKEN|PASS|PWD|PRIVATE|CRED|DSN|DATABASE_URL|CONN|WEBHOOK|SIGNING|SALT|AUTH)/i.test(key);
        const trivial = /^(true|false|null|localhost|development|production|test|staging)$/i.test(v) || /^[\d\s.:\/-]+$/.test(v) || /^[a-z][a-z _-]*$/i.test(v) || /^https?:\/\/(localhost|127\.)/.test(v);
        const highEntropy = v.length >= 20 && /[A-Za-z]/.test(v) && /\d/.test(v);
        if (v.length >= 8 && !trivial && (secretName || highEntropy)) vals.add(v);
      }
    } catch { /* unreadable → skip */ }
  }
  return vals;
}
// Scan text; returns [{line, pattern}] — NEVER the matched value.
export function scanText(text, literals, { skipLongRuns = false } = {}) {
  const hits = []; const lines = text.split(/\r?\n/);
  lines.forEach((ln, idx) => {
    for (const [name, re] of SECRET_PATTERNS) {
      if (skipLongRuns && (name === 'long-base64' || name === 'long-hex')) continue;
      // content hashes are not secrets: our own manifest sha256 fields, git SHAs, lockfile/SRI integrity values
      if (name === 'long-hex' && /\b(sha(1|256|512)?|hash|digest|checksum|integrity|commit|fingerprint)\b/i.test(ln)) continue;
      if (re.test(ln)) hits.push({ line: idx + 1, pattern: name });
    }
    if (literals) for (const v of literals) if (ln.includes(v)) { hits.push({ line: idx + 1, pattern: 'env-literal' }); break; }
  });
  return hits;
}

// ---------- misc ----------
export function args(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) { const k = a.slice(2); const nxt = argv[i + 1]; if (nxt === undefined || nxt.startsWith('--')) o[k] = true; else { if (o[k] !== undefined) o[k] = [].concat(o[k], nxt); else o[k] = nxt; i++; } }
    else o._.push(a);
  }
  return o;
}
export const tokens = (s) => new Set(String(s || '').toLowerCase().match(/[a-z0-9_]{3,}/g) || []);
export function jaccard(a, b) { const A = tokens(a), B = tokens(b); if (!A.size || !B.size) return 0; let n = 0; for (const t of A) if (B.has(t)) n++; return n / (A.size + B.size - n); }
export const SEV = ['Low', 'Medium', 'High', 'Critical'];
export const sevIdx = (s) => SEV.findIndex(x => x.toLowerCase() === String(s || '').toLowerCase());
