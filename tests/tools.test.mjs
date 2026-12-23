// Unit tests for the calculator records and their compute() functions.
// Run with: node --test   (no network, no dependencies)

import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { verifyCitations } from '../lib/verify-citations.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const TOOLS_DIR = join(ROOT, 'src/tools')

const modules = await Promise.all(
  readdirSync(TOOLS_DIR).filter(f => f.endsWith('.mjs')).sort().map(async f => ({
    file: f,
    ...(await import(pathToFileURL(join(TOOLS_DIR, f)).href)),
  }))
)

const byName = name => {
  const m = modules.find(x => x.file === `${name}.mjs`)
  assert.ok(m, `missing tool module ${name}.mjs`)
  return m
}

test('every calculator record is complete enough to build a page', () => {
  assert.equal(new Set(modules.map(m => m.tool.slug)).size, modules.length, 'slugs must be unique')
  for (const { file, tool, compute } of modules) {
    assert.equal(typeof compute, 'function', `${file}: exports compute()`)
    assert.equal(tool.slug, file.replace(/\.mjs$/, ''), `${file}: slug should match the file name`)
    for (const key of ['name', 'h1', 'intro', 'limitation']) {
      assert.ok(typeof tool[key] === 'string' && tool[key].length > 0, `${file}: missing ${key}`)
    }
    for (const key of ['expression', 'description', 'citation']) {
      assert.ok(tool.formula?.[key], `${file}: formula.${key} is missing`)
    }
    assert.equal(tool.provenance?.verified, true, `${file}: citation record must be verified to publish`)
    assert.ok(tool.provenance?.checks?.length > 0, `${file}: needs at least one checked PMID`)
    for (const c of tool.provenance.checks) {
      assert.match(String(c.pmid), /^\d{7,8}$/, `${file}: implausible PMID ${c.pmid}`)
    }
    assert.ok(tool.inputs?.length > 0, `${file}: no inputs`)
    assert.ok(tool.workedExamples?.length >= 3, `${file}: gate requires at least 3 worked examples`)
    assert.ok(tool.faq?.length > 0, `${file}: no FAQ entries`)
    assert.ok(Array.isArray(tool.related), `${file}: related must be an array`)
  }
})

test('worked examples compute without error and produce only finite numbers', () => {
  for (const { file, tool, compute } of modules) {
    for (const ex of tool.workedExamples) {
      const r = compute({ ...ex.inputs }, tool.constants)
      assert.ok(!r.error, `${file}: example "${ex.label}" returned error: ${r.error}`)
      const walk = (v, path) => {
        if (typeof v === 'number') assert.ok(Number.isFinite(v), `${file}: "${ex.label}" ${path} = ${v}`)
        else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`)
      }
      walk(r, 'result')
    }
  }
})

test('compute returns an error object instead of throwing on empty inputs', () => {
  for (const { file, tool, compute } of modules) {
    const r = compute({}, tool.constants)
    assert.ok(r && typeof r.error === 'string' && r.error.length > 0, `${file}: empty inputs should produce { error }`)
  }
})

test('waist-to-height ratio: 92 cm at 178 cm is 0.52 against the 0.5 boundary', () => {
  const { compute, tool } = byName('waist-to-height-ratio-calculator')
  const r = compute({ unit: 'metric', waist: 92, height: 178 }, tool.constants)
  assert.equal(r.whtr, 0.52)
  assert.equal(r.status, 'At or above 0.5')
  assert.equal(r.boundaryWaist, '89 cm')
  assert.equal(r.waistVsBoundary, '+3 cm')
  const imperial = compute({ unit: 'imperial', waist: 92 / 2.54, height: 178 / 2.54 }, tool.constants)
  assert.equal(imperial.whtr, r.whtr, 'a ratio is unit-independent')
})

test('resting energy expenditure: Mifflin-St Jeor at 70 kg, 175 cm, 30 y', () => {
  const { compute, tool } = byName('resting-energy-expenditure-calculator')
  const male = compute({ unit: 'metric', weight: 70, height: 175, age: 30, sex: 'male' }, tool.constants)
  assert.equal(male.ree, '1649 kcal/day') // 10*70 + 6.25*175 - 5*30 + 5 = 1648.75
  const female = compute({ unit: 'metric', weight: 70, height: 175, age: 30, sex: 'female' }, tool.constants)
  assert.equal(female.ree, '1483 kcal/day') // same, with -161 instead of +5 = 1482.75
})

test('caffeine half-life: exponential decay and time to threshold', () => {
  const { compute, tool } = byName('caffeine-half-life-calculator')
  const adult = compute({ dose: 200, profile: 'healthy_adult', interval: 8 }, tool.constants)
  assert.equal(adult.halfLifeHours, 5)
  assert.equal(adult.remaining, 66) // 200 * 2^(-8/5) = 65.98
  assert.equal(adult.sleepHours, 10) // log2(200/50) * 5
  assert.equal(adult.sensitiveHours, null) // already under 100 mg at 8 h
  const start = compute({ dose: 200, profile: 'healthy_adult', interval: 0 }, tool.constants)
  assert.equal(start.remaining, 200)
  assert.equal(start.sleepHours, 10) // log2(4) * 5
  assert.equal(start.sensitiveHours, 5) // log2(2) * 5
  assert.equal(start.morningHours, 2.1) // log2(200/150) * 5 = 2.075
  const smoker = compute({ dose: 400, profile: 'smoker', interval: 6 }, tool.constants)
  assert.equal(smoker.halfLifeHours, 2.5)
  assert.equal(smoker.remaining, 75.8) // 400 * 2^(-6/2.5) = 75.79
  assert.equal(smoker.sleepHours, 7.5) // log2(8) * 2.5
})

test('body fat from BMI: Deurenberg 1991, male, BMI 24.5, age 25', () => {
  const { compute, tool } = byName('body-fat-from-bmi-calculator')
  const r = compute({ sex: 'male', age: 25, height: 175, weight: 75 }, tool.constants)
  assert.equal(r.bmi, 24.5)
  assert.equal(r.bodyFat, 18.9) // 1.20*24.49 + 0.23*25 - 10.8*1 - 5.4 = 18.94
})

test('US Navy body fat: circumference inputs converted to inches inside the logarithms', () => {
  const { compute, tool } = byName('us-navy-body-fat-calculator')
  const male = compute({ sex: 'male', age: 34, height: 178, neck: 38, waist: 92 }, tool.constants)
  assert.equal(male.bodyFat, 21.7)
  const female = compute({ sex: 'female', age: 29, height: 165, neck: 32, waist: 78, hip: 98 }, tool.constants)
  assert.equal(female.bodyFat, 30.7)
})

test('acute:chronic workload ratio: 100 AU against an 85 AU four-week average is 1.18', () => {
  const { compute, tool } = byName('acute-chronic-workload-ratio-calculator')
  const r = compute({ wk1: 100, wk2: 80, wk3: 90, wk4: 70, wk5: '', wk6: '', window: 4 }, tool.constants)
  assert.equal(r.acute, 100)
  assert.equal(r.chronic, 85)
  assert.equal(r.acwr, 1.18)
  assert.equal(r.weekOnWeek, '25% against week 2')
})

test('heart-rate zones: male gets three methods, female adds Gulati, zones follow Karvonen', () => {
  const { compute, tool } = byName('heart-rate-zone-calculator')
  const male = compute({ age: 30, sex: 'male', resting: 60 }, tool.constants)
  assert.deepEqual(male.rows.map(r => r.hrmax), [187, 192, 190]) // Tanaka, Nes, 220-age
  assert.ok(!male.rows.some(r => /Gulati/.test(r.method)), 'Gulati row is female-only')
  assert.equal(male.spread, 5) // 192 - 187
  const z1 = male.rows[0].zones[0]
  assert.equal(z1.pctLow, 94) // round(0.5 * 187)
  assert.equal(z1.pctHigh, 112) // round(0.6 * 187)
  assert.equal(z1.karLow, 124) // 60 + 0.5 * (187 - 60)
  assert.equal(z1.karHigh, 136) // 60 + 0.6 * (187 - 60)

  const female = compute({ age: 30, sex: 'female', resting: 60 }, tool.constants)
  assert.equal(female.rows.length, 4)
  const gulati = female.rows.find(r => /Gulati/.test(r.method))
  assert.ok(gulati, 'female rows include the Gulati equation')
  assert.equal(gulati.hrmax, 180) // 206 - 0.88 * 30 = 179.6
  assert.equal(female.spread, 12) // 192 - 180
})

test('heart-rate recovery: one-minute fall, 12 bpm boundary and optional second minute', () => {
  const { compute, tool } = byName('heart-rate-recovery-calculator')
  const full = compute({ peak: 168, hr1: 152, hr2: 141, resting: 62 }, tool.constants)
  assert.equal(full.hrr1, '16 bpm') // 168 - 152
  assert.equal(full.vsCutOff, '16 is 4 bpm above the 12 bpm line.')
  assert.ok(full.hrRise.includes('106 bpm')) // 168 - 62
  assert.equal(full.fallInSecondMinute, '11 bpm during the second minute') // 152 - 141
  assert.equal(full.totalTwoMinutes, '27 bpm from peak to two minutes') // 168 - 141

  const onCutOff = compute({ peak: 168, hr1: 156, resting: 70 }, tool.constants)
  assert.equal(onCutOff.hrr1, '12 bpm')
  assert.equal(
    onCutOff.vsCutOff,
    '12 is at or below the 12 bpm line, which the source study calls an abnormal value for the recovery of heart rate.',
  )
  assert.ok(onCutOff.twoMinuteNote.includes('two-minute reading'))
  assert.equal(onCutOff.fallInSecondMinute, undefined)

  const swapped = compute({ peak: 168, hr1: 152, hr2: 160, resting: 62 }, tool.constants)
  assert.match(swapped.error, /cannot be above the one-minute reading/)
})

test('VO2max heart-rate ratio: three factors, age-predicted maximum and error bar', () => {
  const { compute, tool } = byName('vo2-max-heart-rate-ratio-calculator')
  const measured = compute({ maxSource: 'measured', hrmax: 192, age: 0, hrrest: 46 }, tool.constants)
  assert.equal(measured.hrmaxUsed, 192)
  assert.equal(measured.ratioUsed, 4.17) // 192 / 46 = 4.1739
  assert.equal(measured.rows.length, 3)
  assert.equal(measured.rows[0].vo2max, 63.9) // 15.3 * 4.1739 = 63.86
  assert.equal(measured.rows[0].mets, 18.2) // 63.86 / 3.5 = 18.24
  const spf = measured.rows.find(r => /Football-player specific factor/.test(r.factor))
  assert.equal(spf.vo2max, 60.9) // 14.6 * 4.1739 = 60.94

  const predicted = compute({ maxSource: 'tanaka', hrmax: 0, age: 40, hrrest: 58 }, tool.constants)
  assert.equal(predicted.hrmaxUsed, 180) // 208 - 0.7 * 40
  assert.ok(predicted.see.includes('4.7 ml/kg/min'))

  const missing = compute({ maxSource: 'measured', hrmax: 0, age: 30, hrrest: 50 }, tool.constants)
  assert.match(missing.error, /Enter your measured maximum heart rate/)
})

test('citations.lock.json matches every tool module in this checkout', async () => {
  const r = await verifyCitations()
  assert.deepEqual(r.problems, [])
  assert.equal(r.ok, true)
  assert.equal(r.checked, modules.length)
})

const DEMO_SOURCE = "export const tool = { slug: 'demo', provenance: { verified: true, checks: [{ pmid: '12345678' }] } }\nexport function compute() { return {} }\n"
const DEMO_KEY = 'src/tools/demo.mjs'

const shaOf = source => createHash('sha256').update(source, 'utf8').digest('hex')

const makeLockFixture = (files, lock) => {
  const dir = mkdtempSync(join(tmpdir(), 'healthtools-lock-'))
  mkdirSync(join(dir, 'src/tools'), { recursive: true })
  for (const [name, source] of Object.entries(files)) writeFileSync(join(dir, 'src/tools', name), source)
  writeFileSync(join(dir, 'citations.lock.json'), JSON.stringify(lock))
  return dir
}

test('verifyCitations reports a module edited without refreshing the lock', async () => {
  const dir = makeLockFixture({ 'demo.mjs': DEMO_SOURCE }, { [DEMO_KEY]: { sha256: shaOf(DEMO_SOURCE), pmids: ['12345678'] } })
  try {
    const clean = await verifyCitations({ root: dir })
    assert.deepEqual(clean.problems, [])
    assert.equal(clean.ok, true)

    writeFileSync(join(dir, 'src/tools/demo.mjs'), DEMO_SOURCE.replace('return {}', 'return { x: 1 }'))
    const drifted = await verifyCitations({ root: dir })
    assert.equal(drifted.ok, false)
    assert.ok(drifted.problems.some(p => p.includes('does not match locked')), drifted.problems.join('\n'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('verifyCitations reports lock PMIDs that differ from provenance.checks', async () => {
  const dir = makeLockFixture({ 'demo.mjs': DEMO_SOURCE }, { [DEMO_KEY]: { sha256: shaOf(DEMO_SOURCE), pmids: ['87654321'] } })
  try {
    const r = await verifyCitations({ root: dir })
    assert.equal(r.ok, false)
    const problem = r.problems.find(p => p.includes('PMIDs in provenance.checks'))
    assert.ok(problem, r.problems.join('\n'))
    assert.match(problem, /provenance\.checks \(12345678\)/)
    assert.match(problem, /citations\.lock\.json \(87654321\)/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('verifyCitations reports a lock entry whose module file is missing', async () => {
  const lock = {
    [DEMO_KEY]: { sha256: shaOf(DEMO_SOURCE), pmids: ['12345678'] },
    'src/tools/removed.mjs': { sha256: '0'.repeat(64), pmids: ['11112222'] },
  }
  const dir = makeLockFixture({ 'demo.mjs': DEMO_SOURCE }, lock)
  try {
    const r = await verifyCitations({ root: dir })
    assert.equal(r.ok, false)
    assert.deepEqual(r.problems, ['src/tools/removed.mjs: listed in citations.lock.json but the module file is missing'])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('verifyCitations reports a module that is not listed in the lock', async () => {
  const extra = "export const tool = { slug: 'extra', provenance: { verified: true, checks: [{ pmid: '23456789' }] } }\nexport function compute() { return {} }\n"
  const dir = makeLockFixture(
    { 'demo.mjs': DEMO_SOURCE, 'extra.mjs': extra },
    { [DEMO_KEY]: { sha256: shaOf(DEMO_SOURCE), pmids: ['12345678'] } },
  )
  try {
    const r = await verifyCitations({ root: dir })
    assert.equal(r.ok, false)
    assert.deepEqual(r.problems, ['src/tools/extra.mjs: not listed in citations.lock.json'])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})