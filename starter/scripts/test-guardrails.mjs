#!/usr/bin/env node
// Guardrail self-test: proves each guardrail actually fires, instead of trusting the config.
// Run from the project root:  npm run test:guardrails
// It writes throwaway fixture files under src/, checks each one, and always deletes them.
// Re-run it after upgrading ESLint, TypeScript, Vitest, npm or Node, or after editing any guardrail.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ESLint } from 'eslint'

const TAG = '__guardrail_test__'
const created = []
const results = []
const write = (path, text) => {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, text)
  created.push(path)
}
const record = (name, ok, detail = '') => results.push({ name, ok, detail })
const cleanup = () => {
  for (const dir of [`src/domains/${TAG}a`, `src/domains/${TAG}b`, `src/shared/${TAG}`, `src/app/${TAG}`, `src/${TAG}`]) {
    rmSync(dir, { recursive: true, force: true })
  }
}
process.on('exit', cleanup)

// ---------- Fixtures ------------------------------------------------------------------------
const longFile = Array.from({ length: 320 }, (_, i) => `export const value${i} = ${i}`).join('\n') + '\n'
const fixtures = [
  // [name, path, content, expectation, rule]
  ['Cross-domain import is blocked', `src/domains/${TAG}a/a.ts`, `import { b } from '../${TAG}b/b'\n\nexport const a = b\n`, 'error', 'import-x/no-restricted-paths'],
  ['Shared importing a domain is blocked', `src/shared/${TAG}/s.ts`, `import { b } from '../../domains/${TAG}b/b'\n\nexport const s = b\n`, 'error', 'import-x/no-restricted-paths'],
  ['Domain importing app is blocked', `src/domains/${TAG}b/c.ts`, `import { appValue } from '../../app/${TAG}/app'\n\nexport const c = appValue\n`, 'error', 'import-x/no-restricted-paths'],
  ['File over 300 lines is blocked', `src/${TAG}/long.ts`, longFile, 'error', 'max-lines'],
  ['Hook called conditionally is blocked', `src/${TAG}/hook.tsx`,
    `import { useState } from 'react'\n\nexport function Bad({ on }: { on: boolean }) {\n  if (on) {\n    const [v] = useState(0)\n    return <p>{v}</p>\n  }\n  return null\n}\n`, 'error', 'react-hooks/rules-of-hooks'],
  ['List item without a key is blocked', `src/${TAG}/list.tsx`,
    `export function List({ items }: { items: string[] }) {\n  return <ul>{items.map((i) => <li>{i}</li>)}</ul>\n}\n`, 'error', '@eslint-react/no-missing-key'],
  ['target=_blank without rel is blocked', `src/${TAG}/link.tsx`,
    `export function L() {\n  return <a href="https://example.com" target="_blank">Example site</a>\n}\n`, 'error', '@eslint-react/dom-no-unsafe-target-blank'],
  ['Accessibility issue is reported', `src/${TAG}/img.tsx`, `export function I() {\n  return <img src="/x.png" />\n}\n`, 'warn', 'jsx-a11y-x/alt-text'],
  ['Copy-pasted function is reported', `src/${TAG}/dup.ts`,
    `export function one(x: number) {\n  const y = x * 2\n  const z = y + 1\n  return z * 3\n}\nexport function two(x: number) {\n  const y = x * 2\n  const z = y + 1\n  return z * 3\n}\n`, 'warn', 'sonarjs/no-identical-functions'],
  ['Overly complex function is reported', `src/${TAG}/complex.ts`,
    `export function c(a: number) {\n${Array.from({ length: 16 }, (_, i) => `  if (a === ${i}) return ${i}`).join('\n')}\n  return -1\n}\n`, 'warn', 'complexity'],
  ['A clean file passes', `src/${TAG}/ok.ts`, `export const ok = 1\n`, 'clean', null],
]

// Support files the import fixtures point at.
write(`src/domains/${TAG}b/b.ts`, `export const b = 1\n`)
write(`src/app/${TAG}/app.ts`, `export const appValue = 1\n`)
for (const [, path, content] of fixtures) write(path, content)

// ---------- 1. ESLint fixtures --------------------------------------------------------------
const eslint = new ESLint()
for (const [name, path, , expect, rule] of fixtures) {
  const [res] = await eslint.lintFiles([path])
  const msgs = res.messages
  if (expect === 'clean') {
    const errs = msgs.filter((m) => m.severity === 2)
    record(name, errs.length === 0, errs.map((m) => m.ruleId).join(', '))
    continue
  }
  const hit = msgs.find((m) => m.ruleId === rule)
  const sevOk = hit && (expect === 'error' ? hit.severity === 2 : hit.severity >= 1)
  record(name, Boolean(sevOk), hit ? `${rule} severity ${hit.severity}` : `${rule} did not fire (got: ${msgs.map((m) => m.ruleId).join(', ') || 'nothing'})`)
}
cleanup()

// ---------- 2. Typecheck catches a type error ----------------------------------------------
write(`src/${TAG}/types.ts`, `export const bad: number = 'not a number'\n`)
const tc = spawnSync('npm', ['run', '--silent', 'typecheck'], { encoding: 'utf8', shell: process.platform === 'win32' })
record('Typecheck catches a type error', tc.status !== 0 && /TS2322/.test(tc.stdout + tc.stderr), tc.status === 0 ? 'typecheck passed with a type error: it is checking nothing' : '')
cleanup()

// ---------- 3. Tests catch a wrong value ---------------------------------------------------
write(`src/${TAG}/wrong.test.ts`, `import { expect, test } from 'vitest'\n\ntest('${TAG}', () => {\n  expect(1 + 1).toBe(3)\n})\n`)
const vt = spawnSync('npx', ['--no', '--', 'vitest', 'run', `src/${TAG}`], { encoding: 'utf8', shell: process.platform === 'win32' })
record('Unit tests catch a wrong value', vt.status !== 0, vt.status === 0 ? 'failing test did not fail the run' : '')
cleanup()

// ---------- 4. End-of-turn hook sends the AI back on errors --------------------------------
// Claude Code runs hooks with bash: Git Bash on native Windows. Plain `bash` on a Windows PATH is
// often WSL's launcher, which is not what Claude Code uses, so look for Git Bash there instead.
function findBash() {
  if (process.platform !== 'win32') return 'bash'
  const dirs = [process.env.ProgramW6432, process.env.ProgramFiles, process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs')]
  const candidates = dirs.filter(Boolean).map((d) => join(d, 'Git', 'bin', 'bash.exe'))
  const gitExec = spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout?.trim()
  if (gitExec) candidates.push(join(gitExec, '..', '..', '..', 'bin', 'bash.exe')) // <git>/mingw64/libexec/git-core
  return candidates.find((c) => existsSync(c)) ?? null
}
const hook = '.claude/hooks/end-of-turn-check.sh'
const crlf = ['.husky/pre-commit', hook].filter((f) => existsSync(f) && readFileSync(f, 'utf8').includes('\r\n'))
record('Hook scripts use LF line endings', crlf.length === 0, crlf.length ? `CRLF in ${crlf.join(', ')}: add .gitattributes, then re-checkout` : '')
const bash = findBash()
if (existsSync(hook) && bash) {
  write(`src/${TAG}/hookcheck.ts`, `export const bad: number = 'x'\n`)
  const env = { ...process.env, CLAUDE_PROJECT_DIR: process.cwd() }
  const h = spawnSync(bash, [hook], { input: '{"stop_hook_active":false}', encoding: 'utf8', env })
  record('End-of-turn hook blocks on errors', h.status === 2, `exit ${h.status}`)
  const h2 = spawnSync(bash, [hook], { input: '{"stop_hook_active":true}', encoding: 'utf8', env })
  record('End-of-turn hook never loops', h2.status === 0, `exit ${h2.status}`)
  cleanup()
} else {
  record('End-of-turn hook blocks on errors', null, existsSync(hook) ? 'Git Bash not found (install Git for Windows)' : 'hook not installed')
}

// ---------- 5. npm supply-chain policy is actually in force --------------------------------
const npmVersion = execFileSync('npm', ['-v'], { encoding: 'utf8', shell: process.platform === 'win32' }).trim()
const [maj, min] = npmVersion.split('.').map(Number)
const atLeast = (M, m) => maj > M || (maj === M && min >= m)
const cfg = (k) => execFileSync('npm', ['config', 'get', k], { encoding: 'utf8', shell: process.platform === 'win32' }).trim()
record(`npm ${npmVersion} supports the .npmrc policy (needs 11.16+)`, atLeast(11, 16), atLeast(11, 16) ? '' : 'upgrade: npm install -g npm@11, or use Node 24+')
if (atLeast(11, 16)) {
  record('Release-age delay is active', Number(cfg('min-release-age')) > 0, `min-release-age=${cfg('min-release-age')}`)
  record('Install scripts need approval', cfg('strict-allow-scripts') === 'true', `strict-allow-scripts=${cfg('strict-allow-scripts')}`)
  record('Git and tarball dependencies are refused', cfg('allow-git') === 'none' && cfg('allow-remote') === 'none', `allow-git=${cfg('allow-git')} allow-remote=${cfg('allow-remote')}`)
}

// ---------- Report --------------------------------------------------------------------------
let failed = 0
for (const r of results) {
  const mark = r.ok === null ? 'SKIP' : r.ok ? 'PASS' : 'FAIL'
  if (r.ok === false) failed++
  console.log(`${mark}  ${r.name}${r.detail && r.ok !== true ? `  (${r.detail})` : ''}`)
}
console.log(`\n${results.filter((r) => r.ok).length} passed, ${failed} failed, ${results.filter((r) => r.ok === null).length} skipped`)
process.exit(failed ? 1 : 0)
