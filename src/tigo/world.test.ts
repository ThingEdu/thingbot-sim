import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BEAM_TARGETS, floorIr, IR_BLACK, IR_WHITE, LAB_SLOTS, RFG_ZONES, ARENAS } from './field.ts'
import { rfgItems, rfgScore, TigoWorld, ttFraction } from './world.ts'

test('động cơ TT: dưới 20 % không quay, 100 % là hết tốc', () => {
  assert.equal(ttFraction(15), 0)
  assert.equal(ttFraction(100), 1)
  assert.equal(ttFraction(-100), -1)
  assert.ok(Math.abs(ttFraction(60) - 0.5) < 1e-9)
})

test('hai bánh cùng tốc độ: xe đi thẳng lên, 60 % ≈ 20 cm/s', () => {
  const w = new TigoWorld({ arena: 'tap', robots: [{ robot: 'coban', pose: { x: 600, y: 900, th: 0 } }] })
  w.command(0, 60, 60)
  w.step(2)
  const r = w.robots[0]
  assert.ok(Math.abs(r.x - 600) < 0.01)
  assert.ok(Math.abs(900 - r.y - 388) < 5, `y=${r.y}`) // 2 s × 200 mm/s trừ quãng tăng tốc
})

test('tường chặn xe và đếm một lần đâm', () => {
  const w = new TigoWorld({ arena: 'tuong', robots: [{ robot: 'sieuam' }] })
  w.command(0, 100, 100)
  w.step(5)
  const r = w.robots[0]
  assert.ok(r.y - 75 >= 220 - 1, `mũi xe xuyên tường: ${r.y}`)
  assert.equal(r.bumps, 1)
  assert.ok(w.sensors(0).sonarCm! <= 1)
})

test('mắt hồng ngoại: sàn trắng số lớn, băng keo đen số nhỏ', () => {
  assert.equal(floorIr(ARENAS.vach, { x: 600, y: 450 }), IR_BLACK)
  assert.equal(floorIr(ARENAS.vach, { x: 600, y: 700 }), IR_WHITE)
})

test('bảng điểm RFG: đặt mọi thứ đúng chỗ được đủ 250 điểm', () => {
  const items = rfgItems()
  const slot = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 })
  items.filter((i) => i.kind === 'sample').forEach((s, k) => Object.assign(s, slot(LAB_SLOTS[k])))
  items.filter((i) => i.kind === 'beam').forEach((b, k) => Object.assign(b, BEAM_TARGETS[k]))
  items.filter((i) => i.kind === 'kit').forEach((k, n) => Object.assign(k, slot(n < 6 ? RFG_ZONES.H : n < 8 ? RFG_ZONES.PL : RFG_ZONES.PR)))
  let y = 0
  for (const p of items.filter((i) => i.kind === 'pat')) {
    const z = p.color === 'r' ? RFG_ZONES.H : p.color === 'g' ? RFG_ZONES.RZ : y++ % 2 ? RFG_ZONES.PL : RFG_ZONES.PR
    Object.assign(p, slot(z))
  }
  assert.equal(rfgScore(items).total, 250)
  assert.equal(rfgScore(rfgItems()).total, 0)
})

test('robot Cứu thương nạp sẵn 10 hộp thuốc (6 làn giữa, 2 + 2 hai bên) và dầm trong nạng', () => {
  const w = new TigoWorld({ arena: 'rfg', robots: [{ robot: 'cuuthuong' }], items: 'rfg' })
  const r = w.robots[0]
  assert.equal(r.front.length, 10)
  assert.deepEqual([r.front.filter((h) => h.b < -30).length, r.front.filter((h) => Math.abs(h.b) <= 30).length, r.front.filter((h) => h.b > 30).length], [2, 6, 2])
  assert.equal(r.rear.length, 1)
})

test('hạng Senior: đầu trận bị trừ (mẫu còn trong cách ly, vùng đích trống, bệnh nhân sai vùng)', () => {
  const sc = rfgScore(rfgItems(), true)
  assert.equal(sc.total, -5 * 3 - 10 * 3 - 3 * 12)
})

test('Xe Đặt Dầm: kẹp bên giữ dầm lớn 280 dọc hông xe, servo ≥ 60° mới nhả; tấm đẩy sau giữ dầm nhỏ 250', () => {
  const w = new TigoWorld({ arena: 'rfg', robots: [{ robot: 'xedatdam', pose: { x: 690, y: 1018, th: Math.PI / 2 } }], items: 'rfg' })
  const r = w.robots[0]
  assert.equal(r.side.length, 1)
  assert.equal(r.side[0].item.len, 280)
  assert.equal(r.side[0].item.a, 90, 'xe hướng sang phải: dầm trong kẹp nằm ngang')
  assert.equal(r.rear[0].item.len, 250)
  w.servo(0, 30)
  w.step(0.1)
  assert.equal(r.side.length, 1, 'servo 30°: vẫn kẹp')
  w.servo(0, 90)
  w.step(0.1)
  assert.equal(r.side.length, 0, 'servo 90°: nhả dầm')
})

test('dầm chỉ tính điểm ở đúng chỗ của nó: dầm nhỏ 250 đặt vào chỗ dầm lớn thì không được điểm', () => {
  const items = rfgItems()
  const [big, small] = [items.find((i) => i.id === 'bA')!, items.find((i) => i.id === 'bB')!]
  Object.assign(small, { x: BEAM_TARGETS[0].x, y: BEAM_TARGETS[0].y, a: BEAM_TARGETS[0].a })
  Object.assign(big, { x: BEAM_TARGETS[1].x, y: BEAM_TARGETS[1].y, a: BEAM_TARGETS[1].a })
  assert.equal(rfgScore(items).lines[1].points, 0)
})
