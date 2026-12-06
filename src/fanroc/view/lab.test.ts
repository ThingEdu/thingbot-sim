import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { LAB_APPS, LAB_ITEMS, LAB_KEEP_OUT, LAB_ROOM, LAB_WALL_ART, labFootprint } from './lab.ts'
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

test('bàn máy tính sát tường: lưng bàn cách tường không quá 3 cm', () => {
  for (const it of LAB_ITEMS.filter((i) => i.kind === 'station' || i.kind === 'workbench')) {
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
