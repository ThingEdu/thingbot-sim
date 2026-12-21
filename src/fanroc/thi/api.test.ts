import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canTaiPhong, ThiApi } from './api.ts'
import { LoiApi } from '../giai/api.ts'

type Goi = { url: string; init: RequestInit }
const fGia = (status: number, body: unknown, ghi: Goi[] = []) => (async (url: string, init: RequestInit) => {
  ghi.push({ url, init })
  return new Response(JSON.stringify(body), { status })
}) as unknown as typeof fetch

test('ThiApi.nhan gửi proto 1 và Bearer', async () => {
  const ghi: Goi[] = []
  const api = new ThiApi('http://s', 'tok', fGia(200, { doiId: 'd1' }, ghi))
  await api.nhan('l 1', 'd/1', true)
  assert.equal(ghi[0].url, 'http://s/api/thi/l%201/doi/d%2F1/nhan')
  assert.equal(ghi[0].init.method, 'POST')
  assert.deepEqual(JSON.parse(ghi[0].init.body as string), { ep: true, proto: 1 })
  assert.equal((ghi[0].init.headers as Record<string, string>).authorization, 'Bearer tok')
})

test('đường dẫn và thân các lệnh còn lại', async () => {
  const ghi: Goi[] = []
  const api = new ThiApi('http://s', null, fGia(200, {}, ghi))
  await api.dangNhap('u', 'p', 'm1')
  await api.ds()
  await api.vao('a', 'b')
  await api.guiLan('a', 'b', { maLan: 'x', nv: 0, sao: 1, giay: 2, program: null })
  await api.guiLai('a', 'b', { maLuot: 'y', k: 0, batDauGiay: 0, viec: [], banGhi: {} as never })
  await api.nhip('a', 'b', 'cho', 3)
  assert.deepEqual(ghi.map((g) => `${g.init.method ?? 'GET'} ${g.url}`), [
    'POST http://s/api/dang-nhap', 'GET http://s/api/thi', 'GET http://s/api/thi/a/doi/b',
    'POST http://s/api/thi/a/doi/b/lan', 'POST http://s/api/thi/a/doi/b/lai', 'POST http://s/api/thi/a/doi/b/nhip',
  ])
  assert.deepEqual(JSON.parse(ghi[0].init.body as string), { username: 'u', password: 'p', may: 'm1' })
  assert.deepEqual(JSON.parse(ghi[5].init.body as string), { trangThai: 'cho', k: 3 })
})

test('đăng nhập lưu token cho các lệnh sau', async () => {
  const ghi: Goi[] = []
  const api = new ThiApi('http://s', null, fGia(200, { token: 'T', kind: 'mentor', username: 'u' }, ghi))
  await api.dangNhap('u', 'p', 'm')
  await api.ds()
  assert.equal((ghi[1].init.headers as Record<string, string>).authorization, 'Bearer T')
})

test('lỗi 409 mang why từ thân lỗi', async () => {
  const api = new ThiApi('http://s', 't', fGia(409, { error: 'Máy khác đang giữ', why: 'may-khac' }))
  await assert.rejects(api.vao('a', 'b'), (e: LoiApi) => e.status === 409 && e.why === 'may-khac' && e.message === 'Máy khác đang giữ')
})

test('canTaiPhong: Cộng giờ (ketThuc của nhịp khác lượt đang giữ) ⇒ tải lại ngay, không đợi bảng cũ 30 s', () => {
  const l = { trangThai: 'dangThi' as const, ketThuc: 1000 }
  assert.equal(canTaiPhong({ gioMayChu: 0, trangThai: 'dangThi', ketThuc: 1000 }, l, true, 0, 5000, 30_000), false)
  assert.equal(canTaiPhong({ gioMayChu: 0, trangThai: 'dangThi', ketThuc: 61_000 }, l, true, 0, 5000, 30_000), true)
  // Máy chủ cũ chưa trả ketThuc: như trước.
  assert.equal(canTaiPhong({ gioMayChu: 0, trangThai: 'dangThi' }, l, true, 0, 5000, 30_000), false)
  assert.equal(canTaiPhong({ gioMayChu: 0, trangThai: 'dangThi' }, l, true, 0, 30_000, 30_000), true)
  // Đổi trạng thái / chưa có đề.
  assert.equal(canTaiPhong({ gioMayChu: 0, trangThai: 'het', ketThuc: 1000 }, l, true, 0, 1, 30_000), true)
  assert.equal(canTaiPhong({ gioMayChu: 0, trangThai: 'dangThi', ketThuc: 1000 }, l, false, 0, 1, 30_000), true)
  assert.equal(canTaiPhong({ gioMayChu: 0, trangThai: 'cho' }, { trangThai: 'cho' }, false, 0, 1, 30_000), false)
})
