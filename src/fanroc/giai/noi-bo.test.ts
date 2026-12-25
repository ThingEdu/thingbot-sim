import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lichNoiBo, nguoiCua, type KieuGiai, type TranNoiBo } from './noi-bo.ts'

const laLech = (t: TranNoiBo) => t.ghe.some((g) => 'ai' in g || 'trong' in g)

/** Kiểm các luật chung cho một lịch. */
function kiem(o: { soNguoi: number; kieu: KieuGiai; ai: boolean; tranMoiNguoi: number; seed: number }) {
  const lich = lichNoiBo(o)
  const tag = JSON.stringify(o)
  const tran = new Array(o.soNguoi).fill(0)
  const bu = new Array(o.soNguoi).fill(0)
  const lech = new Array(o.soNguoi).fill(0)
  for (const t of lich) {
    const ng = nguoiCua(t)
    assert.equal(new Set(ng).size, ng.length, `cùng người hai ghế ${tag} ${t.id}`)
    for (const b of t.daBu) assert.ok(ng.includes(b), `daBu ngoài trận ${tag}`)
    for (const g of t.ghe) {
      if ('ai' in g) assert.ok(o.ai, `ai khi tắt ${tag}`)
      if ('trong' in g) assert.ok(!o.ai, `trống khi bật ai ${tag}`)
    }
    if (o.kieu === '1v1') {
      assert.equal(ng.length, 2, tag)
      assert.ok('nguoi' in t.ghe[0] && 'nguoi' in t.ghe[1], tag)
      assert.ok(!('nguoi' in t.ghe[2]) && !('nguoi' in t.ghe[3]), tag)
    }
    for (const p of ng) if (!t.daBu.includes(p)) tran[p]++
    for (const p of t.daBu) bu[p]++
    if (o.kieu === '2v2' && laLech(t)) for (const p of ng) if (!t.daBu.includes(p)) lech[p]++
  }
  for (const c of tran) assert.equal(c, o.tranMoiNguoi, `đủ trận ${tag}`)
  assert.ok(Math.max(...bu) - Math.min(...bu) <= 1, `đá bù chia đều ${tag} ${bu}`)
  if (o.kieu === '2v2' && o.ai) {
    assert.ok(lich.every((t) => t.daBu.length === 0), tag)
  }
  if (o.kieu === '2v2') assert.ok(Math.max(...lech) - Math.min(...lech) <= 1, `trận lệch chia đều ${tag} ${lech}`)
  if (o.kieu === '2v2' && !o.ai && o.soNguoi < 4) {
    assert.ok(lich.every((t) => t.daBu.length === 0), tag)
  }
  // id theo lượt
  for (const t of lich) assert.match(t.id, /^t\d+-\d+$/)
  return lich
}

test('quét mọi cấu hình: công bằng, đủ trận, ghế hợp lệ', () => {
  for (let n = 2; n <= 30; n++)
    for (const kieu of ['1v1', '2v2'] as const)
      for (const ai of [true, false])
        for (let k = 1; k <= 6; k++)
          for (const seed of [1, 7, 12345]) kiem({ soNguoi: n, kieu, ai, tranMoiNguoi: k, seed })
})

test('cùng tham số hai lần ⇒ cùng lịch', () => {
  const o = { soNguoi: 11, kieu: '2v2' as const, ai: false, tranMoiNguoi: 4, seed: 99 }
  assert.deepEqual(lichNoiBo(o), lichNoiBo(o))
})

test('5 bạn 1v1 có robot, 3 trận mỗi bạn ⇒ 9 trận, đúng 3 trận có đá bù', () => {
  const l = lichNoiBo({ soNguoi: 5, kieu: '1v1', ai: true, tranMoiNguoi: 3, seed: 7 })
  assert.equal(l.length, 9)
  assert.equal(l.filter((t) => t.daBu.length === 1).length, 3)
})

test('5 bạn 2v2 tắt robot, 2 trận mỗi bạn ⇒ mỗi lượt 2 trận, trận thứ hai có 3 người đá bù', () => {
  const l = lichNoiBo({ soNguoi: 5, kieu: '2v2', ai: false, tranMoiNguoi: 2, seed: 7 })
  assert.equal(l.length, 4)
  for (const luot of [1, 2]) {
    const tr = l.filter((t) => t.luot === luot)
    assert.equal(tr.length, 2)
    assert.equal(tr[1].daBu.length, 3)
  }
})

test('2v2 có 2–3 bạn, tắt robot ⇒ ghế thiếu là ghế trống', () => {
  const l = lichNoiBo({ soNguoi: 3, kieu: '2v2', ai: false, tranMoiNguoi: 2, seed: 1 })
  assert.equal(l.length, 2)
  assert.deepEqual(l[0].ghe.map((g) => ('trong' in g ? 'T' : 'N')), ['N', 'N', 'N', 'T'])
})

test('2v2 có robot: hình ghế của trận nhóm thiếu (r=1,2,3)', () => {
  const hinh = (n: number) => {
    const l = lichNoiBo({ soNguoi: n, kieu: '2v2', ai: true, tranMoiNguoi: 1, seed: 3 })
    return l[l.length - 1].ghe.map((g) => ('nguoi' in g ? 'N' : 'A'))
  }
  assert.deepEqual(hinh(5), ['N', 'A', 'A', 'A'])
  assert.deepEqual(hinh(6), ['N', 'N', 'A', 'A'])
  assert.deepEqual(hinh(7), ['N', 'N', 'N', 'A'])
})
