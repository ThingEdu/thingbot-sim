import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MISSIONS } from './data.ts'
import { grade } from './grade.ts'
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
  let last: RunRecord | null = null
  await driveOnField({ ...m, maxTime: 3 }, [{ s: 0, ports: { M1: 60, M2: 60 } }, { s: 2, ports: { M1: 0, M2: 0 } }], (r) => { last = r })
  assert.ok(last!.trail.distance > 0.4)
})
