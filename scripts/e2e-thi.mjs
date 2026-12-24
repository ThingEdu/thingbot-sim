/**
 * Phép thử đầu-cuối THI NHIỆM VỤ ONLINE (TiFa 0.9.9, Task 12): cổng TiFa Server thật (../tifa-server/server.mjs hoặc
 * TIFA_SERVER=…) với THI_DIR tạm, Notebook giả, bản dist-game; trình duyệt Playwright như scripts/e2e-nhieu-host.mjs.
 *
 *   npm run build:game && node scripts/e2e-thi.mjs
 *
 * Kịch bản: admin (người soạn đề) soạn đề trên trang /thi (2 nhiệm vụ lập trình + lái tay dọn lửa) → tạo lượt 2 đội
 * (một mentor giữ cả hai) → mentor mở 2 máy (2 ngữ cảnh trình duyệt = 2 `tifa.maMay`) → cả hai vào phòng chờ lượt thật:
 * không có tên nhiệm vụ trong DOM / mạng; trang xem công khai (không cookie) cũng không → đấu thử: Bắt đầu, máy 1 chạy
 * lời giải nhiệm vụ 1 ⇒ điểm hiện ở trang xem công khai → lượt thật: Bắt đầu; máy 1 tắt mạng chạy một lần, bật lại ⇒
 * kết quả lên bảng đúng một lần (cả khi mất phản hồi: gửi lại không nhân đôi); máy 2 lái 1 lượt (phím giả), thử sửa
 * khối khi đang lái (Ctrl+Z, menu chuột phải, Ctrl+C/V, sửa ô số) ⇒ chương trình không đổi, khối lạc bị xoá, hết lượt
 * trả lại chương trình của em; Cộng giờ 1 phút ⇒ đồng hồ hai máy cùng tăng → hết giờ (tua giờ máy chủ) ⇒ ▶ bị khoá →
 * Công bố.
 *
 * Lời giải mẫu lấy từ kho tifa-server (thi-loi-giai.mjs) lúc chạy — kho này không chứa dữ liệu đề.
 * Hết giờ: giờ máy chủ được tua (makeGate({ now })) thay cho chờ thật; máy trạm tự theo giờ máy chủ qua nhịp 5 s.
 * Ảnh chụp: $TMPDIR/e2e-thi-*.png.
 */
import http from 'node:http'
import { createRequire } from 'node:module'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SERVER = resolve(process.env.TIFA_SERVER ?? resolve(ROOT, '../tifa-server/server.mjs'))
const { makeGate } = await import(pathToFileURL(SERVER).href)
const { LOI_GIAI } = await import(pathToFileURL(resolve(dirname(SERVER), 'thi-loi-giai.mjs')).href)
const { DE_DAU_THU, PHUONG_AN, phuongAnCua } = await import(pathToFileURL(resolve(dirname(SERVER), 'thi-mau.mjs')).href)
const THINGBLOCK = resolve(process.env.THINGBLOCK_EDITOR ?? resolve(ROOT, '../thingblock-editor-sim'))
const { chromium } = createRequire(resolve(THINGBLOCK, 'package.json'))('playwright')

const BOSS = 'boss@lang.vn' // admin Ban tổ chức, cũng là người soạn đề (SOAN_DE)
const THAY = 'thay@lang.vn' // mentor giữ hai đội
const ACC = { [BOSS]: { kind: 'admin', username: BOSS }, [THAY]: { kind: 'mentor', username: THAY } }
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
const ngu = (ms) => new Promise((ok) => setTimeout(ok, ms))
const SHOT = (ten) => resolve(tmpdir(), `e2e-thi-${ten}.png`)
const buoc = []
const ghi = (s) => {
  buoc.push(s)
  console.log(`✓ ${s}`)
}

// Giờ máy chủ = giờ thật + lech (tua tới hết giờ thay cho chờ thật).
let lech = 0
const thiDir = await mkdtemp(resolve(tmpdir(), 'e2e-thi-'))
const gate = makeGate({ root: resolve(ROOT, 'dist-game'), secret: 's'.repeat(40), fetchImpl: fakeNotebook, thiDir, soanDe: BOSS, now: () => Date.now() + lech })
const reqLog = []
const conns = new Set()
const srv = http.createServer((q, s) => {
  reqLog.push({ t: Date.now(), m: q.method, p: q.url })
  gate.handle(q, s).catch(() => { if (!s.headersSent) s.writeHead(500).end() })
})
srv.on('connection', (c) => { conns.add(c); c.on('close', () => conns.delete(c)) })
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
const BASE = `http://127.0.0.1:${srv.address().port}`
const docLuot = async (id) => JSON.parse(await readFile(join(thiDir, 'luot', `${id}.json`), 'utf8'))
const soLan = async (id, doiId) => (await docLuot(id)).ketQua?.[doiId]?.lan?.length ?? 0
const soLai = async (id, doiId) => (await docLuot(id)).ketQua?.[doiId]?.luotLai?.length ?? 0
/** Chờ tới khi `f()` (async) đúng; trả số ms đã chờ. */
const doi = async (f, ms, msg) => {
  const t0 = Date.now()
  for (;;) {
    if (await f()) return Date.now() - t0
    if (Date.now() - t0 > ms) throw new Error(`hết ${ms} ms: ${msg}`)
    await ngu(150)
  }
}

// GPU như scripts/fanroc-e2e.mjs: chương trình khối chạy theo giờ thật trong worker, sân phải giữ đủ khung hình (×1).
const browser = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist'] })
const errors = []
let ok = false
try {
  const lang = (ten, page, coLoiMang = () => false) => {
    page.on('pageerror', (e) => errors.push(`${ten}: ${e.message}`))
    page.on('console', (m) => {
      if (m.type() !== 'error') return
      const t = m.text()
      if (/WebSocket|40[19]|favicon|lanhub/i.test(t) || (coLoiMang() && /Failed to load resource|ERR_/.test(t))) return
      errors.push(`${ten}: ${t}`)
    })
    page.on('dialog', (d) => d.accept())
  }
  /** Ngữ cảnh mới (một "máy"), đăng nhập qua trang /dang-nhap rồi về `path`. */
  const vao = async (ten, path, u, coLoiMang) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    ctx.setDefaultTimeout(30000) // không thao tác nào chờ mãi
    const page = await ctx.newPage()
    lang(ten, page, coLoiMang)
    await page.goto(`${BASE}${path}`)
    await page.fill('#u', u)
    await page.fill('#p', 'dung')
    await page.click('#b')
    await page.waitForURL((x) => !x.pathname.startsWith('/dang-nhap'), { timeout: 15000 })
    return { ctx, page }
  }

  // ── 1. Người soạn đề soạn đề trên trang /thi ────────────────────────────────────────────────────────────
  const { page: btc } = await vao('BTC', '/thi', BOSS)
  await btc.waitForSelector('h2:has-text("Soạn đề")', { timeout: 15000 })
  const soan = btc.locator('.card', { has: btc.locator('h2', { hasText: 'Soạn đề' }) })
  await soan.locator('input[name=ten]').fill('Đề E2E thi online')
  await soan.locator('input[name=phut]').fill('10')
  await soan.locator('[data-them]').click()
  await soan.locator('[data-i="1"] select[data-mau]').selectOption('quay-dau')
  expect(await soan.locator('input[data-viec="don-lua"]').isChecked(), 'lái tay mặc định phải có Dọn lửa')
  expect((await soan.locator('input[name=phutLuot]').inputValue()) === '3' && (await soan.locator('input[name=soLuot]').inputValue()) === '3', 'lái tay lượt thật 3 lượt × 3 phút')
  await soan.locator('[data-luu]').click()
  await soan.locator('[data-ket].ok:has-text("Đã lưu đề.")').waitFor({ timeout: 10000 })
  await btc.screenshot({ path: SHOT('1-soan-de'), fullPage: true })
  ghi('soạn đề trên trang /thi: 2 nhiệm vụ lập trình (tới đích, quay đầu) + lái tay dọn lửa, 3 lượt × 3 phút')

  // ── 2. Tạo lượt 2 đội, một mentor ───────────────────────────────────────────────────────────────────────
  const tao = btc.locator('.card', { has: btc.locator('h2', { hasText: 'Tạo lượt thi' }) })
  await tao.locator('input[name=ten]').fill('Vòng loại E2E')
  await tao.locator('input[name=vung]').fill('Hà Nội')
  const deVal = await tao.locator('select[name=deId] option', { hasText: 'Đề E2E thi online' }).getAttribute('value')
  await tao.locator('select[name=deId]').selectOption(deVal)
  await tao.locator('textarea[name=doi]').fill(`Rồng Lửa; THCS Lê Lợi; Hà Nội; ${THAY}\nSao Mai; THCS Chu Văn An; Hà Nội; ${THAY}`)
  await tao.locator('button[type=submit]').click()
  await btc.waitForURL(/\/thi\/[a-z0-9]{10}$/, { timeout: 15000 })
  const thatId = /\/thi\/([a-z0-9]{10})$/.exec(btc.url())[1]
  await btc.waitForSelector('text=● trực tiếp', { timeout: 15000 })
  const maXem = /\/thi\/xem\/([a-z2-7]{16})$/.exec(await btc.locator('[data-url]').inputValue())[1]
  const thuId = /\/thi\/([a-z0-9]{10})$/.exec(await btc.locator('a', { hasText: 'mở lượt đấu thử' }).getAttribute('href'))[1]
  const that0 = await docLuot(thatId)
  const [D1, D2] = that0.doi.map((d) => d.id)
  expect(that0.doi.length === 2 && that0.doi.every((d) => d.mentor === THAY), `đội: ${JSON.stringify(that0.doi)}`)
  await btc.screenshot({ path: SHOT('2-luot'), fullPage: true })
  ghi(`tạo lượt thật ${thatId} + đấu thử ${thuId}, 2 đội của ${THAY}, mã xem ${maXem}`)

  // ── 3. Mentor mở 2 máy, vào phòng chờ lượt thật ───────────────────────────────────────────────────────────
  const mang = { m1: false } // máy 1 đang tắt mạng: lỗi tải tài nguyên là đúng
  const thiBody = { m1: [], m2: [] }
  const may = async (ten) => {
    const { ctx, page } = await vao(ten, `/?maychu=${BASE}`, THAY, () => ten === 'm1' && mang.m1)
    page.on('response', async (r) => {
      const u = new URL(r.url())
      if (!u.pathname.startsWith('/api/thi') || u.pathname.endsWith('/su-kien')) return
      thiBody[ten].push({ p: u.pathname, m: r.request().method(), s: r.status(), body: await r.text().catch(() => '') })
    })
    await page.waitForFunction(() => window.__fanroc?.editors && window.__fanroc.screen === 'home', null, { timeout: 60000 })
    const maMay = await page.evaluate(() => localStorage.getItem('tifa.maMay'))
    await page.locator('.hm-tile[data-tile="thi"]').click()
    await page.locator('.hm[data-screen="thi"] h1:has-text("chọn đội")').waitFor({ timeout: 15000 })
    return { ctx, page, maMay }
  }
  const M1 = await may('m1')
  const M2 = await may('m2')
  expect(M1.maMay && M2.maMay && M1.maMay !== M2.maMay, `hai máy phải có hai mã máy (${M1.maMay}, ${M2.maMay})`)
  // Máy 1 vẫn đăng nhập sau khi máy 2 đăng nhập cùng tài khoản (mentor 2 đội ⇒ 2 máy).
  expect((await M1.page.evaluate(async () => (await fetch('/api/toi')).status)) === 200, 'máy 1 bị đẩy ra khi máy 2 đăng nhập')
  const view = (p) => p.evaluate(() => window.__fanroc.thi().view)
  /** Ô nhiệm vụ i (0-based) của đội `ten` trên bảng trang web (sau Hạng, Đội, Tổng bản điện thoại, Trường). */
  const oNv = (page, ten, i) => page.locator('table tr', { hasText: ten }).locator('td').nth(4 + i).innerText().catch(() => '')
  /** Chữ ô bảng mong đợi cho số sao (như thi/bang.ts dongHang). */
  const oMong = (d, sao) => `${sao ? d[sao - 1] : 0}${'⭐'.repeat(sao)}`
  const chonDoi = async (M, dauThu, doiId) => {
    const card = M.page.locator('.hm[data-screen="thi"] .th-luot', dauThu ? { hasText: 'đấu thử' } : { hasNotText: 'đấu thử' })
    await card.locator(`button[data-key="doi-${doiId}"]`).click()
    await doi(async () => (await view(M.page)).buoc !== 'chon', 15000, 'chưa vào phòng')
  }
  await chonDoi(M1, false, D1)
  await chonDoi(M2, false, D2)
  for (const M of [M1, M2]) {
    const v = await view(M.page)
    expect(v.buoc === 'cho', `phòng chờ: ${v.buoc}`)
  }
  // Trang xem công khai: ngữ cảnh KHÔNG cookie.
  const xem = async (ten, ma) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    ctx.setDefaultTimeout(30000) // không thao tác nào chờ mãi
    const page = await ctx.newPage()
    lang(ten, page)
    const res = []
    page.on('response', (r) => res.push({ u: new URL(r.url()).pathname, s: r.status() }))
    page.on('requestfailed', (r) => { if (!/su-kien/.test(r.url())) errors.push(`${ten}: tải hỏng ${r.url()}`) })
    await page.goto(`${BASE}/thi/xem/${ma}`)
    await page.waitForSelector('text=● trực tiếp', { timeout: 15000 })
    expect((await ctx.cookies()).length === 0, `${ten}: có cookie`)
    return { ctx, page, res }
  }
  const X = await xem('xem-that', maXem)
  const tenNv = [...PHUONG_AN['toi-dich'].map((x) => `Tới ${x.ten}`), ...[...new Set(PHUONG_AN['quay-dau'].map((x) => Math.abs(x.goc)))].map((g) => `Quay ${g}°`), 'Dọn Khu Chữa Cháy']
  const coTen = (s) => tenNv.filter((t) => s.includes(t))
  await ngu(5500) // qua một nhịp 5 s của máy trạm
  for (const [ten, M] of [['m1', M1], ['m2', M2]]) {
    const dom = await M.page.locator('.hm[data-screen="thi"]').innerText()
    expect(!coTen(dom).length && /Chờ Ban tổ chức bấm Bắt đầu/.test(dom), `${ten} phòng chờ lộ tên nhiệm vụ / sai chữ: ${dom.slice(0, 300)}`)
    for (const b of thiBody[ten]) {
      if (b.p === '/api/thi') {
        const j = JSON.parse(b.body)
        for (const l of j.luot.filter((x) => x.id === thatId)) expect(!l.de && !('maSan' in l), `${ten}: danh sách lượt lộ đề: ${JSON.stringify(l).slice(0, 200)}`)
      } else if (b.p.startsWith(`/api/thi/${thatId}`)) {
        expect(!/lapTrinh|laiTay|ghiDe|maSan|deDaDung|"title"/.test(b.body) && !coTen(b.body).length, `${ten}: ${b.m} ${b.p} lộ đề: ${b.body.slice(0, 200)}`)
      }
    }
  }
  const nThat = thiBody.m1.filter((b) => b.p.startsWith(`/api/thi/${thatId}`)).length + thiBody.m2.filter((b) => b.p.startsWith(`/api/thi/${thatId}`)).length
  expect(nThat >= 4, `ít phản hồi của lượt thật để kiểm (${nThat})`)
  const xemText0 = await X.page.locator('#app').innerText()
  expect(!coTen(xemText0).length && /Rồng Lửa/.test(xemText0) && /Sao Mai/.test(xemText0), `trang xem trước Bắt đầu: ${xemText0.slice(0, 300)}`)
  const xemApi = await (await fetch(`${BASE}/api/thi-xem/${maXem}`)).text()
  expect(!/lapTrinh|ghiDe|maSan|"de"/.test(xemApi) && !coTen(xemApi).length, `API xem công khai lộ đề trước Bắt đầu: ${xemApi.slice(0, 200)}`)
  const xemBad = X.res.filter((r) => r.s !== 200)
  console.log('  trang xem tải:', X.res.map((r) => `${r.u} ${r.s}`).join(', '))
  expect(!xemBad.length && X.res.some((r) => /\/assets\//.test(r.u)), `trang xem: tài nguyên không 200: ${JSON.stringify(xemBad)}`)
  await M1.page.screenshot({ path: SHOT('3-phong-cho-may1') })
  await X.page.screenshot({ path: SHOT('3-xem-cong-khai-cho'), fullPage: true })
  ghi(`2 máy (mã ${M1.maMay} / ${M2.maMay}) vào phòng chờ; ${nThat} phản hồi API lượt thật + DOM + trang xem công khai (${X.res.length} tải, tất cả 200, không cookie): không tên nhiệm vụ`)

  // ── 4. Đấu thử ──────────────────────────────────────────────────────────────────────────────────────────
  for (const M of [M1, M2]) {
    await M.page.locator('.hm[data-screen="thi"] button', { hasText: 'Chọn đội khác' }).click()
    await doi(async () => (await view(M.page)).buoc === 'chon', 10000, 'về chọn đội')
  }
  await chonDoi(M1, true, D1)
  await chonDoi(M2, true, D2)
  const XT = await xem('xem-thu', (await docLuot(thuId)).maXem)
  await btc.goto(`${BASE}/thi/${thuId}`)
  await btc.waitForSelector('text=● trực tiếp', { timeout: 15000 })
  await btc.locator('[data-bd]').click()
  await doi(async () => (await docLuot(thuId)).trangThai === 'dangThi', 10000, 'đấu thử chưa bắt đầu')
  for (const M of [M1, M2]) await doi(async () => (await view(M.page)).buoc === 'thi', 12000, 'máy chưa nhận đề đấu thử')
  /** Mở nhiệm vụ lập trình i (0-based) của đề ở màn thi; trả id nhiệm vụ. */
  const moNv = async (M, i) => {
    if ((await M.page.evaluate(() => window.__fanroc.screen)) !== 'thi') await M.page.evaluate(() => window.__fanroc.go('thi'))
    await M.page.locator('.hm[data-screen="thi"] [data-key="the-lap-trinh"]').click()
    await M.page.locator(`.hm[data-screen="thi"] [data-key="nv-${i}"]`).click()
    await M.page.waitForFunction(() => window.__fanroc.screen === 'mission' && window.__fanroc.mission, null, { timeout: 20000 })
    const g = M.page.locator('.mi-guide button', { hasText: 'Đóng' })
    if (await g.isVisible()) await g.click()
    return M.page.evaluate(() => window.__fanroc.mission.id)
  }
  /** Nạp chương trình vào thẻ 0, bấm ▶, chờ chấm; trả kết quả chấm. */
  const chay = async (M, program) => {
    if (program) await M.page.evaluate((s) => window.__fanroc.editors.load(0, s), program)
    // Màn sao của lần trước còn hiện thì bấm "Làm lại" (= ▶), không thì ▶ trên thanh chạy.
    const lam = M.page.locator('.mi-res button', { hasText: 'Làm lại' })
    if (await lam.isVisible()) await lam.click()
    else await M.page.locator('.sh-run button[aria-label="Chạy"]').click()
    await M.page.waitForFunction(() => !window.__fanroc.mission?.result, null, { timeout: 10000 })
    await M.page.waitForFunction(() => window.__fanroc.mission?.result, null, { timeout: 90000 })
    return M.page.evaluate(() => ({ ...window.__fanroc.mission.result, ly: window.__fanroc.mission.reason, pose: window.__fanroc.pose(0), id: window.__fanroc.mission.id }))
  }
  const paThu = phuongAnCua(DE_DAU_THU, 0)
  await moNv(M1, 0)
  const r0 = await chay(M1, LOI_GIAI['toi-dich'][paThu.lapTrinh[0]])
  // Chương trình khối chạy theo giờ thật trong worker: lời giải mẫu (3 sao trên bộ chạy sân tất định của kiểm đề) ở trình
  // duyệt có khi lệch vài cm (0–3 sao). Phép thử cần ô của đội trên bảng công khai đúng điểm + sao của lần chạy đó.
  if (r0.stars < 3) console.log(`  (lời giải mẫu chỉ được ${r0.stars} sao ở trình duyệt: ${r0.hint ?? ''})`)
  await doi(async () => (await soLan(thuId, D1)) === 1, 15000, 'kết quả đấu thử chưa lên máy chủ')
  const diemThu = oMong(DE_DAU_THU.lapTrinh[0].diem, r0.stars)
  const tXt = await doi(async () => (await oNv(XT.page, 'Rồng Lửa', 0)) === diemThu, 20000, `trang xem đấu thử chưa hiện ô «${diemThu}»`)
  await M1.page.screenshot({ path: SHOT('4-dau-thu-may1') })
  await XT.page.screenshot({ path: SHOT('4-dau-thu-xem'), fullPage: true })
  ghi(`đấu thử: Bắt đầu → máy 1 chạy lời giải nhiệm vụ 1 (mã sân 0) ⇒ ${r0.stars} sao, ô «${diemThu}» trên trang xem công khai sau ${tXt} ms`)
  await XT.ctx.close()

  // ── 5. Lượt thật: Bắt đầu ─────────────────────────────────────────────────────────────────────────────────
  for (const M of [M1, M2]) {
    await M.page.evaluate(() => window.__fanroc.go('thi'))
    await M.page.locator('.hm[data-screen="thi"] button', { hasText: 'Rời phòng thi' }).click()
    await doi(async () => (await view(M.page)).buoc === 'chon', 10000, 'về chọn đội')
  }
  await chonDoi(M1, false, D1)
  await chonDoi(M2, false, D2)
  await btc.goto(`${BASE}/thi/${thatId}`)
  await btc.waitForSelector('text=● trực tiếp', { timeout: 15000 })
  await btc.locator('[data-bd]').click()
  await doi(async () => (await docLuot(thatId)).trangThai === 'dangThi', 10000, 'lượt thật chưa bắt đầu')
  const that = await docLuot(thatId)
  const pa = phuongAnCua(JSON.parse(await readFile(join(thiDir, 'de', `${that.deId}.json`), 'utf8')), that.maSan)
  for (const M of [M1, M2]) await doi(async () => (await view(M.page)).buoc === 'thi', 12000, 'máy chưa nhận đề thật')
  await doi(async () => /Tới |Quay /.test(await X.page.locator('#app').innerText()), 20000, 'trang xem công khai chưa hiện đề sau Bắt đầu')
  ghi(`lượt thật: Bắt đầu (mã sân ${that.maSan}: tới đích phương án ${pa.lapTrinh[0]}, quay phương án ${pa.lapTrinh[1]}) ⇒ 2 máy nhận đề, trang xem hiện tên nhiệm vụ`)

  // ── 6. Máy 1 tắt mạng, chạy một lần, bật lại ⇒ kết quả lên bảng đúng một lần ────────────────────────────────
  const nv1 = await moNv(M1, 0)
  mang.m1 = true
  await M1.ctx.route('**/api/**', (r) => r.abort('internetdisconnected'))
  const r1 = await chay(M1, LOI_GIAI['toi-dich'][pa.lapTrinh[0]])
  await ngu(6000) // ít nhất một nhịp + một lần đẩy hỏng
  const cho1 = (await M1.page.evaluate(() => window.__fanroc.thi().cho)).length
  expect(cho1 === 1 && (await soLan(thatId, D1)) === 0, `mất mạng: hàng chờ ${cho1}, máy chủ ${await soLan(thatId, D1)} lần`)
  const note1 = await M1.page.locator('.mi .mi-note').innerText()
  await M1.page.screenshot({ path: SHOT('6-may1-mat-mang') })
  await M1.ctx.unroute('**/api/**')
  const tBat = Date.now()
  await doi(async () => (await soLan(thatId, D1)) === 1, 15000, 'bật mạng lại: kết quả chưa lên máy chủ')
  const tLen = Date.now()
  const o1 = oMong(that.deDaDung.lapTrinh[0].diem, r1.stars)
  await doi(async () => (await oNv(X.page, 'Rồng Lửa', 0)) === o1, 5000, `trang xem công khai không hiện ô «${o1}» kịp (SSE) sau khi kết quả lên`)
  const tXem = Date.now() - tLen
  await ngu(6000) // thêm một nhịp: không gửi lại lần nữa
  const lan1 = await soLan(thatId, D1)
  const cho1b = (await M1.page.evaluate(() => window.__fanroc.thi().cho)).length
  expect(lan1 === 1 && cho1b === 0, `sau khi bật mạng: máy chủ ${lan1} lần, hàng chờ ${cho1b}`)
  mang.m1 = false
  await X.page.screenshot({ path: SHOT('6-xem-sau-bat-mang'), fullPage: true })
  ghi(`máy 1 tắt mạng: chạy xong (${r1.stars} sao), hàng chờ 1, máy chủ 0 lần ("${note1}"); bật lại ⇒ lên máy chủ sau ${tLen - tBat} ms, trang xem hiện ô «${o1}» sau ${tXem} ms (SSE, tải bù 15 s), đúng 1 lần`)

  // 6b. Mất phản hồi (máy chủ đã ghi nhưng máy không biết) ⇒ gửi lại, máy chủ không nhân đôi.
  let roi = 0
  await M1.ctx.route('**/api/thi/*/doi/*/lan', async (r) => {
    if (roi++ === 0) {
      await r.fetch().catch(() => {}) // tới máy chủ, rồi rớt phản hồi
      mang.m1 = true
      return r.abort('connectionreset')
    }
    return r.continue()
  })
  const r1b = await chay(M1, null)
  await doi(async () => (await M1.page.evaluate(() => window.__fanroc.thi().cho)).length === 0 && roi >= 2, 20000, `gửi lại sau mất phản hồi (lần chặn ${roi})`)
  await M1.ctx.unroute('**/api/thi/*/doi/*/lan')
  mang.m1 = false
  const lan2 = await soLan(thatId, D1)
  expect(lan2 === 2, `mất phản hồi rồi gửi lại: máy chủ có ${lan2} lần (phải 2: lần 1 + lần chạy lại, không nhân đôi)`)
  ghi(`mất phản hồi của POST /lan (máy chủ đã ghi): máy gửi lại ${roi - 1} lần, máy chủ giữ ${lan2} lần cho 2 lần chạy (${r1b.stars} sao) — không nhân đôi`)

  // ── 7. Máy 2: chương trình của em ở nhiệm vụ 2, rồi một lượt lái (phím giả), thử sửa khối khi đang lái ───────
  await moNv(M2, 1)
  // Vỏ đủ (Chế độ giáo viên) để mở khung Khối.
  if (!(await M2.page.locator('.sh[data-chrome="dev"]').count())) {
    const home = M2.page.locator('.hm[data-screen="home"]:not([hidden]) .hm-gear')
    if (await home.isVisible()) await home.click()
    else await M2.page.locator('.sh-corner:not([hidden]) button[data-view="settings"]').click()
    await M2.page.locator('.st-pop').waitFor()
    await M2.page.locator('.st-pop [data-role="teacher"] button', { hasText: 'Bật' }).click()
    await M2.page.keyboard.press('Escape')
    await M2.page.locator('.sh[data-chrome="dev"]').waitFor()
  }
  if (await M2.page.locator('[data-side="blocks"]').isHidden()) await M2.page.locator('.sh-act button[data-view="blocks"]').click()
  const r2 = await chay(M2, LOI_GIAI['quay-dau'][pa.lapTrinh[1]])
  const KHUNG = '[data-side="blocks"] .fe-panel:not([hidden]) svg.blocklySvg .blocklyBlockCanvas'
  /** Điểm bấm trên khối đầu tiên không phải mũ (khối «init ThingBot» dưới «khi Arduino khởi động»). */
  const khoiDich = () => M2.page.evaluate((k) => {
    const g = [...document.querySelectorAll(`${k} g[data-id]`)].find((e) => !e.getAttribute('data-shapes')?.includes('hat') && e.querySelector(':scope > .blocklyPath'))
    const r = g.querySelector(':scope > .blocklyPath').getBoundingClientRect()
    return { x: r.x + 8, y: r.y + r.height / 2 }
  }, KHUNG)
  /** Ô số đầu tiên đang hiện trên vùng khối. */
  const oSoDich = () => M2.page.evaluate((k) => {
    const svg = document.querySelector(k).closest('svg').getBoundingClientRect()
    const trongKhung = (r) => r.width > 0 && r.left > svg.left + 5 && r.right < svg.right - 20 && r.top > svg.top + 5 && r.bottom < svg.bottom - 20
    const t = [...document.querySelectorAll(`${k} .blocklyText`)].find((e) => /^-?[0-9.]+$/.test(e.textContent.trim()) && trongKhung(e.getBoundingClientRect()))
    if (!t) return null
    const r = t.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, v: t.textContent.trim() }
  }, KHUNG)
  const MENU = '.blocklyContextMenu:visible .goog-menuitem, .goog-menu:visible .goog-menuitem, .blocklyContextMenu:visible [role="menuitem"]'
  const O_GO = '.blocklyWidgetDiv input:visible, input.blocklyHtmlInput:visible'
  // Đối chứng (chưa khóa): cùng cách bấm mở được menu chuột phải và ô gõ số — phép thử lúc khóa mới có nghĩa.
  const dc = {}
  {
    const k = await khoiDich()
    await M2.page.mouse.click(k.x, k.y, { button: 'right' })
    await ngu(300)
    dc.menu = (await M2.page.locator(MENU).allInnerTexts()).map((x) => x.trim()).filter(Boolean)
    await M2.page.keyboard.press('Escape')
    // Chép một khối lúc chưa khóa: lúc khóa thử dán (Ctrl/⌘+V) — khối dán vào phải bị xoá / không vào được.
    await M2.page.mouse.click(k.x, k.y)
    await M2.page.keyboard.press('Control+c')
    await M2.page.keyboard.press('Meta+c')
    const o = await oSoDich()
    await M2.page.mouse.click(o.x, o.y)
    await ngu(300)
    dc.oGo = await M2.page.locator(O_GO).count()
    await M2.page.keyboard.press('Escape')
    await ngu(200)
  }
  expect(dc.menu.length > 0 && dc.oGo > 0, `đối chứng chưa khóa: không mở được menu (${dc.menu}) / ô số (${dc.oGo}) — bộ chọn của phép thử sai`)
  const ctEm = await M2.page.evaluate(() => JSON.stringify(window.__fanroc.editors.program(0)))
  await M2.page.evaluate(() => window.__fanroc.go('thi'))
  await M2.page.locator('.hm[data-screen="thi"] [data-key="the-lai-tay"]').click()
  await M2.page.locator('.hm[data-screen="thi"] [data-key="lai"]').click()
  await M2.page.locator('.hm[data-screen="thi"] [data-key="lai-ok"]').click()
  await M2.page.waitForFunction(() => window.__fanroc.thi().lai && window.__fanroc.screen === 'mission' && window.__fanroc.editors.locked(0), null, { timeout: 20000 })
  await M2.page.waitForFunction(() => window.__fanroc.editors.state(0) === 'running', null, { timeout: 15000 })
  if (await M2.page.locator('[data-side="blocks"]').isHidden()) await M2.page.locator('.sh-act button[data-view="blocks"]').click()
  const panel = M2.page.locator('[data-side="blocks"] .fe-panel:not([hidden])')
  const ct0 = await M2.page.evaluate(() => JSON.stringify(window.__fanroc.editors.program(0)))
  const dem = () => M2.page.evaluate((k) => document.querySelectorAll(`${k} g[data-id]`).length, KHUNG)
  const n0 = await dem()
  const thu = []
  // Hộp công cụ phải ẩn khi khóa (không kéo khối mới ra được).
  const hop = await M2.page.evaluate(() => {
    const p = document.querySelector('[data-side="blocks"] .fe-panel:not([hidden])')
    const vis = (s) => [...p.querySelectorAll(s)].some((e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0)
    return { locked: p.classList.contains('fe-locked'), toolbox: vis('.blocklyToolbox, .blocklyToolboxDiv'), flyout: vis('.blocklyFlyout') }
  })
  thu.push(`hộp công cụ ${hop.toolbox || hop.flyout ? 'CÒN HIỆN' : 'ẩn'}`)
  const ws = panel.locator('svg.blocklySvg').first()
  const box = await ws.boundingBox()
  const trong = { x: box.x + box.width - 40, y: box.y + box.height - 40 }
  // (0) Kéo một khối từ khay (nếu khay còn hiện) vào vùng khối.
  if (hop.flyout) {
    const fk = panel.locator('svg.blocklyFlyout .blocklyBlockCanvas > g').first()
    const fb = await fk.boundingBox()
    await M2.page.mouse.move(fb.x + 10, fb.y + 8)
    await M2.page.mouse.down()
    await M2.page.mouse.move(trong.x - 60, trong.y - 60, { steps: 10 })
    await M2.page.mouse.up()
    thu.push('kéo khối từ khay ra')
  }
  // (a) Ctrl+Z / Ctrl+Shift+Z sau khi bấm vào vùng khối.
  await M2.page.mouse.click(trong.x, trong.y)
  for (const k of ['Control+z', 'Meta+z', 'Control+Shift+z']) await M2.page.keyboard.press(k)
  thu.push('Ctrl/⌘+Z, Ctrl+Shift+Z')
  // (b) Menu chuột phải trên một khối (khối thứ hai của chương trình: «init ThingBot» dưới mũ): Nhân bản / Xoá.
  const diem = await khoiDich()
  const mucMenu = []
  for (const re of [/Nhân bản|Duplicate/i, /Xoá|Xóa|Delete/i, /Thêm chú thích|Add Comment/i]) {
    await M2.page.mouse.click(diem.x, diem.y, { button: 'right' })
    await ngu(300)
    const items = M2.page.locator(MENU)
    if (!mucMenu.length) mucMenu.push(...(await items.allInnerTexts()).map((x) => x.trim()))
    const it = items.filter({ hasText: re }).first()
    if (await it.count()) await it.click().catch(() => {})
    await M2.page.keyboard.press('Escape')
    await ngu(200)
  }
  thu.push(`menu chuột phải (mục: ${mucMenu.join(' / ') || 'không mở menu'})`)
  // (c) Chọn khối, Ctrl+C / Ctrl+V; Delete / Backspace.
  await M2.page.mouse.click(diem.x, diem.y)
  for (const k of ['Control+c', 'Control+v', 'Meta+c', 'Meta+v', 'Control+v', 'Delete', 'Backspace']) await M2.page.keyboard.press(k)
  thu.push('Ctrl/⌘+C, Ctrl/⌘+V, Delete, Backspace')
  // (d) Sửa ô số: bấm vào ô số đầu tiên, gõ số khác.
  const oSo = await oSoDich()
  let oGo = 'không có ô số'
  if (oSo) {
    await M2.page.mouse.click(oSo.x, oSo.y)
    await ngu(300)
    const inp = M2.page.locator(O_GO)
    oGo = (await inp.count()) ? `ô ${oSo.v}: MỞ ĐƯỢC ô gõ` : `ô ${oSo.v}: không mở ô gõ`
    if (await inp.count()) await inp.first().fill('77').catch(() => {})
    await M2.page.keyboard.type('77')
    await M2.page.keyboard.press('Enter')
  }
  thu.push(`sửa ô số (${oGo})`)
  // (e) Kéo khối đi chỗ khác.
  await M2.page.mouse.move(diem.x, diem.y)
  await M2.page.mouse.down()
  await M2.page.mouse.move(diem.x + 160, diem.y + 120, { steps: 8 })
  await M2.page.mouse.up()
  thu.push('kéo khối')
  await ngu(500)
  const ct1 = await M2.page.evaluate(() => JSON.stringify(window.__fanroc.editors.program(0)))
  const n1 = await dem()
  await M2.page.screenshot({ path: SHOT('7-may2-dang-lai-thu-sua') })
  expect(ct1 === ct0, `sửa khối khi đang lái đổi được chương trình:\ntrước ${ct0.slice(0, 300)}\nsau   ${ct1.slice(0, 300)}`)
  expect(n1 === n0, `khối lạc còn trên vùng khối: ${n0} → ${n1}`)
  expect(!mucMenu.length && !/MỞ ĐƯỢC/.test(oGo), `khi khóa vẫn mở được menu (${mucMenu}) / ô số (${oGo})`)
  expect(hop.locked && !hop.toolbox && !hop.flyout, `hộp công cụ còn hiện khi khóa: ${JSON.stringify(hop)}`)
  expect((await M2.page.evaluate(() => window.__fanroc.editors.state(0))) === 'running', 'TeleOp không còn chạy sau khi thử sửa')
  // Lái bằng phím giả.
  await M2.page.evaluate(() => document.activeElement?.blur?.())
  const p0 = await M2.page.evaluate(() => window.__fanroc.pose(0))
  await M2.page.keyboard.down('w')
  await ngu(1500)
  await M2.page.keyboard.up('w')
  await M2.page.keyboard.down('a')
  await ngu(400)
  await M2.page.keyboard.up('a')
  await ngu(300)
  const p1 = await M2.page.evaluate(() => window.__fanroc.pose(0))
  const di = Math.hypot(p1.x - p0.x, p1.z - p0.z)
  expect(di > 0.1, `phím W không lái được robot (đi ${di.toFixed(3)} m)`)
  // "Xong lượt": bấm hai lần.
  const nutXong = M2.page.locator('.mi button[data-role="grade"]')
  expect((await nutXong.innerText()).trim() === 'Xong lượt', `nút chấm khi lái: "${await nutXong.innerText()}"`)
  await nutXong.click()
  expect(await M2.page.evaluate(() => !!window.__fanroc.thi().lai), 'bấm Xong lượt một lần đã kết thúc lượt')
  await nutXong.click()
  await M2.page.waitForFunction(() => !window.__fanroc.thi().lai, null, { timeout: 10000 })
  const ctSau = await M2.page.evaluate(() => JSON.stringify(window.__fanroc.editors.program(0)))
  expect(!(await M2.page.evaluate(() => window.__fanroc.editors.locked(0))), 'hết lượt vẫn khoá vùng khối')
  expect(ctSau === ctEm, `hết lượt không trả chương trình của em:\nem  ${ctEm.slice(0, 200)}\nsau ${ctSau.slice(0, 200)}`)
  await doi(async () => (await soLai(thatId, D2)) === 1, 15000, 'lượt lái chưa lên máy chủ')
  await M2.page.screenshot({ path: SHOT('7-may2-xong-luot') })
  ghi(`máy 2: nhiệm vụ 2 (${r2.stars} sao; đối chứng chưa khóa: menu chuột phải «${dc.menu.join(' / ')}», ô số mở được) rồi lượt lái 1 — thử ${thu.join('; ')} ⇒ chương trình TeleOp không đổi, ${n0} khối như cũ, vẫn chạy; W lái robot ${di.toFixed(2)} m; Xong lượt (2 lần) ⇒ trả chương trình của em, lượt lên máy chủ`)

  // ── 8. Cộng giờ 1 phút ⇒ đồng hồ hai máy cùng tăng ─────────────────────────────────────────────────────────
  const cuoi = (M) => M.page.evaluate(() => {
    const v = window.__fanroc.thi().view
    return v.buoc === 'thi' ? Date.now() + v.conLai : null
  })
  const e0 = [await cuoi(M1), await cuoi(M2)]
  expect(e0.every((x) => x !== null), `máy chưa ở màn thi: ${e0}`)
  await btc.locator('[data-phut]').fill('1')
  await btc.locator('[data-cong]').click()
  await doi(async () => (await docLuot(thatId)).ketThuc === that.ketThuc + 60_000, 10000, 'máy chủ chưa cộng giờ')
  const tCong = []
  for (const [i, M] of [M1, M2].entries()) tCong.push(await doi(async () => ((await cuoi(M)) ?? 0) >= e0[i] + 55_000, 40000, `máy ${i + 1} chưa thấy cộng giờ`))
  const e1 = [await cuoi(M1), await cuoi(M2)]
  await M2.page.screenshot({ path: SHOT('8-may2-cong-gio') })
  ghi(`cộng giờ 1 phút: hai máy thấy sau ${tCong.join(' / ')} ms, giờ kết thúc dời +${Math.round((e1[0] - e0[0]) / 1000)} s / +${Math.round((e1[1] - e0[1]) / 1000)} s`)

  // ── 9. Hết giờ (tua giờ máy chủ) ⇒ ▶ bị khoá ────────────────────────────────────────────────────────────────
  const kt = (await docLuot(thatId)).ketThuc
  lech = kt - Date.now() + 1500
  for (const M of [M1, M2]) await doi(async () => (await view(M.page)).buoc === 'het', 15000, 'máy chưa thấy hết giờ')
  const lanTruoc = await soLan(thatId, D1)
  await M1.page.evaluate((id) => window.__fanroc.go('mission', { id }), nv1)
  await M1.page.waitForFunction(() => window.__fanroc.screen === 'mission', null, { timeout: 10000 })
  await M1.page.locator('.sh-run button[aria-label="Chạy"]').click()
  await ngu(2000)
  const sau = await M1.page.evaluate(() => ({ st: window.__fanroc.editors.state(0), cho: window.__fanroc.thi().cho.length, kq: window.__fanroc.mission?.result ?? null }))
  const note9 = await M1.page.locator('.mi').innerText().catch(() => '')
  await M1.page.screenshot({ path: SHOT('9-may1-het-gio-chay') })
  expect(sau.st !== 'running' && sau.cho === 0 && !sau.kq, `hết giờ mà ▶ vẫn chạy: ${JSON.stringify(sau)}`)
  expect(/Hết giờ thi/.test(note9), `không báo Hết giờ thi: ${note9.slice(0, 200)}`)
  expect((await soLan(thatId, D1)) === lanTruoc, 'hết giờ mà máy chủ nhận thêm lần chạy')
  ghi('tua giờ máy chủ qua giờ kết thúc ⇒ hai máy về màn Hết giờ; ▶ ở nhiệm vụ 1 không chạy, báo "Hết giờ thi"')

  // ── 10. Công bố ───────────────────────────────────────────────────────────────────────────────────────────
  // Máy chủ chỉ nhận Công bố khi đã hết giờ ≥ 60 s: trước đó nút tắt, đếm ngược; tua thêm 61 s rồi bấm.
  await btc.reload()
  await btc.waitForSelector('text=● trực tiếp', { timeout: 15000 })
  const cb0 = await btc.locator('[data-cb]').evaluate((b) => ({ tat: b.disabled, chu: b.textContent }))
  expect(cb0.tat && /chờ \d+ s/.test(cb0.chu), `Công bố chưa đủ 60 s sau hết giờ mà nút không khoá/đếm ngược: ${JSON.stringify(cb0)}`)
  const som = await btc.evaluate(async (u) => {
    const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
    return { st: r.status, why: (await r.json().catch(() => ({}))).why }
  }, `/api/thi/${thatId}/cong-bo`)
  expect(som.st === 409 && som.why === 'cho-nop', `máy chủ nhận Công bố sớm: ${JSON.stringify(som)}`)
  lech = kt - Date.now() + 61_500
  await btc.reload()
  await btc.waitForSelector('text=● trực tiếp', { timeout: 15000 })
  await btc.waitForSelector('[data-cb]:not([disabled])', { timeout: 15000 })
  await btc.locator('[data-cb]').click()
  await doi(async () => (await docLuot(thatId)).trangThai === 'congBo', 10000, 'chưa công bố')
  await doi(async () => /đã công bố/i.test(await X.page.locator('#app').innerText()), 20000, 'trang xem chưa hiện đã công bố')
  for (const M of [M1, M2]) {
    await M.page.evaluate(() => window.__fanroc.go('thi'))
    await doi(async () => /Ban tổ chức đã công bố kết quả/.test(await M.page.locator('.hm[data-screen="thi"]').innerText()), 15000, 'máy chưa thấy công bố')
  }
  const bang = (await (await fetch(`${BASE}/api/thi-xem/${maXem}`)).json()).bang
  const r1d = bang.find((r) => r.doiId === D1)
  const r2d = bang.find((r) => r.doiId === D2)
  const dNv1 = that.deDaDung.lapTrinh[0].diem
  const diemTot = Math.max(...[r1, r1b].map((r) => (r.stars ? dNv1[r.stars - 1] : 0)))
  expect(r1d.nv[0]?.diem === diemTot && r2d.lai?.daDung === 1, `bảng cuối: ${JSON.stringify(bang)}`)
  const xemCuoi = await X.page.locator('#app').innerText()
  expect(!/@/.test(xemCuoi), 'trang xem công khai hiện email')
  await btc.screenshot({ path: SHOT('10-btc-cong-bo'), fullPage: true })
  await X.page.screenshot({ path: SHOT('10-xem-cong-bo'), fullPage: true })
  await M1.page.screenshot({ path: SHOT('10-may1-cong-bo') })
  ghi(`Công bố: hết giờ +~10 s nút khoá đếm ngược (${cb0.chu}), máy chủ 409 cho-nop; tua +61 s ⇒ bấm được; máy chủ congBo, trang xem + hai máy hiện đã công bố; bảng: Rồng Lửa NV1 ${r1d.nv[0].diem} điểm (tốt nhất của 2 lần) (tổng ${r1d.tong}), Sao Mai lái ${r2d.lai.diem} điểm/${r2d.lai.daDung} lượt (tổng ${r2d.tong})`)

  const xemBad2 = X.res.filter((r) => r.s !== 200)
  expect(!xemBad2.length, `trang xem: tài nguyên không 200: ${JSON.stringify(xemBad2)}`)
  expect(!errors.length, `lỗi trang: ${errors.join(' | ')}`)
  ok = true
  console.log(`ảnh: ${resolve(tmpdir(), 'e2e-thi-*.png')}`)
  console.log(`E2E thi nhiệm vụ online: PASS (${buoc.length} bước)`)
} finally {
  await browser.close()
  for (const c of conns) c.destroy()
  srv.close()
  if (!ok) {
    console.error('E2E thi nhiệm vụ online: FAIL', errors)
    process.exitCode = 1
  }
}
