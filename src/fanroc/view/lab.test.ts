import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { BRAND_BOARD, LAB_APPS, LAB_ITEMS, LAB_KEEP_OUT, LAB_ROOM, LAB_WALL_ART, TV_TEXT, WORKBENCH_X, PIANO_KEYS, labFootprint } from './lab.ts'
import { FIELD, WALL_T } from '../layout.ts'

const overlap = (a: { x0: number; x1: number; z0: number; z1: number }, b: typeof a) =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1

test('đồ trong Lab nằm trọn trong phòng, không lấn sân / rào / Khu Điều Khiển, không chồng lên nhau', () => {
  const fence = FIELD / 2 + WALL_T
  assert.ok(LAB_KEEP_OUT.x0 < -fence && LAB_KEEP_OUT.x1 > fence && LAB_KEEP_OUT.z0 < -fence && LAB_KEEP_OUT.z1 > 1.8244)
  const feet = LAB_ITEMS.map((it) => ({ it, f: labFootprint(it) }))
  for (const { it, f } of feet) {
    const name = `${it.kind} (${it.x}, ${it.z})`
    assert.ok(f.x0 >= LAB_ROOM.x0 && f.x1 <= LAB_ROOM.x1 && f.z0 >= LAB_ROOM.z0 && f.z1 <= LAB_ROOM.z1, `${name} ra ngoài tường`)
    assert.ok(!overlap(f, LAB_KEEP_OUT), `${name} lấn vào sân / Khu Điều Khiển`)
  }
  for (let i = 0; i < feet.length; i++)
    for (let j = i + 1; j < feet.length; j++) assert.ok(!overlap(feet[i].f, feet[j].f), `${feet[i].it.kind} #${i} chồng ${feet[j].it.kind} #${j}`)
})

test('bàn máy tính, đàn hoa quả, phông xanh trạm làm phim sát tường: cách tường không quá 3 cm', () => {
  for (const it of LAB_ITEMS.filter((i) => ['station', 'workbench', 'fruitPiano', 'filmStation'].includes(i.kind))) {
    const f = labFootprint(it)
    const gap = Math.min(f.x0 - LAB_ROOM.x0, LAB_ROOM.x1 - f.x1, f.z0 - LAB_ROOM.z0, LAB_ROOM.z1 - f.z1)
    assert.ok(gap >= 0 && gap <= 0.03, `${it.kind} (${it.x}, ${it.z}) cách tường ${gap.toFixed(3)} m`)
  }
})

test('mỗi app của Làng lên ít nhất một màn hình, ảnh có thật; mỗi bàn máy tính có màn hình', () => {
  const shown = new Set(LAB_ITEMS.map((i) => i.app).filter(Boolean))
  for (const [k, url] of Object.entries(LAB_APPS)) {
    assert.ok(shown.has(k as keyof typeof LAB_APPS), `${k} không lên màn nào`)
    assert.ok(existsSync(fileURLToPath(url)), `thiếu ảnh ${url}`)
  }
  for (const it of LAB_ITEMS.filter((i) => i.kind === 'station' || i.kind === 'workbench')) assert.ok(it.app, `${it.kind} (${it.x}, ${it.z}) không có app`)
})

test('tranh treo tường nằm trong tường, dưới trần; tranh cùng tường không chồng nhau', () => {
  const len = { far: LAB_ROOM.x1 - LAB_ROOM.x0, near: LAB_ROOM.x1 - LAB_ROOM.x0, left: LAB_ROOM.z1 - LAB_ROOM.z0, right: LAB_ROOM.z1 - LAB_ROOM.z0 }
  for (const a of LAB_WALL_ART) {
    assert.ok(Math.abs(a.at) + a.w / 2 <= len[a.wall] / 2 && a.y > 0 && a.y + a.h < LAB_ROOM.h, `${a.art} ở tường ${a.wall}`)
    for (const b of LAB_WALL_ART)
      if (b !== a && b.wall === a.wall) assert.ok(Math.abs(a.at - b.at) >= (a.w + b.w) / 2, `${a.art} chồng ${b.art}`)
  }
  assert.ok(LAB_WALL_ART.some((a) => a.art === 'brandBoard' && a.wall === 'far'), 'thiếu bảng logo ThingEdu / Maker Việt sau sân')
})

test('NGUON.md ghi nguồn ảnh app của Làng trong Lab', () => {
  const doc = readFileSync(resolve(import.meta.dirname, '../../../NGUON.md'), 'utf8')
  assert.match(doc, /src\/fanroc\/assets\/lab\//)
  for (const repo of ['NeoAiSport', 'vinh-de-xanh', 'co-tuong-neo', 'NeoArcade']) assert.ok(doc.includes(repo), `NGUON.md thiếu ${repo}`)
})

test('anh Tuấn 11/12: có đàn hoa quả và trạm làm phim; TV chiếu Faddy Dế "Làng chế tác Game cùng AI"', () => {
  assert.equal(LAB_ITEMS.filter((i) => i.kind === 'fruitPiano').length, 1)
  assert.equal(LAB_ITEMS.filter((i) => i.kind === 'filmStation').length, 1)
  assert.equal(TV_TEXT, 'LÀNG CHẾ TÁC GAME CÙNG AI')
  assert.ok(LAB_WALL_ART.some((a) => a.art === 'tv'))
})

test('bảng logo chính: biểu tượng Làng Maker nhỏ hơn hẳn Maker Việt (không còn hai biểu tượng to giống nhau)', () => {
  const mv = BRAND_BOARD.makerViet
  const lm = BRAND_BOARD.langMaker
  assert.ok(lm.w * lm.h <= (mv.w * mv.h) / 10, 'Làng Maker phải nhỏ hơn Maker Việt ít nhất 10 lần diện tích')
  assert.ok(lm.y >= mv.y + mv.h, 'Làng Maker là dòng phụ dưới Maker Việt')
  assert.ok(lm.x + lm.w <= BRAND_BOARD.W && lm.y + lm.h <= BRAND_BOARD.H - 90, 'Làng Maker nằm trên dải xanh chân bảng')
})

test('anh Tuấn 16/12: logo FPT Schools bên phải Maker Việt, trên dải chữ FANROC, không đè logo khác', () => {
  const { thingedu: t, makerViet: mv, langMaker: lm, fptSchools: f } = BRAND_BOARD
  assert.ok(f.x >= mv.x + mv.w && f.x >= lm.x + lm.w, 'FPT Schools phải nằm bên phải Maker Việt')
  assert.ok(t.x + t.w <= mv.x, 'ThingEdu đè Maker Việt')
  assert.ok(f.x + f.w <= BRAND_BOARD.W && f.y + f.h <= BRAND_BOARD.H - 90, 'FPT Schools nằm trên dải xanh chân bảng')
})

test('anh Tuấn 12/12: bàn xưởng — máy laser, màn hình, máy in 3D không đè lên nhau và nằm trọn mặt bàn 1,6 m', () => {
  const spans = Object.values(WORKBENCH_X).map((m) => [m.x - m.w / 2, m.x + m.w / 2]).sort((a, b) => a[0] - b[0])
  assert.ok(spans[0][0] >= -0.8 && spans[spans.length - 1][1] <= 0.8, 'ra ngoài mép bàn')
  for (let n = 1; n < spans.length; n++) assert.ok(spans[n][0] >= spans[n - 1][1], `máy ${n - 1} và ${n} chồng nhau`)
})

test('anh Tuấn 12/12: màn hình đàn hoa quả là app NEO Piano với 12 phím gán bàn phím như trạm thật', () => {
  assert.deepEqual(PIANO_KEYS, ['←', '↑', '→', '↓', 'SPACE', 'A', 'S', 'D', 'F', 'G', 'H', 'J'])
})
