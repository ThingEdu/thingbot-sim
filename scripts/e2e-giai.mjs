/**
 * Phép thử đầu-cuối giải đấu ảo (spec 2026-12-19-tifa-giai-dau-ao-online-design.md): cổng TiFa web thật
 * (scripts/tifa-web/server.mjs, Notebook giả trong cùng tiến trình) phục vụ dist-game + API giải; hub LAN Rust thật;
 * ba trang Chromium: máy Host (host1, cụm Sân Tạ Quang Bửu), máy trạm Xanh (doi1), người xem (doi2).
 *
 *   npm run build:game && node scripts/e2e-giai.mjs
 *   (cần src-tauri/target/debug/fanroc-lan-hub: cd src-tauri && cargo build --features lan-hub --bin fanroc-lan-hub;
 *    Playwright lấy từ checkout thingblock-editor-sim như fanroc-e2e.mjs)
 *
 * Kịch bản: admin tạo giải 1 bảng 8 đội → Host đăng nhập (phiên cổng), chọn giải, xếp lịch, Thi trận t-1 → máy trạm vào
 * phòng LAN → hết giờ: bảng Trọng tài xác nhận → "Thi lại" (máy sự cố) → thi lại → "Xác nhận & đẩy lên" → máy chủ có
 * kết quả đúng điểm trận LAN, lanThi 1 → người xem thấy "đã xác nhận" trong vài giây (SSE), không thấy email Host.
 */
import http from 'node:http'
import net from 'node:net'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeGate } from './tifa-web/server.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const THINGBLOCK = resolve(process.env.THINGBLOCK_EDITOR ?? resolve(ROOT, '../thingblock-editor-sim'))
const { chromium } = createRequire(resolve(THINGBLOCK, 'package.json'))('playwright')
const HUB_BIN = resolve(ROOT, 'src-tauri/target/debug/fanroc-lan-hub')

const ACC = {
  'boss@lang.vn': { kind: 'admin', username: 'boss' },
  'host1@lang.vn': { kind: 'mentor', username: 'host1@lang.vn' },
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
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)) }) })
const expect = (c, msg) => { if (!c) throw new Error(msg) }

const gate = makeGate({ root: resolve(ROOT, 'dist-game'), secret: 'e'.repeat(40), fetchImpl: fakeNotebook, giaiDir: await mkdtemp(join(tmpdir(), 'e2e-giai-')) })
const srv = http.createServer((q, s) => gate.handle(q, s).catch(() => { if (!s.headersSent) s.writeHead(500).end() }))
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
const BASE = `http://127.0.0.1:${srv.address().port}`
const hubPort = await freePort()
const hub = spawn(HUB_BIN, [String(hubPort)], { stdio: ['ignore', 'pipe', 'pipe'] })
await new Promise((ok, fail) => {
  let out = ''
  hub.stdout.on('data', (d) => ((out += d), out.includes('hub ') && ok()))
  hub.once('exit', (c) => fail(new Error(`hub thoát (${c}) — cd src-tauri && cargo build --features lan-hub --bin fanroc-lan-hub`)))
})
const Q = `?lanhub=ws://127.0.0.1:${hubPort}&maychu=${BASE}`
const browser = await chromium.launch()
const errors = []
let ok = false
try {
  // Admin tạo giải bằng API (khung tạo giải trên trang web đã thử tay; ở đây cần nhanh).
  const tok = async (u) => (await (await fetch(`${BASE}/api/dang-nhap`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u, password: 'dung' }) })).json()).token
  const doi = ['Rồng Lửa', 'Sao Mai', 'Cánh Diều', 'Hải Âu', 'Bão Táp', 'Tia Chớp', 'Mặt Trời', 'Sóng Biển'].map((ten) => ({ ten, truong: 'THCS Lê Lợi', tinh: 'Hà Nội' }))
  const tao = await fetch(`${BASE}/api/giai`, { method: 'POST', headers: { authorization: `Bearer ${await tok('boss@lang.vn')}`, 'content-type': 'application/json' }, body: JSON.stringify({ ten: 'E2E Hà Nội', vung: 'Hà Nội', bang: [{ ten: 'Sân Tạ Quang Bửu', host: 'host1@lang.vn', doi }] }) })
  expect(tao.status === 201, `tạo giải ${tao.status}`)
  const { id } = await tao.json()

  const may = async (user, path) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = await ctx.newPage()
    page.on('pageerror', (e) => errors.push(`${user}: ${e.message}`))
    page.on('console', (m) => m.type() === 'error' && !/WebSocket|401|favicon/.test(m.text()) && errors.push(`${user}: ${m.text()}`))
    await page.goto(`${BASE}${path}`)
    expect(page.url().includes('/dang-nhap'), `${user}: chưa đăng nhập phải về /dang-nhap (đang ở ${page.url()})`)
    await page.fill('#u', user)
    await page.fill('#p', 'dung')
    await page.click('#b')
    return page
  }
  const game = async (user) => {
    const page = await may(user, `/${Q}`)
    await page.waitForFunction(() => window.__fanroc?.editors && window.__fanroc.screen === 'home', null, { timeout: 60000 })
    return page
  }

  // Máy Host: màn Giải đấu › Giải đấu ảo (máy Host) — dùng luôn phiên cổng, không hỏi mật khẩu lần nữa.
  const host = await game('host1@lang.vn')
  await host.locator('.hm-tile[data-tile="tournament"]').click()
  await host.locator('button[data-role="giai-host"]').first().click()
  await host.locator(`button[data-key="giai-${id}"]`).click()
  await host.locator('button[data-key="xep-lich"]').click()
  await host.locator('button[data-key="thi-t-1"]').waitFor({ timeout: 15000 })
  const lich = await (await fetch(`${BASE}/api/giai/${id}/cua-toi`, { headers: { authorization: `Bearer ${await tok('boss@lang.vn')}` } })).json()
  const t1 = lich.giai.bang[0].tranDau[0]
  expect(lich.giai.bang[0].tranDau.length >= 8, `lịch ${lich.giai.bang[0].tranDau.length} trận`)
  await host.locator('button[data-key="thi-t-1"]').click()
  await host.waitForFunction(() => window.__fanroc.lan.role === 'host', null, { timeout: 15000 })
  const tenDo = await host.locator('.ln-side[data-side="host"] .who').innerText()
  const ten = new Map(lich.giai.bang[0].doi.map((d) => [d.id, d.ten]))
  expect(tenDo.includes(ten.get(t1.do[0])) && tenDo.includes(ten.get(t1.do[1])), `ghế Đỏ máy Host mang tên đội Đỏ: ${tenDo}`)

  // Máy trạm Xanh vào phòng LAN.
  const guest = await game('doi1@lang.vn')
  await guest.locator('.hm-tile[data-tile="lan"]').click()
  await guest.locator('button[data-key="join"]').click()
  const tranLan = async (lan) => {
    console.log(`· trận LAN lần ${lan}`)
    for (const p of [host, guest]) await p.waitForFunction(() => window.__fanroc.lan.stage === 'lobby', null, { timeout: 15000 })
    // Phòng chờ vẽ lại mỗi khi số ms mạng đổi (ba trình duyệt cùng máy ⇒ dao động) ⇒ bấm thẳng, không chờ "đứng yên".
    for (const p of [host, guest]) await p.locator('button[data-key="ready"]').dispatchEvent('click')
    for (const p of [host, guest]) await p.waitForFunction(() => window.__fanroc.screen === 'lanmatch' && window.__fanroc.lan.stage === 'playing', null, { timeout: 30000 })
    await host.evaluate(() => window.__fanroc.lan.setTime(176))
    await host.locator('.gh-xn button[data-key="xac-nhan"]').waitFor({ timeout: 30000 })
  }
  await tranLan(1)
  // Máy sự cố ⇒ Thi lại: không gửi gì, về phòng chờ.
  await host.locator('.gh-xn button[data-key="thi-lai"]').click()
  await guest.locator('.sb-result button', { hasText: 'Về phòng chờ' }).click({ timeout: 20000 })
  const truoc = await (await fetch(`${BASE}/api/giai/${id}`, { headers: { authorization: `Bearer ${await tok('boss@lang.vn')}` } })).json()
  expect(!truoc.bang[0].ketQua['t-1'], 'Thi lại (chưa xác nhận) không được gửi kết quả')
  await tranLan(2)
  const kqMay = await host.evaluate(() => window.__fanroc.match.result())
  const bang = await host.locator('.gh-xn').innerText()
  expect(bang.includes(ten.get(t1.xanh[0])), `bảng xác nhận có tên đội Xanh: ${bang}`)

  // Người xem (tài khoản đội khác) mở trang giải trước khi xác nhận ⇒ thấy cập nhật trực tiếp.
  const xem = await may('doi2@lang.vn', `/giai/${id}`)
  await xem.waitForSelector('text=● trực tiếp', { timeout: 15000 })
  expect((await xem.locator('text=đã xác nhận').count()) === 0, 'chưa có trận nào xác nhận')
  await host.locator('.gh-xn textarea').fill('máy Xanh treo, thi lại 1 lần')
  await host.screenshot({ path: resolve(tmpdir(), 'e2e-giai-xac-nhan.png') })
  await host.locator('.gh-xn button[data-key="xac-nhan"]').click()
  await host.waitForFunction(() => window.__fanroc.screen === 'giaiHost', null, { timeout: 15000 })
  await xem.waitForSelector('text=đã xác nhận', { timeout: 5000 })
  expect(!(await xem.content()).includes('host1@'), 'trang xem không lộ email Host')

  const g = await (await fetch(`${BASE}/api/giai/${id}`, { headers: { authorization: `Bearer ${await tok('boss@lang.vn')}` } })).json()
  const r = g.bang[0].ketQua['t-1']
  expect(r && r.lanThi === 1, `kết quả t-1 lanThi=${r?.lanThi}`)
  expect(r.diemTran === Math.round(kqMay.score.total) && r.heSo === Math.round(kqMay.score.multPct), `điểm trận ${r.diemTran}/${kqMay.score.total} hệ số ${r.heSo}/${kqMay.score.multPct}`)
  const ghe = [t1.do[0], t1.xanh[0], t1.do[1], t1.xanh[1]]
  ghe.forEach((d, k) => expect(r.doi[d].diem === Math.max(0, Math.round(kqMay.teams[k].score)), `điểm đội ${d}: ${r.doi[d].diem} ≠ ${kqMay.teams[k].score}`))
  expect(r.ghiChu === 'máy Xanh treo, thi lại 1 lần', 'ghi chú trọng tài')
  await host.locator('text=Chưa đồng bộ').waitFor({ state: 'detached', timeout: 5000 }).catch(() => { throw new Error('hàng chờ chưa gửi hết') })
  await host.locator('.gh-tag[data-k="xong"]').first().waitFor({ timeout: 5000 })
  await xem.screenshot({ path: resolve(tmpdir(), 'e2e-giai-xem.png'), fullPage: true })
  await host.screenshot({ path: resolve(tmpdir(), 'e2e-giai-host.png') })
  expect(!errors.length, `lỗi trang:\n${errors.join('\n')}`)
  ok = true
  console.log(`✔ giải ảo đầu-cuối: Host xếp ${lich.giai.bang[0].tranDau.length} trận, thi t-1 qua LAN, thi lại 1 lần, xác nhận ⇒ máy chủ điểm trận ${r.diemTran} hệ số ${r.heSo}%, người xem thấy ngay · ảnh ${tmpdir()}/e2e-giai-*.png`)
} catch (e) {
  console.error('✘', e.message)
  if (errors.length) console.error(errors.join('\n'))
} finally {
  await browser.close()
  hub.kill('SIGTERM')
  srv.close()
  srv.closeAllConnections?.()
  process.exit(ok ? 0 : 1)
}
