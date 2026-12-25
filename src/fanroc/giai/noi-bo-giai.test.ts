import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lichNoiBo, nguoiCua, type KieuGiai } from './noi-bo.ts'
import { chuaLuu, docTenNguoi, ghiKetQua, ghiVangCa, ketThucGiai, taoGiaiNoiBo, tranKe, xemTruoc, xepHangNoiBo, type GiaiNoiBo, type KetQuaTran } from './noi-bo-giai.ts'

const ten = (n: number) => Array.from({ length: n }, (_, i) => `B${i}`)
const tao = (o: Partial<Parameters<typeof taoGiaiNoiBo>[0]> & { n?: number } = {}) =>
  taoGiaiNoiBo({ ten: 'Giải', cach: 'lan', kieu: '1v1', ai: { bat: true, muc: 'medium' }, nguoi: ten(o.n ?? 4), tranMoiNguoi: 3, seed: 1, id: 'abcdefghij', now: 1000, ...o })
const kqDiem = (d: number[], extra: Partial<KetQuaTran> = {}): Omit<KetQuaTran, 'lanThi'> => ({
  ghe: d.map((x) => ({ diem: x, phat: 0 })) as KetQuaTran['ghe'], diemTran: Math.max(...d), heSo: 100, vang: [], luc: 5, ...extra,
})
const choiHet = (g: GiaiNoiBo) => g.lich.reduce((a, t) => ghiKetQua(a, t.id, kqDiem([10, 10, 10, 10])), g)

test('docTenNguoi: cắt, bỏ rỗng, bỏ trùng, kiểm giới hạn', () => {
  assert.deepEqual(docTenNguoi(' Minh\nminh\n\nAn '), { ten: ['Minh', 'An'], loi: null })
  assert.notEqual(docTenNguoi('Minh').loi, null)
  assert.notEqual(docTenNguoi(ten(31).join('\n')).loi, null)
  assert.notEqual(docTenNguoi(`An\n${'x'.repeat(31)}`).loi, null)
  assert.equal(docTenNguoi(`An\n${'x'.repeat(30)}`).loi, null)
  assert.deepEqual(docTenNguoi('Đức\nđức\nAn').ten, ['Đức', 'An'])
  assert.deepEqual(docTenNguoi('Minh\n minh \nAn').ten, ['Minh', 'An']) // giữ bản đầu đã cắt khoảng trắng
})

test('taoGiaiNoiBo: kiểm giới hạn', () => {
  assert.throws(() => tao({ cach: 'mot-may', kieu: '2v2' }))
  assert.doesNotThrow(() => tao({ cach: 'mot-may', kieu: '1v1' }))
  assert.throws(() => tao({ ten: '' }))
  assert.throws(() => tao({ ten: 'x'.repeat(61) }))
  assert.throws(() => tao({ tranMoiNguoi: 0 }))
  assert.throws(() => tao({ tranMoiNguoi: 7 }))
  assert.throws(() => tao({ n: 1 }))
  assert.throws(() => tao({ n: 31 }))
  const g = tao()
  assert.equal(g.v, 1)
  assert.equal(g.phienBan, 0)
  assert.equal(g.daLuu, null)
  assert.equal(g.ketThuc, null)
  assert.equal(g.taoLuc, 1000)
  assert.deepEqual(g.lich, lichNoiBo({ soNguoi: 4, kieu: '1v1', ai: true, tranMoiNguoi: 3, seed: 1 }))
})

test('xemTruoc: hai chuỗi chuẩn + số trận không phụ thuộc seed', () => {
  assert.equal(xemTruoc(12, '2v2', 3), '12 bạn · 2v2 · 3 trận mỗi bạn ⇒ 9 trận, khoảng 54 phút')
  assert.equal(xemTruoc(5, '1v1', 3), '5 bạn · 1v1 · 3 trận mỗi bạn ⇒ 9 trận, khoảng 54 phút')
  for (const kieu of ['1v1', '2v2'] as KieuGiai[])
    for (const ai of [true, false])
      for (let n = 2; n <= 13; n++) {
        const a = lichNoiBo({ soNguoi: n, kieu, ai, tranMoiNguoi: 2, seed: 1 }).length
        for (const seed of [2, 7, 99]) assert.equal(lichNoiBo({ soNguoi: n, kieu, ai, tranMoiNguoi: 2, seed }).length, a)
      }
})

test('ghiKetQua hai lần: lanThi 2, chỉ kết quả sau, phienBan +2', () => {
  const g0 = tao()
  const id = g0.lich[0].id
  const g2 = ghiKetQua(ghiKetQua(g0, id, kqDiem([1, 2, 3, 4])), id, kqDiem([9, 8, 7, 6]))
  assert.equal(g2.ketQua[id].lanThi, 2)
  assert.equal(g2.ketQua[id].ghe[0].diem, 9)
  assert.equal(g2.phienBan, 2)
  assert.equal(g0.phienBan, 0) // không đổi bản gốc
  assert.throws(() => ghiKetQua(g0, 'khong-co', kqDiem([1, 2, 3, 4])))
  assert.throws(() => ghiKetQua(ketThucGiai(g0, 9), id, kqDiem([1, 2, 3, 4])))
})

test('tranKe + chuaLuu', () => {
  const g = tao()
  assert.equal(tranKe(g), g.lich[0].id)
  const g1 = ghiKetQua(g, g.lich[0].id, kqDiem([1, 1, 1, 1]))
  assert.equal(tranKe(g1), g.lich[1].id)
  assert.equal(tranKe(choiHet(g)), null)
  assert.equal(chuaLuu(g), true)
  assert.equal(chuaLuu({ ...g1, daLuu: { phienBan: 1, luc: 1 } }), false)
  assert.equal(chuaLuu({ ...g1, daLuu: { phienBan: 0, luc: 1 } }), true)
})

test('xếp hạng ca cụ thể: 2 người 1v1', () => {
  const g0 = tao({ n: 2, tranMoiNguoi: 1 })
  assert.equal(g0.lich.length, 1)
  const t = g0.lich[0]
  const [a, b] = nguoiCua(t)
  const g = ghiKetQua(g0, t.id, { ghe: [{ diem: 40, phat: 0 }, { diem: 30, phat: 10 }, { diem: 0, phat: 0 }, { diem: 0, phat: 0 }], diemTran: 40, heSo: 100, vang: [], luc: 1 })
  const h = xepHangNoiBo(g)
  assert.equal(h.length, 2)
  assert.deepEqual([h[0].nguoi, h[0].hang, h[0].tong, h[0].caoNhat], [a, 1, 40, 40])
  assert.deepEqual([h[1].nguoi, h[1].hang, h[1].tong], [b, 2, 30])
  assert.equal(h[0].ten, g.nguoi[a])
})

test('xếp hạng: giải 4 người 1v1 xong hết ⇒ tran = tranMoiNguoi, không dòng robot', () => {
  const g = ketThucGiai(choiHet(tao()), 2000)
  const h = xepHangNoiBo(g)
  assert.equal(h.length, 4)
  for (const r of h) { assert.equal(r.tran, 3); assert.equal(r.vang, 0) }
})

test('xếp hạng: người đá bù không tính; người vắng tính 0 điểm (ví dụ cố định seed 1)', () => {
  const g0 = tao({ n: 5 })
  // lịch cố định: t1-1 = người 2 (Đỏ) vs người 1 (Xanh); t1-3 = người 4 vs người 2, người 2 đá bù
  assert.deepEqual(g0.lich[0].ghe.slice(0, 2), [{ nguoi: 2 }, { nguoi: 1 }])
  assert.deepEqual(g0.lich[2].ghe.slice(0, 2), [{ nguoi: 4 }, { nguoi: 2 }])
  assert.deepEqual(g0.lich[2].daBu, [2])
  let g = ghiKetQua(g0, 't1-1', kqDiem([20, 20, 20, 20], { vang: [1] })) // người 1 vắng
  g = ghiKetQua(g, 't1-3', kqDiem([30, 30, 30, 30]))
  const h = xepHangNoiBo(g)
  const theoNguoi = (f: (r: (typeof h)[number]) => number) => [0, 1, 2, 3, 4].map((i) => f(h.find((r) => r.nguoi === i)!))
  assert.deepEqual(theoNguoi((r) => r.tran), [0, 1, 1, 0, 1])
  assert.deepEqual(theoNguoi((r) => r.vang), [0, 1, 0, 0, 0])
  assert.deepEqual(theoNguoi((r) => r.tong), [0, 0, 20, 0, 30]) // người 2 chỉ tính t1-1; người 1 vắng = 0
})

test('xếp hạng: người vắng có hệ số 0 ⇒ thua người cùng tổng, cùng điểm cao nhất', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const g0 = tao({ n: 2, tranMoiNguoi: 2, seed })
    const [t1, t2] = g0.lich
    const [x, y] = nguoiCua(t1) // x vắng ở trận 2
    const gheY = (t: typeof t1) => t.ghe.findIndex((e) => 'nguoi' in e && e.nguoi === y)
    let g = ghiKetQua(g0, t1.id, kqDiem([20, 20, 20, 20])) // cả hai 20 điểm, hệ số 100
    const ghe2 = kqDiem([0, 0, 0, 0], { vang: [x], diemTran: 0 })
    assert.ok(gheY(t2) >= 0)
    g = ghiKetQua(g, t2.id, ghe2) // y có mặt 0 điểm hệ số 100; x vắng
    const h = xepHangNoiBo(g)
    const dx = h.find((r) => r.nguoi === x)!
    const dy = h.find((r) => r.nguoi === y)!
    assert.equal(dx.tong, dy.tong)
    assert.equal(dx.caoNhat, dy.caoNhat)
    assert.ok(dy.hang < dx.hang, `seed ${seed}: người có mặt phải hơn người vắng`)
    assert.equal(dx.boc, false)
  }
})

test('ghiVangCa + ketThucGiai: trận chưa thi thành vắng, mọi dòng đủ tran', () => {
  const g0 = tao()
  const gv = ghiVangCa(g0, g0.lich[0].id, 7)
  const k = gv.ketQua[g0.lich[0].id]
  assert.deepEqual(k.vang, nguoiCua(g0.lich[0]))
  assert.ok(k.ghe.every((x) => x.diem === 0 && x.phat === 0))
  assert.equal(k.luc, 7)
  assert.equal(gv.phienBan, 1)
  // còn 2 trận chưa thi
  let g = g0
  for (const t of g0.lich.slice(0, -2)) g = ghiKetQua(g, t.id, kqDiem([10, 10, 10, 10]))
  const pb = g.phienBan
  const kt = ketThucGiai(g, 5000)
  assert.equal(kt.ketThuc, 5000)
  assert.equal(kt.phienBan, pb + 1)
  for (const t of g0.lich.slice(-2)) assert.deepEqual(kt.ketQua[t.id].vang, nguoiCua(t))
  for (const r of xepHangNoiBo(kt)) assert.equal(r.tran, 3)
  assert.ok(xepHangNoiBo(kt).some((r) => r.vang > 0))
  assert.throws(() => ketThucGiai(kt, 6000))
})
