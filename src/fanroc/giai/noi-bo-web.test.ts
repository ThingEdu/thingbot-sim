import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ghiKetQua, taoGiaiNoiBo, type KetQuaTran } from './noi-bo-giai.ts'
import { apiNoiBoWeb, dongLichWeb, dongXepHangWeb, idTuHash } from './noi-bo-web.ts'

const g0 = taoGiaiNoiBo({ ten: 'Giải', cach: 'lan', kieu: '1v1', ai: { bat: true, muc: 'medium' }, nguoi: ['An', 'Bình', 'Chi', 'Dũng'], tranMoiNguoi: 2, seed: 3, id: 'abcdefghij', now: 1 })
const kq = (vang: number[]): Omit<KetQuaTran, 'lanThi'> => ({ ghe: [{ diem: 10, phat: 0 }, { diem: 20, phat: 0 }, { diem: 0, phat: 0 }, { diem: 0, phat: 0 }], diemTran: 20, heSo: 100, vang, luc: 5 })

test('idTuHash: chỉ nhận #noi-bo/<10 ký tự a-z0-9>', () => {
  assert.equal(idTuHash('#noi-bo/abcdefghij'), 'abcdefghij')
  assert.equal(idTuHash('#noi-bo/abc'), null)
  assert.equal(idTuHash('#noi-bo/abcdefghij/x'), null)
  assert.equal(idTuHash(''), null)
})

test('dongLichWeb: chưa thi ⇒ không có kết quả, ghế có nhãn', () => {
  const t = g0.lich[0]
  const d = dongLichWeb(g0, t)
  assert.equal(d.luot, t.luot)
  assert.equal(d.ghe.length, 4)
  assert.equal(d.ketQua, null)
  assert.ok(d.ghe.some((s) => s.includes('An') || s.includes('Robot') || s === '—'))
})

test('dongLichWeb: có kết quả ⇒ điểm trận + dấu vắng', () => {
  const t = g0.lich[0]
  const g = ghiKetQua(g0, t.id, kq([1]))
  const d = dongLichWeb(g, g.lich[0])
  assert.match(d.ketQua!, /20/)
  assert.match(d.ketQua!, /vắng/)
  assert.ok(d.ketQua!.includes(g.nguoi[1]))
  const khong = dongLichWeb(ghiKetQua(g0, t.id, kq([])), t)
  assert.doesNotMatch(khong.ketQua!, /vắng/)
})

test('dongXepHangWeb: giữ nguyên số của máy chủ, đúng thứ tự cột', () => {
  const x = { nguoi: 0, ten: 'An', hang: 1, tong: 55, tran: 3, vang: 1, caoNhat: 30, boc: false }
  assert.deepEqual(dongXepHangWeb(x), ['1', 'An', '55', '3', '1', '30'])
  assert.equal(dongXepHangWeb({ ...x, boc: true })[0], '1*')
  // Tên có ký tự HTML đi qua nguyên văn (phần DOM dùng textContent).
  assert.equal(dongXepHangWeb({ ...x, ten: '<b>An</b>' })[1], '<b>An</b>')
})

test('idTuHash: từ chối id sai (hoa, ký tự lạ, quá dài, tiền tố khác)', () => {
  for (const h of ['#noi-bo/ABCDEFGHIJ', '#noi-bo/abcdefghi!', '#noi-bo/abcdefghijk', '#giai/abcdefghij', 'noi-bo/abcdefghij', '#noi-bo/']) assert.equal(idTuHash(h), null, h)
})

test('apiNoiBoWeb: gọi cùng nguồn (đường dẫn tương đối), cookie phiên, không Bearer', async () => {
  const goi: { url: string; init: RequestInit }[] = []
  const f = (async (url: string, init: RequestInit) => {
    goi.push({ url, init })
    return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } })
  }) as unknown as typeof fetch
  const api = apiNoiBoWeb(f)
  await api.dsNoiBo()
  await api.xemNoiBo('abcdefghij')
  assert.deepEqual(goi.map((x) => x.url), ['/api/noi-bo', '/api/noi-bo/abcdefghij'])
  assert.ok(goi.every((x) => x.init.credentials === 'same-origin' && !(x.init.headers as Record<string, string>).authorization))
})
