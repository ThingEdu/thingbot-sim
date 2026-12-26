// Kiểm tra bộ chuyển STL → GLB của Workshop cơ cấu: `node --test scripts/workshop/stl-to-glb.test.mjs`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stlToMesh, writeGlb, simplify, jointsFromAsm, evalAmount } from './stl-to-glb.mjs'

/** Đọc GLB: trả JSON + hàm lấy mảng của accessor. */
function readGlb(buf) {
  assert.equal(buf.readUInt32LE(0), 0x46546c67, 'magic glTF')
  assert.equal(buf.readUInt32LE(4), 2, 'glTF 2.0')
  assert.equal(buf.readUInt32LE(8), buf.length, 'độ dài khai trong header')
  const jsonLen = buf.readUInt32LE(12)
  assert.equal(buf.readUInt32LE(16), 0x4e4f534a, 'chunk JSON')
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
  const binStart = 20 + jsonLen
  assert.equal(buf.readUInt32LE(binStart + 4), 0x004e4942, 'chunk BIN')
  const bin = buf.subarray(binStart + 8, binStart + 8 + buf.readUInt32LE(binStart))
  const accessor = (i) => {
    const a = json.accessors[i]
    const bv = json.bufferViews[a.bufferView]
    const off = (bv.byteOffset ?? 0) + (a.byteOffset ?? 0)
    const comps = { SCALAR: 1, VEC3: 3 }[a.type]
    const n = a.count * comps
    const ab = bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + n * { 5126: 4, 5125: 4, 5123: 2 }[a.componentType])
    return a.componentType === 5126 ? new Float32Array(ab) : a.componentType === 5125 ? new Uint32Array(ab) : new Uint16Array(ab)
  }
  return { json, accessor }
}

/** STL nhị phân từ danh sách tam giác (mỗi tam giác 3 đỉnh [x,y,z] mm). */
function binaryStl(tris) {
  const b = Buffer.alloc(84 + tris.length * 50)
  b.write('binary test', 0)
  b.writeUInt32LE(tris.length, 80)
  tris.forEach((t, i) => t.flat().forEach((v, k) => b.writeFloatLE(v, 84 + i * 50 + 12 + k * 4)))
  return b
}

const TRI = [[10, 0, 0], [0, 20, 0], [0, 0, 30]]
const ASCII = `solid mot
  facet normal 0 0 1
    outer loop
      vertex 10 0 0
      vertex 0 20 0
      vertex 0 0 30
    endloop
  endfacet
endsolid mot
`

for (const [kieu, buf] of [['ASCII', Buffer.from(ASCII)], ['nhị phân', binaryStl([TRI])]]) {
  test(`STL ${kieu} một tam giác → GLB 1 node đúng tên, 3 đỉnh, mm÷1000`, () => {
    const mesh = stlToMesh(buf)
    const glb = writeGlb([{ name: 'truc', ...mesh, color: '#ff0000' }])
    const { json, accessor } = readGlb(glb)
    assert.equal(json.nodes.length, 1)
    assert.equal(json.nodes[0].name, 'truc')
    assert.deepEqual(json.scenes[0].nodes, [0])
    const prim = json.meshes[json.nodes[0].mesh].primitives[0]
    const pos = accessor(prim.attributes.POSITION)
    assert.equal(pos.length / 3, 3)
    const pts = [...Array(3)].map((_, i) => [...pos.slice(i * 3, i * 3 + 3)].map((v) => +v.toFixed(6)))
    assert.deepEqual(pts.sort(), [[0, 0, 0.03], [0, 0.02, 0], [0.01, 0, 0]])
    assert.deepEqual([...accessor(prim.indices)].sort(), [0, 1, 2])
    const mat = json.materials[prim.material]
    assert.deepEqual(mat.pbrMetallicRoughness.baseColorFactor.map((v) => +v.toFixed(4)), [1, 0, 0, 1])
  })
}

test('hai tam giác chung cạnh → 4 đỉnh sau gộp', () => {
  const mesh = stlToMesh(binaryStl([[[0, 0, 0], [1, 0, 0], [0, 1, 0]], [[1, 0, 0], [1, 1, 0], [0, 1, 0]]]))
  assert.equal(mesh.positions.length / 3, 4)
  assert.equal(mesh.indices.length, 6)
  const { json, accessor } = readGlb(writeGlb([{ name: 'tam', ...mesh }]))
  assert.equal(accessor(json.meshes[0].primitives[0].attributes.POSITION).length / 3, 4)
})

test('nhiều chi tiết → mỗi chi tiết một node, tên giữ nguyên', () => {
  const m = stlToMesh(binaryStl([TRI]))
  const { json } = readGlb(writeGlb([{ name: 'khung', ...m }, { name: 'vit_0', ...m }, { name: 'vit_1', ...m }]))
  assert.deepEqual(json.nodes.map((n) => n.name), ['khung', 'vit_0', 'vit_1'])
  assert.equal(json.meshes.length, 3)
})

test('simplify giữ kích thước khung bao, giảm tam giác', () => {
  // Lưới phẳng 40×40 ô 1 mm = 3200 tam giác.
  const tris = []
  for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) {
    tris.push([[i, j, 0], [i + 1, j, 0], [i, j + 1, 0]], [[i + 1, j, 0], [i + 1, j + 1, 0], [i, j + 1, 0]])
  }
  const m = stlToMesh(binaryStl(tris))
  const s = simplify(m, 500)
  assert.ok(s.indices.length / 3 <= 500, `còn ${s.indices.length / 3} tam giác`)
  assert.ok(s.indices.length / 3 > 0)
  const xs = [...s.positions].filter((_, i) => i % 3 === 0)
  // đỉnh đại diện là trung bình trong ô ⇒ khung bao co lại tối đa nửa ô; cho phép 5 % (2 mm trên 40 mm)
  assert.ok(Math.min(...xs) < 2 && Math.max(...xs) > 38, `khung bao co quá nhiều: ${Math.min(...xs)}..${Math.max(...xs)}`)
  assert.equal(simplify(m, 5000), m, 'đủ nhỏ thì giữ nguyên')
})

test('evalAmount đổi đơn vị sang m / rad', () => {
  assert.equal(evalAmount('45 mm'), 0.045)
  assert.ok(Math.abs(evalAmount('-20 deg') + (20 * Math.PI) / 180) < 1e-12)
  assert.ok(Math.abs(evalAmount('-360 deg / (pi * 28 mm)') + (2 * Math.PI) / (Math.PI * 0.028)) < 1e-9)
  assert.equal(evalAmount('1'), 1)
})

test('jointsFromAsm: kiểu, hai đầu, trục và giới hạn theo m / rad', () => {
  const asm = `assembly "x" {
  use khung = part("k.part")
  use truc = part("truc.part", dai: 10 mm)
  use vit = part("vit.part", copies: 2)
  joint lat = revolute(khung.truc, truc.giua, same_way: true, limit: 0..90 deg, at: 0 deg)
  joint keo = prismatic(khung.ranh, vit[1].mu_vit, same_way: true, limit: 0..70 mm, at: 45 mm)
  joint ban = fixed(truc.dau, vit[0].mu_vit, same_way: true)
  joint lo = fixed(khung.lo[1], truc.dau, same_way: true)
  fit ren = threaded(vit, truc)
}`
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
  const built = {
    physics: {
      bodies: [
        { name: 'khung', matrix: I, frames: { truc: [{ o: [0, -30, 60], z: [1, 0, 0] }], ranh: [{ o: [0, 0, 0], z: [0, 1, 0] }], lo: [{ o: [0, 0, 0], z: [0, 0, 1] }, { o: [5, 0, 0], z: [0, 0, 1] }] } },
        // truc: quay 90° quanh y rồi dời (10,0,0)
        { name: 'truc', matrix: [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 10, 0, 0, 1], frames: { dau: [{ o: [0, 0, 10], z: [0, 0, 1] }] } },
        { name: 'vit[0]', matrix: I, frames: { mu_vit: [{ o: [0, 0, 0], z: [0, 0, 1] }] } },
        { name: 'vit[1]', matrix: I, frames: { mu_vit: [{ o: [0, 0, 0], z: [0, 0, 1] }] } },
      ],
    },
  }
  const j = jointsFromAsm(asm, built)
  assert.deepEqual(j.map((x) => [x.id, x.kind, x.a, x.b]), [
    ['lat', 'revolute', 'khung', 'truc'],
    ['keo', 'slider', 'khung', 'vit_1'],
    ['ban', 'fixed', 'truc', 'vit_0'],
    ['lo', 'fixed', 'khung', 'truc'],
  ])
  // khung lặp `lo[1]` ⇒ phần tử thứ hai
  assert.deepEqual(j[3].origin, [0.005, 0, 0])
  assert.deepEqual(j[0].origin, [0, -0.03, 0.06])
  assert.deepEqual(j[0].axis, [1, 0, 0])
  assert.deepEqual(j[0].limit.map((v) => +v.toFixed(6)), [0, +(Math.PI / 2).toFixed(6)])
  assert.equal(j[0].at, 0)
  assert.deepEqual(j[1].limit, [0, 0.07])
  assert.equal(j[1].at, 0.045)
  // ban: khung `dau` của truc (0,0,10) → quay quanh y: (10,0,0) + dời (10,0,0) = (20,0,0) mm; trục z → x
  assert.deepEqual(j[2].origin.map((v) => +v.toFixed(6)), [0.02, 0, 0])
  assert.deepEqual(j[2].axis.map((v) => +v.toFixed(6)), [1, 0, 0])
  assert.equal(j[2].limit, undefined)
})

test('jointsFromAsm: khớp trỏ cả mảng `copies` ⇒ một khớp mỗi bản sao, khung thứ k', () => {
  const asm = `assembly "x" {
  use de = part("de.part")
  use vit = part("vit.part", copies: 2)
  joint lap_vit = fixed(de.vit, vit.mu_vit, same_way: true)
}`
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
  const built = {
    physics: {
      bodies: [
        { name: 'de', matrix: I, frames: { vit: [{ o: [-10, 0, 0], z: [0, 0, 1] }, { o: [10, 0, 0], z: [0, 0, 1] }] } },
        { name: 'vit[0]', matrix: I, frames: { mu_vit: [{ o: [0, 0, 0], z: [0, 0, 1] }] } },
        { name: 'vit[1]', matrix: I, frames: { mu_vit: [{ o: [0, 0, 0], z: [0, 0, 1] }] } },
      ],
    },
  }
  const j = jointsFromAsm(asm, built)
  assert.deepEqual(j.map((x) => [x.id, x.kind, x.a, x.b, x.origin]), [
    ['lap_vit_0', 'fixed', 'de', 'vit_0', [-0.01, 0, 0]],
    ['lap_vit_1', 'fixed', 'de', 'vit_1', [0.01, 0, 0]],
  ])
})
