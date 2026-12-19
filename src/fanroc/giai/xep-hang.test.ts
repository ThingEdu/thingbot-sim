import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rankCore } from '../tournament.ts'
import { playedCuaBang, xepHangBang } from './xep-hang.ts'
import type { BangCongKhai, KetQuaDau } from './types.ts'

const doi = Array.from({ length: 8 }, (_, i) => ({ id: `d${i + 1}`, ten: `Đội ${i + 1}`, truong: '', tinh: '' }))
const tranDau = [
  { id: 't1', luot: 1, do: ['d1', 'd2'], xanh: ['d3', 'd4'] },
  { id: 't2', luot: 1, do: ['d5', 'd6'], xanh: ['d7', 'd8'] },
  { id: 't3', luot: 2, do: ['d1', 'd3'], xanh: ['d5', 'd7'] },
  { id: 't4', luot: 2, do: ['d2', 'd4'], xanh: ['d6', 'd8'] },
] as BangCongKhai['tranDau']
const kq = (diem: Record<string, number>): KetQuaDau => ({
  maGui: 'x', diemTran: 100, heSo: 120, ghiChu: '', luc: 1, lanThi: 1, lichSu: [],
  doi: Object.fromEntries(Object.entries(diem).map(([k, v]) => [k, { diem: v, phat: 0 }])),
})
const bang = (ketQua: Record<string, KetQuaDau>): BangCongKhai => ({ id: 'b1', ten: 'Sân A', coHost: true, doi, tranDau, ketQua, capNhat: 1 })

test('bảng 8 đội 2 trận có kết quả ⇒ tạm tính, đội thắng đứng đầu', () => {
  const s = xepHangBang(bang({ t1: kq({ d1: 200, d2: 150, d3: 40, d4: 40 }), t2: kq({ d5: 60, d6: 60, d7: 30, d8: 30 }) }))
  assert.equal(s[0].id, 'd1')
  assert.equal(s[0].provisional, true)
  assert.equal(s.length, 8)
})

test('đủ kết quả ⇒ không tạm tính, khớp rankCore gọi tay', () => {
  const b = bang({
    t1: kq({ d1: 200, d2: 150, d3: 40, d4: 40 }), t2: kq({ d5: 60, d6: 60, d7: 30, d8: 30 }),
    t3: kq({ d1: 10, d3: 90, d5: 70, d7: 20 }), t4: kq({ d2: 15, d4: 25, d6: 35, d8: 45 }),
  })
  const s = xepHangBang(b, 3)
  assert.equal(s[0].provisional, false)
  assert.deepEqual(s, rankCore(3, doi.map((d) => d.id), playedCuaBang(b), false))
})

test('kết quả của đội lạ bị bỏ qua; chưa có lịch ⇒ tạm tính', () => {
  const p = playedCuaBang(bang({ t1: kq({ d1: 1, d2: 2, d3: 3, d4: 4, d9: 999 }) }))
  assert.deepEqual(Object.keys(p[0]!.teams).sort(), ['d1', 'd2', 'd3', 'd4'])
  assert.equal(p[1], null)
  assert.equal(xepHangBang({ ...bang({}), tranDau: [] })[0].provisional, true)
})
