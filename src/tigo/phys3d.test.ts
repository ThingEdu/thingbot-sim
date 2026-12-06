// Vật lý 3D thật (Rapier) của TiGO: xe đi thẳng đúng tốc độ, tường chặn, thân xe đẩy vật có khối lượng.
import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import { initPhysics } from './phys3d.ts'
import { TigoWorld, type Item } from './world.ts'

before(async () => {
  await initPhysics()
})

test('3D: thế giới mặc định dùng Rapier khi đã nạp; hai bánh 60 % ≈ 20 cm/s, đi thẳng', () => {
  const w = new TigoWorld({ arena: 'tap', robots: [{ robot: 'coban', pose: { x: 600, y: 900, th: 0 } }] })
  assert.equal(w.engine, '3d')
  w.command(0, 60, 60)
  for (let i = 0; i < 125; i++) w.step(0.016)
  const r = w.robots[0]
  assert.ok(Math.abs(r.x - 600) < 1, `x=${r.x}`)
  assert.ok(Math.abs(900 - r.y - 388) < 8, `y=${r.y}`)
  assert.ok(Math.abs(r.th) < 0.01)
})

test('3D: tường cao 65 mm chặn xe và đếm một lần đâm', () => {
  const w = new TigoWorld({ arena: 'tuong', robots: [{ robot: 'sieuam' }] })
  w.command(0, 100, 100)
  for (let i = 0; i < 300; i++) w.step(0.016)
  const r = w.robots[0]
  assert.ok(r.y - 75 >= 220 - 4, `mũi xe xuyên tường: ${r.y}`) // Rapier cho lún tiếp xúc vài mm khi đâm hết tốc
  assert.equal(r.bumps, 1)
})

test('3D: thân xe đẩy hộp, hộp trượt rồi dừng (có ma sát), không xuyên tường', () => {
  const box: Item = { id: 'k', kind: 'kit', x: 600, y: 700, r: 13, heldBy: null }
  const w = new TigoWorld({ arena: 'tap', robots: [{ robot: 'coban', pose: { x: 600, y: 900, th: 0 } }], items: [box] })
  w.command(0, 60, 60)
  for (let i = 0; i < 100; i++) w.step(0.016)
  w.command(0, 0, 0)
  for (let i = 0; i < 100; i++) w.step(0.016)
  const k = w.items[0]
  const r = w.robots[0]
  assert.ok(k.y < 700 - 150, `hộp phải bị đẩy lên: ${k.y}`)
  assert.ok(r.y - 75 - (k.y + 13) > -2, 'hộp không lọt vào trong xe')
  const y0 = k.y
  w.step(0.5)
  assert.ok(Math.abs(w.items[0].y - y0) < 1, 'hộp đã dừng')
})
