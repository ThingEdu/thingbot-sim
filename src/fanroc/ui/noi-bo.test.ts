import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chayTrenHost, kiemSoBan, nhanGhe } from './noi-bo.ts'
import { taoGiaiNoiBo, type GiaiNoiBo } from '../giai/noi-bo-giai.ts'
import type { TranNoiBo } from '../giai/noi-bo.ts'

const tao = (o: Partial<Parameters<typeof taoGiaiNoiBo>[0]> = {}): GiaiNoiBo =>
  taoGiaiNoiBo({ ten: 'G', cach: 'lan', kieu: '2v2', ai: { bat: true, muc: 'hard' }, nguoi: ['An', 'Bình', 'Cúc', 'Dũng', 'Em'], tranMoiNguoi: 1, seed: 1, id: 'abcdefghij', now: 1, ...o })
const tran = (ghe: TranNoiBo['ghe'], daBu: number[] = []): TranNoiBo => ({ id: 't1-1', luot: 1, ghe, daBu })
const N = (nguoi: number) => ({ nguoi })
const T2V2 = tran([N(0), N(1), N(2), N(3)])

test('nhanGhe: người, robot máy theo mức, ghế trống, đá bù', () => {
  const g = tao()
  const t = tran([N(0), { ai: true }, { trong: true }, N(1)], [1])
  assert.equal(nhanGhe(g, t, 0), 'An')
  assert.equal(nhanGhe(g, t, 1), '🤖 Robot máy · Khó')
  assert.equal(nhanGhe(g, t, 2), '—')
  assert.equal(nhanGhe(g, t, 3), 'Bình (đá bù)')
})

test('kiemSoBan: 2v2 cần 2 bạn ở mỗi máy', () => {
  const g = tao()
  assert.equal(kiemSoBan(g, T2V2, [0, 1, 2, 3], 2, 2), null)
  assert.equal(kiemSoBan(g, T2V2, [0, 1, 2, 3], 2, 1), 'Trận này máy trạm cần 2 bạn — vào ⚙ › Hai bạn chơi')
  assert.equal(kiemSoBan(g, T2V2, [0, 1, 2, 3], 1, 2), 'Trận này máy Host cần 2 bạn — vào ⚙ › Hai bạn chơi')
})

test('kiemSoBan: vắng 1 bạn Xanh ⇒ máy trạm cần 1; chưa có máy trạm ⇒ null', () => {
  const g = tao()
  assert.equal(kiemSoBan(g, T2V2, [0, 1, 2], 2, 2), 'Trận này máy trạm cần 1 bạn — vào ⚙ › tắt Hai bạn chơi')
  assert.equal(kiemSoBan(g, T2V2, [0, 1, 2], 2, 1), null)
  assert.equal(kiemSoBan(g, T2V2, [0, 1, 2, 3], 2, null), null)
  assert.equal(kiemSoBan(g, tran([N(0), N(1), { ai: true }, { ai: true }]), [0, 1], 2, 1), 'Trận này máy Host cần 1 bạn — vào ⚙ › tắt Hai bạn chơi')
})

test('kiemSoBan: không còn bạn Xanh ⇒ không đòi máy trạm', () => {
  const g = tao()
  const t = tran([N(0), { ai: true }, { ai: true }, { ai: true }])
  assert.equal(kiemSoBan(g, t, [0], 1, 2), null)
  assert.equal(kiemSoBan(g, t, [0], 1, 1), null)
})

test('chayTrenHost', () => {
  const g = tao()
  assert.equal(chayTrenHost(g, tran([N(0), { ai: true }, { ai: true }, { ai: true }]), [0]), true) // 2v2 r=1
  assert.equal(chayTrenHost(g, T2V2, [0, 1, 2]), false)
  assert.equal(chayTrenHost(g, T2V2, [0, 2]), true) // cả hai bạn Xanh vắng
  const g1 = tao({ kieu: '1v1' })
  const t1 = tran([N(0), N(1), { ai: true }, { ai: true }])
  assert.equal(chayTrenHost(g1, t1, [0]), true) // bạn Xanh vắng
  assert.equal(chayTrenHost(g1, t1, [0, 1]), false)
  assert.equal(chayTrenHost(tao({ cach: 'mot-may', kieu: '1v1' }), t1, [0]), false)
  assert.equal(chayTrenHost(tao({ cach: 'mot-may', kieu: '1v1' }), t1, [0, 1]), false)
})
