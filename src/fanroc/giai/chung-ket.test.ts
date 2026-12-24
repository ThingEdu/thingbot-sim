import { test } from 'node:test'
import assert from 'node:assert/strict'
import { goiYChungKet, soDiTiep, soHostGoiY, vongBangXong, xemTruocChia } from './chung-ket.ts'
import type { BangCongKhai } from './types.ts'

const bangMau = (k: number, n: number, xong: boolean): BangCongKhai => {
  const doi = Array.from({ length: n }, (_, i) => ({ id: `b${k}d${i + 1}`, ten: `Đội ${i + 1}`, truong: '', tinh: '' }))
  const d = doi.map((x) => x.id)
  const tranDau = [{ id: 't1', luot: 1, do: [d[0], d[1]], xanh: [d[2], d[3]] }, { id: 't2', luot: 1, do: [d[4], d[5]], xanh: [d[6], d[7]] }]
  // Đội đứng sau trong danh sách được điểm cao hơn ⇒ xếp hạng ngược thứ tự nhập.
  const kq = (t: (typeof tranDau)[number]) => ({ maGui: t.id, diemTran: 50, heSo: 100, luc: 1, lanThi: 1, doi: Object.fromEntries([...t.do, ...t.xanh].map((id) => [id, { diem: 10 * Number(id.split('d')[1]), phat: 0 }])) })
  return { id: `b${k}`, ten: `Bảng ${k}`, tenHost: `Host ${k}`, doi, tranDau, ketQua: xong ? Object.fromEntries(tranDau.map((t) => [t.id, kq(t)])) : {}, capNhat: 1 } as unknown as BangCongKhai
}

test('soHostGoiY khớp máy chủ: ~25 đội mỗi Host, 1–4', () => {
  assert.deepEqual([8, 25, 26, 50, 51, 76, 100].map(soHostGoiY), [1, 1, 2, 2, 3, 4, 4])
})

test('xemTruocChia: chia đều, báo lỗi khi bảng dưới 8 hoặc trên 30 đội', () => {
  assert.deepEqual(xemTruocChia(61, 3), { co: [21, 20, 20] })
  assert.ok('loi' in xemTruocChia(30, 4))
  assert.ok('loi' in xemTruocChia(70, 2))
  assert.ok('loi' in xemTruocChia(7, 1))
})

test('vongBangXong: cần mọi bảng có lịch và đủ kết quả; bảng chung kết không tính', () => {
  assert.equal(vongBangXong([bangMau(1, 8, true), bangMau(2, 8, false)]).xong, false)
  const ck = { ...bangMau(3, 8, false), id: 'ck', loai: 'chung-ket' } as BangCongKhai
  assert.equal(vongBangXong([bangMau(1, 8, true), bangMau(2, 8, true), ck]).xong, true)
  const chua = { ...bangMau(2, 8, false), tranDau: [] }
  assert.deepEqual(vongBangXong([bangMau(1, 8, true), chua]).chuaLich, ['Bảng 2'])
})

test('goiYChungKet: đủ ≥ 8 đội, lấy đội đầu bảng xếp hạng của từng bảng', () => {
  assert.deepEqual([1, 2, 3, 4].map(soDiTiep), [8, 4, 3, 2])
  const g = goiYChungKet([bangMau(1, 10, true), bangMau(2, 10, true)])
  assert.deepEqual(g, ['b1d8', 'b1d7', 'b1d6', 'b1d5', 'b2d8', 'b2d7', 'b2d6', 'b2d5'])
})
