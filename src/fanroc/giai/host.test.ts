import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gheDoi, ketQuaTuTran, lichBang, trangThaiTran } from './host.ts'
import type { BangCongKhai } from './types.ts'

const ids = (n: number) => Array.from({ length: n }, (_, i) => `d${i + 1}`)

test('lichBang: mỗi lượt một trận, 4 đội khác nhau, đủ số trận mỗi đội', () => {
  for (const n of [8, 13, 30]) {
    const l = lichBang(ids(n), 4, 7)
    assert.equal(new Set(l.map((t) => t.luot)).size, l.length)
    assert.equal(new Set(l.map((t) => t.id)).size, l.length)
    for (const t of l) assert.equal(new Set([...t.do, ...t.xanh]).size, 4)
    const dem = new Map<string, number>()
    for (const t of l) for (const d of [...t.do, ...t.xanh]) dem.set(d, (dem.get(d) ?? 0) + 1)
    assert.equal(dem.size, n)
    for (const v of dem.values()) assert.ok(v >= 4 && v <= 5, `n=${n}: ${v}`)
  }
})

test('ketQuaTuTran: ghế [Đỏ0, Xanh0, Đỏ1, Xanh1] → đúng đội, số làm tròn không âm', () => {
  const t = { id: 't-1', luot: 1, do: ['d1', 'd2'], xanh: ['d3', 'd4'] } as const
  assert.deepEqual(gheDoi({ ...t, do: ['d1', 'd2'], xanh: ['d3', 'd4'] }), ['d1', 'd3', 'd2', 'd4'])
  const kq = ketQuaTuTran({ ...t, do: ['d1', 'd2'], xanh: ['d3', 'd4'] }, [{ score: 100.4, penalty: 0 }, { score: 40, penalty: 5 }, { score: 90, penalty: 0 }, { score: -3, penalty: 10 }], 150, 125, '  ', 'm1')
  assert.deepEqual(kq.doi, { d1: { diem: 100, phat: 0 }, d3: { diem: 40, phat: 5 }, d2: { diem: 90, phat: 0 }, d4: { diem: 0, phat: 10 } })
  assert.equal(kq.ghiChu, undefined)
  assert.equal(kq.maGui, 'm1')
  assert.equal(kq.heSo, 125)
  assert.equal(ketQuaTuTran({ ...t, do: ['d1', 'd2'], xanh: ['d3', 'd4'] }, [0, 0, 0, 0].map(() => ({ score: 0, penalty: 0 })), -3, 100, '', 'm2').diemTran, -3)
})

test('trangThaiTran: chờ gửi > đã xác nhận > chưa thi', () => {
  const b = { id: 'b1', ketQua: { 't-1': { lanThi: 2 } } } as unknown as BangCongKhai
  assert.deepEqual(trangThaiTran(b, 't-1', [], 'g'), { kind: 'xong', lanThi: 2 })
  assert.deepEqual(trangThaiTran(b, 't-2', [], 'g'), { kind: 'chua' })
  const cho = [{ giaiId: 'g', bangId: 'b1', tranId: 't-1', luc: 1, kq: { maGui: 'x', doi: {}, diemTran: 0, heSo: 100 } }]
  assert.deepEqual(trangThaiTran(b, 't-1', cho, 'g'), { kind: 'cho' })
  assert.deepEqual(trangThaiTran(b, 't-1', cho, 'khac'), { kind: 'xong', lanThi: 2 })
})
