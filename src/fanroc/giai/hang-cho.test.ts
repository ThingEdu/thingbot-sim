import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HangCho, type ChoGui } from './hang-cho.ts'
import { GiaiApi, LoiApi, mayChu } from './api.ts'

const kvGia = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } }
const muc = (tranId: string, maGui: string): ChoGui => ({ giaiId: 'g', bangId: 'b1', tranId, luc: 1, kq: { maGui, doi: {}, diemTran: 1, heSo: 100 } })
const apiGia = (hanh: (tranId: string, maGui: string) => void) => {
  const da: string[] = []
  return { da, guiKetQua: async (_g: string, _b: string, tranId: string, kq: { maGui: string }) => { hanh(tranId, kq.maGui); da.push(kq.maGui) } }
}

test('mạng lỗi ⇒ giữ nguyên, có lỗi; mạng lại ⇒ gửi hết', async () => {
  const h = new HangCho(kvGia())
  h.them(muc('t1', 'a'))
  h.them(muc('t2', 'b'))
  const r = await h.day(apiGia(() => { throw new LoiApi('mất mạng', 0) }))
  assert.equal(r.daGui, 0)
  assert.notEqual(r.loi, null)
  assert.equal(h.ds().length, 2)
  const api = apiGia(() => {})
  assert.deepEqual(await h.day(api), { daGui: 2, loi: null, bo: [] })
  assert.deepEqual(api.da, ['a', 'b'])
  assert.equal(h.ds().length, 0)
})

test('400 ⇒ bỏ mục đó, đi tiếp; 401 ⇒ dừng, giữ', async () => {
  const h = new HangCho(kvGia())
  h.them(muc('t1', 'a'))
  h.them(muc('t2', 'b'))
  h.them(muc('t3', 'c'))
  const r = await h.day(apiGia((t) => { if (t === 't1') throw new LoiApi('đội lạ', 400); if (t === 't3') throw new LoiApi('hết phiên', 401) }))
  assert.equal(r.daGui, 1)
  assert.equal(r.bo.length, 1)
  assert.match(r.loi!, /hết phiên/)
  assert.deepEqual(h.ds().map((x) => x.tranId), ['t3'])
})

test('lưu bền: HangCho mới đọc lại thấy đủ; thi lại cùng tranId giữ cả hai theo thứ tự', async () => {
  const kv = kvGia()
  const h = new HangCho(kv)
  h.them(muc('t1', 'a'))
  h.them(muc('t1', 'b'))
  const h2 = new HangCho(kv)
  assert.deepEqual(h2.ds().map((x) => x.kq.maGui), ['a', 'b'])
  const api = apiGia(() => {})
  await h2.day(api)
  assert.deepEqual(api.da, ['a', 'b'])
})

test('GiaiApi: Bearer, lỗi mang status; mayChu', async () => {
  const goi: { url: string; init: RequestInit }[] = []
  const f = (async (url: string, init: RequestInit) => {
    goi.push({ url, init })
    if (url.endsWith('/api/dang-nhap')) return Response.json({ token: 'T', kind: 'mentor', username: 'h' })
    return Response.json({ error: 'Chỉ tài khoản Host' }, { status: 403 })
  }) as typeof fetch
  const api = new GiaiApi('https://x', null, f)
  await api.dangNhap('h', 'p')
  await assert.rejects(api.guiKetQua('g', 'b1', 't1', muc('t1', 'a').kq), (e: LoiApi) => e.status === 403 && /Host/.test(e.message))
  assert.equal((goi[1].init.headers as Record<string, string>).authorization, 'Bearer T')
  assert.equal(goi[1].init.method, 'PUT')
  assert.equal(mayChu({ host: 'tifa.thing.io.vn', origin: 'https://tifa.thing.io.vn', search: '' }), 'https://tifa.thing.io.vn')
  assert.equal(mayChu({ host: 'tauri.localhost', origin: 'http://tauri.localhost', search: '?maychu=http://127.0.0.1:9/' }), 'http://127.0.0.1:9')
  assert.equal(mayChu({ host: 'tauri.localhost', origin: 'http://tauri.localhost', search: '' }), 'https://tifa.thing.io.vn')
})
