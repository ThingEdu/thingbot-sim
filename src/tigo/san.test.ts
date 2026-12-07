import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { arenaById, floorIr, IR_BLACK, IR_WHITE, registerArena } from './field.ts'
import { parseSan } from './san.ts'
import { TigoWorld } from './world.ts'

const example = (): Record<string, unknown> => JSON.parse(readFileSync(new URL('./san/vi-du.san.json', import.meta.url), 'utf8'))

test('tệp sân ví dụ nạp được, số chưa đo thành cảnh báo', () => {
  const r = parseSan(example())
  assert.ok(r.ok, r.ok ? '' : r.errors.join('; '))
  if (!r.ok) return
  assert.equal(r.arena.id, 'vi-du')
  assert.equal(r.arena.walls[0].height, 100)
  assert.equal(r.arena.items?.length, 2)
  assert.equal(r.arena.items?.[0].r, 20)
  assert.ok(Math.abs(r.arena.starts[0].th) < 1e-9)
  assert.ok(r.warnings.some((w) => w.includes('floor.ir')))
  assert.ok(r.warnings.some((w) => w.includes('items[0].mass')))
})

test('độ trong tệp đổi sang radian', () => {
  const d = example()
  d.starts = [{ x: 600, y: 1080, deg: 90 }]
  const r = parseSan(d)
  assert.ok(r.ok)
  if (r.ok) assert.ok(Math.abs(r.arena.starts[0].th - Math.PI / 2) < 1e-9)
})

test('lỗi được báo theo đường dẫn trường', () => {
  const d = example()
  d.id = 'tap'
  d.walls = [{ rect: { x: 1100, y: 0, w: 300, h: 40 }, height: 50 }]
  d.items = [{ id: 'a', kind: 'box', x: 10, y: 10, size: [10, 10], mass: 1, color: '#000000' }]
  d.variants = [{ target: 'khong-co', dx: [0, 1], dy: [3, 1] }]
  d.starts = []
  const r = parseSan(d)
  assert.equal(r.ok, false)
  if (r.ok) return
  const all = r.errors.join('\n')
  assert.match(all, /trùng sân dựng sẵn/)
  assert.match(all, /walls\[0\]\.rect: nằm ra ngoài sân/)
  assert.match(all, /items\[0\]\.size/)
  assert.match(all, /variants\[0\]\.target "khong-co"/)
  assert.match(all, /variants\[0\]: dx, dy/)
  assert.match(all, /starts: cần ít nhất một/)
})

test('tư thế xuất phát đè vật cản bị từ chối', () => {
  const d = example()
  d.starts = [{ x: 200, y: 320, deg: 0 }]
  const r = parseSan(d)
  assert.equal(r.ok, false)
})

test('không phải đối tượng / sai format', () => {
  assert.equal(parseSan([]).ok, false)
  const d = example()
  d.format = 'khac'
  assert.equal(parseSan(d).ok, false)
})

test('sân từ tệp chạy được trong TigoWorld: vật đặt sẵn, tường chặn, dò line', () => {
  const d = example()
  d.id = 'vi-du-test'
  d.floor = { color: '#ffffff', ir: 3000, friction: null }
  const r = parseSan(d)
  assert.ok(r.ok)
  if (!r.ok) return
  registerArena(r.arena)
  const a = arenaById('vi-du-test')
  assert.equal(floorIr(a, { x: 600, y: 800 }), IR_BLACK)
  assert.equal(floorIr(a, { x: 300, y: 800 }), 3000)
  assert.notEqual(3000, IR_WHITE)
  const w = new TigoWorld({ arena: 'vi-du-test', robots: [{ robot: 'coban' }] })
  assert.deepEqual(w.items.map((i) => i.id), ['k1', 'k2'])
  assert.equal(w.items[0].kind, 'box')
  assert.equal(w.robots[0].x, 600)
  assert.equal(w.robots[0].y, 1080)
})

test('không đăng ký đè sân dựng sẵn', () => {
  assert.throws(() => registerArena({ ...arenaById('tap') }))
})
