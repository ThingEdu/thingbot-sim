// Kiểm thử API giải đấu ảo trên cổng TiFa web: Notebook giả, không gọi mạng thật.
import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtemp, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeGate } from './server.mjs'

const ACCOUNTS = {
  'doi1@lang.vn': { kind: 'mentor', username: 'doi1@lang.vn' },
  'host1@lang.vn': { kind: 'mentor', username: 'host1@lang.vn' },
  'host2@lang.vn': { kind: 'mentor', username: 'host2@lang.vn' },
  'boss@lang.vn': { kind: 'admin', username: 'boss' },
}
const fakeFetch = async (url, init = {}) => {
  if (url.endsWith('/api/auth/login')) {
    const b = JSON.parse(init.body)
    const name = b.mode === 'adult' ? b.email : b.login
    if (!ACCOUNTS[name] || b.password !== 'dung') return new Response('{}', { status: 401 })
    return new Response('{}', { status: 200, headers: { 'set-cookie': `tn_session=${encodeURIComponent(name)}; Path=/` } })
  }
  const name = decodeURIComponent(/tn_session=([^;]+)/.exec(init.headers.cookie)[1])
  return Response.json(ACCOUNTS[name])
}

async function start(opts = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'tifa-giai-'))
  await mkdir(join(dir, 'site', 'assets'), { recursive: true })
  await writeFile(join(dir, 'site', 'index.html'), '<html><body>game</body></html>')
  await writeFile(join(dir, 'site', 'giai.html'), '<html><body>TRANG GIẢI</body></html>')
  const gate = makeGate({ root: join(dir, 'site'), secret: 's'.repeat(40), fetchImpl: fakeFetch, giaiDir: join(dir, 'giai'), ...opts })
  const conns = new Set()
  const srv = http.createServer((q, s) => gate.handle(q, s))
  srv.on('connection', (c) => { conns.add(c); c.on('close', () => conns.delete(c)) })
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${srv.address().port}`
  return { base, close: () => { for (const c of conns) c.destroy(); srv.close() } }
}

async function dangNhap(base, u) {
  const r = await fetch(`${base}/api/dang-nhap`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u, password: 'dung' }) })
  assert.equal(r.status, 200)
  const j = await r.json()
  return { token: j.token, cookie: /tifa_s=[^;]+/.exec(r.headers.get('set-cookie'))[0] }
}
const bearer = (t) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' })
const doiN = (n) => Array.from({ length: n }, (_, i) => ({ ten: `Đội ${i + 1}`, truong: 'THCS A' }))
const GIAI = {
  ten: 'FanRoc Hà Nội', vung: 'Hà Nội',
  bang: [{ ten: 'Sân Tạ Quang Bửu', host: 'host1@lang.vn', doi: doiN(8) }, { ten: 'Sân Nguyễn Trãi', host: 'host2@lang.vn', doi: doiN(8) }],
}
const LICH = [{ id: 't1', luot: 1, do: ['d1', 'd2'], xanh: ['d3', 'd4'] }]
const KQ = (maGui) => ({ maGui, diemTran: 90, heSo: 110, doi: { d1: { diem: 90, phat: 0 }, d2: { diem: 90, phat: 0 }, d3: { diem: 40, phat: 5 }, d4: { diem: 40, phat: 5 } } })

async function taoGiaiMau(base) {
  const boss = await dangNhap(base, 'boss@lang.vn')
  const r = await fetch(`${base}/api/giai`, { method: 'POST', headers: bearer(boss.token), body: JSON.stringify(GIAI) })
  assert.equal(r.status, 201)
  return (await r.json()).id
}

/** Mở SSE, trả { nhan: Promise<chuỗi đã nhận khi gặp 'event: doi'>, dong, status }. */
async function moSse(url, cookie) {
  const ac = new AbortController()
  const r = await fetch(url, { headers: { cookie }, signal: ac.signal })
  let buf = ''
  const reader = r.body?.getReader()
  const ketThuc = (async () => {
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) return 'dong'
        buf += new TextDecoder().decode(value)
        if (buf.includes('event: doi')) return 'doi'
      }
    } catch { return 'huy' }
  })()
  return { status: r.status, ketThuc, huy: () => ac.abort() }
}
const trongVong = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(() => ok('het-gio'), ms))])

test('admin tạo giải; mentor tạo → 403; chưa đăng nhập → 401', async () => {
  const s = await start()
  try {
    const id = await taoGiaiMau(s.base)
    assert.match(id, /^[a-z0-9]{10}$/)
    const m = await dangNhap(s.base, 'doi1@lang.vn')
    assert.equal((await fetch(`${s.base}/api/giai`, { method: 'POST', headers: bearer(m.token), body: JSON.stringify(GIAI) })).status, 403)
    assert.equal((await fetch(`${s.base}/api/giai`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(GIAI) })).status, 401)
    const loi = await fetch(`${s.base}/api/giai`, { method: 'POST', headers: bearer((await dangNhap(s.base, 'boss@lang.vn')).token), body: JSON.stringify({ ...GIAI, bang: [{ ...GIAI.bang[0], doi: doiN(31) }] }) })
    assert.equal(loi.status, 400)
    assert.match((await loi.json()).error, /8–30/)
  } finally { s.close() }
})

test('host đặt lịch + gửi kết quả bằng Bearer (không cookie); host bảng khác → 403', async () => {
  const s = await start()
  try {
    const id = await taoGiaiMau(s.base)
    const h1 = await dangNhap(s.base, 'host1@lang.vn')
    const h2 = await dangNhap(s.base, 'host2@lang.vn')
    const cuaToi = await (await fetch(`${s.base}/api/giai/${id}/cua-toi`, { headers: bearer(h1.token) })).json()
    assert.deepEqual(cuaToi.bangHost, ['b1'])
    assert.equal((await fetch(`${s.base}/api/giai/${id}/bang/b1/lich`, { method: 'PUT', headers: bearer(h2.token), body: JSON.stringify({ tranDau: LICH }) })).status, 403)
    assert.equal((await fetch(`${s.base}/api/giai/${id}/bang/b1/lich`, { method: 'PUT', headers: bearer(h1.token), body: JSON.stringify({ tranDau: LICH }) })).status, 200)
    const r1 = await fetch(`${s.base}/api/giai/${id}/bang/b1/ket-qua/t1`, { method: 'PUT', headers: bearer(h1.token), body: JSON.stringify(KQ('a')) })
    assert.deepEqual(await r1.json(), { ok: true, lanThi: 1 })
    const r2 = await fetch(`${s.base}/api/giai/${id}/bang/b1/ket-qua/t1`, { method: 'PUT', headers: bearer(h1.token), body: JSON.stringify(KQ('b')) })
    assert.deepEqual(await r2.json(), { ok: true, lanThi: 2 })
    assert.equal((await fetch(`${s.base}/api/giai/${id}/bang/b1/ket-qua/t1`, { method: 'PUT', headers: bearer(h2.token), body: JSON.stringify(KQ('c')) })).status, 403)
    const boss = await dangNhap(s.base, 'boss@lang.vn')
    assert.equal((await fetch(`${s.base}/api/giai/${id}/bang/b1/ket-qua/t1`, { method: 'PUT', headers: bearer(boss.token), body: JSON.stringify(KQ('d')) })).status, 403)
  } finally { s.close() }
})

test('chưa đăng nhập: API giải 401, trang giải chuyển sang đăng nhập', async () => {
  const s = await start()
  try {
    const id = await taoGiaiMau(s.base)
    for (const p of ['/api/giai', `/api/giai/${id}`, `/api/giai/${id}/su-kien`]) {
      assert.equal((await fetch(s.base + p)).status, 401, p)
    }
    const r = await fetch(`${s.base}/giai/${id}`, { redirect: 'manual' })
    assert.equal(r.status, 302)
    assert.equal(r.headers.get('location'), `/dang-nhap?tiep=${encodeURIComponent('/giai/' + id)}`)
    assert.equal((await fetch(`${s.base}/`, { redirect: 'manual' })).status, 302)
  } finally { s.close() }
})

test('mentor thường xem giải: 200, không chứa "@"; /giai/:id trả trang giải', async () => {
  const s = await start()
  try {
    const id = await taoGiaiMau(s.base)
    const m = await dangNhap(s.base, 'doi1@lang.vn')
    const r = await fetch(`${s.base}/api/giai/${id}`, { headers: { cookie: m.cookie } })
    assert.equal(r.status, 200)
    const t = await r.text()
    assert.ok(!t.includes('@'), t)
    assert.equal(JSON.parse(t).bang.length, 2)
    const ds = await (await fetch(`${s.base}/api/giai`, { headers: { cookie: m.cookie } })).json()
    assert.equal(ds[0].id, id)
    const page = await fetch(`${s.base}/giai/${id}`, { headers: { cookie: m.cookie } })
    assert.match(await page.text(), /TRANG GIẢI/)
  } finally { s.close() }
})

test('CORS: OPTIONS từ tauri://localhost → 204 kèm allow-origin; origin lạ → không có', async () => {
  const s = await start()
  try {
    const r = await fetch(`${s.base}/api/giai`, { method: 'OPTIONS', headers: { origin: 'tauri://localhost' } })
    assert.equal(r.status, 204)
    assert.equal(r.headers.get('access-control-allow-origin'), 'tauri://localhost')
    assert.match(r.headers.get('access-control-allow-headers'), /authorization/)
    const r2 = await fetch(`${s.base}/api/giai`, { method: 'OPTIONS', headers: { origin: 'https://ke-xau.vn' } })
    assert.equal(r2.headers.get('access-control-allow-origin'), null)
  } finally { s.close() }
})

test('SSE: host gửi kết quả ⇒ người xem nhận "event: doi" trong 2 s', async () => {
  const s = await start()
  try {
    const id = await taoGiaiMau(s.base)
    const h1 = await dangNhap(s.base, 'host1@lang.vn')
    await fetch(`${s.base}/api/giai/${id}/bang/b1/lich`, { method: 'PUT', headers: bearer(h1.token), body: JSON.stringify({ tranDau: LICH }) })
    const m = await dangNhap(s.base, 'doi1@lang.vn')
    const sse = await moSse(`${s.base}/api/giai/${id}/su-kien`, m.cookie)
    assert.equal(sse.status, 200)
    await fetch(`${s.base}/api/giai/${id}/bang/b1/ket-qua/t1`, { method: 'PUT', headers: bearer(h1.token), body: JSON.stringify(KQ('a')) })
    assert.equal(await trongVong(sse.ketThuc, 2000), 'doi')
    sse.huy()
  } finally { s.close() }
})

test('SSE chống quá tải: cùng phiên mở kết nối 2 ⇒ kết nối 1 đóng; vượt trần ⇒ 503', async () => {
  const s = await start({ sseMax: 2 })
  try {
    const id = await taoGiaiMau(s.base)
    const a = await dangNhap(s.base, 'doi1@lang.vn')
    const a1 = await moSse(`${s.base}/api/giai/${id}/su-kien`, a.cookie)
    const a2 = await moSse(`${s.base}/api/giai/${id}/su-kien`, a.cookie)
    assert.equal(a2.status, 200)
    assert.equal(await trongVong(a1.ketThuc, 2000), 'dong')
    const b = await dangNhap(s.base, 'host1@lang.vn')
    const b1 = await moSse(`${s.base}/api/giai/${id}/su-kien`, b.cookie)
    assert.equal(b1.status, 200)
    const c = await dangNhap(s.base, 'host2@lang.vn')
    const c1 = await moSse(`${s.base}/api/giai/${id}/su-kien`, c.cookie)
    assert.equal(c1.status, 503)
    a2.huy(); b1.huy()
  } finally { s.close() }
})

test('Bearer cũ bị đẩy ra khi tài khoản đăng nhập máy khác → 401', async () => {
  const s = await start()
  try {
    const id = await taoGiaiMau(s.base)
    const cu = await dangNhap(s.base, 'host1@lang.vn')
    await dangNhap(s.base, 'host1@lang.vn')
    const r = await fetch(`${s.base}/api/giai/${id}/cua-toi`, { headers: bearer(cu.token) })
    assert.equal(r.status, 401)
    assert.equal((await r.json()).why, 'khac-may')
  } finally { s.close() }
})

test('thân quá 256 KB → 413; giải lạ → 404', async () => {
  const s = await start()
  try {
    const boss = await dangNhap(s.base, 'boss@lang.vn')
    const r = await fetch(`${s.base}/api/giai`, { method: 'POST', headers: bearer(boss.token), body: 'x'.repeat(300 * 1024) }).catch(() => null)
    if (r) assert.equal(r.status, 413)
    assert.equal((await fetch(`${s.base}/api/giai/zzzzzzzzzz`, { headers: bearer(boss.token) })).status, 404)
  } finally { s.close() }
})
