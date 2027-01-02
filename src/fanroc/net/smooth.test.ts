import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GameSession } from '../game.ts'
import { PHYSICS_DT } from '../world.ts'
import { apply, capture, decode, type Snapshot } from './snapshot.ts'
import { SnapshotSender, SnapshotSmoother, blend } from './smooth.ts'
import { starved } from './pulse.ts'
import type { RobotConfig } from '../robots.ts'

const MAKER: RobotConfig = { type: 'maker', drive: 'diff2', actuator: 'tt' }
const create = (kind: 'agent' | 'remote') =>
  GameSession.create({ mode: 'match', seed: 77, seats: ['A', 'B', 'C', 'D'].map((team) => ({ cfg: MAKER, team, driver: kind === 'agent' ? { kind, skill: 'hard' } : { kind } })) as never })

/** Trận thật 20 s, mỗi bước một ảnh. */
async function record(s = 20): Promise<{ g: GameSession; snaps: Snapshot[] }> {
  const g = await create('agent')
  const snaps: Snapshot[] = []
  let ev = 0
  for (let k = 1; k <= s * 60; k++) {
    g.advance(PHYSICS_DT, 1)
    snaps.push(capture(g, k, ev, k * PHYSICS_DT))
    ev = g.match.events.length
  }
  return { g, snaps }
}

/** Vẽ 60 khung/s theo lịch ảnh tới; trả tỉ lệ khung đứng hình khi robot đang chạy và bước dài nhất (m). */
function play(snaps: Snapshot[], arrive: (i: number) => number, smooth: boolean) {
  const sm = new SnapshotSmoother()
  let i = 0
  let cur: Snapshot | null = null
  let prev: Snapshot | null = null
  let moving = 0
  let frozen = 0
  let longest = 0
  for (let f = 0; f < snaps.length; f++) {
    const now = f / 60 + 0.005
    for (; i < snaps.length && arrive(i) <= now; i++) smooth ? sm.push(snaps[i], now) : (cur = snaps[i])
    const d = smooth ? sm.take(now) : cur
    if (d && prev && f > 11 * 60) {
      const k = Math.max(0, f - 10)
      for (let r = 0; r < 4; r++) {
        const at = (s: Snapshot) => [s.nums[r * 7], s.nums[r * 7 + 2]]
        const step = (a: Snapshot, b: Snapshot) => Math.hypot(at(a)[0] - at(b)[0], at(a)[1] - at(b)[1])
        if (step(snaps[k], snaps[Math.max(0, k - 8)]) / 8 < 0.003) continue
        moving++
        if (step(d, prev) < 0.0007) frozen++
        longest = Math.max(longest, step(d, prev))
      }
    }
    prev = d
  }
  assert.ok(moving > 200, `đủ khung robot chạy để đo (${moving})`)
  return { frozen: frozen / moving, longest }
}

test('làm mượt: ảnh tới chập chờn, hình không đứng rồi nhảy như khi vẽ ngay ảnh mới nhất', async () => {
  const { snaps } = await record()
  // Trễ 35 ms, chập chờn 0–30 ms, cứ 1,2 s kẹt một gói 80 ms; TCP giữ thứ tự.
  let last = 0
  const at = snaps.map((s, i) => (last = Math.max(last, s.at! + 0.035 + ((i * 7919) % 31) / 1000 + (i % 72 === 0 ? 0.08 : 0))))
  const before = play(snaps, (i) => at[i], false)
  const after = play(snaps, (i) => at[i], true)
  assert.ok(before.frozen > 0.15, `trước: đứng hình ${before.frozen}`)
  assert.ok(after.frozen < 0.03, `sau: đứng hình ${after.frozen}`)
  assert.ok(after.longest < before.longest / 2, `bước dài nhất ${after.longest} < nửa ${before.longest}`)
})

test('làm mượt: phiên gương cuối cùng khớp máy chủ, nhật ký không mất dòng dù nhiều ảnh tới cùng lúc', async () => {
  const { g, snaps } = await record()
  const mirror = await create('remote')
  const sm = new SnapshotSmoother()
  for (let f = 0, i = 0; f < snaps.length + 60; f++) {
    // Cứ 9 khung mới nhận một chùm ảnh.
    if (f % 9 === 0) for (; i < snaps.length && snaps[i].at! <= f / 60; i++) sm.push(snaps[i], f / 60)
    const s = sm.take(f / 60)
    if (s) assert.ok(apply(mirror, s))
  }
  assert.ok(g.match.events.length > 0)
  assert.deepEqual(mirror.match.events, g.match.events)
  assert.deepEqual(mirror.world.balls.map((b) => b.st), g.world.balls.map((b) => b.st))
})

test('làm mượt: mạng đều thì vẽ chậm dưới 60 ms; máy chủ bản cũ (không có mốc giờ) vẽ ngay như trước', async () => {
  const { snaps } = await record(12)
  const sm = new SnapshotSmoother()
  let d: Snapshot | null = null
  snaps.forEach((s, i) => {
    sm.push(s, i / 60)
    d = sm.take(i / 60)
  })
  assert.ok(sm.delay() < 0.06, `trễ ${sm.delay()}`)
  assert.ok(d)
  const old = new SnapshotSmoother()
  const bare = snaps.slice(0, 3).map(({ at: _, ...s }) => s)
  bare.forEach((s) => old.push(s, 1))
  assert.equal(old.take(1)?.frame, 3)
  assert.equal(old.take(1.1), null)
})

test('trộn: quãng quá xa (bóng về chỗ khác) thì không trượt ngang sân', async () => {
  const { snaps } = await record(1)
  const a = snaps[10]
  const b = { ...snaps[11], nums: snaps[11].nums.slice() }
  b.nums[0] = a.nums[0] + 0.1
  b.nums[7] = a.nums[7] + 2
  const m = blend(a, b, 0.5)
  assert.ok(Math.abs(m.nums[0] - (a.nums[0] + 0.05)) < 1e-5)
  assert.equal(m.nums[7], a.nums[7])
})

test('nhịp gửi: 30 lần/s khi every = 2, bỏ ảnh khi nghẽn mà không mất nhật ký, ảnh cuối trận luôn gửi', async () => {
  const g = await create('agent')
  const s = new SnapshotSender()
  const got: Snapshot[] = []
  for (let k = 0; k < 120; k++) {
    const b = s.next(g, g.advance(PHYSICS_DT, 1), { every: 2, ready: k < 30 || k >= 90, resync: k === 0 })
    if (b) got.push(decode(b)!)
  }
  assert.ok(got.length >= 29 && got.length <= 31, `${got.length} ảnh`)
  for (let i = 1; i < got.length; i++) assert.equal(got[i].evFrom, got[i - 1].evFrom + got[i - 1].events.length)
  g.match.t = 1e6
  g.advance(PHYSICS_DT, 1)
  if (g.match.phase === 'end') assert.ok(s.next(g, 0, { every: 2, ready: false, resync: false }))
})

test('nhịp nền: chạy khi cửa sổ ẩn hoặc vòng vẽ đứng, không chạy chồng lúc đang vẽ', () => {
  assert.equal(starved(false, 1000, 990), false)
  assert.equal(starved(false, 1000, 700), true)
  assert.equal(starved(true, 1000, 999), true)
})
