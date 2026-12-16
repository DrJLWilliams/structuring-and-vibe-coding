#!/usr/bin/env node
// detect-stack.mjs: read-only recon of a repo for the code-audit skill. Never runs project code.
// Usage: node detect-stack.mjs [repoDir] [--profile <path>]   → JSON on stdout
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot, gitState, walk, posix, args as parseArgs, loadProfile } from './lib.mjs';

const A = parseArgs(process.argv.slice(2));
const REPO = repoRoot(A._[0] || process.cwd());
const exists = (p) => fs.existsSync(path.join(REPO, p));
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(path.join(REPO, p), 'utf8')); } catch { return null; } };

const CODE_EXT = { ts: 'TypeScript', tsx: 'TypeScript', js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', py: 'Python', go: 'Go', rs: 'Rust', java: 'Java', kt: 'Kotlin', cs: 'C#', rb: 'Ruby', php: 'PHP', swift: 'Swift', vue: 'Vue', svelte: 'Svelte', sql: 'SQL', css: 'CSS', scss: 'CSS' };
const files = walk(REPO, { include: r => CODE_EXT[r.split('.').pop().toLowerCase()] !== undefined });
const languages = {}; for (const f of files) { const l = CODE_EXT[f.split('.').pop().toLowerCase()]; languages[l] = (languages[l] || 0) + 1; }

// ---- package.json / frameworks ----
const pkg = readJson('package.json') || {};
const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
const has = (d) => Object.prototype.hasOwnProperty.call(deps, d);
const frameworks = ['react', 'next', 'vite', 'express', 'fastify', 'koa', 'hono', 'vue', 'nuxt', 'svelte', '@sveltejs/kit', 'astro', 'electron', 'react-native', 'expo', '@remix-run/react', 'nestjs', '@nestjs/core'].filter(has);
if (exists('requirements.txt') || exists('pyproject.toml')) frameworks.push('python-project');
const testRunners = ['vitest', 'jest', 'mocha', '@playwright/test', 'cypress', 'ava', 'uvu', 'node:test'].filter(d => has(d));
if (exists('pytest.ini') || exists('conftest.py') || /pytest/.test(safeRead('pyproject.toml'))) testRunners.push('pytest');
function safeRead(p) { try { return fs.readFileSync(path.join(REPO, p), 'utf8'); } catch { return ''; } }

// ---- tests ----
const isTest = (f) => /(\.|_)(test|spec)\.[a-z]+$/i.test(f) || /(^|\/)(__tests__|tests?)\//.test(f) && /\.(t|j)sx?$|\.py$/.test(f);
const e2eDirGuess = ['e2e', 'tests/e2e', 'playwright', 'cypress/e2e', 'test/e2e'].find(exists) || '';
const testFiles = { unit: 0, e2e: 0, server: 0 };
for (const f of files) {
  if (!isTest(f)) continue;
  if (e2eDirGuess && f.startsWith(e2eDirGuess + '/')) testFiles.e2e++;
  else if (/^server\//.test(f)) testFiles.server++;
  else testFiles.unit++;
}
const e2eConfig = ['playwright.config.ts', 'playwright.config.js', 'playwright.config.mjs', 'cypress.config.ts', 'cypress.config.js'].filter(exists);
let e2eProjects = [];
for (const c of e2eConfig) { const m = [...safeRead(c).matchAll(/name:\s*['"]([\w-]+)['"]/g)].map(x => x[1]); e2eProjects.push(...m); }
const webServer = e2eConfig.some(c => /webServer\s*:/.test(safeRead(c)));

// ---- layout guesses ----
const dirIf = (p) => exists(p) && fs.statSync(path.join(REPO, p)).isDirectory() ? p : '';
const src = ['src', 'app', 'lib', 'packages'].filter(dirIf);
const server = ['server', 'api', 'backend', 'functions', 'lambda'].filter(dirIf);
const domainsDir = ['src/domains', 'src/features', 'src/modules'].find(dirIf) || '';
const sharedDir = ['src/shared', 'src/common', 'src/lib/shared'].find(dirIf) || '';
const ENGINE_RE = /(^|\/)([\w-]*(engine|underwriting|valuation|amortiz\w*|ledger|accounting|finance|financial|calculations?|calc|pricing|billing-engine)[\w-]*)\/$/i;
const dirs = [...new Set(files.map(f => f.split('/').slice(0, -1).join('/')).filter(Boolean))];
const engineDirs = [...new Set(dirs.map(d => { const parts = d.split('/'); for (let i = 1; i <= parts.length; i++) { const p = parts.slice(0, i).join('/') + '/'; if (ENGINE_RE.test(p) && !/node_modules|__tests__|test/.test(p)) return p.slice(0, -1); } return null; }).filter(Boolean))]
  .filter((d, _, all) => !all.some(o => o !== d && d.startsWith(o + '/'))).filter(d => !/(^|\/)(billing|stripe|payments?)(\/|$)/i.test(d)).slice(0, 8);
const componentGlobs = domainsDir ? [`${domainsDir}/*/components/**/*.{tsx,jsx,vue,svelte}`] : (dirIf('src/components') ? ['src/components/**/*.{tsx,jsx,vue,svelte}'] : (dirIf('components') ? ['components/**/*.{tsx,jsx}'] : []));
const migrationsDir = ['supabase/migrations', 'prisma/migrations', 'migrations', 'db/migrations', 'drizzle'].find(dirIf) || '';

// ---- finance signals (≥2 categories ⇒ detected). Billing/payments code is excluded on purpose. ----
const BILLING = /(stripe|billing|payment|checkout|subscription|invoice|pricing-page|paywall|quota)/i;
const VOCAB = /\b(NOI|DSCR|IRR|XIRR|NPV|LTV|LTC|cap[_ ]?rate|capRate|amortiz\w*|debt[_ ]?service|debtService|waterfall|pref(erred)?[_ ]?return|equity[_ ]?multiple|equityMultiple|cash[_ ]?on[_ ]?cash|cashOnCash|discount[_ ]?rate|net[_ ]?present|yield[_ ]?to)\b/;
const LEDGER = /\b(journal[_ ]?entr\w*|general[_ ]?ledger|trial[_ ]?balance|debit|accrual|depreciation|chart[_ ]?of[_ ]?accounts|double[_ ]?entry)\b/i;
let vocabFiles = 0, ledgerFiles = 0; const vocabEx = [], ledgerEx = [];
for (const f of files) {
  if (BILLING.test(f) || isTest(f) || !/\.(t|j)sx?$|\.py$|\.go$|\.rs$|\.cs$|\.java$/.test(f)) continue;
  let t; try { const st = fs.statSync(path.join(REPO, f)); if (st.size > 1_000_000) continue; t = fs.readFileSync(path.join(REPO, f), 'utf8'); } catch { continue; }
  if (VOCAB.test(t)) { vocabFiles++; if (vocabEx.length < 5) vocabEx.push(f); }
  if (LEDGER.test(t)) { ledgerFiles++; if (ledgerEx.length < 5) ledgerEx.push(f); }
}
const FIN_LIBS = ['decimal.js', 'big.js', 'bignumber.js', 'dinero.js', 'currency.js', 'financial', '@formulajs/formulajs', 'financejs', 'xirr', 'node-irr', 'finance.js', '@ag-grid-enterprise/charts'].filter(has);
const signals = [];
if (vocabFiles >= 5) signals.push({ category: 'finance-vocabulary', evidence: `${vocabFiles} non-test, non-billing files use terms like NOI/DSCR/IRR/amortization`, examples: vocabEx });
if (ledgerFiles >= 5) signals.push({ category: 'accounting-vocabulary', evidence: `${ledgerFiles} files use ledger/journal/accrual terms`, examples: ledgerEx });
if (engineDirs.length) signals.push({ category: 'calculation-engine-dir', evidence: engineDirs.join(', ') });
if (FIN_LIBS.length) signals.push({ category: 'finance-libraries', evidence: FIN_LIBS.join(', ') });
const financeDetected = new Set(signals.map(s => s.category)).size >= 2;

// ---- rules files, license, profile ----
const RULES = ['CLAUDE.md', 'AGENTS.md', '.claude/rules.md', '.claude/architecture.md', '.claude/coding-standards.md', '.claude/design-principles.md', '.cursorrules', 'CONTRIBUTING.md', 'docs/ARCHITECTURE.md', 'ARCHITECTURE.md'];
const rulesFiles = RULES.filter(exists);
const licenseFile = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING'].find(exists) || null;
const profilePath = posix(path.join(REPO, '.claude/audit-profile.md'));
const profile = loadProfile(profilePath);
const lint = ['eslint.config.js', 'eslint.config.mjs', 'eslint.config.ts', '.eslintrc', '.eslintrc.js', '.eslintrc.cjs', '.eslintrc.json', 'biome.json', 'ruff.toml'].filter(exists);

const out = {
  repo: REPO, name: path.basename(REPO), git: gitState(REPO),
  languages, typescript: (languages.TypeScript || 0) > 0, react: has('react'), css: (languages.CSS || 0) > 0,
  frameworks, packageScripts: Object.keys(pkg.scripts || {}).filter(k => /test|lint|e2e|dev|build/.test(k)),
  testRunners, testFiles, e2e: { dir: e2eDirGuess, config: e2eConfig, projects: [...new Set(e2eProjects)], webServer },
  lint,
  layout: { src, server, domainsDir, sharedDir, engineDirs, componentGlobs, e2eDir: e2eDirGuess, migrationsDir },
  finance: { detected: financeDetected, signals, rule: '>=2 distinct signal categories; billing/payments paths excluded' },
  rulesFiles, license: { file: licenseFile, packageField: pkg.license ?? null },
  profile: { exists: !!profile.path, path: profile.path, agents: profile.data.agents || null, packs: profile.data.domainPacks || [] },
  codeFiles: files.length,
};
process.stdout.write(JSON.stringify(out, null, 2) + '\n');
