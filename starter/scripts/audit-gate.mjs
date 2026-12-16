#!/usr/bin/env node
// Dependency audit gate for CI.
// Fails on high or critical advisories in production dependencies, EXCEPT ones listed in
// audit-exceptions.json with a reason, an approver and an expiry date. An expired exception
// fails again, so nothing gets silenced forever.
//
// audit-exceptions.json (repo root), for example:
// [
//   { "advisory": "GHSA-xxxx-xxxx-xxxx", "package": "some-lib", "reason": "only used in the build script, not shipped",
//     "approvedBy": "your name", "expires": "2027-01-31" }
// ]
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

const BLOCKING = new Set(['high', 'critical'])
const today = new Date().toISOString().slice(0, 10)

let report
try {
  report = execFileSync('npm', ['audit', '--omit=dev', '--json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32', // npm is npm.cmd on Windows
  })
} catch (err) {
  report = err.stdout // npm audit exits non-zero when it finds anything; the JSON is still on stdout
}
let data
try {
  data = JSON.parse(report)
} catch {
  console.error('audit-gate: could not read `npm audit --json` output. Treating as a failure, not a pass.')
  process.exit(1)
}

const exceptions = existsSync('audit-exceptions.json') ? JSON.parse(readFileSync('audit-exceptions.json', 'utf8')) : []
for (const e of exceptions) {
  for (const field of ['advisory', 'package', 'reason', 'approvedBy', 'expires']) {
    if (!e[field]) {
      console.error(`audit-gate: exception for ${e.package ?? '?'} is missing "${field}". Every exception needs all five fields.`)
      process.exit(1)
    }
  }
}

// Collect advisory ids per vulnerable package (npm audit v2 JSON format).
const failures = []
for (const [name, vuln] of Object.entries(data.vulnerabilities ?? {})) {
  if (!BLOCKING.has(vuln.severity)) continue
  const advisories = (vuln.via ?? [])
    .filter((v) => typeof v === 'object')
    .map((v) => (v.url ?? '').split('/').pop() || String(v.source))
  const ids = advisories.length ? advisories : [`(via ${vuln.via.join(', ')})`]
  for (const id of ids) {
    const ex = exceptions.find((e) => e.package === name && (e.advisory === id || id.startsWith('(via')))
    if (ex && ex.expires >= today) {
      console.log(`allowed until ${ex.expires}: ${name} ${id} (${ex.reason}; approved by ${ex.approvedBy})`)
    } else if (ex) {
      failures.push(`${name} ${vuln.severity} ${id}: exception EXPIRED on ${ex.expires}`)
    } else {
      failures.push(`${name} ${vuln.severity} ${id}`)
    }
  }
}

if (failures.length) {
  console.error('High or critical advisories in production dependencies:')
  for (const f of failures) console.error(`  - ${f}`)
  console.error('Fix: update the package, pin a patched version with "overrides" in package.json,')
  console.error('or add a dated, human-approved entry to audit-exceptions.json.')
  process.exit(1)
}
console.log('audit-gate: no unexcepted high or critical advisories in production dependencies.')
