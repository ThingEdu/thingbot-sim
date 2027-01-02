/**
 * Phép thử đầu-cuối Thi online (spec 2026-12-19-tifa-giai-dau-ao-online-design.md §4.3): cổng TiFa Server thật (kho riêng
 * ThingEdu/tifa-server, mặc định ../tifa-server/server.mjs, đổi bằng TIFA_SERVER=…) có trạm chuyển /ws-online, Notebook giả;
 * hai trang Chromium (doi1 chủ phòng Đỏ, doi2 vào phòng Xanh) KHÔNG dùng hub LAN — chỉ nối qua máy chủ.
 *
 *   npm run build:game && node scripts/e2e-online.mjs
 *
 * Kịch bản: hai máy đăng nhập (cổng) → ô "Giải đấu ảo · Thi online" → Thi online → doi1 Tạo phòng, thấy mã 6 ký tự →
 * doi2 thấy phòng trong danh sách nhưng gõ mã (chữ thường, có cách) → hai bên Sẵn sàng → trận chạy, hết giờ → hai máy
 * cùng kết quả → chủ phòng rời ⇒ máy khách về màn chọn với lời báo; máy chủ không còn phòng.
 */
import http from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { mkdtemp } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SERVER = resolve(process.env.TIFA_SERVER ?? resolve(ROOT, '../tifa-server/server.mjs'))
const { makeGate } = await import(pathToFileURL(SERVER).href)
const THINGBLOCK = resolve(process.env.THINGBLOCK_EDITOR ?? resolve(ROOT, '../thingblock-editor-sim'))
const { chromium } = createRequire(resolve(THINGBLOCK, 'package.json'))('playwright')

const ACC = {
  'doi1@lang.vn': { kind: 'mentor', username: 'doi1@lang.vn' },
  'doi2@lang.vn': { kind: 'mentor', username: 'doi2@lang.vn' },
}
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

const gate = makeGate({ root: resolve(ROOT, 'dist-game'), secret: 'o'.repeat(40), fetchImpl: fakeNotebook, giaiDir: await mkdtemp(resolve(tmpdir(), 'e2e-online-')), tranMinMs: 0 }) // trận thử tua nhanh nên bỏ hạn «đủ giờ» của Bảng xếp hạng
expect(gate.upgrade, `máy chủ ở ${SERVER} chưa có trạm thi online (gate.upgrade)`)
const srv = http.createServer((q, s) => gate.handle(q, s).catch(() => { if (!s.headersSent) s.writeHead(500).end() }))
srv.on('upgrade', (q, s) => gate.upgrade(q, s))
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
const BASE = `http://127.0.0.1:${srv.address().port}`
const browser = await chromium.launch()
const errors = []
let ok = false
try {
  const may = async (user) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = await ctx.newPage()
    page.on('pageerror', (e) => errors.push(`${user}: ${e.message}`))
    page.on('console', (m) => m.type() === 'error' && !/WebSocket|401|favicon/.test(m.text()) && errors.push(`${user}: ${m.text()}`))
    await page.goto(`${BASE}/?maychu=${BASE}`)
    await page.fill('#u', user)
    await page.fill('#p', 'dung')
    await page.click('#b')
    await page.waitForFunction(() => window.__fanroc?.editors && window.__fanroc.screen === 'home', null, { timeout: 60000 })
    // Màn chính › ô Giải đấu ảo · Thi online › (dùng luôn phiên cổng) › Thi online.
    await page.locator('.hm-tile[data-tile="online"]').click()
    await page.locator('button[data-key="thi-online"]').click({ timeout: 15000 })
    await page.waitForFunction(() => window.__fanroc.screen === 'lan' && document.querySelector('.ln-in h1')?.textContent === 'Thi online', null, { timeout: 10000 })
    return page
  }
  const chu = await may('doi1@lang.vn')
  await chu.locator('button[data-key="create"]').click()
  await chu.waitForFunction(() => window.__fanroc.lan.role === 'host', null, { timeout: 15000 })
  const ma = (await chu.locator('[data-key="ma-phong"] .ln-ip').innerText()).trim()
  expect(/^[A-HJ-NP-Z2-9]{6}$/.test(ma), `mã phòng 6 ký tự: "${ma}"`)
  await chu.screenshot({ path: resolve(tmpdir(), 'e2e-online-chu.png') })

  const khach = await may('doi2@lang.vn')
  await khach.locator(`button[data-key="room-${ma}"]`).waitFor({ timeout: 15000 })
  await khach.screenshot({ path: resolve(tmpdir(), 'e2e-online-khach.png') })
  await khach.locator('.ln-row input').fill(` ${ma.slice(0, 3).toLowerCase()} ${ma.slice(3)} `)
  await khach.locator('button[data-key="join"]').click()
  for (const p of [chu, khach]) await p.waitForFunction(() => window.__fanroc.lan.stage === 'lobby', null, { timeout: 15000 })
  for (const p of [chu, khach]) await p.locator('button[data-key="ready"]').dispatchEvent('click')
  for (const p of [chu, khach]) await p.waitForFunction(() => window.__fanroc.screen === 'lanmatch' && window.__fanroc.lan.stage === 'playing', null, { timeout: 30000 })
  // Robot khách nhận lệnh qua máy chủ: chạy vài giây rồi cho hết giờ.
  await chu.waitForTimeout(3000)
  const nhan = await khach.evaluate(() => window.__fanroc.lan.seed)
  expect(nhan === (await chu.evaluate(() => window.__fanroc.lan.seed)), 'hai máy cùng seed trận')
  await chu.evaluate(() => window.__fanroc.lan.setTime(176))
  for (const p of [chu, khach]) await p.locator('.sb-result').waitFor({ timeout: 30000 })
  const kq = await Promise.all([chu, khach].map((p) => p.locator('.sb-result').innerText()))
  const diem = (s) => (s.match(/-?\d+/g) ?? []).slice(0, 2).join(':')
  expect(diem(kq[0]) === diem(kq[1]), `hai máy cùng kết quả: ${diem(kq[0])} / ${diem(kq[1])}`)
  await khach.screenshot({ path: resolve(tmpdir(), 'e2e-online-ket-qua.png') })

  // Điểm trận vào Bảng xếp hạng: máy chủ phòng gửi, máy chủ ghi cho cả hai tài khoản; đặt tên đội xong là hiện, không lộ tài khoản.
  await chu.locator('.sb-result [data-role="bao"]', { hasText: 'Điểm trận đã vào Bảng xếp hạng' }).waitFor({ timeout: 10000 })
  for (const [p, ten] of [[chu, 'Đội Một'], [khach, 'Đội Hai']]) expect((await p.request.put(`${BASE}/api/xep-hang/cua-toi`, { data: { ten, khuVuc: 'Huế' } })).ok(), `đặt tên ${ten}`)
  const bang = await (await fetch(`${BASE}/api/xep-hang`)).text()
  expect(JSON.parse(bang).online.length === 2 && JSON.parse(bang).online.every((d) => d.so === 1) && !bang.includes('@'), `bảng xếp hạng: ${bang}`)

  // Chủ phòng về màn chính ⇒ phòng xoá, máy khách bị đóng và về màn chọn.
  await chu.locator('.sb-result button', { hasText: 'Về phòng chờ' }).click()
  await chu.waitForFunction(() => window.__fanroc.screen === 'lan' && window.__fanroc.lan.role === 'host', null, { timeout: 15000 })
  await chu.locator('button[data-key="leave"]').dispatchEvent('click')
  await khach.waitForFunction(() => window.__fanroc.screen === 'lan' && !window.__fanroc.lan.role, null, { timeout: 20000 })
  await new Promise((r) => setTimeout(r, 300))
  expect(gate.online.soPhong() === 0, `máy chủ còn ${gate.online.soPhong()} phòng`)
  expect(!errors.length, `lỗi trang:\n${errors.join('\n')}`)
  console.log(`✔ thi online đầu-cuối: mã ${ma}, vào bằng mã gõ tay, trận chạy qua máy chủ (seed ${nhan}), hai máy cùng kết quả ${diem(kq[0])}, chủ rời thì phòng đóng · ảnh ${tmpdir()}/e2e-online-*.png`)
  ok = true
} finally {
  await browser.close()
  gate.online.dong()
  srv.close()
  if (!ok) process.exitCode = 1
}
