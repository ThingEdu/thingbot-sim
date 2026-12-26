import { test } from 'node:test'
import assert from 'node:assert/strict'
import { coCauMoDuoc, kiemTraCoCau } from './gate.ts'

const web = { tauri: false, host: 'tifa.thing.io.vn', search: '' }

test('coCauMoDuoc: chỉ web trên máy chủ TiFa (hoặc ?workshop=1) + mentor/admin', () => {
  assert.equal(coCauMoDuoc({ ...web, tauri: true }, { kind: 'mentor' }), false)
  assert.equal(coCauMoDuoc(web, { kind: 'mentor' }), true)
  assert.equal(coCauMoDuoc(web, { kind: 'admin' }), true)
  assert.equal(coCauMoDuoc(web, { kind: 'doi' }), false)
  assert.equal(coCauMoDuoc(web, {}), false)
  assert.equal(coCauMoDuoc(web, null), false)
  assert.equal(coCauMoDuoc({ tauri: false, host: 'localhost:5173', search: '' }, { kind: 'mentor' }), false)
  assert.equal(coCauMoDuoc({ tauri: false, host: 'localhost:5173', search: '?workshop=1' }, { kind: 'mentor' }), true)
  assert.equal(coCauMoDuoc({ tauri: false, host: 'localhost:5173', search: '?workshop=0' }, { kind: 'mentor' }), false)
})

test('kiemTraCoCau: gọi /api/toi cùng nguồn; 401 / lỗi mạng / hỏng JSON ⇒ false', async () => {
  const goi: { url: string; init?: RequestInit }[] = []
  const ok = (async (url: string, init?: RequestInit) => (goi.push({ url, init }), new Response(JSON.stringify({ kind: 'mentor', username: 'a' }), { status: 200 }))) as unknown as typeof fetch
  assert.equal(await kiemTraCoCau(ok, 'https://x.vn', web), true)
  assert.equal(goi[0].url, 'https://x.vn/api/toi')
  assert.equal(goi[0].init?.credentials, 'same-origin')
  const f401 = (async () => new Response('{}', { status: 401 })) as unknown as typeof fetch
  assert.equal(await kiemTraCoCau(f401, 'https://x.vn', web), false)
  const loi = (async () => { throw new Error('mạng') }) as unknown as typeof fetch
  assert.equal(await kiemTraCoCau(loi, 'https://x.vn', web), false)
  const hong = (async () => new Response('không phải json', { status: 200 })) as unknown as typeof fetch
  assert.equal(await kiemTraCoCau(hong, 'https://x.vn', web), false)
  // Sai môi trường ⇒ không gọi mạng.
  goi.length = 0
  assert.equal(await kiemTraCoCau(ok, 'https://x.vn', { tauri: true, host: 'tifa.thing.io.vn', search: '' }), false)
  assert.equal(goi.length, 0)
})
