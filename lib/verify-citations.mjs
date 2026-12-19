// Offline consistency check for citations.lock.json.
//
// Every src/tools/*.mjs is a formula record with a provenance block. citations.lock.json
// stores what the PubMed citation check last saw for each module: the SHA-256 of the module
// source and the PMIDs it cites. This script re-reads both, offline, so a module that was edited
// without re-checking its citations fails here instead of shipping quietly.
//
// The hash is taken over LF-normalised text: a Windows checkout rewrites LF to CRLF in the
// working tree, and the lock should still verify on either platform.
//
// Usage: node lib/verify-citations.mjs    (exit code 0 = lock matches, 1 = drift)

import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))

const sha256 = text => createHash('sha256').update(text, 'utf8').digest('hex')
const toLf = text => text.replace(/\r\n/g, '\n')

async function loadModule(absPath) {
  // Cache-busting query lets the same module be imported from different roots in one process.
  return import(pathToFileURL(absPath).href + `?t=${Date.now()}`)
}

export async function verifyCitations({ root = ROOT } = {}) {
  const problems = []
  const lock = JSON.parse(readFileSync(join(root, 'citations.lock.json'), 'utf8'))
  const lockKeys = Object.keys(lock).sort()
  const fileKeys = readdirSync(join(root, 'src/tools'))
    .filter(f => f.endsWith('.mjs'))
    .sort()
    .map(f => `src/tools/${f}`)

  for (const key of fileKeys) {
    if (!lock[key]) problems.push(`${key}: not listed in citations.lock.json`)
  }
  for (const key of lockKeys) {
    if (!fileKeys.includes(key)) problems.push(`${key}: listed in citations.lock.json but the module file is missing`)
  }

  const tools = []
  for (const key of fileKeys) {
    const entry = lock[key]
    const src = toLf(readFileSync(join(root, key), 'utf8'))
    const mod = await loadModule(join(root, key))
    const tool = mod.tool || {}
    const pmids = (tool.provenance?.checks || []).map(c => String(c.pmid))
    tools.push({ file: key, slug: tool.slug, pmids })
    if (tool.provenance?.verified !== true) problems.push(`${key}: provenance.verified is not true`)
    if (!entry) continue

    const hash = sha256(src)
    if (hash !== entry.sha256) {
      problems.push(`${key}: source hash ${hash.slice(0, 12)}… does not match locked ${String(entry.sha256).slice(0, 12)}… - re-verify the citations and refresh citations.lock.json`)
    }
    const lockedSet = [...new Set((entry.pmids || []).map(String))].sort().join(',')
    const sourceSet = [...new Set(pmids)].sort().join(',')
    if (lockedSet !== sourceSet) {
      problems.push(`${key}: PMIDs in provenance.checks (${sourceSet || 'none'}) do not match citations.lock.json (${lockedSet || 'none'})`)
    }
  }

  return { ok: problems.length === 0, checked: lockKeys.length, tools, problems }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  verifyCitations()
    .then(r => {
      console.log(JSON.stringify({
        ok: r.ok,
        checked: r.checked,
        modules: r.tools.map(t => `${t.slug}: ${t.pmids.length} PMIDs`),
        problems: r.problems,
      }, null, 1))
      if (!r.ok) process.exitCode = 1
    })
    .catch(e => { console.error(e); process.exitCode = 1 })
}