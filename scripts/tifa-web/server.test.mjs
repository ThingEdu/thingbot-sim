// Phép thử cổng đăng nhập TiFa web: Notebook giả (không gọi mạng thật).
import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtemp, writeFile, mkdir, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeGate } from './server.mjs'

const SECRET = 'x'.repeat(40)
const ACCOUNTS = {
  'doi1@lang.vn': { pw: 'dung', kind: 'mentor', username: 'doi1@lang.vn' },
  'boss@lang.vn': { pw: 'dung', kind: 'admin', username: 'boss' },
  hocsinh: { pw: 'dung', kind: 'student', username: 'hocsinh' },
}

/** Notebook giả: /api/auth/login trả cookie tn_session=<tên>, /api/auth/me đọc lại. */
const fakeFetch = async (url, init = {}) => {
  if (url.endsWith('/api/auth/login')) {
    const b = JSON.parse(init.body)
    const name = b.mode === 'adult' ? b.email : b.login
    const a = ACCOUNTS[name]
    if (!a || a.pw !== b.password) return new Response('{}', { status: 401 })
    return new Response('{}', { status: 200, headers: { 'set-cookie': `tn_session=${encodeURIComponent(name)}; Path=/` } })
  }
  if (url.endsWith('/api/auth/me')) {
    const name = decodeURIComponent(/tn_session=([^;]+)/.exec(init.headers.cookie)[1])
    const a = ACCOUNTS[name]
    return Response.json({ kind: a.kind, username: a.username })
  }
  throw new Error('url lạ ' + url)
}

async function start() {
  const dir = await mkdtemp(join(tmpdir(), 'tifa-gate-'))
  await mkdir(join(dir, 'site', 'assets'), { recursive: true })
  await writeFile(join(dir, 'site', 'index.html'), '<html><title>ThingBot FanRoc Challenge</title><body></body></html>')
  await writeFile(join(dir, 'site', 'assets', 'a.js'), 'console.log(1)')
  await writeFile(join(dir, 'bimat.txt'), 'không được lộ')
  const log = join(dir, 'logins.jsonl')
  const gate = makeGate({ root: join(dir, 'site'), secret: SECRET, fetchImpl: fakeFetch, loginLog: log })
  const srv = http.createServer((q, s) => gate.handle(q, s))
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${srv.address().port}`
  return { gate, base, log, close: () => srv.close() }
}

const login = (base, username, password) =>
  fetch(`${base}/api/dang-nhap`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password }) })
const cookieFrom = (r) => /tifa_s=[^;]+/.exec(r.headers.get('set-cookie') ?? '')?.[0]

test('chưa đăng nhập: trang chuyển sang /dang-nhap, tệp khác bị 401', async () => {
  const s = await start()
  try {
    const r = await fetch(`${s.base}/`, { redirect: 'manual' })
    assert.equal(r.status, 302)
    assert.match(r.headers.get('location'), /^\/dang-nhap\?tiep=%2F/)
    assert.equal((await fetch(`${s.base}/assets/a.js`)).status, 401)
    const page = await fetch(`${s.base}/dang-nhap`)
    assert.equal(page.status, 200)
    assert.match(await page.text(), /tài khoản mentor của đội/)
  } finally {
    s.close()
  }
})

test('mentor của đội vào được, có ghi sổ đăng nhập; admin cũng vào được', async () => {
  const s = await start()
  try {
    const r = await login(s.base, 'Doi1@lang.vn', 'dung')
    assert.equal(r.status, 200)
    const c = cookieFrom(r)
    assert.ok(c, 'phải có cookie')
    const home = await fetch(`${s.base}/`, { headers: { cookie: c } })
    assert.equal(home.status, 200)
    assert.match(await home.text(), /ThingBot FanRoc/)
    const js = await fetch(`${s.base}/assets/a.js`, { headers: { cookie: c } })
    assert.equal(js.headers.get('content-type'), 'text/javascript')
    const me = await (await fetch(`${s.base}/api/toi`, { headers: { cookie: c } })).json()
    assert.deepEqual(me, { kind: 'mentor', username: 'doi1@lang.vn' })
    assert.equal((await login(s.base, 'boss@lang.vn', 'dung')).status, 200)
    await new Promise((ok) => setTimeout(ok, 50))
    const lines = (await readFile(s.log, 'utf8')).trim().split('\n').map((l) => JSON.parse(l))
    assert.deepEqual(lines.map((l) => [l.u, l.k]), [['doi1@lang.vn', 'mentor'], ['boss', 'admin']])
  } finally {
    s.close()
  }
})

test('tài khoản học sinh bị chặn (403, không có cookie); sai mật khẩu 401', async () => {
  const s = await start()
  try {
    const r = await login(s.base, 'hocsinh', 'dung')
    assert.equal(r.status, 403)
    assert.equal(cookieFrom(r), undefined)
    assert.match((await r.json()).error, /mentor của đội/)
    const bad = await login(s.base, 'doi1@lang.vn', 'sai')
    assert.equal(bad.status, 401)
    assert.equal(cookieFrom(bad), undefined)
  } finally {
    s.close()
  }
})

test('cookie sửa tay, cookie học sinh tự ký bằng khoá khác, cookie hết hạn: đều không vào được', async () => {
  const s = await start()
  try {
    const c = cookieFrom(await login(s.base, 'doi1@lang.vn', 'dung'))
    const [p, sig] = c.slice('tifa_s='.length).split('.')
    const forged = Buffer.from(JSON.stringify({ k: 'mentor', u: 'ke-gian', e: Date.now() + 1e9 })).toString('base64url')
    assert.equal((await fetch(`${s.base}/`, { headers: { cookie: `tifa_s=${forged}.${sig}` }, redirect: 'manual' })).status, 302)
    const other = makeGate({ root: '.', secret: 'y'.repeat(40), fetchImpl: fakeFetch })
    assert.equal((await fetch(`${s.base}/`, { headers: { cookie: `tifa_s=${other.token({ kind: 'mentor', username: 'a' })}` }, redirect: 'manual' })).status, 302)
    const old = makeGate({ root: '.', secret: SECRET, fetchImpl: fakeFetch, now: () => Date.now() - 15 * 24 * 3600 * 1000 })
    assert.equal(s.gate.verify(old.token({ kind: 'mentor', username: 'a' })), null, 'token 15 ngày trước phải hết hạn')
    assert.equal(s.gate.verify(s.gate.token({ kind: 'student', username: 'hs' })), null, 'token loại học sinh không hợp lệ')
    assert.ok(s.gate.verify(`${p}.${sig}`))
  } finally {
    s.close()
  }
})

test('không đọc được tệp ngoài thư mục web dù đã đăng nhập', async () => {
  const s = await start()
  try {
    const c = cookieFrom(await login(s.base, 'doi1@lang.vn', 'dung'))
    for (const p of ['/../bimat.txt', '/%2e%2e/bimat.txt', '/assets/..%2f..%2fbimat.txt']) {
      const r = await fetch(`${s.base}${p}`, { headers: { cookie: c } })
      assert.notEqual(r.status, 200, p)
      assert.doesNotMatch(await r.text(), /không được lộ/, p)
    }
  } finally {
    s.close()
  }
})

test('quá 10 lần đăng nhập một phút từ một máy thì báo chờ', async () => {
  const s = await start()
  try {
    for (let i = 0; i < 10; i++) await login(s.base, 'doi1@lang.vn', 'sai')
    assert.equal((await login(s.base, 'doi1@lang.vn', 'dung')).status, 429)
  } finally {
    s.close()
  }
})

test('một tài khoản một máy: máy đăng nhập sau đẩy máy trước ra, máy trước được báo "máy khác"', async () => {
  const s = await start()
  try {
    const a = cookieFrom(await login(s.base, 'doi1@lang.vn', 'dung'))
    assert.equal((await fetch(`${s.base}/`, { headers: { cookie: a } })).status, 200)
    const b = cookieFrom(await login(s.base, 'doi1@lang.vn', 'dung'))
    assert.equal((await fetch(`${s.base}/`, { headers: { cookie: b } })).status, 200, 'máy mới vào được')
    const old = await fetch(`${s.base}/`, { headers: { cookie: a }, redirect: 'manual' })
    assert.equal(old.status, 302, 'máy cũ bị đẩy ra')
    assert.match(old.headers.get('location'), /ly-do=khac-may/)
    assert.equal((await fetch(`${s.base}/assets/a.js`, { headers: { cookie: a } })).status, 401)
    const toi = await fetch(`${s.base}/api/toi`, { headers: { cookie: a } })
    assert.equal(toi.status, 401)
    assert.equal((await toi.json()).why, 'khac-may')
    // Tài khoản khác không ảnh hưởng nhau.
    const boss = cookieFrom(await login(s.base, 'boss@lang.vn', 'dung'))
    assert.equal((await fetch(`${s.base}/`, { headers: { cookie: b } })).status, 200)
    assert.equal((await fetch(`${s.base}/`, { headers: { cookie: boss } })).status, 200)
  } finally {
    s.close()
  }
})

test('đăng xuất xoá phiên; trang html có đoạn canh gác hỏi /api/toi', async () => {
  const s = await start()
  try {
    const a = cookieFrom(await login(s.base, 'doi1@lang.vn', 'dung'))
    const html = await (await fetch(`${s.base}/`, { headers: { cookie: a } })).text()
    assert.match(html, /\/api\/toi/)
    assert.match(html, /<\/script><\/body>/)
    await fetch(`${s.base}/dang-xuat`, { headers: { cookie: a }, redirect: 'manual' })
    assert.equal((await fetch(`${s.base}/api/toi`, { headers: { cookie: a } })).status, 401)
  } finally {
    s.close()
  }
})

test('khởi động lại máy chủ vẫn nhớ phiên hiện hành (máy đang dùng không bị thoát, máy cũ vẫn bị chặn)', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'tifa-sess-'))
  const file = join(dir, 'sessions.json')
  const g1 = makeGate({ root: dir, secret: SECRET, fetchImpl: fakeFetch, sessionsFile: file })
  const user = { kind: 'mentor', username: 'doi1@lang.vn' }
  const oldTok = g1.startSession(user)
  const newTok = g1.startSession(user)
  await g1.flush()
  const g2 = makeGate({ root: dir, secret: SECRET, fetchImpl: fakeFetch, sessionsFile: file })
  assert.deepEqual(g2.verify(newTok), user)
  assert.equal(g2.verify(oldTok), null)
})
