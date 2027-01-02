// Chuyển ba bản thiết kế 3D Builds của anh Tuấn (Sample, Sample + leo, Sample đa năng) thành hình robot cho game.
// Nguồn: tệp project/preview.mesh.txt của từng bản (data:…;base64 của JSON nén gzip, đỉnh và chỉ số ghi theo hiệu số).
//   node scripts/cad/build-sample.mjs <sample.txt> <leo.txt> <danang.txt> src/fanroc/assets/robot-sample.json
// Chi tiết giống nhau giữa các bản chỉ lưu một lần: nhóm `b7` có ở cả ba, `b3` ở Sample và Sample + leo, `b6` ở Sample + leo
// và đa năng… (bit 1 = Sample, 2 = leo, 4 = đa năng). Khối chuyển động của bản đa năng tách riêng, gốc ở trục quay.
// Hệ toạ độ ra như robotModels.ts: mm, sàn y = 0, +z mũi xe, +x bên trái; gốc ngang là gốc bản vẽ (chưa dời về tâm xe).
import fs from 'node:fs'
import zlib from 'node:zlib'
import { MeshoptSimplifier } from 'meshoptimizer'

const [, , ...args] = process.argv
const OUT = args.pop()
await MeshoptSimplifier.ready

const GROUND = -16.5 // đáy lốp trong bản vẽ
const SIDE = 0xaab0b9 // hai sườn hông: mặt ngoài ở x = −93 và 93 mm, dùng làm thước để tìm tỉ lệ
const BALL = 0xf0801f
const size = (b) => [0, 1, 2].map((k) => b[1][k] - b[0][k])
const boxOf = (v) => {
  const b = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]
  for (const p of v) for (let k = 0; k < 3; k++) (b[0][k] = Math.min(b[0][k], p[k])), (b[1][k] = Math.max(b[1][k], p[k]))
  return b
}

function load(file) {
  const j = JSON.parse(zlib.gunzipSync(Buffer.from(fs.readFileSync(file, 'utf8').split(',', 2)[1], 'base64')))
  const parts = []
  for (const p of j) {
    const v = []
    const a = [0, 0, 0]
    for (let i = 0; i < p.points.length; i += 3) v.push([0, 1, 2].map((k) => (a[k] += p.points[i + k])))
    let s = 0
    const idx = p.corners.map((c) => (s += c))
    for (const { color, matrix: m } of p.copies) {
      const w = v.map((q) => [0, 1, 2].map((r) => m[r] * q[0] + m[4 + r] * q[1] + m[8 + r] * q[2] + m[12 + r]))
      parts.push({ color, v: w, idx, box: boxOf(w) })
    }
  }
  const side = parts.filter((p) => p.color === SIDE && size(p.box)[0] < size(p.box)[2] * 0.3 && size(p.box)[1] > size(p.box)[2] * 3)
  if (side.length !== 2) throw new Error(`${file}: ${side.length} sườn hông`)
  const xs = side.map((p) => p.box[0][0] + p.box[1][0]).sort((a, b) => a - b)
  const k = 183 / ((xs[1] - xs[0]) / 2)
  const ox = -91.5 - (k * xs[0]) / 2
  const oy = (-k * (side[0].box[0][1] + side[0].box[1][1])) / 2
  // Bản vẽ: z lên, mũi −y ⇒ hình: y lên, mũi +z.
  for (const p of parts) (p.v = p.v.map(([x, y, z]) => [k * x + ox, k * z, -(k * y + oy)])), (p.box = boxOf(p.v))
  return parts
}

const files = args.map(load)
/** Trục quay (hệ hình): gàu nâng, gàu nghiêng, tay cờ — số lấy từ khớp nối trong main.asm của bản đa năng. */
const rad = (d) => (d * Math.PI) / 180
const LIFT = [0, 130 - GROUND, 60]
const TILT = [0, LIFT[1] + 160 * Math.sin(rad(72)), LIFT[2] + 160 * Math.cos(rad(72))]
const FLAG = [-97, 165 - GROUND, 40]
/** Khối chuyển động của bản đa năng, theo màu và chỗ nằm lúc xuất phát. */
function moving(p) {
  const c = [0, 1, 2].map((k) => (p.box[0][k] + p.box[1][k]) / 2)
  const [sx, sy] = size(p.box)
  if (p.color === 0xd0211c && sy > 60) return 'co'
  if (c[1] > 300 && c[0] < -85 && c[2] < 60) return 'tayCo'
  if (p.color === 0x2e8b57 && sx < 6 && sy > 200) return 'tayCo'
  if (p.color === 0xe07a1f && sx > 120) return 'gau'
  if (p.color === 0xe07a1f && sx < 6 && sy > 150) return 'tayGau'
  if (c[2] > 65 && c[1] > 220) return 'tayGau'
  return null
}
const PIVOT = { gau: TILT, tayGau: LIFT, tayCo: FLAG, co: FLAG }

const near = (a, b) => a.color === b.color && a.box.every((r, i) => r.every((x, k) => Math.abs(x - b.box[i][k]) < 2.5))
const picked = [] // { name, part }
const seen = []
files.forEach((parts, f) => {
  for (const p of parts) {
    if (p.color === BALL) continue
    const mv = f === 2 ? moving(p) : null
    if (mv) {
      picked.push({ name: mv, part: p })
      continue
    }
    const s = size(p.box)
    // Bánh xe: lốp và mâm của một bánh trước trái, vẽ lại bốn lần trong game.
    const tyre = Math.abs(p.box[0][0]) > 90 && Math.abs(p.box[1][0]) > 90 && s[1] > 45 && s[2] > 45
    if (tyre) {
      if (f === 0 && p.box[0][0] > 0 && p.box[1][2] > 0 && p.box[0][2] > 0) picked.push({ name: 'banh', part: p })
      continue
    }
    const old = seen.find((o) => near(o.part, p) && !(o.mask & (1 << f)))
    if (old) old.mask |= 1 << f
    else seen.push({ mask: 1 << f, part: p })
  }
})
for (const o of seen) picked.push({ name: `b${o.mask}`, part: o.part })

const groups = new Map()
for (const { name, part: p } of picked) {
  const diag = Math.hypot(...size(p.box))
  if (diag < 14) continue // đai ốc, vòng đệm: nhỏ hơn 14 mm
  const map = new Map()
  const pos = []
  const re = p.v.map((q) => {
    const key = q.map((x) => Math.round(x * 20)).join()
    let j = map.get(key)
    if (j === undefined) map.set(key, (j = pos.length / 3)), pos.push(...q)
    return j
  })
  let I = Uint32Array.from(p.idx, (i) => re[i])
  const tris = I.length / 3
  const goal = name === 'banh' ? 0.25 : diag < 45 ? 0.15 : tris > 1200 ? 0.35 : 0.5
  const target = Math.max(36, Math.floor(tris * goal) * 3)
  const fp = Float32Array.from(pos)
  if (target < I.length)
    for (const err of [0.01, 0.03, 0.08]) {
      const [o] = MeshoptSimplifier.simplify(I, fp, 3, target, err)
      if (o.length <= target * 1.4 || err === 0.08) {
        I = o
        break
      }
    }
  let g = groups.get(name)
  if (!g) groups.set(name, (g = { pos: [], col: [], idx: [] }))
  const base = g.pos.length / 3
  const used = new Map()
  for (const i of I) {
    if (!used.has(i)) {
      used.set(i, base + used.size)
      g.pos.push(fp[3 * i], fp[3 * i + 1], fp[3 * i + 2])
      g.col.push((p.color >> 16) & 255, (p.color >> 8) & 255, p.color & 255)
    }
    g.idx.push(used.get(i))
  }
}

const Q = 50
const b64 = (t) => Buffer.from(t.buffer, t.byteOffset, t.byteLength).toString('base64')
const out = { unit: 'mm', q: Q, groups: {} }
for (const [name, g] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
  const pts = []
  for (let i = 0; i < g.pos.length; i += 3) pts.push(g.pos.slice(i, i + 3))
  const b = boxOf(pts)
  const pivot = PIVOT[name] ?? (name === 'banh' ? [0, 1, 2].map((k) => (b[0][k] + b[1][k]) / 2) : [0, 0, 0])
  const pos = Int16Array.from(g.pos, (x, i) => Math.round((x - pivot[i % 3]) * Q))
  if (pts.length > 65535) throw new Error('quá nhiều đỉnh')
  out.groups[name] = { pivot: pivot.map((x) => +x.toFixed(2)), n: pts.length, pos: b64(pos), col: b64(Uint8Array.from(g.col)), idx: b64(Uint16Array.from(g.idx)), i32: false, box: b.map((r) => r.map(Math.round)) }
  console.log(name.padEnd(7), 'đỉnh', pts.length, 'tam giác', g.idx.length / 3, JSON.stringify(out.groups[name].box), JSON.stringify(out.groups[name].pivot))
}
fs.writeFileSync(OUT, JSON.stringify(out))
console.log((fs.statSync(OUT).size / 1024).toFixed(0), 'KB')
