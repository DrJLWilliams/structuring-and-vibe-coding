#!/usr/bin/env node
// Guardrail self-test: proves each guardrail actually fires, instead of trusting the config.
// Run from the project root:  npm run test:guardrails
// The bad code is in examples/bad/, so you can read exactly what each guardrail must reject. This script
// copies it to throwaway folders under src/, checks that each file is rejected, and always deletes the copies.
// Re-run it after upgrading ESLint, TypeScript, Vitest, npm or Node, or after editing any guardrail.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { ESLint } from 'eslint'

const TAG = '__guardrail_test__'
const results = []
const write = (path, text) => {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, text)
}
const record = (name, ok, detail = '') => results.push({ name, ok, detail })
const cleanup = () => {
  for (const dir of [`src/domains/${TAG}-orders`, `src/domains/${TAG}-billing`, `src/shared/${TAG}`, `src/app/${TAG}`, `src/${TAG}`]) {
    rmSync(dir, { recursive: true, force: true })
  }
}
process.on('exit', cleanup)

// ---------- The bad example -----------------------------------------------------------------
// Files end in .txt so that ESLint, TypeScript, Vitest, Knip and your build never see them where they
// are. Folders named "bad-example" are renamed to TAG when copied, so cleanup can't touch your code.
const BAD_DIR = 'examples/bad/src'
const lintExamples = [
  // [name, file, expectation, rule]
  ['Cross-domain import is blocked', 'domains/bad-example-orders/cross-domain-import.ts', 'error', 'import-x/no-restricted-paths'],
  ['Shared importing a domain is blocked', 'shared/bad-example/shared-imports-domain.ts', 'error', 'import-x/no-restricted-paths'],
  ['Domain importing app is blocked', 'domains/bad-example-billing/domain-imports-app.ts', 'error', 'import-x/no-restricted-paths'],
  ['File over 300 lines is blocked', 'bad-example/oversized-file.ts', 'error', 'max-lines'],
  ['Hook called conditionally is blocked', 'bad-example/conditional-hook.tsx', 'error', 'react-hooks/rules-of-hooks'],
  ['List item without a key is blocked', 'bad-example/missing-key.tsx', 'error', '@eslint-react/no-missing-key'],
  ['target=_blank without rel is blocked', 'bad-example/unsafe-link.tsx', 'error', '@eslint-react/dom-no-unsafe-target-blank'],
  ['Accessibility issue is reported', 'bad-example/image-without-alt.tsx', 'warn', 'jsx-a11y-x/alt-text'],
  ['Copy-pasted function is reported', 'bad-example/copy-pasted-function.ts', 'warn', 'sonarjs/no-identical-functions'],
  ['Overly complex function is reported', 'bad-example/too-complex.ts', 'warn', 'complexity'],
]
const TYPE_ERROR = 'bad-example/type-error.ts'
const WRONG_VALUE = 'bad-example/wrong-value.test.ts'
// Not bad themselves: the import examples need something real to import.
const supportFiles = ['domains/bad-example-billing/tax-rate.ts', 'app/bad-example/app-value.ts']

const retag = (text) => text.replaceAll('bad-example', TAG)
const target = (file) => `src/${retag(file)}`
const copyExample = (file) => write(target(file), retag(readFileSync(`${BAD_DIR}/${file}.txt`, 'utf8')))

// Every example must be checked and every check must have its example. Otherwise deleting a file, or
// adding one that nothing checks, would quietly shrink this test.
const listed = [...lintExamples.map(([, file]) => file), TYPE_ERROR, WRONG_VALUE, ...supportFiles].map((f) => `${f}.txt`)
const onDisk = existsSync(BAD_DIR)
  ? readdirSync(BAD_DIR, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.')) // skip .DS_Store and friends
      .map((e) => relative(BAD_DIR, join(e.parentPath, e.name)).replaceAll('\\', '/'))
  : []
const missing = listed.filter((f) => !onDisk.includes(f))
const unchecked = onDisk.filter((f) => !listed.includes(f))
if (missing.length) {
  console.log(`FAIL  The bad example is incomplete. Missing from ${BAD_DIR}/: ${missing.join(', ')}`)
  console.log('      Copy the whole examples/bad/ folder from the guide\'s starter/.')
  process.exit(1)
}
record('Every bad example file has a check', unchecked.length === 0, `nothing checks ${unchecked.join(', ')}: add it to this script`)

for (const file of [...supportFiles, ...lintExamples.map(([, f]) => f)]) copyExample(file)
const CLEAN = `src/${TAG}/ok.ts`
write(CLEAN, `export const ok = 1\n`)

// ---------- 1. ESLint examples --------------------------------------------------------------
const eslint = new ESLint()
for (const [name, file, expect, rule] of lintExamples) {
  const [res] = await eslint.lintFiles([target(file)])
  const msgs = res.messages
  const hit = msgs.find((m) => m.ruleId === rule)
  const sevOk = hit && (expect === 'error' ? hit.severity === 2 : hit.severity >= 1)
  record(name, Boolean(sevOk), hit ? `${rule} severity ${hit.severity}` : `${rule} did not fire (got: ${msgs.map((m) => m.ruleId).join(', ') || 'nothing'})`)
}
// The other direction: a rule that rejects everything would pass the checks above.
const [clean] = await eslint.lintFiles([CLEAN])
const cleanErrors = clean.messages.filter((m) => m.severity === 2)
record('A clean file passes', cleanErrors.length === 0, cleanErrors.map((m) => m.ruleId).join(', '))
cleanup()

// ---------- 2. Typecheck catches a type error ----------------------------------------------
copyExample(TYPE_ERROR)
const tc = spawnSync('npm', ['run', '--silent', 'typecheck'], { encoding: 'utf8', shell: process.platform === 'win32' })
record('Typecheck catches a type error', tc.status !== 0 && /TS2322/.test(tc.stdout + tc.stderr), tc.status === 0 ? 'typecheck passed with a type error: it is checking nothing' : '')
cleanup()

// ---------- 3. Tests catch a wrong value ---------------------------------------------------
copyExample(WRONG_VALUE)
const vt = spawnSync('npx', ['--no', '--', 'vitest', 'run', `src/${TAG}`], { encoding: 'utf8', shell: process.platform === 'win32' })
// Check for the assertion itself: Vitest also exits 1 when it finds no test files at all.
const assertionFailed = vt.status !== 0 && /expected 2 to be 3/.test(vt.stdout + vt.stderr)
record('Unit tests catch a wrong value', assertionFailed, vt.status === 0 ? 'failing test did not fail the run' : 'the run failed, but not because of the wrong value: did the test run?')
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
  copyExample(TYPE_ERROR)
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
