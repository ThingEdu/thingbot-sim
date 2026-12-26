#!/usr/bin/env node
/**
 * STL (từng chi tiết) → một tệp GLB mỗi module cho Workshop cơ cấu. Không dùng gói ngoài.
 *
 *   node scripts/workshop/stl-to-glb.mjs <thư-mục-stl> <mNN> [--max-tris 4000]
 *
 * `<thư-mục-stl>/<mNN>/` do bước xuất (xem README.md) tạo ra:
 *   built.json        — `--built` của công cụ 3D Builds: tên chi tiết, ma trận đặt (mm), màu, khung toạ độ
 *   <mNN>.asm.txt     — tệp lắp ráp Partdown (đọc `use` và `joint`)
 *   <node>.stl        — `--stl --body` từng chi tiết, toạ độ riêng của chi tiết (mm)
 * `<thư-mục-stl>/nguon.json` — `{ slug, version }` của bản 3D.
 *
 * Ra: `public/workshop/<mNN>.glb` (mỗi chi tiết một node, tư thế đã lắp, mét), cập nhật
 * `public/workshop/manifest.json` và `scripts/workshop/joints.json`.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** `vit[0]` → `vit_0` (tên node GLB / id chi tiết). */
export const nodeId = (name) => name.replace(/\[(\d+)\]/g, '_$1')

// ---------------------------------------------------------------- STL

/** Đọc STL nhị phân hoặc ASCII, gộp các đỉnh trùng toạ độ. Toạ độ giữ nguyên đơn vị của tệp (mm). */
export function stlToMesh(buf) {
  const tris = isBinaryStl(buf) ? binaryTris(buf) : asciiTris(buf.toString('utf8'))
  const map = new Map()
  const pos = []
  const idx = new Uint32Array(tris.length / 3)
  for (let v = 0; v < tris.length / 3; v++) {
    const x = tris[v * 3], y = tris[v * 3 + 1], z = tris[v * 3 + 2]
    const key = `${x},${y},${z}`
    let i = map.get(key)
    if (i === undefined) {
      i = pos.length / 3
      map.set(key, i)
      pos.push(x, y, z)
    }
    idx[v] = i
  }
  return { positions: new Float32Array(pos), indices: idx }
}

function isBinaryStl(buf) {
  if (buf.length < 84) return false
  return 84 + buf.readUInt32LE(80) * 50 === buf.length
}

function binaryTris(buf) {
  const n = buf.readUInt32LE(80)
  const out = new Float32Array(n * 9)
  for (let t = 0; t < n; t++) for (let k = 0; k < 9; k++) out[t * 9 + k] = buf.readFloatLE(84 + t * 50 + 12 + k * 4)
  return out
}

function asciiTris(text) {
  const out = []
  for (const m of text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) out.push(+m[1], +m[2], +m[3])
  if (out.length === 0 || out.length % 9 !== 0) throw new Error('STL ASCII không có tam giác hợp lệ')
  return Float32Array.from(out)
}

// ---------------------------------------------------------------- giảm tam giác

/**
 * Giảm tam giác bằng gom đỉnh theo lưới (vertex clustering): ô lưới lớn dần đến khi còn ≤ maxTris tam giác.
 * Đỉnh đại diện = trung bình các đỉnh trong ô, nên khung bao lệch tối đa nửa ô. Lưới đã đủ nhỏ thì trả nguyên.
 */
export function simplify(mesh, maxTris) {
  if (mesh.indices.length / 3 <= maxTris) return mesh
  const p = mesh.positions
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) {
    mn[k] = Math.min(mn[k], p[i + k]); mx[k] = Math.max(mx[k], p[i + k])
  }
  const diag = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2])
  for (let cell = diag / 400; ; cell *= 1.15) {
    const r = cluster(mesh, mn, cell)
    if (r.indices.length / 3 <= maxTris) return r
  }
}

function cluster({ positions: p, indices }, mn, cell) {
  const cellOf = new Map()
  const sums = []
  const remap = new Uint32Array(p.length / 3)
  for (let v = 0; v < p.length / 3; v++) {
    const key = [0, 1, 2].map((k) => Math.floor((p[v * 3 + k] - mn[k]) / cell)).join(',')
    let c = cellOf.get(key)
    if (c === undefined) {
      c = sums.length / 4
      cellOf.set(key, c)
      sums.push(0, 0, 0, 0)
    }
    sums[c * 4] += p[v * 3]; sums[c * 4 + 1] += p[v * 3 + 1]; sums[c * 4 + 2] += p[v * 3 + 2]; sums[c * 4 + 3]++
    remap[v] = c
  }
  const seen = new Set()
  const idx = []
  for (let t = 0; t < indices.length; t += 3) {
    const a = remap[indices[t]], b = remap[indices[t + 1]], c = remap[indices[t + 2]]
    if (a === b || b === c || a === c) continue
    // khoá không phụ thuộc điểm bắt đầu nhưng giữ chiều vòng (mặt trước / sau khác nhau)
    const r = a < b && a < c ? [a, b, c] : b < c ? [b, c, a] : [c, a, b]
    const key = r.join(',')
    if (seen.has(key)) continue
    seen.add(key)
    idx.push(a, b, c)
  }
  // bỏ ô không còn tam giác nào dùng
  const used = new Map()
  const pos = []
  const out = new Uint32Array(idx.length)
  idx.forEach((c, i) => {
    let n = used.get(c)
    if (n === undefined) {
      n = pos.length / 3
      used.set(c, n)
      pos.push(sums[c * 4] / sums[c * 4 + 3], sums[c * 4 + 1] / sums[c * 4 + 3], sums[c * 4 + 2] / sums[c * 4 + 3])
    }
    out[i] = n
  })
  return { positions: new Float32Array(pos), indices: out }
}

// ---------------------------------------------------------------- GLB

const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)

function hexToLinear(hex) {
  const h = hex.replace('#', '')
  return [0, 2, 4].map((i) => srgbToLinear(parseInt(h.slice(i, i + 2), 16) / 255)).concat(1)
}

/**
 * Ghi glTF 2.0 nhị phân: mỗi chi tiết một mesh + một node cùng tên, thuộc tính POSITION + chỉ số tam giác.
 * `positions` theo mm, nhân `scale` (mặc định 0,001 ⇒ mét). `color` dạng `#rrggbb` (sRGB) ⇒ baseColorFactor.
 */
export function writeGlb(meshes, { scale = 0.001 } = {}) {
  const chunks = []
  let byteLength = 0
  const bufferViews = [], accessors = [], gltfMeshes = [], nodes = [], materials = []
  const matOf = new Map()
  const push = (bytes, target) => {
    const pad = (4 - (byteLength % 4)) % 4
    if (pad) { chunks.push(Buffer.alloc(pad)); byteLength += pad }
    bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: bytes.length, target })
    chunks.push(bytes)
    byteLength += bytes.length
    return bufferViews.length - 1
  }
  for (const m of meshes) {
    const n = m.positions.length / 3
    const pos = new Float32Array(m.positions.length)
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < m.positions.length; i++) {
      pos[i] = m.positions[i] * scale
      const k = i % 3
      if (pos[i] < min[k]) min[k] = pos[i]
      if (pos[i] > max[k]) max[k] = pos[i]
    }
    const posView = push(Buffer.from(pos.buffer, pos.byteOffset, pos.byteLength), 34962)
    accessors.push({ bufferView: posView, componentType: 5126, count: n, type: 'VEC3', min, max })
    const small = n <= 65535
    const ind = small ? Uint16Array.from(m.indices) : Uint32Array.from(m.indices)
    const indView = push(Buffer.from(ind.buffer, ind.byteOffset, ind.byteLength), 34963)
    accessors.push({ bufferView: indView, componentType: small ? 5123 : 5125, count: ind.length, type: 'SCALAR' })
    const prim = { attributes: { POSITION: accessors.length - 2 }, indices: accessors.length - 1, mode: 4 }
    if (m.color) {
      if (!matOf.has(m.color)) {
        matOf.set(m.color, materials.length)
        materials.push({ name: m.color, pbrMetallicRoughness: { baseColorFactor: hexToLinear(m.color), metallicFactor: 0, roughnessFactor: 0.6 } })
      }
      prim.material = matOf.get(m.color)
    }
    gltfMeshes.push({ name: m.name, primitives: [prim] })
    nodes.push({ name: m.name, mesh: gltfMeshes.length - 1 })
  }
  const pad = (4 - (byteLength % 4)) % 4
  if (pad) { chunks.push(Buffer.alloc(pad)); byteLength += pad }
  const json = {
    asset: { version: '2.0', generator: 'thingbot-sim-fanroc scripts/workshop/stl-to-glb.mjs' },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes, meshes: gltfMeshes, accessors, bufferViews,
    buffers: [{ byteLength }],
  }
  if (materials.length) json.materials = materials
  let jsonBuf = Buffer.from(JSON.stringify(json), 'utf8')
  const jpad = (4 - (jsonBuf.length % 4)) % 4
  if (jpad) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jpad, 0x20)])
  const header = Buffer.alloc(12)
  const total = 12 + 8 + jsonBuf.length + 8 + byteLength
  header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(total, 8)
  const jh = Buffer.alloc(8); jh.writeUInt32LE(jsonBuf.length, 0); jh.writeUInt32LE(0x4e4f534a, 4)
  const bh = Buffer.alloc(8); bh.writeUInt32LE(byteLength, 0); bh.writeUInt32LE(0x004e4942, 4)
  return Buffer.concat([header, jh, jsonBuf, bh, ...chunks])
}

// ---------------------------------------------------------------- Partdown: số đo, use, joint

/** Số đo Partdown (`45 mm`, `-20 deg`, `-360 deg / (pi * 28 mm)`) → số theo m / rad. */
export function evalAmount(src) {
  const UNIT = { mm: 0.001, cm: 0.01, m: 1, deg: Math.PI / 180, rad: 1 }
  const toks = src.match(/\d+(?:\.\d+)?|[a-z_]+|[-+*/()]/gi) ?? []
  let i = 0
  const peek = () => toks[i]
  const expr = () => {
    let v = term()
    while (peek() === '+' || peek() === '-') v = toks[i++] === '+' ? v + term() : v - term()
    return v
  }
  const term = () => {
    let v = unary()
    while (peek() === '*' || peek() === '/') v = toks[i++] === '*' ? v * unary() : v / unary()
    return v
  }
  const unary = () => (peek() === '-' ? (i++, -unary()) : peek() === '+' ? (i++, unary()) : atom())
  const atom = () => {
    const t = toks[i++]
    let v
    if (t === '(') { v = expr(); if (toks[i++] !== ')') throw new Error(`thiếu ")" trong ${src}`) }
    else if (t === 'pi') v = Math.PI
    else if (/^\d/.test(t)) v = +t
    else throw new Error(`không hiểu "${t}" trong ${src}`)
    if (peek() && UNIT[peek()] !== undefined) v *= UNIT[toks[i++]]
    return v
  }
  const v = expr()
  if (i !== toks.length) throw new Error(`thừa "${toks[i]}" trong ${src}`)
  return v
}

/** Tách đối số ở mức ngoài cùng (bỏ qua dấu phẩy trong ngoặc). */
function splitArgs(s) {
  const out = []
  let depth = 0, cur = ''
  for (const ch of s) {
    if (ch === '(' || ch === '[') depth++
    if (ch === ')' || ch === ']') depth--
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = '' } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

/** Danh sách id chi tiết của mọi `use … part(…)` (bản sao `copies: N` ⇒ `x_0` … `x_{N-1}`). */
export function partIdsFromAsm(asm) {
  const ids = []
  for (const m of asm.matchAll(/^\s*use\s+(\w+)\s*=\s*part\((.*)\)\s*$/gm)) {
    const copies = /copies:\s*(\d+)/.exec(m[2])
    if (copies) for (let k = 0; k < +copies[1]; k++) ids.push(`${m[1]}_${k}`)
    else ids.push(m[1])
  }
  return ids
}

const KIND = { revolute: 'revolute', prismatic: 'slider', slider: 'slider', fixed: 'fixed' }
const r6 = (v) => Math.round(v * 1e6) / 1e6 + 0

function limitOf(s) {
  const m = /^(.+?)\.\.(.+)$/.exec(s)
  if (!m) throw new Error(`giới hạn lạ: ${s}`)
  const unit = /[a-z]+\s*$/i.exec(m[2])?.[0] ?? ''
  const lo = /[a-z]/i.test(m[1]) ? m[1] : `${m[1]} ${unit}`
  return [evalAmount(lo), evalAmount(m[2])]
}

/**
 * Khớp của một module: đọc `joint` trong `.asm`, vị trí / trục lấy từ khung `frame` của chi tiết `a` đặt theo
 * ma trận trong `built.physics.bodies` (tư thế đã lắp). Ra m / rad.
 */
export function jointsFromAsm(asm, built) {
  const bodies = new Map(built.physics.bodies.map((b) => [b.name, b]))
  // `use vit = part(…, copies: N)` ⇒ khớp viết `vit.mu_vit` (cả mảng) tách thành N khớp, một khớp mỗi bản sao
  const copies = new Map()
  for (const m of asm.matchAll(/^\s*use\s+(\w+)\s*=\s*part\((.*)\)\s*$/gm)) {
    const c = /copies:\s*(\d+)/.exec(m[2])
    if (c) copies.set(m[1], +c[1])
  }
  const split = (ref) => { const k = ref.lastIndexOf('.'); return [ref.slice(0, k), ref.slice(k + 1)] }
  const out = []
  for (const m of asm.matchAll(/^\s*joint\s+(\w+)\s*=\s*(\w+)\((.*)\)\s*$/gm)) {
    const [, id, fn, rest] = m
    const kind = KIND[fn]
    if (!kind) throw new Error(`khớp ${id}: kiểu ${fn} chưa hỗ trợ`)
    const args = splitArgs(rest)
    const [aRef, bRef] = args
    const named = Object.fromEntries(args.slice(2).map((a) => { const k = a.indexOf(':'); return [a.slice(0, k).trim(), a.slice(k + 1).trim()] }))
    const [aBody0, aFrame] = split(aRef)
    const [bBody0] = split(bRef)
    const n = copies.get(aBody0) ?? copies.get(bBody0)
    const ks = n ? [...Array(n).keys()] : [null]
    for (const k of ks) {
      const at = (b) => (k !== null && copies.has(b) ? `${b}[${k}]` : b)
      const aBody = at(aBody0), bBody = at(bBody0)
      const body = bodies.get(aBody)
      // khung lặp (pattern) `cho_bong[1]` ⇒ phần tử 1 của mảng khung; khi tách theo bản sao, khung không đánh số ⇒ phần tử k
      const fm = /^(\w+)(?:\[(\d+)\])?$/.exec(aFrame)
      const list = fm && body?.frames?.[fm[1]]
      const fi = fm?.[2] !== undefined ? +fm[2] : k !== null && !copies.has(aBody0) ? k : 0
      const f = list?.[fi]
      if (!f) throw new Error(`khớp ${id}: không thấy khung ${aBody}.${fm ? fm[1] : aFrame}[${fi}]`)
      const M = body.matrix // cột trước (column-major), mm
      const o = [0, 1, 2].map((r) => (M[r] * f.o[0] + M[4 + r] * f.o[1] + M[8 + r] * f.o[2] + M[12 + r]) / 1000)
      const z = [0, 1, 2].map((r) => M[r] * f.z[0] + M[4 + r] * f.z[1] + M[8 + r] * f.z[2])
      const zl = Math.hypot(...z)
      const j = { id: k === null ? id : `${id}_${k}`, kind, a: nodeId(aBody), b: nodeId(bBody), origin: o.map(r6), axis: z.map((v) => r6(v / zl)) }
      if (named.limit) j.limit = limitOf(named.limit)
      if (named.at) j.at = evalAmount(named.at)
      if (named.follows) j.follows = named.follows
      if (named.ratio) j.ratio = evalAmount(named.ratio)
      if (named.offset_b) j.offset_b = named.offset_b
      out.push(j)
    }
  }
  return out
}

// ---------------------------------------------------------------- CLI

function transform(mesh, M) {
  const p = mesh.positions
  const out = new Float32Array(p.length)
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2]
    for (let r = 0; r < 3; r++) out[i + r] = M[r] * x + M[4 + r] * y + M[8 + r] * z + M[12 + r]
  }
  return { positions: out, indices: mesh.indices }
}

function bboxM(p) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) {
    mn[k] = Math.min(mn[k], p[i + k]); mx[k] = Math.max(mx[k], p[i + k])
  }
  return [mn.map((v) => r6(v / 1000)), mx.map((v) => r6(v / 1000))]
}

/** JSON thụt dòng, nhưng mảng số viết trên một dòng (`[0,-0.01,0.046]`). */
const pretty = (v) => JSON.stringify(v, null, 1).replace(/\[[-\d.e\s,]*\]/g, (m) => m.replace(/\s+/g, '')) + '\n'

function main(argv) {
  const [stlDir, mod] = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--max-tris')
  const mt = argv.indexOf('--max-tris')
  const maxTris = mt >= 0 ? +argv[mt + 1] : 4000
  if (!stlDir || !/^m\d\d$/.test(mod ?? '')) {
    console.error('Dùng: node scripts/workshop/stl-to-glb.mjs <thư-mục-stl> <mNN> [--max-tris 4000]')
    process.exit(2)
  }
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
  const dir = join(stlDir, mod)
  const built = JSON.parse(readFileSync(join(dir, 'built.json'), 'utf8'))
  const asm = readFileSync(join(dir, `${mod}.asm.txt`), 'utf8')
  const nguon = JSON.parse(readFileSync(join(stlDir, 'nguon.json'), 'utf8'))

  const meshes = []
  const parts = {}
  let trisIn = 0
  for (const b of built.bodies) {
    const node = nodeId(b.id.split('#')[1])
    const raw = stlToMesh(readFileSync(join(dir, `${node}.stl`)))
    trisIn += raw.indices.length / 3
    const placed = transform(raw, b.matrix)
    parts[node] = { node, bbox: bboxM(placed.positions) }
    meshes.push({ name: node, ...simplify(placed, maxTris), color: b.color })
  }
  const missing = partIdsFromAsm(asm).filter((id) => !parts[id])
  if (missing.length) throw new Error(`${mod}: thiếu node cho ${missing.join(', ')}`)
  // mọi khớp phải trỏ tới chi tiết có node trong GLB (kiểm trước khi ghi tệp nào)
  const modJoints = jointsFromAsm(asm, built)
  const bad = modJoints.flatMap((j) => [j.a, j.b].filter((p) => !parts[p]).map((p) => `${j.id} → ${p}`))
  if (bad.length) throw new Error(`${mod}: khớp trỏ chi tiết không có trong GLB: ${bad.join(', ')}`)
  const dup = modJoints.map((j) => j.id).filter((id, i, a) => a.indexOf(id) !== i)
  if (dup.length) throw new Error(`${mod}: trùng id khớp sau khi tách bản sao: ${dup.join(', ')}`)

  const outDir = join(repo, 'public/workshop')
  mkdirSync(outDir, { recursive: true })
  const glb = writeGlb(meshes)
  writeFileSync(join(outDir, `${mod}.glb`), glb)

  const manPath = join(outDir, 'manifest.json')
  const man = existsSync(manPath) ? JSON.parse(readFileSync(manPath, 'utf8')) : { modules: {} }
  man.nguon = { slug: nguon.slug, version: nguon.version }
  man.modules[mod] = { file: `${mod}.glb`, parts }
  man.modules = Object.fromEntries(Object.entries(man.modules).sort(([a], [b]) => a.localeCompare(b)))
  writeFileSync(manPath, pretty({ nguon: man.nguon, modules: man.modules }))

  const jPath = join(repo, 'scripts/workshop/joints.json')
  const joints = existsSync(jPath) ? JSON.parse(readFileSync(jPath, 'utf8')) : {}
  joints[mod] = modJoints
  writeFileSync(jPath, pretty(Object.fromEntries(Object.entries(joints).sort(([a], [b]) => a.localeCompare(b)))))

  const trisOut = meshes.reduce((s, m) => s + m.indices.length / 3, 0)
  console.log(`${mod}: ${meshes.length} chi tiết, ${trisIn} → ${trisOut} tam giác, ${joints[mod].length} khớp, ${(glb.length / 1024).toFixed(1)} KB`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2))
