/**
 * Phép thử đầu-cuối giải nhiều Host kiểu FIRST (anh Tuấn 19/12/2026): cổng TiFa Server thật (../tifa-server/server.mjs
 * hoặc TIFA_SERVER=…), Notebook giả; một tài khoản Ban tổ chức (boss) đăng nhập ở trang web và HAI máy Host.
 *
 *   npm run build:game && node scripts/e2e-nhieu-host.mjs
 *
 * Kịch bản: admin tạo giải bằng khung "Máy chủ bốc thăm chia bảng" (40 đội ⇒ gợi ý 2 Host) → trang có tab Host Tạ Quang
 * Bửu / Host Trần Đại Nghĩa → máy A, máy B cùng tài khoản đều còn đăng nhập → A nhận bảng 1, B thấy bảng 1 "máy khác giữ"
 * và tự vào bảng 2 → B ghi vào bảng 1 bị chặn (409) → hai máy xếp lịch + gửi đủ kết quả → admin mở Tạo vòng chung kết:
 * đánh dấu sẵn 8 đội (4 mỗi bảng), chọn Host Lê Văn Thiêm → tab Chung kết xuất hiện → máy A tải lại thấy bảng chung kết.
 */
import http from 'node:http'
import { createRequire } from 'node:module'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SERVER = resolve(process.env.TIFA_SERVER ?? resolve(ROOT, '../tifa-server/server.mjs'))
const { makeGate } = await import(pathToFileURL(SERVER).href)
const THINGBLOCK = resolve(process.env.THINGBLOCK_EDITOR ?? resolve(ROOT, '../thingblock-editor-sim'))
const { chromium } = createRequire(resolve(THINGBLOCK, 'package.json'))('playwright')

const ACC = { 'boss@lang.vn': { kind: 'admin', username: 'boss' } }
const fakeNotebook = async (url, init = {}) => {
  if (url.endsWith('/api/auth/login')) {
    const b = JSON.parse(init.body)
    const n = b.mode === 'adult' ? b.email : b.login
    if (!ACC[n] || b.password !== 'dung') return new Response('{}', { status: 401 })
    return new Response('{}', { headers: { 'set-cookie': `tn_session=${encodeURIComponent(n)}; Path=/` } })
  }
  return Response.json(ACC[decodeURIComponent(/tn_session=([^;]+)/.exec(init.headers.cookie)[1])])
}
const expect = (c, msg) => { if (!c) throw new Error(msg) }

const gate = makeGate({ root: resolve(ROOT, 'dist-game'), secret: 's'.repeat(40), fetchImpl: fakeNotebook, giaiDir: await mkdtemp(resolve(tmpdir(), 'e2e-nhieu-host-')) })
const srv = http.createServer((q, s) => gate.handle(q, s).catch(() => { if (!s.headersSent) s.writeHead(500).end() }))
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
const BASE = `http://127.0.0.1:${srv.address().port}`
const browser = await chromium.launch()
const errors = []
let ok = false
try {
  const vao = async (ten, path) => {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage()
    page.on('pageerror', (e) => errors.push(`${ten}: ${e.message}`))
    page.on('console', (m) => m.type() === 'error' && !/WebSocket|40[19]|favicon|lanhub/i.test(m.text()) && errors.push(`${ten}: ${m.text()}`))
    await page.goto(`${BASE}${path}`)
    await page.fill('#u', 'boss@lang.vn')
    await page.fill('#p', 'dung')
    await page.click('#b')
    return page
  }

  // 1. Ban tổ chức tạo giải bằng khung tự chia.
  const ad = await vao('BTC', '/giai/')
  await ad.waitForSelector('text=Tạo giải (admin Ban tổ chức)', { timeout: 15000 })
  await ad.fill('input[name="ten"]', 'Khu vực Bắc 2027')
  const truong = ['THCS Lê Lợi', 'THCS Chu Văn An', 'THCS Nguyễn Du', 'THCS Kim Đồng', 'THCS Ngô Quyền']
  await ad.fill('textarea.tat-ca', Array.from({ length: 40 }, (_, i) => `Đội ${i + 1}; ${truong[i % 5]}; Hà Nội`).join('\n'))
  expect((await ad.inputValue('select[name="soHost"]')) === '2', '40 đội phải gợi ý 2 Host')
  await ad.screenshot({ path: resolve(tmpdir(), 'e2e-nhieu-host-1-tao.png'), fullPage: true })
  const xt = await ad.locator('.xem-truoc').innerText()
  expect(/Tạ Quang Bửu 20 · Trần Đại Nghĩa 20/.test(xt), `xem trước chia: ${xt}`)
  await ad.click('button.chinh')
  await ad.waitForURL(/\/giai\/[a-z0-9]{10}$/, { timeout: 15000 })
  const id = /\/giai\/([a-z0-9]{10})/.exec(ad.url())[1]
  await ad.waitForSelector('text=● trực tiếp', { timeout: 15000 })
  const tabs = await ad.locator('.tabs button').allInnerTexts()
  expect(tabs.join('|') === 'Host Tạ Quang Bửu (20)|Host Trần Đại Nghĩa (20)', `tab bảng: ${tabs}`)

  // 2. Hai máy Host, cùng tài khoản.
  const game = async (ten) => {
    const p = await vao(ten, `/?maychu=${BASE}`)
    await p.waitForFunction(() => window.__fanroc?.editors && window.__fanroc.screen === 'home', null, { timeout: 60000 })
    await p.locator('.hm-tile[data-tile="tournament"]').click()
    await p.locator('button[data-role="giai-host"]').first().click()
    await p.locator(`button[data-key="giai-${id}"]`).click()
    await p.locator('button[data-key="bang-b1"]').waitFor({ timeout: 15000 }).catch(async (e) => {
      throw new Error(`${ten}: không thấy bảng — màn đang hiện: ${(await p.locator('[data-screen="giaiHost"]').innerText()).slice(0, 400)}`)
    })
    return p
  }
  const A = await game('máy A')
  await A.locator('button[data-key="bang-b1"]').click()
  await A.locator('button[data-key="bang-b1"]:has-text("máy này")').waitFor({ timeout: 10000 })
  const B = await game('máy B')
  expect(await B.locator('button[data-key="bang-b1"]:has-text("máy khác giữ")').count() === 1, 'máy B phải thấy bảng 1 do máy khác giữ')
  // Máy B mặc định vào bảng chưa ai nhận (bảng 2); chọn bảng 2 thì nhận luôn.
  await B.locator('button[data-key="bang-b2"]').click()
  await B.locator('button[data-key="bang-b2"]:has-text("máy này")').waitFor({ timeout: 10000 })
  await B.locator('button[data-key="bang-b1"]').click()
  expect(await B.locator('button[data-key="nhan-bang"]').count() === 1, 'bảng máy khác giữ: phải có nút Nhận bảng về máy này')
  expect(await B.locator('button[data-key="xep-lich"]').count() === 0, 'bảng máy khác giữ: không được xếp lịch')
  await B.screenshot({ path: resolve(tmpdir(), 'e2e-nhieu-host-2-may-B.png') })
  // Trang web của BTC vẫn đăng nhập (admin nhiều máy).
  expect((await ad.evaluate(async () => (await fetch('/api/toi')).status)) === 200, 'trang BTC bị đẩy ra khi máy Host đăng nhập')

  // 3. Mỗi máy xếp lịch bảng của mình, gửi đủ kết quả (qua phiên của chính máy đó).
  for (const [p, b] of [[A, 'b1'], [B, 'b2']]) {
    await p.locator(`button[data-key="bang-${b}"]`).click()
    await p.locator('button[data-key="xep-lich"]').click()
    await p.locator('button[data-key^="thi-"]').first().waitFor({ timeout: 15000 })
    const n = await p.evaluate(async ([id, b]) => {
      const g = await (await fetch(`/api/giai/${id}/cua-toi`)).json()
      const bang = g.giai.bang.find((x) => x.id === b)
      for (const t of bang.tranDau) {
        const ds = [...t.do, ...t.xanh]
        const doi = Object.fromEntries(ds.map((d) => [d, { diem: Number(d.slice(1)) * 3, phat: 0 }]))
        const r = await fetch(`/api/giai/${id}/bang/${b}/ket-qua/${t.id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ maGui: `${b}-${t.id}`, diemTran: 60, heSo: 100, doi }) })
        if (!r.ok) throw new Error(`gửi ${t.id}: ${r.status}`)
      }
      return bang.tranDau.length
    }, [id, b])
    expect(n >= 20, `bảng ${b} có ${n} trận`)
  }
  // Máy B gửi (thi lại) kết quả một trận bảng 1 của máy A: phải bị chặn vì khoá máy, không vì lý do khác.
  const chan = await B.evaluate(async (id) => {
    const g = await (await fetch(`/api/giai/${id}/cua-toi`)).json()
    const t = g.giai.bang.find((x) => x.id === 'b1').tranDau[0]
    const doi = Object.fromEntries([...t.do, ...t.xanh].map((d) => [d, { diem: 1, phat: 0 }]))
    const r = await fetch(`/api/giai/${id}/bang/b1/ket-qua/${t.id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ maGui: 'may-B-chen', diemTran: 4, heSo: 100, doi }) })
    return { status: r.status, error: (await r.json()).error }
  }, id)
  expect(chan.status === 409 && /máy Host khác/.test(chan.error), `máy B ghi vào bảng của máy A phải bị chặn vì khoá máy (được ${JSON.stringify(chan)})`)

  // 4. Ban tổ chức tạo vòng chung kết.
  await ad.reload()
  await ad.waitForSelector('text=● trực tiếp', { timeout: 15000 })
  await ad.click('[data-key="chung-ket"]')
  await ad.waitForSelector('text=Tạo vòng chung kết chung')
  expect(await ad.locator('text=Vòng bảng chưa xong').count() === 0, 'vòng bảng đã thi xong')
  const chon = await ad.locator('form input[type="checkbox"]:checked').count()
  expect(chon === 8, `đánh dấu sẵn ${chon} đội (phải 8 = 4 mỗi bảng)`)
  await ad.selectOption('select[name="tenHost"]', 'Lê Văn Thiêm')
  await ad.screenshot({ path: resolve(tmpdir(), 'e2e-nhieu-host-3-chung-ket.png'), fullPage: true })
  await ad.click('form button.chinh')
  await ad.waitForSelector('.tabs button.ck.on', { timeout: 10000 })
  const tabCk = await ad.locator('.tabs button.ck').innerText()
  expect(tabCk === 'Chung kết · Host Lê Văn Thiêm (8)', `tab chung kết: ${tabCk}`)
  expect(await ad.locator('[data-key="chung-ket"]').count() === 0, 'đã có chung kết thì ẩn nút tạo')

  // 5. Máy A tải lại: thấy bảng chung kết, nhận về máy mình được.
  await A.locator('button:has-text("Tải lại")').click()
  await A.locator('button[data-key="bang-ck"]').waitFor({ timeout: 10000 })
  await A.locator('button[data-key="bang-ck"]').click()
  await A.locator('button[data-key="bang-ck"]:has-text("máy này")').waitFor({ timeout: 10000 })
  await A.locator('button[data-key="xep-lich"]').waitFor({ timeout: 10000 })

  expect(!errors.length, `lỗi trang: ${errors.join(' | ')}`)
  ok = true
  console.log(`ảnh: ${resolve(tmpdir(), 'e2e-nhieu-host-*.png')}`)
  console.log('E2E nhiều Host: PASS (tự chia 40 đội → 2 Host, 2 máy chung tài khoản, khoá bảng theo máy, chung kết 8 đội)')
} finally {
  await browser.close()
  srv.close()
  if (!ok) {
    console.error('E2E nhiều Host: FAIL', errors)
    process.exitCode = 1
  }
}
