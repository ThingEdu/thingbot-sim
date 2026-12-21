import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MISSIONS } from './data.ts'
import { grade } from './grade.ts'
import { PHYSICS_DT } from '../world.ts'
import { straight } from './solutions.ts'
import type { RunRecord } from './types.ts'
import { driveOnField, loadHeadless, runOnField } from './field-harness.ts'

test('runOnField: lời giải nhiệm vụ 2 (straight 0.9) ⇒ ≥ 2 sao', async () => {
  const H = await loadHeadless()
  const m = MISSIONS.find((x) => x.n === 2)!
  assert.ok(grade(m, await runOnField(H, m, straight())).stars >= 2)
})

test('driveOnField: hai bánh 60 trong 2 s ⇒ robot đi được > 0,4 m, không dịch chuyển tức thời', async () => {
  const m = MISSIONS.find((x) => x.id === 'lam-quen')!
  const mm = { ...m, maxTime: 3 }
  let last: RunRecord | null = null
  let prev = mm.start
  let calls = 0
  await driveOnField(mm, [{ s: 0, ports: { M1: 60, M2: 60 } }, { s: 2, ports: { M1: 0, M2: 0 } }], (r) => {
    calls++
    const d = Math.hypot(r.end.x - prev.x, r.end.z - prev.z)
    assert.ok(d <= 2 * PHYSICS_DT * 2, `bước ${calls} nhảy ${d} m`)
    prev = r.end
    last = r
  })
  assert.equal(calls, Math.round(mm.maxTime / PHYSICS_DT))
  assert.ok(Math.hypot(last!.end.x - mm.start.x, last!.end.z - mm.start.z) > 0.3)
  assert.ok(last!.trail.distance > 0.4)
})
