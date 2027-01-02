import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GameSession } from '../game.ts'
import { PHYSICS_DT } from '../world.ts'
import { capture, encode, type Snapshot } from './snapshot.ts'
import { Packer, Unpacker, pack } from './pack.ts'
import type { RobotConfig } from '../robots.ts'

const MAKER: RobotConfig = { type: 'maker', drive: 'diff2', actuator: 'tt' }
const FLAGBOT: RobotConfig = { type: 'co', drive: 'diff2', actuator: 'tt' }
const match = () => GameSession.create({ mode: 'match', seed: 5, seats: ['A', 'B', 'C', 'D'].map((team, i) => ({ cfg: i % 2 ? FLAGBOT : MAKER, team, driver: { kind: 'agent' as const, skill: 'hard' as const } })) })

/** So hai ảnh: trạng thái y hệt, vị trí lệch ≤ 0,5 mm, cổng lệch ≤ 0,05. */
function close(a: Snapshot, b: Snapshot) {
  const { nums: x, at: _a, t: ta, ports: pa, ...ra } = a
  const { nums: y, at: _b, t: tb, ports: pb, ...rb } = b
  assert.deepEqual(JSON.parse(JSON.stringify(rb)), JSON.parse(JSON.stringify(ra)))
  pa.forEach((p, i) => {
    assert.deepEqual(Object.keys(pb[i]), Object.keys(p))
    for (const [k, v] of Object.entries(p)) {
      const w = (pb[i] as Record<string, unknown>)[k]
      if (typeof v === 'number') assert.ok(Math.abs(v - (w as number)) < 0.051)
      else assert.equal(w, v)
    }
  })
  assert.ok(Math.abs(ta - tb) < 0.001)
  assert.equal(y.length, x.length)
  for (let i = 0; i < x.length; i++) assert.ok(Math.abs(x[i] - y[i]) < 5.1e-4, `số ${i}: ${x[i]} / ${y[i]}`)
}

test('ảnh gọn: cả trận, mất 20 % gói và báo về trễ vẫn đọc đúng từng ảnh; nhỏ hơn dạng cũ nhiều lần', async () => {
  const g = await match()
  const p = new Packer()
  const u = new Unpacker()
  let fr = 0
  let ev = 0
  const acks: { fr: number; ev: number }[] = []
  let small = 0
  let big = 0
  let n = 0
  for (let k = 1; k <= 40 * 30; k++) {
    g.advance(2 * PHYSICS_DT, 1)
    const s = capture(g, k, ev, k / 30)
    const buf = p.pack(s, fr)
    if (k > 360) {
      small += buf.byteLength
      big += encode(s).byteLength
      n++
    }
    if ((k * 7919) % 5 !== 0) {
      const got = u.read(buf)
      assert.ok(got, `ảnh ${k}`)
      close(s, got)
    }
    assert.ok(u.events <= g.match.events.length)
    acks.push({ fr: u.frame, ev: u.events })
    ;({ fr, ev } = acks[Math.max(0, acks.length - 4)]) // báo về trễ 4 ảnh
  }
  assert.ok(g.match.events.length > 0)
  assert.equal(u.events, g.match.events.length)
  assert.ok(small * 4 < big, `gọn ${Math.round(small / n)} B, cũ ${Math.round(big / n)} B`)
})

test('ảnh gọn: thiếu ảnh mốc hay gói hỏng ⇒ null, không đổi gì; vẫn đọc được dạng cũ', async () => {
  const g = await match()
  g.advance(PHYSICS_DT, 1)
  const a = capture(g, 1, 0, 0)
  const b = capture(g, 2, 0, 0.1)
  const u = new Unpacker()
  assert.equal(u.read(pack(b, a)), null)
  assert.equal(u.frame, 0)
  assert.equal(u.read(new ArrayBuffer(2)), null)
  assert.equal(u.read(pack(a, null).slice(0, 40)), null)
  assert.ok(u.read(encode(a)))
  assert.equal(u.frame, 1)
})
