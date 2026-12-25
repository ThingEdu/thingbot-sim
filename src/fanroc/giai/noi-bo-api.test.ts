import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GiaiApi, LoiApi } from './api.ts'
import { taoGiaiNoiBo, xepHangNoiBo } from './noi-bo-giai.ts'

const giai = () => taoGiaiNoiBo({ ten: 'Giải thử', cach: 'mot-may', kieu: '1v1', ai: { bat: true, muc: 'medium' }, nguoi: ['An', 'Bình', 'Chi'], tranMoiNguoi: 2, seed: 7, id: 'abcdefghij', now: 1000 })

type Goi = { url: string; init: RequestInit }
function giaF(status: number, body: unknown, goi: Goi[] = []): typeof fetch {
  return (async (url: string, init: RequestInit) => {
    goi.push({ url, init })
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  }) as unknown as typeof fetch
}

test('luuNoiBo: PUT /api/noi-bo/<id> có Bearer, thân có xepHang + ungDung, không gửi daLuu', async () => {
  const goi: Goi[] = []
  const api = new GiaiApi('http://x', 'tok', giaF(200, { phienBan: 3, luc: 99 }, goi))
  const g = giai()
  const r = await api.luuNoiBo(g, 'tifa-1.0.0')
  assert.deepEqual(r, { phienBan: 3, luc: 99 })
  assert.equal(goi[0].url, 'http://x/api/noi-bo/abcdefghij')
  assert.equal(goi[0].init.method, 'PUT')
  assert.equal((goi[0].init.headers as Record<string, string>).authorization, 'Bearer tok')
  const than = JSON.parse(goi[0].init.body as string)
  assert.equal(than.ungDung, 'tifa-1.0.0')
  assert.equal(than.id, g.id)
  assert.deepEqual(than.xepHang, xepHangNoiBo(g))
  assert.ok(!('daLuu' in than))
})

test('luuNoiBo: 401 ⇒ LoiApi status 401; lỗi mạng ⇒ LoiApi status 0', async () => {
  const a401 = new GiaiApi('http://x', 'tok', giaF(401, { error: 'Cần đăng nhập Thing Notebook.' }))
  await assert.rejects(() => a401.luuNoiBo(giai(), 'v'), (e: unknown) => e instanceof LoiApi && e.status === 401)
  const mang = new GiaiApi('http://x', 'tok', (async () => { throw new TypeError('fail') }) as unknown as typeof fetch)
  await assert.rejects(() => mang.luuNoiBo(giai(), 'v'), (e: unknown) => e instanceof LoiApi && e.status === 0)
})

test('dsNoiBo / xemNoiBo: GET đúng đường dẫn', async () => {
  const goi: Goi[] = []
  const api = new GiaiApi('http://x', 'tok', giaF(200, [{ id: 'abcdefghij' }], goi))
  assert.deepEqual(await api.dsNoiBo(), [{ id: 'abcdefghij' }])
  await api.xemNoiBo('abcdefghij')
  assert.deepEqual(goi.map((g) => g.url), ['http://x/api/noi-bo', 'http://x/api/noi-bo/abcdefghij'])
})
