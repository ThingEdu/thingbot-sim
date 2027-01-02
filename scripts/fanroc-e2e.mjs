/**
 * Phép thử đầu-cuối của sân FANROC trên trình duyệt thật (Playwright, lấy từ checkout ThingBlock như ftc-e2e.mjs
 * của nhánh spike/ursim).
 *
 *   npm run e2e:fanroc                 # tự bật Vite dev trên một cổng trống rồi chạy hết, tắt Vite:
 *     N3–N6, N6b–N6d, N2c (màn chính / ⚙ / Xưởng, Task 13) · N11, N11b, N11c (Luật chơi + Robot mẫu, Task 17) ·
 *     N7, N7b, N8 (nhiệm vụ, Task 14) · N8c (nhiệm vụ 11 Leo Thang Cứu Hỏa, luật V4) · N9, N9b–N9i, N10 (giải đấu, Task 15; N9i luật V4) · N1, N1b, N1c (vỏ, Task 11) ·
 *     N2, N2b (bảng điểm, Task 12) · E1–E4, E6–E11 (ý cũ của sân, viết lại theo giao diện mới ở Task 16; E5 Human
 *     Player bấm phím đã xoá cùng tính năng) · L1–L4 (Thi qua mạng LAN: hai trang + hub Rust; cần `cargo build --features lan-hub --bin fanroc-lan-hub` trong src-tauri) ·
 *     B1–B3 (Ban tổ chức + điện thoại trọng tài + màn chiếu: máy chủ Rust, cần `cargo build --features btc-server --bin fanroc-btc-server` trong src-tauri)
 *   FANROC_URL=http://localhost:5191/mo-phong/fanroc.html npm run e2e:fanroc   # dùng trang đang chạy sẵn
 *   npm run e2e:fanroc -- E3 E5        # chỉ chạy các phép thử có tên bắt đầu như vậy
 *
 * Tay cầm giả: addInitScript ghi đè navigator.getGamepads theo `window.__pads` (mỗi phần tử một tay theo
 * Gamepad.index, null = rút ra). E9 đo khung hình bằng requestAnimationFrame trong Chromium có GPU (ANGLE Metal).
 */
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { barYaw, pointAt } from '../src/fanroc/ladder.ts'
import { climb, straight, turtle } from '../src/fanroc/missions/solutions.ts'
import { MISSIONS } from '../src/fanroc/missions/data.ts'
import { newTournament, playersIn, played, seatIds } from '../src/fanroc/ui/tournament.ts'
import { record } from '../src/fanroc/tournament.ts'
import { writeXlsx, readXlsx } from '../src/fanroc/btc/xlsx.ts'

const ROOT = resolve(import.meta.dirname, '..')
const THINGBLOCK = resolve(process.env.THINGBLOCK_EDITOR ?? resolve(ROOT, '../thingblock-editor-sim'))
const req = createRequire(resolve(THINGBLOCK, 'package.json'))
const { chromium } = req('playwright')
const JSZip = createRequire(resolve(ROOT, 'package.json'))('jszip')
const only = process.argv.slice(2)
/** Thư mục lưu ảnh chụp (N2, N2b) nếu đặt. */
const SHOTS = process.env.FANROC_SHOTS ?? ''

// ---------- Máy chủ Vite riêng (không dùng cổng 5190 của checkout khác) ----------
const freePort = () =>
  new Promise((ok, fail) => {
    const s = createServer()
    s.once('error', fail)
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => ok(port))
    })
  })

let vite = null
async function startServer() {
  if (process.env.FANROC_URL) return process.env.FANROC_URL
  const port = await freePort()
  vite = spawn(resolve(ROOT, 'node_modules/.bin/vite'), ['--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let out = ''
  vite.stdout.on('data', (d) => (out += d))
  vite.stderr.on('data', (d) => (out += d))
  const url = `http://127.0.0.1:${port}/mo-phong/fanroc.html`
  const t0 = Date.now()
  while (Date.now() - t0 < 30000) {
    if (vite.exitCode !== null) throw new Error(`Vite thoát sớm:\n${out}`)
    try {
      if ((await fetch(url)).ok) return url
    } catch {
      /* chưa lên */
    }
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error(`Vite không lên sau 30 s:\n${out}`)
}
const stopServer = () => {
  if (vite && vite.exitCode === null) vite.kill('SIGTERM')
}
process.on('exit', stopServer)

// ---------- Khung phép thử ----------
const FAKE_PADS = () => {
  window.__pads = []
  const make = (p, i) => ({
    id: `tay giả ${i + 1}`, index: i, connected: true, mapping: 'standard', timestamp: performance.now(),
    axes: [...p.axes], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
  })
  navigator.getGamepads = () => window.__pads.map((p, i) => (p ? make(p, i) : null))
}
const UP = [0, -1, 0, -1] // cả hai cần đẩy lên hết (LY = RY = 0 theo ps2_*)
const MID = [0, 0, 0, 0] // thả tay: cần 128

let URL_ = ''
let browser
const results = []
async function test(name, fn, viewport = { width: 1440, height: 860 }) {
  if (only.length && !only.some((o) => name.startsWith(o))) return
  const phone = viewport.width < 500
  const context = await browser.newContext({ viewport, isMobile: phone, hasTouch: phone, acceptDownloads: true })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript(FAKE_PADS)
  const t0 = Date.now()
  let ok = false
  let detail = ''
  try {
    detail = (await fn(page, errors)) ?? ''
    ok = !errors.length
    if (errors.length) detail += ` · lỗi JS: ${errors[0]}`
  } catch (e) {
    detail = e.message.split('\n')[0]
  }
  results.push({ name, ok })
  console.log(`${ok ? 'ĐẠT  ' : 'TRƯỢT'}  ${name}  (${((Date.now() - t0) / 1000).toFixed(1)} s)  ${detail}`)
  await context.close()
}
const expect = (cond, msg) => {
  if (!cond) throw new Error(msg)
}

// ---------- Thao tác trên trang ----------
// Task 13: mở trang là vào màn chính; trận / đấu tập vào bằng `__fanroc.go` (N4, N6 đi bằng giao diện thật). Khung ⚙
// mới (.st-pop, ui/settings.ts): chế độ, liên minh, mức máy, tốc độ, đồ hoạ…; ai lái từng ghế ở mục Nâng cao.
async function open(page) {
  await page.goto(URL_)
  await page.waitForFunction(() => window.__fanroc?.editors && document.querySelector('#stage canvas') && window.__fanroc.screen === 'home', null, { timeout: 60000 })
  await page.locator('.hm[data-screen="home"]').waitFor({ timeout: 10000 })
}
/** Đổi màn qua router (đợi dựng xong phiên mới). */
const go = (page, screen) => page.evaluate((s) => window.__fanroc.go(s), screen)
const setPad = (page, i, axes) => page.evaluate(([i, axes]) => (window.__pads[i] = axes && { axes }), [i, axes])
const pose = (page, i = 0) => page.evaluate((i) => window.__fanroc.pose(i), i)
const dist = (a, b) => Math.hypot(b.x - a.x, b.z - a.z)
const deg = (rad) => (rad * 180) / Math.PI
const closeSettings = (page) => page.keyboard.press('Escape')
const GEAR = '.sh-corner:not([hidden]) button[data-view="settings"], .sh[data-chrome="dev"] .sh-act button[data-view="settings"]'
const HOME = '.sh-corner:not([hidden]) button[aria-label="Màn chính"], .sh[data-chrome="dev"] .sh-act button[aria-label="Màn chính"]'
/** Mở khung ⚙ nếu đang đóng (màn chính: nút ⚙ góc trên; màn khác: cột biểu tượng). */
async function settings(page) {
  if (await page.locator('.st-pop').isVisible()) return
  const home = page.locator('.hm[data-screen="home"]:not([hidden]) .hm-gear')
  if (await home.isVisible()) await home.click()
  else await page.locator(GEAR).click()
  await page.locator('.st-pop').waitFor()
}
/** Màn chơi gọn (ẩn cột biểu tượng / Serial / thanh trạng thái): bật Chế độ giáo viên ở ⚙ để có đủ vỏ lập trình. */
async function devChrome(page) {
  if (await page.locator('.sh[data-chrome="dev"]').count()) return
  await settings(page)
  await page.locator('.st-pop [data-role="teacher"] button', { hasText: 'Bật' }).click()
  await closeSettings(page)
  await page.locator('.sh[data-chrome="dev"]').waitFor()
}
/** Mở khung bên "Khối" nếu đang đóng. */
async function blocksSide(page) {
  await devChrome(page)
  if (await page.locator('[data-side="blocks"]').isHidden()) await page.locator('.sh-act button[data-view="blocks"]').click()
}
/** Ô chọn người lái ghế i (⚙ › Nâng cao): player-0 / player-1 / agent-* / copy-0 / copy-1. */
const seat = async (page, i, value) => {
  await settings(page)
  const adv = page.locator('.st-pop details[data-role="advanced"]')
  if (!(await adv.evaluate((d) => d.open))) await adv.locator('summary').click()
  await page.locator(`.st-pop select[data-seat="${i}"]`).selectOption(value)
}
/** Nút chữ trong khung ⚙ (mở khung trước). */
const bar = async (page, text) => {
  await settings(page)
  return page.locator('.st-pop button', { hasText: text }).first()
}
/** Nút của thanh chạy nổi theo aria-label. */
const runBtn = (page, label) => page.locator(`.sh-run button[aria-label="${label}"]`)
const panel = (page) => page.locator('.fe-panel:not([hidden])')
/**
 * Đặt robot i vào làn trống sát rào bên (x = ±0.95 m, nhìn về phía núi) bằng RobotBody.setPose có sẵn: từ ô xuất
 * phát đi thẳng 0.35 m là đụng giá cờ, robot xoay lệch — phép thử lái cần đường trống.
 */
const LANE = [{ x: -0.95, z: 1.0, yaw: 0 }, { x: 0.95, z: 1.0, yaw: 0 }]
const place = (page, i) => page.evaluate(([i, p]) => window.__fanroc.robots[i].setPose(p), [i, LANE[i]])
const tab = async (page, i) => {
  await blocksSide(page)
  return page.locator('.fe-tabs button').nth(i)
}
const linkState = (page, i) => page.evaluate((i) => window.__fanroc.editors.state(i), i)

/** Robot 2–4 đứng yên: chạy theo chương trình của bạn 1 trên bo riêng (tay cầm trung tính). `keep2`: giữ ghế 2 (bạn 2). */
async function quietOthers(page, keep2 = false) {
  if (!keep2) await seat(page, 1, 'copy-0')
  await seat(page, 2, 'copy-0')
  await seat(page, 3, 'copy-0')
  await closeSettings(page)
}
/** Qua 10 s xả bóng: robot của em có chương trình nên tốc độ khoá ×1 (R24) — tua đồng hồ trận tới cuối xả bóng. */
async function skipRelease(page) {
  await page.evaluate(() => {
    const m = window.__fanroc.match
    if (m.phase === 'release') m.t = -0.02
  })
  await page.waitForFunction(() => window.__fanroc.match.phase === 'play', null, { timeout: 30000 })
}
/** Hai bạn chơi (⚙ › Hai bạn chơi). */
async function twoPlayers(page) {
  await (await bar(page, 'Hai bạn')).click()
  await page.waitForFunction(() => window.__fanroc.keypads().length === 2)
  await closeSettings(page)
}
/** Bấm ▶ Chạy ở thẻ i và chờ bo ảo chạy. */
async function run(page, i) {
  await (await tab(page, i)).click()
  await runBtn(page, 'Chạy').click()
  await page.waitForFunction((i) => window.__fanroc.editors.state(i) === 'running', i, { timeout: 15000 })
  await page.waitForTimeout(300) // bo ảo khởi động, gửi ảnh chụp PWM đầu
}
/**
 * Đấu tập, robot khác đứng yên; tay cầm cắm trước để gắn đúng ghế. Đấu tập không có 10 s xả bóng (ruling R31: tua
 * sẵn lúc tạo trận) nên trận mới mở ra đã ở pha thi đấu, t = 0. `pads` = 2 ⇒ hai bạn chơi (bạn 2 lái Robot 2).
 */
async function practice(page, pads = 1) {
  await open(page)
  for (let i = 0; i < pads; i++) {
    await setPad(page, i, MID)
    await page.waitForTimeout(150) // mỗi tay một khung để gắn ghế theo thứ tự cắm
  }
  if (pads === 2) await twoPlayers(page)
  await go(page, 'practice')
  await quietOthers(page, pads === 2)
  await page.evaluate(() => (window.__oldMatch = window.__fanroc.match))
  await runBtn(page, 'Về chỗ cũ').click() // trận mới với ghế vừa chọn
  await page.waitForFunction(() => {
    const m = window.__fanroc.match
    return m !== window.__oldMatch && m.practice && m.phase === 'play' && m.t < 1
  }, null, { timeout: 30000 })
}
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: resolve(SHOTS, name) })
}

// ---------- Các tình huống ----------
async function main() {
  URL_ = await startServer()
  console.log(`Trang: ${URL_}`)
  browser = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist'] })
  await gameTests()
  await missionTests()
  await tournamentTests()
  await shellTests()
  await lanTests()
  await noiBoTests()
  await btcTests()

  await test('E1 trang tải, không lỗi console, tiêu đề và chữ bảng điểm tiếng Việt', async (page) => {
    await open(page)
    await go(page, 'match')
    await page.waitForTimeout(1500)
    const title = await page.title()
    // Task 12: bảng điểm Đỏ | chung | Xanh thay HUD cũ; kiểm tra theo luật ở thẻ "Sự kiện trận".
    const hud = await page.locator('.sb').innerText()
    const events = await page.locator('.sh-pbody[data-panel="events"]').textContent()
    expect(title === 'ThingBot FanRoc Challenge', `tiêu đề "${title}"`)
    expect(/XẢ BÓNG/.test(hud) && /ĐỎ/.test(hud) && /XANH/.test(hud) && /Bạn 1/.test(hud) && /Chuồn Chuồn/.test(hud), `bảng điểm: ${hud.replace(/\n/g, ' ').slice(0, 120)}`)
    expect(/Kiểm tra theo luật/.test(events) && /Nhật ký trận/.test(events), `thẻ Sự kiện trận: ${events.slice(0, 80)}`)
    expect((await page.locator('.fe-tabs button').first().innerText()).startsWith('Bạn 1'), 'thiếu thẻ khối Bạn 1')
    // Bấm "Về chỗ cũ" ba lần liền (cùng một khung): các lần dựng trận không chồng nhau, không giải phóng một thế giới
    // Rapier hai lần (lỗi JS sẽ làm phép thử trượt), trận cuối vẫn chạy.
    await page.evaluate(() => {
      const again = document.querySelector('.sh-run button[data-run="reset"]')
      for (let k = 0; k < 3; k++) again.click()
    })
    await page.waitForTimeout(2000)
    const t = await page.evaluate(() => window.__fanroc.match.t)
    expect(t > -9.5, `sau 3 lần Về chỗ cũ đồng hồ đứng ở t = ${t.toFixed(2)}`)
    return `"${title}" · bảng điểm: ${hud.split('\n').slice(0, 4).join(' ')} · 3 lần Về chỗ cũ liền: t = ${t.toFixed(1)} s`
  })

  await test('E2 mẫu TeleOp + đẩy 2 cần lên 2 s ⇒ Robot 1 tiến về phía núi', async (page) => {
    await practice(page)
    await run(page, 0) // thẻ bạn 1 đã có sẵn mẫu TeleOp Maker
    await place(page, 0)
    await page.waitForTimeout(200)
    const a = await pose(page)
    await setPad(page, 0, UP)
    await page.waitForTimeout(2000)
    const b = await pose(page)
    const dz = a.z - b.z
    const dyaw = Math.abs(deg(b.yaw - a.yaw))
    expect(dz > 0.3, `z giảm ${dz.toFixed(3)} m (cần > 0.3)`)
    expect(dyaw < 10, `lệch hướng ${dyaw.toFixed(1)}°`)
    return `z giảm ${dz.toFixed(3)} m, lệch ${dyaw.toFixed(1)}°`
  })

  await test('E3 thả tay ⇒ dừng trong 0.5 s; rút tay ⇒ dừng; 2 tay: rút tay 1 thì Robot 2 vẫn chạy', async (page) => {
    await practice(page, 2)
    await run(page, 0)
    await run(page, 1)
    // a) thả tay
    await place(page, 0)
    await setPad(page, 0, UP)
    await page.waitForTimeout(1000)
    await setPad(page, 0, MID)
    await page.waitForTimeout(500)
    const a1 = await pose(page)
    await page.waitForTimeout(500)
    const a2 = await pose(page)
    expect(dist(a1, a2) < 0.01, `thả tay: sau 0.5 s vẫn trôi ${dist(a1, a2).toFixed(4)} m`)
    // b) rút tay giữa lúc đang đẩy
    await place(page, 0)
    await page.waitForTimeout(200)
    const bs = await pose(page)
    await setPad(page, 0, UP)
    await page.waitForTimeout(800)
    const b0 = await pose(page)
    expect(bs.z - b0.z > 0.1, `rút tay: trước khi rút robot chỉ tiến ${(bs.z - b0.z).toFixed(3)} m`)
    await setPad(page, 0, null)
    await page.waitForTimeout(500)
    const b1 = await pose(page)
    await page.waitForTimeout(800)
    const b2 = await pose(page)
    expect(dist(b1, b2) < 0.01, `rút tay: robot vẫn chạy ${dist(b1, b2).toFixed(4)} m`)
    const card = await page.locator('.rc-me').innerText()
    expect(/Tay cầm 1 đã rút ra/.test(card), `thẻ robot của em: ${card}`)
    // c) hai tay: cắm lại tay 1, cả hai đẩy, rút tay 1 ⇒ Robot 1 dừng, Robot 2 vẫn tiến
    await place(page, 0)
    await place(page, 1)
    await setPad(page, 0, UP)
    await setPad(page, 1, UP)
    await page.waitForTimeout(800)
    await setPad(page, 0, null)
    await page.waitForTimeout(500)
    const c1 = [await pose(page, 0), await pose(page, 1)]
    await page.waitForTimeout(800)
    const c2 = [await pose(page, 0), await pose(page, 1)]
    const r2 = c1[1].z - c2[1].z
    expect(dist(c1[0], c2[0]) < 0.01, `2 tay: Robot 1 vẫn chạy ${dist(c1[0], c2[0]).toFixed(4)} m sau khi rút tay 1`)
    expect(r2 > 0.1, `2 tay: Robot 2 chỉ tiến ${r2.toFixed(3)} m khi tay 2 vẫn đẩy`)
    return `thả: trôi ${dist(a1, a2).toFixed(4)} m · rút: trôi ${dist(b1, b2).toFixed(4)} m · 2 tay: R1 trôi ${dist(c1[0], c2[0]).toFixed(4)} m, R2 tiến ${r2.toFixed(3)} m`
  })

  await test('E4 chương trình lỗi ⇒ robot dừng, lỗi tiếng Việt cạnh vùng khối, đồng hồ trận vẫn chạy', async (page) => {
    await open(page)
    await go(page, 'match')
    await quietOthers(page)
    await runBtn(page, 'Về chỗ cũ').click()
    await page.waitForFunction(() => window.__fanroc.match.t < -9)
    await skipRelease(page)
    // Chạy tới 1 s rồi chia số nguyên cho 0 (bo ảo dừng vì IntegerDivideByZero).
    await page.evaluate(() => {
      const n = (v) => ({ shadow: { type: 'math_number', fields: { NUM: v } } })
      const motor = (m, v, next) => ({ type: 'thingBotC3_setMotor', fields: { MOTOR: String(m), DIRECTION: 'forward' }, inputs: { SPEED: v }, ...(next ? { next: { block: next } } : {}) })
      const wait = (s, next) => ({ type: 'control_wait', inputs: { DURATION: { shadow: { type: 'math_positive_number', fields: { NUM: s } } } }, next: { block: next } })
      const div0 = { ...n(0), block: { type: 'operator_divide', inputs: { NUM1: n(100), NUM2: n(0) } } }
      window.__fanroc.editors.load(0, { blocks: { languageVersion: 0, blocks: [
        { type: 'event_whenarduinobegin', x: 30, y: 30, next: { block: { type: 'thingBotC3_init', next: { block: motor(1, n(70), motor(2, n(70), wait(1, motor(1, div0)))) } } } },
        { type: 'event_whenarduinoloop', x: 30, y: 400 },
      ] } })
    })
    await place(page, 0)
    await page.waitForTimeout(200)
    const a = await pose(page)
    await run(page, 0)
    await page.waitForFunction(() => window.__fanroc.editors.state(0) === 'error', null, { timeout: 10000 })
    const b = await pose(page)
    await page.waitForTimeout(300)
    const c = await pose(page)
    const t1 = await page.evaluate(() => window.__fanroc.match.t)
    await page.waitForTimeout(1000)
    const d = await pose(page)
    const t2 = await page.evaluate(() => window.__fanroc.match.t)
    const phase = await page.evaluate(() => window.__fanroc.match.phase)
    const err = panel(page).locator('.fe-error')
    const text = (await err.isVisible()) ? await err.innerText() : ''
    // Lỗi nằm trong Side Bar Khối (khung bên đang mở), không phải chỗ khác.
    const inSide = await page.locator('[data-side="blocks"]:not([hidden]) .fe-panel:not([hidden]) .fe-error').isVisible()
    expect(inSide, 'lỗi không hiện trong Side Bar Khối')
    expect(a.z - b.z > 0.1, `trước lỗi robot chỉ đi ${(a.z - b.z).toFixed(3)} m — chương trình không chạy?`)
    expect(dist(c, d) < 0.01, `sau lỗi robot vẫn chạy ${dist(c, d).toFixed(4)} m`)
    expect(text.includes('Chương trình dừng vì lỗi: chia một số nguyên cho 0'), `lỗi hiện: "${text}"`)
    expect(phase === 'play' && t2 - t1 > 0.8, `đồng hồ: ${t1.toFixed(2)} → ${t2.toFixed(2)} s, pha ${phase}`)
    return `đi ${(a.z - b.z).toFixed(2)} m rồi dừng (trôi ${dist(c, d).toFixed(4)} m) · "${text}" · đồng hồ ${t1.toFixed(1)} → ${t2.toFixed(1)} s`
  })

  // Không có E5: phép thử Human Player bấm phím Q/A/S/D đã xoá cùng tính năng (Task 10 bỏ KEYMAP, Human Player luôn
  // tự động — chốt 04/11). Luật nạp bóng P04–P07 có phép thử Node ở human.test.ts.

  await test('E6 trận ×40 với 4 agent ⇒ HẾT GIỜ, bảng đội 4 dòng, màn kết quả: Điểm nhiệm vụ = tổng 6 mục, điểm trận = ⌈nhiệm vụ × hệ số⌉, 4 dòng leo xà', async (page) => {
    await open(page)
    await go(page, 'match')
    await seat(page, 0, 'agent-medium')
    await closeSettings(page)
    await runBtn(page, 'Về chỗ cũ').click()
    await page.waitForFunction(() => window.__fanroc.match.t < -9)
    const sp = await page.evaluate(() => window.__fanroc.setSpeed(40))
    expect(sp === 40, `tốc độ thật ×${sp}`)
    const t0 = Date.now()
    await page.waitForFunction(() => window.__fanroc.match.phase === 'end', null, { timeout: 240000 })
    const wall = (Date.now() - t0) / 1000
    await page.waitForTimeout(500)
    const phase = await page.locator('.sb-phase').innerText()
    const rows = await page.locator('.fr-teams .fr-chk').count() // bảng đội (lỗi nhẹ / thẻ) ở thẻ Sự kiện trận
    const total = Number(await page.locator('.sb-result .sb-big').innerText())
    // Luật V4: 6 mục cộng ("+15", "−6", "0"; dấu trừ U+2212) ra Điểm nhiệm vụ; rồi "Hệ số nhân × 1,55", (nếu nhân)
    // "Điểm trận ⌈205 × 1,55⌉ = 318", rồi 4 dòng LEO XÀ "+0,20"… — không phải mọi dòng đều là số cộng.
    const rowsOf = await page.locator('.sb-result [data-side="total"] .sb-row').evaluateAll((es) =>
      es.map((e) => [e.querySelector('span')?.textContent ?? '', e.querySelector('b')?.textContent ?? '']),
    )
    const num = (t) => Number(t.replace('−', '-'))
    const val = (label) => rowsOf.find(([l]) => l === label)?.[1]
    const items = rowsOf.slice(0, 6).map(([, v]) => num(v))
    const sum = items.reduce((s, v) => s + v, 0)
    const mission = num(val('Điểm nhiệm vụ') ?? 'NaN')
    const pct = Math.round(Number((val('Hệ số nhân') ?? '').replace('× ', '').replace(',', '.')) * 100)
    const want = mission > 0 ? Math.ceil((mission * pct) / 100) : mission
    const climbRows = rowsOf.length - 8 - (val('Điểm trận') ? 1 : 0)
    const model = await page.evaluate(() => window.__fanroc.match.result().score)
    expect(phase === 'HẾT GIỜ', `pha "${phase}"`)
    expect(rows === 4, `bảng đội ${rows} dòng`)
    expect(sum === mission && mission === model.mission && pct === model.multPct, `mục ${items.join(' ')} = ${sum}, Điểm nhiệm vụ ${mission}, hệ số ${pct} (mô hình ${model.mission} × ${model.multPct})`)
    expect(total === want && total === model.total, `điểm ${total}, ⌈${mission} × ${pct}%⌉ = ${want}, mô hình ${model.total}`)
    expect(climbRows === 4, `${climbRows} dòng leo xà: ${rowsOf.map((r) => r.join(' ')).join(' | ')}`)
    return `190 s trận trong ${wall.toFixed(1)} s · ${items.join(' + ')} = ${mission} × ${pct}% ⇒ ${total}`
  })

  await test('E7 "Tải về để nạp" tải tệp .tb giải nén ra project.json', async (page) => {
    await open(page)
    await go(page, 'practice')
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), runBtn(page, 'Tải .tb để nạp ThingBot').click()])
    const name = dl.suggestedFilename()
    const dir = await mkdtemp(resolve(tmpdir(), 'fanroc-tb-'))
    const file = resolve(dir, name)
    await dl.saveAs(file)
    const zip = await JSZip.loadAsync(await readFile(file))
    const pj = zip.file('project.json')
    expect(name.endsWith('.tb'), `tên tệp "${name}"`)
    expect(pj, `trong zip chỉ có: ${Object.keys(zip.files).join(', ')}`)
    const project = JSON.parse(await pj.async('string'))
    expect(Array.isArray(project.targets) && project.targets.length > 0, 'project.json không có targets')
    // Khối của em có ô số (R37): tải về ⇒ lời nhắc "chưa nạp được ThingBot thật"; nạp chương trình khác hoặc bấm Chạy
    // ⇒ lời nhắc cũ được xoá (trước đây còn treo mãi).
    const warn = () => page.evaluate(() => { const w = document.querySelectorAll('.fe-warn')[0]; return w.hidden ? '' : w.textContent })
    const tbParam = async () => {
      await page.evaluate((state) => window.__fanroc.editors.load(0, state), turtle(0.72, 0.68))
      await Promise.all([page.waitForEvent('download', { timeout: 10000 }), runBtn(page, 'Tải .tb để nạp ThingBot').click()])
      const w = await warn()
      expect(/chưa nạp được lên ThingBot thật/.test(w), `tải .tb có khối ô số mà không nhắc: "${w}"`)
    }
    await tbParam()
    await page.evaluate((state) => window.__fanroc.editors.load(0, state), straight(0.9))
    const afterLoad = await warn()
    await tbParam()
    await run(page, 0)
    const afterRun = await warn()
    expect(afterLoad === '' && afterRun === '', `lời nhắc ô số còn sau khi nạp "${afterLoad.slice(0, 30)}" / chạy "${afterRun.slice(0, 30)}"`)
    return `${name} · project.json ${project.targets.length} target · nhắc khối ô số hiện khi tải, xoá khi nạp / chạy`
  })

  await test('E8 điện thoại 390×844: không cuộn ngang (màn chính, trận), biểu tượng Khối mở/đóng khung bên phủ sân, sân vẫn vẽ', async (page) => {
    // Task 11: nút ☰ cũ thay bằng biểu tượng Khối của cột biểu tượng; < 900 px khung bên phủ lên sân.
    await open(page)
    await page.waitForTimeout(500)
    const noScrollX = () => page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.hm')].every((e) => e.scrollWidth <= e.clientWidth + 1))
    expect(await noScrollX(), 'màn chính cuộn ngang')
    await page.locator('.hm-tile[data-tile="match"]').tap()
    await page.locator('.hm[data-screen="pick"]').waitFor()
    expect(await noScrollX(), 'màn Trước trận cuộn ngang')
    await go(page, 'match')
    await page.waitForTimeout(800)
    const blocksH = () => page.locator('[data-side="blocks"]').evaluate((e) => e.getBoundingClientRect().height)
    await devChrome(page)
    const menu = page.locator('.sh-act button[data-view="blocks"]')
    expect(await noScrollX(), 'trang cuộn ngang')
    const expanded = () => menu.getAttribute('aria-expanded')
    expect((await menu.getAttribute('aria-label')) === 'Khối', `aria-label "${await menu.getAttribute('aria-label')}"`)
    const stageW0 = await page.locator('#stage').evaluate((e) => e.getBoundingClientRect().width)
    const h0 = await blocksH()
    const x0 = await expanded()
    await menu.tap()
    await page.waitForTimeout(300)
    const h1 = await blocksH()
    const x1 = await expanded()
    const stageW1 = await page.locator('#stage').evaluate((e) => e.getBoundingClientRect().width)
    expect(await noScrollX(), 'trang cuộn ngang khi hiện vùng khối')
    expect(stageW1 === stageW0, `khung bên không phủ mà đẩy sân: ${stageW0} → ${stageW1} px`)
    await menu.tap()
    await page.waitForTimeout(300)
    const h2 = await blocksH()
    const x2 = await expanded()
    expect(h0 === 0 && h1 > 200 && h2 === 0, `vùng khối cao ${h0} → ${h1} → ${h2}`)
    expect(x0 === 'false' && x1 === 'true' && x2 === 'false', `aria-expanded ${x0} → ${x1} → ${x2}`)
    // ⚙ trên điện thoại cũng không cuộn ngang.
    await settings(page)
    expect(await page.evaluate(() => { const r = document.querySelector('.st-pop').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth }), 'khung ⚙ tràn ra ngoài màn')
    await closeSettings(page)
    // Sân vẫn vẽ: ảnh chụp canvas có nhiều màu (không trắng / đen trơn).
    const png = (await page.locator('#stage canvas').screenshot()).toString('base64')
    const colors = await page.evaluate(async (b64) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob())
      const c = new OffscreenCanvas(img.width, img.height)
      const g = c.getContext('2d')
      g.drawImage(img, 0, 0)
      const d = g.getImageData(0, 0, img.width, img.height).data
      const seen = new Set()
      for (let i = 0; i < d.length; i += 4 * 97) seen.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4))
      return seen.size
    }, png)
    expect(colors > 20, `canvas chỉ có ${colors} màu`)
    return `vùng khối ${h0} → ${Math.round(h1)} → ${h2} px (aria-expanded ${x0} → ${x1} → ${x2}) · canvas ${colors} màu`
  }, { width: 390, height: 844 })

  await test('E9 đồ hoạ Thấp: khung hình trung bình 5 s trận ≥ 30 fps', async (page) => {
    await open(page)
    await go(page, 'match')
    await seat(page, 0, 'agent-medium')
    await (await bar(page, 'Thấp')).click()
    const low = await (await bar(page, 'Thấp')).getAttribute('aria-pressed')
    const high = await (await bar(page, 'Cao')).getAttribute('aria-pressed')
    expect(low === 'true' && high === 'false', `đồ hoạ thấp chưa bật (thấp ${low}, cao ${high})`)
    await closeSettings(page)
    await runBtn(page, 'Về chỗ cũ').click()
    await page.waitForFunction(() => window.__fanroc.match.t < -9)
    await skipRelease(page)
    await page.waitForTimeout(500)
    const { fps, frames } = await page.evaluate(
      () =>
        new Promise((ok) => {
          let frames = 0
          const t0 = performance.now()
          const tick = (now) => {
            if (now - t0 >= 5000) return ok({ frames, fps: (frames * 1000) / (now - t0) })
            frames++
            requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        }),
    )
    const phase = await page.evaluate(() => window.__fanroc.match.phase)
    expect(phase === 'play', `pha ${phase}`)
    expect(fps >= 30, `${fps.toFixed(1)} fps`)
    // Đồ hoạ lưu vào cài đặt (camera thì không — spec §8.7).
    const saved = await page.evaluate(() => window.__fanroc.store.settings().quality)
    expect(saved === 'low', `cài đặt đồ hoạ lưu "${saved}"`)
    return `${fps.toFixed(1)} fps (${frames} khung / 5 s, đồ hoạ thấp, Chromium headless + ANGLE Metal)`
  })

  await test('E10 Đấu tập: Mẫu Auto chạy ngay ⇒ Robot 1 rời ô xuất phát trong 2 s', async (page) => {
    // Không dùng practice(): chỉ chờ trận đấu tập mới được dựng (pha nào cũng được), rồi chạy ngay.
    await open(page)
    await go(page, 'practice')
    await quietOthers(page)
    const a = await pose(page)
    await page.evaluate(() => window.__fanroc.editors.sample(0, 'auto')) // Mẫu Auto của thẻ bạn 1
    await run(page, 0) // gồm 0.3 s chờ bo ảo khởi động
    await page.waitForTimeout(1700)
    const b = await pose(page)
    const m = await page.evaluate(() => ({ phase: window.__fanroc.match.phase, t: window.__fanroc.match.t }))
    const clock = `${await page.locator('.sb-phase').innerText()} · ${await page.locator('.sb-clock').innerText()}`
    expect(dist(a, b) > 0.1, `sau 2 s Robot 1 chỉ đi ${dist(a, b).toFixed(3)} m (pha ${m.phase}, t = ${m.t.toFixed(2)} s)`)
    expect(/^LUYỆN TẬP · \d+:\d\d$/.test(clock), `đồng hồ "${clock}"`)
    return `đi ${dist(a, b).toFixed(3)} m trong 2 s · pha ${m.phase}, t = ${m.t.toFixed(1)} s · đồng hồ "${clock}"`
  })

  await test('E11 Tạm dừng ⇒ đồng hồ + robot đứng, tốc độ khoá ×1; Từng khối ⇒ sân chạy đúng một khối (≤ 5 s); Chạy tiếp', async (page) => {
    await practice(page)
    await page.evaluate(() => window.__fanroc.editors.sample(0, 'auto'))
    await run(page, 0)
    await runBtn(page, 'Tạm dừng').click()
    const t0 = await page.evaluate(() => window.__fanroc.match.t)
    const a = await pose(page)
    await page.waitForTimeout(600)
    const t1 = await page.evaluate(() => window.__fanroc.match.t)
    expect(t1 === t0 && dist(a, await pose(page)) < 1e-6, `tạm dừng mà đồng hồ ${t0} → ${t1}`)
    expect((await linkState(page, 0)) === 'paused', `bo ảo: ${await linkState(page, 0)}`)
    expect((await page.evaluate(() => window.__fanroc.setSpeed(40))) === 1, 'tạm dừng vẫn phải khoá ×1 (R24)')
    // Từng khối: khối đặt động cơ không tốn thời gian ảo, khối đợi thì sân chạy đúng thời gian đợi.
    const jumps = []
    for (let k = 0; k < 12 && !jumps.some((d) => d > 0.05); k++) {
      const before = await page.evaluate(() => window.__fanroc.match.t)
      await runBtn(page, 'Chạy từng khối').click()
      await page.waitForTimeout(150)
      jumps.push((await page.evaluate(() => window.__fanroc.match.t)) - before)
    }
    expect(jumps.some((d) => d > 0.05) && jumps.every((d) => d >= 0 && d <= 5 + 1e-6), `bước: ${jumps.map((d) => d.toFixed(2)).join(' ')}`)
    expect((await linkState(page, 0)) === 'paused', 'sau Từng khối bo ảo vẫn tạm dừng')
    const t2 = await page.evaluate(() => window.__fanroc.match.t)
    await runBtn(page, 'Chạy').click() // đang tạm dừng: Chạy = chạy tiếp
    await page.waitForTimeout(500)
    const t3 = await page.evaluate(() => window.__fanroc.match.t)
    expect((await linkState(page, 0)) === 'running' && t3 - t2 > 0.2, `chạy tiếp: ${t2.toFixed(2)} → ${t3.toFixed(2)} s`)
    return `đứng ${t0.toFixed(2)} s · từng khối ${jumps.map((d) => d.toFixed(2)).join(' ')} s · chạy tiếp +${(t3 - t2).toFixed(2)} s`
  })
}

// ---------- Phép thử nhiệm vụ con rùa (Task 14) ----------
/** Mở danh sách nhiệm vụ từ ô Nhiệm vụ của màn chính. */
async function missionList(page) {
  await page.locator('.hm-tile[data-tile="missions"]').click()
  await page.locator('.hm[data-screen="missions"] .ml-card').first().waitFor()
}
async function missionTests() {

  // ---------- 0.9.1: hai bạn chia đôi màn hình, thanh trạng thái gọn ----------
  /** Màn chính › Trận lẻ › Số bạn: Hai bạn › Vào trận (đi bằng giao diện thật), chờ pha xả bóng. */
  const twoSplit = async (page) => {
    await open(page)
    await page.locator('.hm-tile[data-tile="match"]').click()
    await page.locator('.pk-acts .main').waitFor()
    await page.locator('button', { hasText: 'Hai bạn · chia đôi màn hình' }).click()
    await page.locator('[data-role="two-note"]').waitFor({ timeout: 5000 })
    await page.locator('.pk-acts .main').click()
    await page.waitForFunction(() => window.__fanroc.screen === 'match' && window.__fanroc.match.t < -8, null, { timeout: 30000 })
  }
  await test('E12 Hai bạn (0.9.1): Trước trận › Hai bạn ⇒ màn chia đôi [bạn 1 | bạn 2], mỗi liên minh 1 bạn + 1 máy, hai thẻ hai góc có phím; W chỉ lái nửa trái, ↑ chỉ lái nửa phải; về Một bạn ⇒ một màn', async (page) => {
    await twoSplit(page)
    const pair = await page.evaluate(() => window.__fanroc.splitSeats())
    expect(JSON.stringify(pair) === '[0,1]', `ghế chia đôi ${JSON.stringify(pair)}`)
    const drivers = await page.evaluate(() => [0, 1, 2, 3].map((i) => window.__fanroc.session.driver(i).kind))
    expect(drivers[2] === 'agent' && drivers[3] === 'agent', `ghế máy: ${drivers.join(', ')}`)
    expect(await page.locator('.sc-split').isVisible(), 'không thấy vạch chia đôi')
    expect((await page.locator('.rc-me[data-split] .rc-card').count()) === 2, 'thiếu hai thẻ robot chia đôi')
    const cards = await page.locator('.rc-card').evaluateAll((cs) => cs.map((c) => ({ x: c.getBoundingClientRect().x, t: c.innerText })))
    const half = await page.evaluate(() => innerWidth / 2)
    expect(cards[0].x < half && cards[1].x > half, `thẻ: ${cards.map((c) => Math.round(c.x)).join(', ')} / nửa ${half}`)
    expect(/W A S D/.test(cards[0].t) && /↑ ← ↓ →/.test(cards[1].t), `phím trên thẻ: ${cards.map((c) => c.t.replace(/\n/g, ' | ')).join(' ‖ ')}`)
    await skipRelease(page)
    const a0 = await pose(page, 0)
    const b0 = await pose(page, 1)
    await page.keyboard.down('KeyW')
    await page.waitForTimeout(1200)
    await page.keyboard.up('KeyW')
    await page.waitForTimeout(1000) // xe trôi hết sau khi nhả phím
    const a1 = await pose(page, 0)
    const b1 = await pose(page, 1)
    expect(dist(a0, a1) > 0.15 && dist(b0, b1) < 0.03, `W: bạn 1 đi ${dist(a0, a1).toFixed(2)} m, bạn 2 đi ${dist(b0, b1).toFixed(2)} m`)
    await page.keyboard.down('ArrowUp')
    await page.waitForTimeout(1200)
    await page.keyboard.up('ArrowUp')
    await page.waitForTimeout(400)
    const a2 = await pose(page, 0)
    const b2 = await pose(page, 1)
    expect(dist(b1, b2) > 0.15 && dist(a1, a2) < 0.03, `↑: bạn 2 đi ${dist(b1, b2).toFixed(2)} m, bạn 1 đi ${dist(a1, a2).toFixed(2)} m`)
    // Về Một bạn (⚙ › Hai bạn chơi) ⇒ một màn, một thẻ, không vạch.
    await (await bar(page, 'Một bạn')).click()
    await page.waitForFunction(() => window.__fanroc.splitSeats() === null, null, { timeout: 30000 })
    await closeSettings(page)
    await page.waitForTimeout(300)
    expect(!(await page.locator('.sc-split').isVisible()), 'một bạn mà vạch chia đôi còn hiện')
    expect((await page.locator('.rc-me[data-split]').count()) === 0, 'một bạn mà thẻ còn chia đôi')
    return `bạn 1 W ${dist(a0, a1).toFixed(2)} m, bạn 2 ↑ ${dist(b1, b2).toFixed(2)} m · thẻ x ${cards.map((c) => Math.round(c.x)).join(' / ')}`
  })

  await test('E13 Hai bạn chia đôi, đồ hoạ Thấp: khung hình trung bình 5 s ≥ 30 fps; Theo robot ⇒ hai nửa bám hai robot khác nhau', async (page) => {
    await twoSplit(page)
    await (await bar(page, 'Thấp')).click()
    await (await bar(page, 'Theo robot')).click()
    await closeSettings(page)
    await skipRelease(page)
    await page.waitForTimeout(500)
    const fps = await page.evaluate(
      () =>
        new Promise((ok) => {
          let frames = 0
          const t0 = performance.now()
          const tick = (now) => {
            if (now - t0 >= 5000) return ok((frames * 1000) / (now - t0))
            frames++
            requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        }),
    )
    expect(fps >= 30, `${fps.toFixed(1)} fps`)
    // Nửa trái / nửa phải vẽ khác nhau (hai camera theo hai robot ở hai đầu Khu Xuất Phát): chênh trung bình từng điểm
    // ảnh giữa hai vùng cùng vị trí trong mỗi nửa. Cùng một camera cho hai nửa: chênh ~0 (chỉ khử răng cưa).
    const shot = await page.locator('#stage canvas').screenshot()
    const diff = await page.evaluate(async (b64) => {
      const img = new Image()
      img.src = `data:image/png;base64,${b64}`
      await img.decode()
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height })
      const g = c.getContext('2d')
      g.drawImage(img, 0, 0)
      const w = Math.floor(img.width / 2)
      const y = Math.round(img.height * 0.3)
      const h = Math.round(img.height * 0.4)
      const a = g.getImageData(4, y, w - 8, h).data
      const b = g.getImageData(w + 4, y, w - 8, h).data
      let sum = 0
      for (let i = 0; i < a.length; i += 4) sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
      return sum / (a.length / 4) / 3
    }, shot.toString('base64'))
    expect(diff > 8, `hai nửa gần như giống nhau (chênh trung bình ${diff.toFixed(1)}/255)`)
    return `${fps.toFixed(1)} fps (đồ hoạ thấp, hai lần vẽ mỗi khung) · hai nửa chênh ${diff.toFixed(1)}/255`
  })

  await test('E14 thanh trạng thái (0.9.1): Xưởng không hiện số M1–M4; Chế độ giáo viên ⇒ có', async (page) => {
    await open(page)
    await go(page, 'workshop')
    await page.waitForTimeout(400)
    const plain = await page.locator('.sh-status').innerText()
    expect(!/M1 /.test(plain), `Xưởng: ${plain.replace(/\n/g, ' | ')}`)
    await settings(page)
    await page.locator('.st-pop [data-role="teacher"] button', { hasText: 'Bật' }).click()
    await closeSettings(page)
    await page.waitForTimeout(400)
    const teacher = await page.locator('.sh-status').innerText()
    expect(/M1 0 · M2 0 · M3 0 · M4 0/.test(teacher), `giáo viên: ${teacher.replace(/\n/g, ' | ')}`)
    return plain.replace(/\n/g, ' | ')
  })
  await test('N7 nhiệm vụ 2: danh sách → thẻ 2, lời giải mẫu ▶ ⇒ trong 5 s mục tiêu đầu ✓, có vệt; Trận lẻ ⇒ không vệt', async (page) => {
    await open(page)
    await missionList(page)
    const cards = await page.locator('.hm[data-screen="missions"] .ml-card').count()
    const stages = await page.locator('.hm[data-screen="missions"] .ml-stage h2').allInnerTexts()
    expect(cards === 12 && stages.length === 4, `${cards} thẻ, ${stages.length} chặng`)
    const c2 = page.locator('.hm[data-screen="missions"] .ml-card[data-n="2"]')
    const t2 = await c2.locator('h3').innerText()
    expect(t2 === '2 – Đi thẳng' && (await c2.locator('.ml-diff i').count()) === 5, `thẻ 2: "${t2}"`)
    expect(!(await page.locator('.hm[data-screen="missions"] button').allInnerTexts()).some((t) => /\p{Extended_Pictographic}/u.test(t)), 'nút có emoji')
    await shot(page, 't14-list.png')
    await c2.click()
    await page.waitForFunction(() => window.__fanroc.screen === 'mission' && window.__fanroc.mission?.id === 'di-thang')
    expect((await page.evaluate(() => window.__fanroc.robots.length)) === 1, 'nhiệm vụ: không phải 1 robot (R61)')
    expect(await page.locator('[data-side="blocks"]').isVisible(), 'khung Khối không mở sẵn')
    expect((await page.evaluate(() => window.__fanroc.trail)) === null, 'chưa ▶ đã có vệt')
    // Khay khối của hộp công cụ nhiệm vụ: «đợi» mang số của chính hộp này (1), không phải 0.02 của hộp đầy đủ cũ.
    const flyout = await page.evaluate(() => {
      const t = [...document.querySelectorAll('[data-side="blocks"] .fe-panel:not([hidden]) .blocklyFlyout .blocklyText')].map((e) => e.textContent)
      return { wait: t[t.indexOf('đợi') - 1], all: t.join(' ') }
    })
    expect(flyout.wait === '1', `khay khối: «đợi» hiện "${flyout.wait}" (${flyout.all.slice(0, 80)})`)
    // Chấm khi chưa ▶ ⇒ nhắc bấm ▶.
    await page.locator('.mi button[data-role="grade"]').click()
    const tip = await page.locator('.mi-card [data-role="hint"]').innerText()
    expect(/Bấm ▶ để chạy trước/.test(tip), `Chấm trước ▶: "${tip}"`)
    await page.evaluate((state) => window.__fanroc.editors.load(0, state), straight(0.9))
    const t0 = Date.now()
    await runBtn(page, 'Chạy').click()
    await page.waitForFunction(() => document.querySelector('.mi-card li')?.dataset.ok === 'true', null, { timeout: 5000 })
    const firstOk = (Date.now() - t0) / 1000
    const segs = await page.evaluate(() => window.__fanroc.trail?.segments.length ?? 0)
    expect(segs >= 1, `vệt có ${segs} đoạn`)
    await page.waitForFunction(() => window.__fanroc.mission?.result, null, { timeout: 10000 })
    const r = await page.evaluate(() => ({ ...window.__fanroc.mission }))
    expect(r.reason === 'rest' && r.result.stars >= 2, `chấm: ${r.reason}, ${r.result.stars} sao`)
    const drawn = await page.evaluate(() => window.__fanroc.trailObjects)
    expect(drawn >= 2, `nhiệm vụ: chỉ ${drawn} hình vệt / đường gợi ý trên sân`)
    // Ra Trận lẻ, Xưởng, màn chính: không có vệt nào (cả dữ liệu lẫn hình trên sân).
    const left = []
    for (const scr of ['match', 'workshop', 'home']) {
      await go(page, scr)
      await page.waitForTimeout(400)
      const x = await page.evaluate(() => ({ trail: window.__fanroc.trail, n: window.__fanroc.trailObjects }))
      left.push(`${scr} ${x.n}`)
      expect(x.trail === null && x.n === 0, `${scr}: vẫn có vệt (trail ${x.trail === null ? 'null' : 'có'}, ${x.n} hình)`)
    }
    expect(await page.locator('.mi').isHidden(), 'phần phủ nhiệm vụ còn hiện ngoài nhiệm vụ')
    return `mục tiêu đầu ✓ sau ${firstOk.toFixed(1)} s · ${segs} đoạn vệt, ${drawn} hình · chấm "${r.reason}" ${r.result.stars} sao · ngoài nhiệm vụ: ${left.join(', ')} hình`
  })

  await test('N7b sửa nhiệm vụ 2 rồi chuyển ngay (< 1 s) sang nhiệm vụ 3 ⇒ bản sửa lưu cho nhiệm vụ 2, nhiệm vụ 3 giữ chương trình của nó', async (page) => {
    await open(page)
    await page.evaluate(() => window.__fanroc.go('mission', { id: 'di-thang' }))
    await page.waitForFunction(() => window.__fanroc.mission?.id === 'di-thang')
    // Nạp một chương trình có dấu hiệu riêng (đợi 0.55 s) rồi đổi thẻ để vùng khối báo "đã đổi" (bắt đầu đếm 1 s chờ lưu).
    await page.evaluate((state) => {
      window.__fanroc.editors.load(0, state)
      window.__fanroc.editors.show(0)
    }, straight(0.55))
    await page.locator('.sh-act button[data-view="missions"]').click()
    await page.locator('[data-side="missions"] .ml-card[data-n="3"]').click()
    await page.waitForFunction(() => window.__fanroc.mission?.id === 'cong-va-xoay')
    await page.waitForTimeout(1500) // quá hạn chờ lưu của cả hai
    const got = await page.evaluate(() => ({ a: JSON.stringify(window.__fanroc.store.mission('di-thang').program), b: JSON.stringify(window.__fanroc.store.mission('cong-va-xoay').program) }))
    expect(/"NUM":"?0\.55/.test(got.a), `nhiệm vụ 2 không giữ bản sửa: ${got.a.match(/NUM[^}]*/g)}`)
    expect(!/0\.55/.test(got.b), 'nhiệm vụ 3 bị ghi đè bằng chương trình của nhiệm vụ 2')
    const shown = await page.evaluate(() => JSON.stringify(window.__fanroc.editors.program(0)))
    expect(!/0\.55/.test(shown), 'vùng khối nhiệm vụ 3 hiện chương trình của nhiệm vụ 2')
    return `nhiệm vụ 2: có bản sửa · nhiệm vụ 3: ${got.b === 'null' ? 'chưa lưu (starter)' : 'chương trình riêng'}`
  })

  await test('N8 nhiệm vụ 7: lời giải mẫu đạt ≥ 2 sao, màn sao; tải lại trang ⇒ thẻ 7 vẫn ✓ và số sao', async (page) => {
    await open(page)
    await page.evaluate(() => window.__fanroc.go('mission', { id: 'hinh-vuong' }))
    await page.waitForFunction(() => window.__fanroc.mission?.id === 'hinh-vuong')
    expect(await page.locator('.mi-meas').isVisible(), 'nhiệm vụ 7 không có ô số đo')
    // Vào nhiệm vụ: HƯỚNG DẪN mở sẵn ở trang Mục tiêu (câu mục tiêu), Tiếp ⇒ bước hướng dẫn đầu.
    await page.locator('.mi-guide').waitFor()
    const g0 = await page.locator('.mi-guide h3').innerText()
    const g1 = await page.locator('.mi-guide p').innerText()
    expect(g0 === 'Mục tiêu · Nhiệm vụ 7' && g1 === MISSIONS[6].goal, `HƯỚNG DẪN không mở ở Mục tiêu: "${g0}" "${g1}"`)
    await page.locator('.mi-guide button', { hasText: 'Tiếp' }).click()
    const g2 = await page.locator('.mi-guide p').innerText()
    expect(g2 === MISSIONS[6].guide[0], 'HƯỚNG DẪN không trượt sang bước hướng dẫn đầu')
    await page.locator('.mi-guide button', { hasText: 'Đóng' }).click()
    await page.evaluate((state) => window.__fanroc.editors.load(0, state), turtle(0.72, 0.68))
    await runBtn(page, 'Chạy').click()
    await page.waitForFunction(() => window.__fanroc.mission?.result, null, { timeout: 45000 })
    const r = await page.evaluate(() => ({ ...window.__fanroc.mission }))
    expect(r.result.stars >= 2, `${r.result.stars} sao (${r.reason})`)
    const card = page.locator('.mi-res-card')
    await card.waitFor()
    expect(Number(await card.getAttribute('data-stars')) === r.result.stars, 'màn sao sai số sao')
    expect(/Đã lưu tiến độ/.test(await card.innerText()), 'màn sao không báo đã lưu')
    await page.waitForTimeout(900) // sao hiện xong
    await shot(page, 't14-stars.png')
    await card.locator('button', { hasText: 'Xem lại vệt' }).click()
    const meas = await page.locator('.mi-meas').innerText()
    expect(/m/.test(meas) && /°/.test(meas), `ô số đo: ${meas}`)
    await shot(page, 't14-mission.png')
    // Tải lại: tiến độ còn trong localStorage.
    await page.reload()
    await open(page)
    await missionList(page)
    const c7 = page.locator('.hm[data-screen="missions"] .ml-card[data-n="7"]')
    const done = await c7.getAttribute('data-done')
    const stars = Number(await c7.getAttribute('data-stars'))
    expect(done === 'true' && (await c7.locator('.ok').count()) === 1 && stars >= 2, `thẻ 7 sau tải lại: done=${done}, ${stars} sao`)
    const lit = await c7.locator('.ml-stars svg[data-on="true"]').count()
    expect(lit === stars, `thẻ 7 sáng ${lit} sao`)
    return `${r.result.stars} sao (${r.reason}) · ô số đo "${meas.replace(/\n/g, ' ')}" · sau tải lại thẻ 7: ✓ ${stars} sao`
  })

  await test('N8c nhiệm vụ 11 Leo Thang Cứu Hỏa: mở ở Mục tiêu · Nhiệm vụ 11, mục tiêu ba mức leo; lời giải mẫu treo ở Nước ⇒ 3 sao', async (page) => {
    await open(page)
    const m11 = MISSIONS[10]
    await page.evaluate(() => window.__fanroc.go('mission', { id: 'leo-thang' }))
    await page.waitForFunction(() => window.__fanroc.mission?.id === 'leo-thang')
    await page.locator('.mi-guide').waitFor()
    const g0 = await page.locator('.mi-guide h3').innerText()
    const g1 = await page.locator('.mi-guide p').innerText()
    expect(g0 === 'Mục tiêu · Nhiệm vụ 11' && g1 === m11.goal, `HƯỚNG DẪN không mở ở Mục tiêu: "${g0}" "${g1}"`)
    await page.locator('.mi-guide button', { hasText: 'Đóng' }).click()
    expect((await page.evaluate(() => window.__fanroc.robots.length)) === 1, 'nhiệm vụ: không phải 1 robot')
    const goals = await page.locator('.mi-card li').allInnerTexts()
    expect(goals.some((t) => /Chạm Thang Cứu Hỏa/.test(t)) && goals.some((t) => /Khu vực Nước/.test(t)), `mục tiêu: ${goals.join(' | ')}`)
    await page.evaluate((state) => window.__fanroc.editors.load(0, state), climb())
    await runBtn(page, 'Chạy').click()
    await page.waitForFunction(() => window.__fanroc.mission?.result, null, { timeout: 90000 })
    const r = await page.evaluate(() => ({ ...window.__fanroc.mission }))
    expect(r.result.stars === 3, `${r.result.stars} sao (${r.reason}): ${JSON.stringify(r.result.goals)}`)
    await page.locator('.mi-res-card').waitFor()
    await shot(page, 'v4-nv11.png')
    return `"${g0}" · ${r.result.stars} sao (${r.reason})`
  })

  await test('N8d nhiệm vụ 11: treo tới cuối thanh rồi đứng yên trong lúc chương trình còn «đợi» (60 s, quá maxTime) ⇒ chấm "rest" chứ không phải hết giờ (luật V4), 3 sao', async (page) => {
    await open(page)
    await page.evaluate(() => window.__fanroc.go('mission', { id: 'leo-thang' }))
    await page.waitForFunction(() => window.__fanroc.mission?.id === 'leo-thang')
    await page.locator('.mi-guide button', { hasText: 'Đóng' }).click()
    await page.evaluate((state) => window.__fanroc.editors.load(0, state), climb(60))
    await runBtn(page, 'Chạy').click()
    await page.waitForFunction(() => window.__fanroc.mission?.result, null, { timeout: 120000 })
    const r = await page.evaluate(() => ({ ...window.__fanroc.mission }))
    expect(r.reason === 'rest' && r.result.stars === 3, `${r.result.stars} sao (${r.reason})`)
    return `${r.result.stars} sao (${r.reason})`
  })

  await test('N8b nhiệm vụ 2: chương trình chia cho 0 ⇒ CHƯA ĐẠT, 0 sao, báo lỗi; "Nhiệm vụ tiếp" ⇒ nhiệm vụ 3 mở sẵn Mục tiêu; thẻ thử thách không che robot', async (page) => {
    await open(page)
    await page.evaluate(() => window.__fanroc.go('mission', { id: 'di-thang' }))
    await page.waitForFunction(() => window.__fanroc.mission?.id === 'di-thang')
    await page.evaluate(() => {
      const n = (v) => ({ shadow: { type: 'math_number', fields: { NUM: v } } })
      const motor = (m, v, next) => ({ type: 'thingBotC3_setMotor', fields: { MOTOR: String(m), DIRECTION: 'forward' }, inputs: { SPEED: v }, ...(next ? { next: { block: next } } : {}) })
      const wait = (s, next) => ({ type: 'control_wait', inputs: { DURATION: { shadow: { type: 'math_positive_number', fields: { NUM: s } } } }, next: { block: next } })
      const div0 = { ...n(0), block: { type: 'operator_divide', inputs: { NUM1: n(100), NUM2: n(0) } } }
      window.__fanroc.editors.load(0, { blocks: { languageVersion: 0, blocks: [
        { type: 'event_whenarduinobegin', x: 30, y: 30, next: { block: { type: 'thingBotC3_init', next: { block: motor(1, n(60), motor(2, n(60), wait(1, motor(1, div0)))) } } } },
        { type: 'event_whenarduinoloop', x: 30, y: 400 },
      ] } })
    })
    // Thẻ thử thách ở góc trên phải, không đè lên robot (thân robot chiếu ra màn hình nằm ngoài thẻ).
    const card = await page.locator('.mi-card').boundingBox()
    const stage = await page.locator('.mi').boundingBox()
    expect(card && stage && card.y < stage.y + stage.height / 2 && card.x + card.width > stage.x + stage.width - 20, `thẻ thử thách ở ${JSON.stringify(card)}`)
    await runBtn(page, 'Chạy').click()
    await page.waitForFunction(() => window.__fanroc.mission?.result, null, { timeout: 15000 })
    const r = await page.evaluate(() => ({ ...window.__fanroc.mission }))
    expect(r.reason === 'error' && !r.result.done && r.result.stars === 0, `chia cho 0: ${r.reason}, done=${r.result.done}, ${r.result.stars} sao`)
    const res = page.locator('.mi-res-card')
    await res.waitFor()
    const text = await res.innerText()
    expect(/CHƯA ĐẠT/.test(text) && /chia một số nguyên cho 0/.test(text), `màn kết quả: ${text.replace(/\n/g, ' | ')}`)
    await res.locator('button', { hasText: 'Nhiệm vụ tiếp' }).click()
    await page.waitForFunction(() => window.__fanroc.mission?.id === 'cong-va-xoay')
    await page.locator('.mi-guide').waitFor()
    const h = await page.locator('.mi-guide h3').innerText()
    const goal = await page.locator('.mi-guide p').innerText()
    expect(h === 'Mục tiêu · Nhiệm vụ 3' && goal === MISSIONS[2].goal, `nhiệm vụ tiếp: "${h}" "${goal}"`)
    return `chấm "${r.reason}" ${r.result.stars} sao · nhiệm vụ 3 mở sẵn "${h}"`
  })
}

// ---------- Phép thử màn chính, Trước trận, ⚙, Xưởng (Task 13) ----------
async function gameTests() {
  await test('N3c Trận lẻ đội hình đa dạng (R162): Đỏ 1 Mẫu Maker, Xanh 1 Maker Hút, Đỏ 2 Xe Cắm Cờ, Xanh 2 Maker Nâng; em chọn robot khác thì ghế của em đổi, ghế máy giữ nguyên; nhiệm vụ 12 là 4 Mẫu Maker (R166)', async (page) => {
    await open(page)
    const types = () => page.evaluate(() => window.__fanroc.robots.map((r) => r.def.type))
    await go(page, 'match')
    const t0 = await types()
    expect(JSON.stringify(t0) === JSON.stringify(['maker', 'makerIntake', 'co', 'makerLift']), `đội hình: ${t0.join(', ')}`)
    await page.waitForTimeout(1500) // bóng bắt đầu xả, camera vào chỗ
    await shot(page, 'r162-start.png')
    if (process.env.FANROC_START_SHOT) await page.screenshot({ path: process.env.FANROC_START_SHOT })
    // R166: lá cờ Xe Cắm Cờ (Kiến Lửa, ghế 2) ĐANG VẼ lúc xuất phát — đế, cột, lá — nằm trong khung xe nhìn từ trên.
    const fl = await page.evaluate(() => ({ parts: window.__fanroc.heldFlag(2), fp: window.__fanroc.robots[2].footprint() }))
    expect(fl.parts && fl.parts.length === 3, `không thấy lá cờ đang kẹp trên hình Xe Cắm Cờ: ${JSON.stringify(fl.parts)}`)
    const xs = fl.fp.map((c) => c.x)
    const zs = fl.fp.map((c) => c.z)
    for (const p of fl.parts) {
      const inside = p.min.x >= Math.min(...xs) - 1e-3 && p.max.x <= Math.max(...xs) + 1e-3 && p.min.z >= Math.min(...zs) - 1e-3 && p.max.z <= Math.max(...zs) + 1e-3
      expect(inside, `cờ (${p.part}) vẽ ngoài khung: x ${p.min.x.toFixed(3)}…${p.max.x.toFixed(3)}, z ${p.min.z.toFixed(3)}…${p.max.z.toFixed(3)} / khung x ${Math.min(...xs).toFixed(3)}…${Math.max(...xs).toFixed(3)}, z ${Math.min(...zs).toFixed(3)}…${Math.max(...zs).toFixed(3)}`)
    }
    if (process.env.FANROC_FLAG_TOP) {
      const p = await page.evaluate(() => window.__fanroc.robots[2].pose)
      await page.evaluate(([x, z]) => window.__fanroc.lookDown(x, z, 20, 1.2), [p.x, p.z])
      await page.waitForTimeout(500)
      await page.screenshot({ path: process.env.FANROC_FLAG_TOP })
    }
    await page.evaluate(() => window.__fanroc.editors.setConfig(0, { type: 'sort', drive: 'diff2', actuator: 'tt' }))
    await go(page, 'match')
    const t1 = await types()
    expect(JSON.stringify(t1) === JSON.stringify(['sort', 'makerIntake', 'co', 'makerLift']), `em chọn Xe Phân Loại: ${t1.join(', ')}`)
    // Nhiệm vụ 12 (R166): đội hình riêng 4 Mẫu Maker (ghế của em vẫn là robot em chọn); vào lại Trận lẻ thường thì đa dạng.
    await page.evaluate(() => window.__fanroc.editors.setConfig(0, { type: 'maker', drive: 'diff2', actuator: 'tt' }))
    await page.evaluate(() => window.__fanroc.go('mission', { id: 'tran-dau-tien' }))
    const t2 = await types()
    expect(JSON.stringify(t2) === JSON.stringify(['maker', 'maker', 'maker', 'maker']), `nhiệm vụ 12: ${t2.join(', ')}`)
    await page.evaluate(() => window.__fanroc.go('home'))
    await go(page, 'match')
    const t3 = await types()
    expect(JSON.stringify(t3) === JSON.stringify(t0), `Trận lẻ sau nhiệm vụ 12: ${t3.join(', ')}`)
    return `${t0.join(' · ')} → em chọn Xe Phân Loại: ${t1.join(' · ')} · nhiệm vụ 12: ${t2.join(' · ')}`
  })

  await test('N3 màn chính: 8 ô (Giải đấu ảo · Thi online, Thi nhiệm vụ, Giải nội bộ), Giải đấu chọn sẵn, phím mũi tên đổi ô, Enter ⇒ Giải đấu (màn ghi danh)', async (page) => {
    await open(page)
    await page.waitForTimeout(800) // camera quay chậm vào chỗ
    const tiles = await page.locator('.hm[data-screen="home"] .hm-tile').evaluateAll((es) => es.map((e) => e.dataset.tile))
    expect(JSON.stringify(tiles) === '["tournament","match","missions","workshop","lan","online","thi","noibo"]', `ô: ${tiles.join(', ')}`)
    const sel = () => page.locator('.hm-tile[aria-current="true"]').getAttribute('data-tile')
    expect((await sel()) === 'tournament', `ô chọn sẵn: ${await sel()}`)
    const line = await page.locator('.hm-sub').innerText()
    expect(/FANROC 2026–2027/.test(line) && /chương trình: Mặc định/.test(line), `dòng robot: ${line}`)
    expect(/0\/12/.test(await page.locator('.hm-tile[data-tile="missions"]').innerText()), 'ô Nhiệm vụ thiếu "0/12"')
    const cam = await page.evaluate(() => window.__fanroc.session.match.t)
    await shot(page, 't13-home.png')
    // Màn chính không lộ thanh chạy / bảng điểm.
    expect(await page.locator('.sh-run').isHidden(), 'màn chính còn thanh chạy')
    await page.keyboard.press('Enter')
    await page.locator('.hm[data-screen="tournament"]').waitFor({ timeout: 10000 })
    const reg = await page.locator('.hm[data-screen="tournament"]').innerText()
    expect(/Ghi danh/.test(reg) && (await page.evaluate(() => window.__fanroc.screen)) === 'tournament', `màn giải đấu: ${reg.slice(0, 60)}`)
    await page.locator('.hm[data-screen="tournament"] button', { hasText: 'Về màn chính' }).click()
    await page.locator('.hm[data-screen="home"]').waitFor()
    const moves = []
    for (const k of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowLeft']) {
      await page.keyboard.press(k)
      moves.push(await sel())
    }
    expect(JSON.stringify(moves) === '["match","missions","lan","workshop","match","tournament"]', `mũi tên: ${moves.join(' → ')}`)
    // Hàng cuối (lưới 3 cột): Xưởng ↓ Thi nhiệm vụ → Giải nội bộ ↑ Thi qua mạng LAN ↓ Giải nội bộ ← Thi nhiệm vụ ←
    // Giải đấu ảo · Thi online ↑ Giải đấu.
    await page.locator('.hm-tile[data-tile="workshop"]').focus()
    const row3 = []
    for (const k of ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowUp']) {
      await page.keyboard.press(k)
      row3.push(await sel())
    }
    expect(JSON.stringify(row3) === '["thi","noibo","lan","noibo","thi","online","tournament"]', `hàng cuối: ${row3.join(' → ')}`)
    await page.locator('.hm-tile[data-tile="match"]').focus()
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter') // ô Trận lẻ · Đấu tập ⇒ Trước trận
    await page.locator('.hm[data-screen="pick"]').waitFor()
    return `ô ${tiles.join(' · ')} · mũi tên ${moves.join(' → ')} · Enter ⇒ ghi danh giải · t nền ${cam.toFixed(1)} s`
  })

  await test('N4 Trận lẻ (bàn phím, Mặc định): giữ W 2 s ⇒ rời ô ≥ 0,2 m; nhả ⇒ dừng trong 0,5 s; blur khi giữ W ⇒ dừng', async (page) => {
    await open(page)
    await page.locator('.hm-tile[data-tile="match"]').click()
    await page.locator('.hm[data-screen="pick"]').waitFor()
    const cardsN = await page.locator('.pk-card').count()
    const prog = await page.locator('.pk-card[aria-pressed="true"] .prog').innerText()
    expect(cardsN === 15 && prog === 'Mặc định', `thẻ robot ${cardsN} (4 robot mẫu + 3 mẫu Maker cải tiến + Lô Cuốn + Máng Nghiêng + Thùng Lật + Thang Trượt + Cứu Hỏa + 3 Sample), nhãn "${prog}"`)
    const bars = await page.locator('.pk-card[aria-pressed="true"] .pk-bar').allInnerTexts()
    expect(bars.length === 3 && /Tốc độ/.test(bars[0]) && /Chứa bóng/.test(bars[1]) && /Cắm cờ/.test(bars[2]), `thanh: ${bars.join(' | ')}`)
    await shot(page, 't13-pick.png')
    await page.locator('.pk-acts button', { hasText: 'Vào trận' }).click()
    await page.waitForFunction(() => window.__fanroc.screen === 'match' && !window.__fanroc.match.practice, null, { timeout: 30000 })
    const me = await page.evaluate(() => window.__fanroc.mySeat())
    const kind = await page.evaluate((i) => window.__fanroc.session.driver(i).kind, me)
    expect(me === 0 && kind === 'program', `robot của em ghế ${me}, người lái ${kind}`)
    // Robot 2–4 đứng yên: đo trôi của robot em, không để robot máy đồng đội húc vào (thanh xà theo CAD lắp sân 12/11 làm
    // bóng xả rơi khác, robot máy Đỏ 2 đi Khu Tiếp Tế sượt vào robot em đúng lúc nhả W — trôi 0,010…0,013 m).
    await quietOthers(page)
    // Chương trình Mặc định nạp sẵn, chạy khi hết 10 s xả bóng (tốc độ khoá ×1).
    await page.waitForFunction(() => window.__fanroc.editors.state(0) === 'running', null, { timeout: 25000 })
    await page.waitForTimeout(300)
    const start = await pose(page, me)
    await page.locator('#stage canvas').click({ position: { x: 5, y: 5 } }) // tiêu điểm về trang (không ở ô nhập)
    await page.keyboard.down('KeyW')
    await page.waitForTimeout(2000)
    const moved = dist(start, await pose(page, me))
    await page.keyboard.up('KeyW')
    await page.waitForTimeout(500)
    const s1 = await pose(page, me)
    await page.waitForTimeout(500)
    const drift = dist(s1, await pose(page, me))
    expect(moved >= 0.2, `giữ W 2 s robot chỉ đi ${moved.toFixed(3)} m`)
    expect(drift < 0.01, `nhả W: sau 0,5 s vẫn trôi ${drift.toFixed(4)} m`)
    // Review Focus 1: đang giữ W mà cửa sổ mất tiêu điểm ⇒ nhả hết phím, robot dừng.
    await place(page, me)
    await page.waitForTimeout(200)
    const b0 = await pose(page, me)
    await page.keyboard.down('KeyW')
    await page.waitForTimeout(800)
    const b1 = await pose(page, me)
    expect(b0.z - b1.z > 0.1, `giữ W trước blur chỉ đi ${(b0.z - b1.z).toFixed(3)} m`)
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await page.waitForTimeout(500)
    const b2 = await pose(page, me)
    await page.waitForTimeout(500)
    const blurDrift = dist(b2, await pose(page, me))
    await page.keyboard.up('KeyW')
    expect(blurDrift < 0.01, `blur khi giữ W: robot vẫn chạy ${blurDrift.toFixed(4)} m`)
    // Tab bị ẩn (visibilitychange, document.hidden = true) khi đang giữ W ⇒ nhả hết phím, robot dừng.
    await place(page, me)
    await page.waitForTimeout(200)
    const v0 = await pose(page, me)
    await page.keyboard.down('KeyW')
    await page.waitForTimeout(800)
    const v1 = await pose(page, me)
    expect(v0.z - v1.z > 0.1, `giữ W trước khi ẩn tab chỉ đi ${(v0.z - v1.z).toFixed(3)} m`)
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
      delete document.hidden
      delete document.visibilityState
    })
    await page.waitForTimeout(500)
    const v2 = await pose(page, me)
    await page.waitForTimeout(500)
    const hideDrift = dist(v2, await pose(page, me))
    await page.keyboard.up('KeyW')
    expect(hideDrift < 0.01, `ẩn tab khi giữ W: robot vẫn chạy ${hideDrift.toFixed(4)} m`)
    // Phím tắt Ctrl+W / ⌘+W không lái.
    await place(page, me)
    await page.waitForTimeout(200)
    const k0 = await pose(page, me)
    await page.keyboard.down('Control')
    await page.keyboard.down('KeyW')
    await page.waitForTimeout(700)
    await page.keyboard.up('KeyW')
    await page.keyboard.up('Control')
    const ctrlDrift = dist(k0, await pose(page, me))
    expect(ctrlDrift < 0.01, `Ctrl+W mà robot đi ${ctrlDrift.toFixed(3)} m`)
    // Thẻ robot của em góc dưới trái.
    const card = await page.locator('.rc-me').innerText()
    expect(/Mẫu Maker · 2 bánh/.test(card) && /Chương trình: Mặc định/.test(card) && /Lái: Bàn phím/.test(card), `thẻ robot: ${card}`)
    // Đang gõ (ô nhập) thì W không lái.
    await place(page, me)
    await page.evaluate(() => {
      const i = Object.assign(document.createElement('input'), { id: '__type' })
      document.body.append(i)
      i.focus()
    })
    await page.waitForTimeout(200)
    const t0 = await pose(page, me)
    await page.keyboard.down('KeyW')
    await page.waitForTimeout(700)
    await page.keyboard.up('KeyW')
    const typed = dist(t0, await pose(page, me))
    expect(typed < 0.01, `gõ chữ W vào ô nhập mà robot đi ${typed.toFixed(3)} m`)
    return `giữ W 2 s: ${moved.toFixed(3)} m · nhả: trôi ${drift.toFixed(4)} m · blur: trôi ${blurDrift.toFixed(4)} m · ẩn tab: ${hideDrift.toFixed(4)} m · Ctrl+W: ${ctrlDrift.toFixed(4)} m · gõ: ${typed.toFixed(4)} m`
  })

  await test('N5 ⚙: mở / Esc đóng; màn chính có bảng phím; ở trận đủ mục, Nâng cao thu gọn, bấm ra ngoài đóng', async (page) => {
    await open(page)
    await page.locator('.hm-gear').click()
    const pop = page.locator('.st-pop')
    await pop.waitFor()
    const homeText = await pop.innerText()
    expect(/Phím điều khiển/.test(homeText) && /W \/ ↑/.test(homeText) && /Giữ: mở cửa xả/.test(homeText), `⚙ màn chính: ${homeText.slice(0, 120)}`)
    expect(!/Tốc độ/.test(homeText), 'màn chính không có mục Tốc độ')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(100)
    expect(await pop.isHidden(), 'Esc không đóng ⚙')
    await go(page, 'match')
    await page.locator(GEAR).click()
    await pop.waitFor()
    const text = await pop.innerText()
    for (const k of ['Chế độ', 'Robot của em', 'Liên minh của em', 'Mức máy', 'Robot của em chạy', 'Tốc độ', 'Camera', 'Đồ hoạ', 'Âm thanh', 'Nâng cao']) {
      expect(text.includes(k), `⚙ trận thiếu "${k}"`)
    }
    expect(!(await pop.locator('details[data-role="advanced"]').evaluate((d) => d.open)), 'Nâng cao không thu gọn')
    // Có chương trình chạy (robot của em) ⇒ ×40 khoá (R24).
    const lock = await page.evaluate(() => ({ a: window.__fanroc.editors.anyActive(), s: window.__fanroc.editors.state(0), b: [...document.querySelectorAll('.st-pop button')].filter((b) => b.textContent.startsWith('×')).map((b) => b.textContent + ':' + b.disabled).join(' ') }))
    expect(await pop.locator('button', { hasText: '×40' }).isDisabled(), `×40 không khoá khi robot của em có chương trình: ${JSON.stringify(lock)}`)
    await shot(page, 't13-settings.png')
    // Nâng cao: đưa bạn 1 sang ghế 3 ⇒ ô chọn ghế 1 tự đổi sang máy (mỗi bạn một ghế), mục vẫn mở.
    await pop.locator('details[data-role="advanced"] summary').click()
    await pop.locator('select[data-seat="2"]').selectOption('player-0')
    await page.waitForTimeout(200)
    const seat0 = await pop.locator('select[data-seat="0"]').inputValue()
    const advOpen = await pop.locator('details[data-role="advanced"]').evaluate((d) => d.open)
    expect(seat0 === 'agent-medium' && advOpen, `sau khi đổi ghế 3: ghế 1 "${seat0}", Nâng cao mở ${advOpen}`)
    await page.mouse.click(300, 420) // ra ngoài khung (trên sân; ⚙ ở trận nằm góc phải)
    await page.waitForTimeout(150)
    expect(await pop.isHidden(), 'bấm ra ngoài không đóng ⚙')
    await page.locator(GEAR).click()
    await page.keyboard.press('Escape')
    await page.waitForTimeout(100)
    expect(await pop.isHidden(), 'Esc không đóng ⚙ ở trận')
    return 'màn chính + trận: mở / Esc / bấm ngoài đều đúng'
  })

  await test('N6 Xưởng: Lưu ⇒ "Đã lưu v1", Trận lẻ nhãn "Của em v1"; Về mặc định ⇒ nhãn "Mặc định"', async (page) => {
    await open(page)
    await page.locator('.hm-tile[data-tile="workshop"]').click()
    await page.waitForFunction(() => window.__fanroc.screen === 'workshop')
    const ws = page.locator('.ws-bar')
    await ws.waitFor()
    expect(await page.locator('[data-side="blocks"]').isVisible(), 'Xưởng: khung Khối không mở sẵn')
    const balls = await page.evaluate(() => window.__fanroc.world.balls.length)
    expect(balls === 0, `Xưởng: sân còn ${balls} bóng`)
    expect(/Mặc định/.test(await ws.locator('.prog').innerText()), 'Xưởng: nhãn ban đầu không phải Mặc định')
    await ws.locator('button', { hasText: 'Lưu cho robot của em' }).click()
    const msg = await ws.locator('.ws-msg').innerText()
    expect(msg === 'Đã lưu v1', `báo lưu: "${msg}"`)
    await shot(page, 't13-workshop.png')
    await page.locator(HOME).click()
    await page.locator('.hm[data-screen="home"]').waitFor()
    const line = await page.locator('.hm-sub').innerText()
    expect(/chương trình: Của em v1/.test(line), `màn chính: ${line}`)
    await page.locator('.hm-tile[data-tile="match"]').click()
    const prog = await page.locator('.pk-card[aria-pressed="true"] .prog').innerText()
    expect(prog === 'Của em v1', `Trước trận: "${prog}"`)
    await page.locator('.pk-acts button', { hasText: 'Vào trận' }).click()
    await page.waitForFunction(() => window.__fanroc.screen === 'match')
    await page.waitForTimeout(600)
    const sb = await page.locator('.sb [data-side="red"] .sb-prog').first().innerText()
    const card = await page.locator('.rc-me').innerText()
    expect(sb === 'Của em v1' && /Của em v1/.test(card), `bảng điểm "${sb}", thẻ: ${card}`)
    // Về mặc định ⇒ nhãn Mặc định.
    await go(page, 'workshop')
    await ws.locator('button', { hasText: 'Về mặc định' }).click()
    const msg2 = await ws.locator('.ws-msg').innerText()
    expect(/mặc định/.test(msg2) && /Mặc định/.test(await ws.locator('.prog').innerText()), `Về mặc định: "${msg2}"`)
    await go(page, 'home')
    const line2 = await page.locator('.hm-sub').innerText()
    expect(/chương trình: Mặc định/.test(line2), `màn chính sau Về mặc định: ${line2}`)
    await page.locator('.hm-tile[data-tile="match"]').click()
    const prog2 = await page.locator('.pk-card[aria-pressed="true"] .prog').innerText()
    expect(prog2 === 'Mặc định', `Trước trận sau Về mặc định: "${prog2}"`)
    return `"${msg}" · màn chính / Trước trận / bảng điểm "Của em v1" · "${msg2}" ⇒ "Mặc định"`
  })

  await test('N6b Xưởng: bộ nhớ bị chặn ghi ⇒ không báo "Đã lưu", báo lỗi tiếng Việt', async (page) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = function () {
        throw new DOMException('đầy', 'QuotaExceededError')
      }
    })
    await open(page)
    await go(page, 'workshop')
    await page.locator('.ws-bar button', { hasText: 'Lưu cho robot của em' }).click()
    const msg = await page.locator('.ws-msg').innerText()
    const ok = await page.locator('.ws-msg').getAttribute('data-ok')
    expect(/^Không lưu được/.test(msg) && ok === 'false', `báo: "${msg}" (${ok})`)
    expect(/Mặc định/.test(await page.locator('.ws-bar .prog').innerText()), 'nhãn đổi dù không lưu được')
    return `"${msg}"`
  })

  await test('N6e chương trình Mẫu Maker lưu từ 0.8 (không dấu luật) ⇒ Xưởng + Trước trận báo luật cũ; Về mặc định ⇒ hết báo', async (page) => {
    await open(page)
    // Bản ghi đúng dạng 0.8 lưu (cùng khoá fanroc.v1., không có trường rules): lấy chương trình mẫu hiện có làm nội dung.
    await page.evaluate(() => {
      const state = window.__fanroc.editors.program(0)
      localStorage.setItem('fanroc.v1.fanroc-2026.workshop', JSON.stringify({ '0:maker/diff2/tt': { version: 2, state } }))
    })
    await go(page, 'workshop')
    const ws = page.locator('.ws-bar')
    await ws.waitFor()
    const warn = ws.locator('[data-role="old-program"]')
    expect(await warn.isVisible(), 'Xưởng không báo luật cũ')
    const text = await warn.innerText()
    expect(/luật cũ/.test(text) && /Về mặc định/.test(text) && /S2/.test(text), `báo: "${text}"`)
    await go(page, 'home')
    await page.locator('.hm-tile[data-tile="match"]').click()
    const pk = page.locator('.hm[data-screen="pick"] [data-role="old-program"]')
    expect(await pk.isVisible(), 'Trước trận không báo luật cũ')
    await go(page, 'workshop')
    await ws.locator('button', { hasText: 'Về mặc định' }).click()
    expect((await ws.locator('[data-role="old-program"]').count()) === 0, 'Về mặc định rồi vẫn báo luật cũ')
    await ws.locator('button', { hasText: 'Lưu cho robot của em' }).click()
    expect((await ws.locator('[data-role="old-program"]').count()) === 0, 'lưu lại (có dấu V4) vẫn báo luật cũ')
    const rec = await page.evaluate(() => JSON.parse(localStorage.getItem('fanroc.v1.fanroc-2026.workshop'))['0:maker/diff2/tt'])
    expect(rec?.rules === 4, `bản lưu mới: ${JSON.stringify(rec && { version: rec.version, rules: rec.rules })}`)
    return `"${text}" · Về mặc định / lưu lại ⇒ hết báo, rules ${rec.rules}`
  })

  await test('N6c Xưởng: bản đang sửa chưa lưu được giữ; Trước trận nhắc "chưa lưu" + Lưu / Bỏ; vào lại Xưởng ⇒ "Chưa lưu"', async (page) => {
    await open(page)
    await page.locator('.hm-tile[data-tile="workshop"]').click()
    await page.waitForFunction(() => window.__fanroc.screen === 'workshop')
    const ws = page.locator('.ws-bar')
    await ws.waitFor()
    // Sửa: thay bằng Mẫu Auto (như học sinh sửa khối).
    await page.evaluate(() => window.__fanroc.editors.sample(0, 'auto'))
    await page.waitForFunction(() => document.querySelector('.ws-bar .prog')?.textContent === 'Chưa lưu', null, { timeout: 3000 })
    const edited = await page.evaluate(() => JSON.stringify(window.__fanroc.editors.program(0)))
    await page.locator(HOME).click()
    await page.locator('.hm[data-screen="home"]').waitFor()
    await page.locator('.hm-tile[data-tile="match"]').click()
    const note = page.locator('.hm[data-screen="pick"] [data-role="draft"]')
    await note.waitFor({ timeout: 3000 })
    expect(/chưa lưu/.test(await note.innerText()), 'Trước trận thiếu dòng chưa lưu')
    expect((await page.locator('.pk-card[aria-pressed="true"] .prog').innerText()) === 'Mặc định', 'trận phải chạy bản đã lưu / Mặc định')
    // Về Xưởng ⇒ bản đang sửa còn nguyên, nhãn Chưa lưu.
    await page.locator('.pk-acts button', { hasText: 'Về màn chính' }).click()
    await page.locator('.hm-tile[data-tile="workshop"]').click()
    await page.waitForFunction(() => window.__fanroc.screen === 'workshop')
    const back = await page.evaluate(() => JSON.stringify(window.__fanroc.editors.program(0)))
    expect(back === edited, 'vào lại Xưởng mà bản đang sửa đã mất')
    expect((await ws.locator('.prog').innerText()) === 'Chưa lưu', `nhãn Xưởng: ${await ws.locator('.prog').innerText()}`)
    await ws.locator('button', { hasText: 'Lưu cho robot của em' }).click()
    const msg = await ws.locator('.ws-msg').innerText()
    expect(msg === 'Đã lưu v1' && (await ws.locator('.prog').innerText()) === 'Của em v1', `lưu: "${msg}"`)
    // Trận vào bằng Mặc định ⇒ bản đã lưu chạy (không phải bản nháp) — sửa tiếp, ra Trước trận: Lưu từ đó ⇒ v2.
    await page.evaluate(() => window.__fanroc.editors.sample(0, 'teleop'))
    await page.waitForFunction(() => document.querySelector('.ws-bar .prog')?.textContent === 'Chưa lưu', null, { timeout: 3000 })
    await page.locator(HOME).click()
    await page.locator('.hm-tile[data-tile="match"]').click()
    await note.waitFor()
    await note.locator('button', { hasText: 'Lưu' }).click()
    const pmsg = await page.locator('.hm[data-screen="pick"] [data-role="draft-msg"]').innerText()
    const prog2 = await page.locator('.pk-card[aria-pressed="true"] .prog').innerText()
    expect(pmsg === 'Đã lưu v2' && prog2 === 'Của em v2' && (await note.count()) === 0, `Lưu ở Trước trận: "${pmsg}", nhãn "${prog2}"`)
    // Bỏ: sửa lần nữa, Bỏ ⇒ Xưởng mở bản đã lưu v2.
    await page.locator('.pk-acts button', { hasText: 'Về màn chính' }).click()
    await page.locator('.hm-tile[data-tile="workshop"]').click()
    await page.waitForFunction(() => window.__fanroc.screen === 'workshop')
    await page.evaluate(() => window.__fanroc.editors.sample(0, 'auto'))
    await page.locator(HOME).click()
    await page.locator('.hm-tile[data-tile="match"]').click()
    await note.locator('button', { hasText: 'Bỏ' }).click()
    expect((await note.count()) === 0, 'Bỏ mà dòng chưa lưu còn')
    await go(page, 'workshop')
    expect((await ws.locator('.prog').innerText()) === 'Của em v2', `sau Bỏ: ${await ws.locator('.prog').innerText()}`)
    return `giữ bản nháp · "${msg}" · Lưu ở Trước trận "${pmsg}" · Bỏ ⇒ Của em v2`
  })

  await test('N6d đổi màn chính ⇄ trận ⇄ Xưởng ×3 không rò bo ảo (Worker)', async (page) => {
    await open(page)
    const w0 = await page.evaluate(() => window.__fanroc.workers())
    const seen = []
    for (let k = 0; k < 3; k++) {
      for (const s of ['match', 'home', 'workshop', 'practice', 'home']) {
        await go(page, s)
        seen.push(await page.evaluate(() => window.__fanroc.workers()))
      }
    }
    // Trận có ghế "chương trình của bạn 1" (bo đồng đội) rồi rời trận ⇒ bo đó phải được dọn.
    await go(page, 'match')
    await seat(page, 2, 'copy-0')
    await closeSettings(page)
    const withCopy = await page.evaluate(() => window.__fanroc.workers())
    await go(page, 'home')
    const w1 = await page.evaluate(() => window.__fanroc.workers())
    expect(seen.every((n) => n === w0) && withCopy === w0 + 1 && w1 === w0, `bo ảo: đầu ${w0}, các màn ${seen.join(' ')}, có đồng đội ${withCopy}, cuối ${w1}`)
    return `bo ảo luôn ${w0} (đồng đội +1 rồi dọn)`
  })

  await test('N11 màn chính có Luật chơi + Robot mẫu; bảng điểm "+15" Rãnh 3; Robot mẫu "Mở trong Xưởng" ⇒ Xưởng nạp đúng robot, giữ bản nháp robot cũ', async (page) => {
    await open(page)
    // Hai mục nhỏ dưới 4 ô; phím mũi tên đi tới được, 4 ô chính không đổi.
    const links = await page.locator('.hm[data-screen="home"] .hm-link').evaluateAll((es) => es.map((e) => `${e.dataset.link}:${e.textContent}`))
    expect(links.length === 2 && /^rules:Luật chơi/.test(links[0]) && /^robots:Robot mẫu/.test(links[1]), `mục nhỏ: ${links.join(' | ')}`)
    const tiles = await page.locator('.hm[data-screen="home"] .hm-tile').count()
    expect(tiles === 6, `màn chính có ${tiles} ô`)
    await page.keyboard.press('ArrowDown')
    const mid = await page.locator('.hm-tile[aria-current="true"]').getAttribute('data-tile')
    expect(mid === 'online', `↓ từ Giải đấu ⇒ ${mid}`)
    await page.keyboard.press('ArrowDown')
    const cur = await page.locator('.hm-link[aria-current="true"]').getAttribute('data-link')
    expect(cur === 'rules', `↓↓ từ Giải đấu ⇒ ${cur}`)
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => window.__fanroc.screen === 'rules')
    const rules = page.locator('.hm[data-screen="rules"]')
    await rules.waitFor()
    const cards = await rules.locator('.rl-card').evaluateAll((es) => es.map((e) => e.dataset.card))
    // Luật V4: thêm thẻ Leo Thang Cứu Hỏa (climb) sau thẻ Tính điểm.
    expect(cards.join() === 'field,match,score,climb,faults,tournament', `thẻ: ${cards.join()}`)
    const r3 = await rules.locator('[data-card="score"] tr', { hasText: 'Rãnh 3' }).locator('td.v').innerText()
    expect(r3 === '+15', `Rãnh 3: "${r3}"`)
    expect((await rules.locator('.rl-card svg').count()) === 6, 'thiếu hình SVG trên thẻ')
    const climbCard = rules.locator('[data-card="climb"]')
    const climbText = await climbCard.innerText()
    expect(/Leo Thang Cứu Hỏa/.test(climbText) && /Nước/.test(climbText) && /Đất/.test(climbText), `thẻ leo: ${climbText.slice(0, 120)}`)
    await climbCard.scrollIntoViewIfNeeded()
    if (SHOTS) await climbCard.screenshot({ path: resolve(SHOTS, 'v4-rules-climb.png') })
    const faults = await rules.locator('[data-card="faults"]').innerText()
    expect(['P12', 'S02', 'P10', 'G15'].every((c) => faults.includes(c)), `thẻ lỗi: ${faults.slice(0, 80)}`)
    await shot(page, 't17-rules.png')
    // Sân nền tạm dừng khi đọc Luật chơi; về màn chính thì chạy lại.
    const clock = () => page.evaluate(() => window.__fanroc.match.t)
    const r0 = await clock()
    await page.waitForTimeout(600)
    const r1 = await clock()
    expect(r1 === r0, `Luật chơi: sân nền vẫn chạy ${r0.toFixed(2)} → ${r1.toFixed(2)} s`)
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => window.__fanroc.screen === 'home')
    const h0 = await clock()
    await page.waitForTimeout(600)
    expect((await clock()) > h0, 'về màn chính mà sân nền không chạy lại')

    // Xưởng với Mẫu Maker: sửa (nạp mẫu Auto) mà chưa lưu ⇒ bản nháp; rời Xưởng.
    await page.locator('.hm-tile[data-tile="workshop"]').click()
    await page.waitForFunction(() => window.__fanroc.screen === 'workshop')
    expect((await page.evaluate(() => window.__fanroc.editors.cfg(0).type)) === 'maker', 'Xưởng không mở Mẫu Maker')
    await page.evaluate(() => window.__fanroc.editors.sample(0, 'auto'))
    await page.waitForFunction(() => /Chưa lưu/.test(document.querySelector('.ws-bar .prog')?.textContent ?? ''), null, { timeout: 5000 })
    await go(page, 'home')

    const v0 = await page.evaluate(() => window.__fanroc.viewers())
    await page.locator('.hm-link[data-link="robots"]').click()
    await page.waitForFunction(() => window.__fanroc.screen === 'robots')
    const gal = page.locator('.hm[data-screen="robots"]')
    await gal.locator('.rg-3d canvas').waitFor({ timeout: 15000 })
    await gal.locator('.rg-ws .blocklyBlockCanvas .blocklyBlock').first().waitFor({ timeout: 15000 })
    await gal.locator('.rg-pick [data-robot="co"]').click()
    const info = await gal.locator('[data-role="info"]').innerText()
    expect(/Xe Cắm Cờ/.test(info) && /185 × 280 × 250 mm/.test(info) && /Vươn tay cờ/.test(info), `thông tin: ${info.slice(0, 120)}`)
    const ports = await gal.locator('[data-role="ports"] td:first-child').allInnerTexts()
    // Luật V4: Xe Cắm Cờ có thêm móc leo xà ở S4 (□ vẫn là kẹp cờ).
    expect(ports.join() === 'M1,M2,M4,S1,S2,S3,S4', `cổng Xe Cắm Cờ: ${ports.join()}`)
    // Vùng khối chỉ xem: kéo khối không được, không có hộp công cụ.
    const ro = await page.evaluate(() => document.querySelectorAll('.rg-ws .blocklyToolboxDiv, .rg-ws .blocklyFlyout').length === 0)
    expect(ro, 'vùng khối Robot mẫu có hộp công cụ')
    // Chỉ xem thật: kéo khối đầu chương trình 80 px ⇒ khối không dời chỗ (vị trí riêng của khối giữ nguyên).
    const topBlock = gal.locator('.rg-ws .blocklyBlockCanvas > g.blocklyBlock, .rg-ws .blocklyBlockCanvas > g[data-id]').first()
    const before = await topBlock.getAttribute('transform')
    const bb = await topBlock.boundingBox()
    await page.mouse.move(bb.x + 12, bb.y + 12)
    await page.mouse.down()
    await page.mouse.move(bb.x + 60, bb.y + 50, { steps: 6 })
    await page.mouse.move(bb.x + 92, bb.y + 92, { steps: 6 })
    await page.mouse.up()
    await page.waitForTimeout(200)
    const after = await topBlock.getAttribute('transform')
    expect(before && before === after, `kéo được khối ở vùng chỉ xem: ${before} → ${after}`)
    await page.waitForTimeout(500) // xoay một chút cho ảnh chụp
    await shot(page, 't17-robots.png')
    const v1 = await page.evaluate(() => window.__fanroc.viewers())
    const g0 = await page.evaluate(() => window.__fanroc.match.t)
    await page.waitForTimeout(400)
    expect((await page.evaluate(() => window.__fanroc.match.t)) === g0, 'Robot mẫu: sân nền vẫn chạy')
    await gal.locator('[data-role="open-workshop"]').click()
    await page.waitForFunction(() => window.__fanroc.screen === 'workshop')
    const cfg = await page.evaluate(() => window.__fanroc.editors.cfg(0))
    const v2 = await page.evaluate(() => window.__fanroc.viewers())
    expect(cfg.type === 'co' && cfg.drive === 'diff2', `Xưởng mở robot ${JSON.stringify(cfg)}`)
    expect(v1 === v0 + 1 && v2 === v0 && (await page.locator('.rg-3d canvas').count()) === 0, `canvas 3D: trước ${v0}, đang xem ${v1}, sau ${v2}`)
    const lbl = await page.locator('.ws-bar .prog').innerText()
    expect(lbl === 'Mặc định', `Xưởng Xe Cắm Cờ nhãn "${lbl}"`)
    const prog = await page.evaluate(() => JSON.stringify(window.__fanroc.editors.program(0)))
    expect(/thingBotC3_initPS2/.test(prog), 'Xưởng Xe Cắm Cờ không nạp TeleOp mẫu')
    // Quay lại Mẫu Maker ⇒ bản nháp chưa lưu vẫn còn.
    await page.evaluate(() => window.__fanroc.editors.setConfig(0, { type: 'maker', drive: 'diff2', actuator: 'tt' }))
    await page.waitForFunction(() => /Chưa lưu/.test(document.querySelector('.ws-bar .prog')?.textContent ?? ''), null, { timeout: 5000 })
    return `mục nhỏ ${links.map((l) => l.split(':')[0]).join(' · ')} · Rãnh 3 ${r3} · Xưởng ${cfg.type} "${lbl}" · canvas ${v0}→${v1}→${v2} · bản nháp Mẫu Maker còn`
  })

  await test('N11c Luật chơi / Robot mẫu: ⚙ mở, Esc chỉ đóng ⚙ (vẫn ở màn đó); Esc lần nữa ⇒ màn chính', async (page) => {
    await open(page)
    const out = []
    for (const s of ['rules', 'robots']) {
      await go(page, s)
      await page.locator(`.hm[data-screen="${s}"]:not([hidden])`).waitFor()
      let how = 'bấm'
      try {
        await page.locator(GEAR).click({ timeout: 2000 })
      } catch {
        how = 'DOM' // màn phủ che cột biểu tượng: bấm nút ⚙ bằng DOM
        await page.evaluate((sel) => document.querySelector(sel).click(), GEAR)
      }
      await page.locator('.st-pop').waitFor()
      expect(how === 'bấm', `${s}: nút ⚙ bị màn phủ che, phải bấm bằng DOM`)
      await page.keyboard.press('Escape')
      await page.waitForTimeout(400)
      const one = await page.evaluate(() => ({ s: window.__fanroc.screen, pop: !!document.querySelector('.st-pop:not([hidden])') }))
      expect(one.s === s && !one.pop, `${s}: Esc lần 1 ⇒ màn ${one.s}, ⚙ ${one.pop ? 'còn mở' : 'đóng'}`)
      await page.keyboard.press('Escape')
      await page.waitForFunction(() => window.__fanroc.screen === 'home', null, { timeout: 10000 })
      out.push(`${s} (⚙ ${how}): Esc ⇒ đóng ⚙, Esc ⇒ màn chính`)
    }
    return out.join(' · ')
  })

  await test('N11b Robot mẫu trên máy không có WebGL: báo một câu tiếng Việt thay hình 3D, không lỗi JS; thông tin + vùng khối vẫn có', async (page, errors) => {
    await open(page)
    // Từ giờ mọi canvas mới không lấy được ngữ cảnh WebGL (sân chính đã có ngữ cảnh từ trước, không bị ảnh hưởng).
    await page.evaluate(() => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
        return /webgl/.test(kind) && !this.closest('#stage') ? null : get.call(this, kind, ...rest)
      }
    })
    await page.locator('.hm-link[data-link="robots"]').click()
    const gal = page.locator('.hm[data-screen="robots"]')
    const fail = gal.locator('.rg-3d .rg-fail')
    await fail.waitFor({ timeout: 15000 })
    const text = await fail.innerText()
    await gal.locator('.rg-ws .blocklyBlockCanvas .blocklyBlock').first().waitFor({ timeout: 15000 })
    const ports = await gal.locator('[data-role="ports"] td').count()
    expect(/robot 3D/.test(text), `câu báo: "${text}"`)
    expect(ports > 0, 'mất bảng cổng của robot')
    expect((await gal.locator('.rg-3d canvas').count()) === 0, 'vẫn còn canvas 3D hỏng')
    // three.js tự ghi console.error khi không tạo được ngữ cảnh — đó là lỗi đã bắt, không phải lỗi trang.
    const rest = errors.filter((e) => !/WebGL/i.test(e))
    errors.length = 0
    errors.push(...rest)
    // Đổi robot rồi về màn chính: không lỗi, câu báo được dọn.
    await gal.locator('.rg-pick [data-robot="co"]').click()
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => window.__fanroc.screen === 'home')
    return `"${text}"`
  })

  await test('N2c màn kết quả: báo nổi / đếm ngược bị xoá; "Về màn chính" ⇒ màn chính', async (page) => {
    await open(page)
    await go(page, 'match')
    await seat(page, 0, 'agent-medium')
    await closeSettings(page)
    await skipRelease(page)
    // Tua tới sát hết giờ; chữ nổi giả còn đang hiện lúc hết giờ phải biến mất.
    await page.evaluate(() => {
      const pops = document.querySelector('.sb-pops')
      pops.append(Object.assign(document.createElement('div'), { className: 'sb-pop', textContent: '+5 · Chữa Cháy' }))
      window.__fanroc.match.t = 179.9
    })
    await page.locator('.sb-result:not([hidden])').waitFor({ timeout: 10000 })
    const left = await page.locator('.sb-pop').count()
    const count = await page.locator('.sb-count').innerText()
    expect(left === 0 && count === '', `màn kết quả còn ${left} chữ nổi, đếm ngược "${count}"`)
    expect((await page.locator('.sb').getAttribute('role')) === null, 'bảng điểm còn role="status"')
    await page.locator('.sb-result button', { hasText: 'Về màn chính' }).click()
    await page.locator('.hm[data-screen="home"]').waitFor({ timeout: 10000 })
    expect((await page.evaluate(() => window.__fanroc.screen)) === 'home', 'không về màn chính')
    expect(await page.locator('.sb-result').isHidden(), 'màn kết quả còn hiện ở màn chính')
    return 'xoá chữ nổi + đếm ngược · Về màn chính'
  })
}

// ---------- Phép thử giải đấu (Task 15) ----------
const MAKER = { type: 'maker', drive: 'diff2', actuator: 'tt' }
const TOUR_KEY = 'fanroc.v1.fanroc-2026.tournament'
/** Seed bốc thăm đầu tiên thoả `ok` (lịch chỉ phụ thuộc seed + số bạn). */
const findSeed = (players, ok) => {
  for (let seed = 1; seed < 5000; seed++) if (ok(newTournament({ names: ['Bạn 1', 'Bạn 2'], cfgs: [MAKER, MAKER], players, perTeam: 4, seed }))) return seed
  throw new Error('không tìm được seed')
}
const tourView = (page) => page.evaluate(() => window.__fanroc.tour.view)
const recordedN = (page) =>
  page.evaluate(() => {
    const t = window.__fanroc.store.tournament()
    return t && t !== 'corrupt' ? t.results.filter((r) => r !== null).length : -1
  })
const tn = (page) => page.locator('.hm[data-screen="tournament"]:not([hidden])')
/** Tua trận đang chơi tới hết giờ: chạy thật vật lý 4 s mỗi lần (như ×40) bằng phiên đang chạy — giao diện vẫn khoá ×1 (R24). */
async function fastForward(page) {
  for (let k = 0; k < 120; k++) {
    const phase = await page.evaluate(() => {
      const g = window.__fanroc.session
      g.advance(4, 1, { steps: 240 })
      return g.match.phase
    })
    if (phase === 'end') return
  }
  throw new Error('tua 480 s mà trận chưa hết giờ')
}
/** Ở Pit chờ các trận máy chạy ngầm xong, nút Vào trận bấm được. */
async function waitPlayable(page) {
  await page.waitForFunction(() => window.__fanroc.tour.view === 'pit' && !document.querySelector('.hm[data-screen="tournament"] button[data-role="play"]')?.disabled, null, { timeout: 180000 })
}

async function tournamentTests() {
  await test('N9 giải 1 bạn, 4 trận/đội: trận máy tự ghi; trận của em (Mặc định) tua tới hết ⇒ ghi, Pit 8 dòng; tải lại giữa trận kế ⇒ "Đấu tiếp", số trận đã ghi không đổi, trận dở đấu lại', async (page) => {
    // Trận 1 toàn máy: thấy trận máy tự ghi trước trận của em.
    const seed = findSeed(1, (t) => playersIn(t, 0).length === 0)
    await open(page)
    await page.evaluate((s) => window.__fanroc.setTournamentSeed(s), seed)
    await page.locator('.hm-tile[data-tile="tournament"]').click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'register')
    const machines = await tn(page).locator('[data-role="machines"] span').count()
    const per = await tn(page).locator('select[data-role="per-team"]').inputValue()
    const prog = await tn(page).locator('[data-role="program"]').allInnerTexts()
    expect(machines === 7 && per === '4' && prog.length === 1 && prog[0] === 'Mặc định', `ghi danh: ${machines} đội máy, ${per} trận, chương trình ${prog.join('/')}`)
    await shot(page, 't15-register.png')
    await tn(page).locator('button', { hasText: 'Bốc thăm lịch đấu' }).click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'schedule')
    const rows = await tn(page).locator('[data-role="schedule"] > div').count()
    const mine = await tn(page).locator('[data-role="schedule"] > div[data-mine="true"]').count()
    expect(rows === 8 && mine === 4, `lịch ${rows} trận, ${mine} trận có em`)
    expect((await recordedN(page)) === 0, 'bốc thăm xong đã có trận ghi')
    // Giải mô phỏng đang dở vẫn vào được Ban tổ chức (giải thật) từ lịch và Pit.
    expect((await tn(page).locator('[data-role="btc"]:visible').count()) === 1, 'màn lịch không có lối vào Ban tổ chức')
    await tn(page).locator('button', { hasText: 'Vào Pit' }).click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'pit')
    expect((await tn(page).locator('[data-role="btc"]:visible').count()) === 1, 'Pit không có lối vào Ban tổ chức')
    const busySeen = await page.evaluate(() => window.__fanroc.tour.busy())
    await waitPlayable(page)
    const afterMachines = await recordedN(page)
    expect(afterMachines >= 1, `trận máy chưa tự ghi (${afterMachines})`)
    // Trận của em: Mặc định, ghế người lái chương trình, 3 đội máy.
    await tn(page).locator('button[data-role="play"]').click()
    await page.waitForFunction(() => window.__fanroc.screen === 'tmatch' && window.__fanroc.editors.state(0) === 'loaded', null, { timeout: 30000 })
    const me = await page.evaluate(() => window.__fanroc.tour.seat(0))
    const kinds = await page.evaluate(() => [0, 1, 2, 3].map((i) => window.__fanroc.session.driver(i).kind))
    expect(me >= 0 && kinds[me] === 'program' && kinds.filter((k) => k === 'agent').length === 3, `ghế em ${me}, người lái ${kinds.join(',')}`)
    const sb = await page.locator('.sb').innerText()
    expect(/Mặc định/.test(sb) && /Máy (Dễ|Vừa|Khó)/.test(sb), `bảng điểm: ${sb.replace(/\n/g, ' ').slice(0, 120)}`)
    await skipRelease(page)
    await page.waitForFunction(() => window.__fanroc.editors.state(0) === 'running', null, { timeout: 15000 })
    const locked = await page.evaluate(() => window.__fanroc.setSpeed(40))
    expect(locked === 1, `chương trình đang chạy mà tốc độ ×${locked} (R24)`)
    const before = await recordedN(page)
    await fastForward(page)
    await page.locator('.sb-result:not([hidden])').waitFor({ timeout: 15000 })
    const acts = await page.locator('.sb-result .sb-acts button').allInnerTexts()
    expect(acts.includes('Trận kế tiếp') && !acts.includes('Chơi lại'), `nút kết quả: ${acts.join(', ')}`)
    const after = await recordedN(page)
    expect(after === before + 1, `ghi ${before} ⇒ ${after} trận`)
    await page.locator('.sb-result button', { hasText: 'Trận kế tiếp' }).click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'pit')
    const standing = await tn(page).locator('[data-role="standings"] tr[data-id]').count()
    const myScores = await tn(page).locator('[data-role="standings"] tr[data-id="p0"] td').nth(2).innerText()
    expect(standing === 8 && myScores !== '—', `Pit ${standing} dòng xếp hạng, điểm các trận của em "${myScores}"`)
    // Cột Phạt; "bốc thăm" một lần mỗi nhóm hoà (tổng, trận cao nhất, phạt bằng nhau, có điểm).
    const tie = await page.evaluate(() => {
      const t = document.querySelector('.hm[data-screen="tournament"] [data-role="standings"]')
      const head = [...t.querySelectorAll('th')].map((x) => x.textContent)
      const rows = [...t.querySelectorAll('tr[data-id]')].map((tr) => [...tr.querySelectorAll('td')].slice(3).map((x) => x.textContent).join('|'))
      const groups = new Map()
      for (const r of rows) groups.set(r, (groups.get(r) ?? 0) + 1)
      const want = [...groups.entries()].filter(([k, n]) => n > 1 && !k.startsWith('0|')).length
      return { head, want, tags: t.querySelectorAll('[data-role="tie"]').length }
    })
    expect(tie.head.includes('Phạt') && tie.tags === tie.want, `cột ${tie.head.join(', ')} · nhãn bốc thăm ${tie.tags}, nhóm hoà ${tie.want}`)
    await shot(page, 't15-pit.png')
    // Trận kế của em: chơi dở 20 s rồi tải lại trang.
    await waitPlayable(page)
    const nBefore = await recordedN(page)
    const nextIdx = await page.evaluate(() => window.__fanroc.store.tournament().results.indexOf(null))
    await tn(page).locator('button[data-role="play"]').click()
    await page.waitForFunction(() => window.__fanroc.screen === 'tmatch', null, { timeout: 30000 })
    await skipRelease(page)
    await page.evaluate(() => window.__fanroc.session.advance(20, 1, { steps: 1200 }))
    const midT = await page.evaluate(() => window.__fanroc.match.t)
    await page.reload()
    await page.waitForFunction(() => window.__fanroc?.editors && window.__fanroc.screen === 'home', null, { timeout: 60000 })
    const tile = await page.locator('.hm-tile[data-tile="tournament"]').innerText()
    const nAfter = await recordedN(page)
    expect(/Đấu tiếp · trận \d\/4/.test(tile) && nAfter === nBefore, `ô Giải đấu "${tile.replace(/\n/g, ' ')}", đã ghi ${nBefore} ⇒ ${nAfter}`)
    await page.locator('.hm-tile[data-tile="tournament"]').click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'pit')
    await waitPlayable(page)
    await tn(page).locator('button[data-role="play"]').click()
    await page.waitForFunction(() => window.__fanroc.screen === 'tmatch', null, { timeout: 30000 })
    const again = await page.evaluate(() => ({ i: window.__fanroc.tour.index, t: window.__fanroc.match.t }))
    expect(again.i === nextIdx && again.t < -9 && (await recordedN(page)) === nBefore, `đấu lại trận ${again.i} (cần ${nextIdx}) từ t = ${again.t.toFixed(1)} s`)
    return `seed ${seed} · máy tự ghi ${afterMachines} trận${busySeen ? ' ("Đang chơi các trận máy…")' : ''} · trận em ghi ${before}⇒${after} · Pit ${standing} dòng · tải lại ở t = ${midT.toFixed(0)} s ⇒ "${tile.match(/Đấu tiếp[^\n]*/)?.[0]}", vẫn ${nAfter} trận, đấu lại trận ${again.i + 1} từ đầu`
  })

  await test('N10 hai bạn chia đôi bàn phím: thử phím đúng robot; trong trận giữ W chỉ robot bạn 1 chạy, giữ ↑ chỉ robot bạn 2', async (page) => {
    const seed = findSeed(2, (t) => playersIn(t, 0).length === 2)
    await open(page)
    await page.evaluate((s) => window.__fanroc.setTournamentSeed(s), seed)
    await page.locator('.hm-tile[data-tile="tournament"]').click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'register')
    await tn(page).locator('.pk-seg button[data-value="2"]').click()
    await page.waitForFunction(() => window.__fanroc.keypads().length === 2 && document.querySelectorAll('.hm[data-screen="tournament"] .tn-players .tn-box').length === 2)
    const machines = await tn(page).locator('[data-role="machines"] span').count()
    expect(machines === 6, `2 bạn mà ${machines} đội máy`)
    await tn(page).locator('button', { hasText: 'Thử phím' }).click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'keytest')
    const note = await tn(page).innerText()
    expect(/Một số bàn phím không nhận nhiều phím bấm cùng lúc/.test(note), 'thiếu ghi chú bàn phím')
    const lit = () => page.evaluate(() => [...document.querySelectorAll('.tn-mini')].map((m) => m.dataset.lit))
    await page.locator('#stage canvas').click({ position: { x: 5, y: 5 }, force: true }).catch(() => {})
    await page.keyboard.down('KeyW')
    await page.waitForTimeout(200)
    const w = await lit()
    await page.keyboard.up('KeyW')
    await page.keyboard.down('ArrowUp')
    await page.waitForTimeout(200)
    const up = await lit()
    await page.keyboard.up('ArrowUp')
    expect(w.join() === 'true,false' && up.join() === 'false,true', `thử phím: W ⇒ ${w}, ↑ ⇒ ${up}`)
    await tn(page).locator('button', { hasText: 'Bốc thăm lịch đấu' }).click()
    await tn(page).locator('button', { hasText: 'Vào Pit' }).click()
    await waitPlayable(page)
    await tn(page).locator('button[data-role="play"]').click()
    await page.waitForFunction(() => window.__fanroc.screen === 'tmatch', null, { timeout: 30000 })
    const s = await page.evaluate(() => [window.__fanroc.tour.seat(0), window.__fanroc.tour.seat(1)])
    expect(s[0] >= 0 && s[1] >= 0, `ghế hai bạn ${s}`)
    await skipRelease(page)
    await page.waitForFunction(() => window.__fanroc.editors.state(0) === 'running' && window.__fanroc.editors.state(1) === 'running', null, { timeout: 15000 })
    await page.waitForTimeout(300)
    await page.locator('#stage canvas').click({ position: { x: 5, y: 5 } })
    const hold = async (key) => {
      const a = [await pose(page, s[0]), await pose(page, s[1])]
      await page.keyboard.down(key)
      await page.waitForTimeout(1500)
      await page.keyboard.up(key)
      const b = [await pose(page, s[0]), await pose(page, s[1])]
      await page.waitForTimeout(600)
      return [dist(a[0], b[0]), dist(a[1], b[1])]
    }
    const kw = await hold('KeyW')
    const ku = await hold('ArrowUp')
    expect(kw[0] > 0.15 && kw[1] < 0.05, `giữ W: bạn 1 đi ${kw[0].toFixed(3)} m, bạn 2 đi ${kw[1].toFixed(3)} m`)
    expect(ku[1] > 0.15 && ku[0] < 0.05, `giữ ↑: bạn 1 đi ${ku[0].toFixed(3)} m, bạn 2 đi ${ku[1].toFixed(3)} m`)
    // ⚙ › Hai bạn chơi bị khoá trong giải: bấm "Một bạn" không đổi bố cục, W vẫn chỉ lái robot bạn 1.
    await settings(page)
    const lockRow = page.locator('.st-pop [data-role="layout2p"]')
    const lockText = await lockRow.innerText()
    await lockRow.locator('button', { hasText: 'Một bạn' }).click({ force: true })
    await page.evaluate(() => document.querySelector('.st-pop [data-role="layout2p"] button')?.onclick?.())
    await page.waitForTimeout(300)
    const pads = await page.evaluate(() => window.__fanroc.keypads().length)
    // R132: số bạn của giải chỉ áp ở màn giải, không ghi vào cài đặt ⚙ của em (vẫn Một bạn như trước khi ghi danh).
    const saved2p = await page.evaluate(() => !!window.__fanroc.store.settings().layout2p)
    await closeSettings(page)
    await page.locator('#stage canvas').click({ position: { x: 5, y: 5 } })
    // Robot bạn 1 đã chạy tới có thể chạm vật cản: đặt lại hai robot vào làn trống sát rào bên.
    await page.evaluate(([s, lane]) => s.forEach((seat, k) => window.__fanroc.robots[seat].setPose(lane[k])), [s, LANE])
    await page.waitForTimeout(300)
    const kw2 = await hold('KeyW')
    expect(/Giải đấu: số bạn đã chọn lúc ghi danh/.test(lockText) && pads === 2 && !saved2p, `⚙ khoá: "${lockText.replace(/\n/g, ' ')}", tay ảo ${pads}, cài đặt đã lưu layout2p ${saved2p}`)
    expect(kw2[0] > 0.15 && kw2[1] < 0.05, `sau khi thử đổi ⚙, giữ W: bạn 1 ${kw2[0].toFixed(3)} m, bạn 2 ${kw2[1].toFixed(3)} m`)
    return `seed ${seed} · thử phím W ⇒ ${w}, ↑ ⇒ ${up} · W: ${kw.map((d) => d.toFixed(2)).join(' / ')} m · ↑: ${ku.map((d) => d.toFixed(2)).join(' / ')} m · ⚙ khoá, W sau đó ${kw2.map((d) => d.toFixed(2)).join(' / ')} m`
  })

  await test('N9b giải đã xong (nạp sẵn) ⇒ ô "Giải đã xong", bục trao giải hạng 1–3 + bảng 8 dòng; Giải mới ⇒ ghi danh, xoá giải', async (page) => {
    let t = newTournament({ names: ['Tuấn', 'Bạn 2'], cfgs: [MAKER, MAKER], players: 1, perTeam: 4, seed: 7 })
    t.schedule.forEach((slot, i) => {
      const ids = seatIds(slot)
      const score = 100 + ((i * 37) % 90)
      t = record(t, i, played(ids, ids.map((id) => ({ score: id === 'p0' ? score + 40 : score, penalty: 0 })), score, 140))
    })
    await open(page)
    await page.evaluate((v) => window.__fanroc.store.saveTournament(v), t)
    await page.reload()
    await page.waitForFunction(() => window.__fanroc?.editors && window.__fanroc.screen === 'home', null, { timeout: 60000 })
    const tile = await page.locator('.hm-tile[data-tile="tournament"]').innerText()
    expect(/Giải đã xong/.test(tile), `ô Giải đấu: ${tile}`)
    await page.locator('.hm-tile[data-tile="tournament"]').click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'podium')
    const steps = await tn(page).locator('[data-role="podium"] .tn-step').evaluateAll((es) => es.map((e) => `${e.dataset.rank}:${e.querySelector('span').textContent}`))
    const rows = await tn(page).locator('[data-role="standings"] tr[data-id]').count()
    expect(steps.length === 3 && steps.includes('1:Tuấn') && rows === 8, `bục ${steps.join(' ')}, bảng ${rows} dòng`)
    await shot(page, 't15-podium.png')
    await tn(page).locator('button', { hasText: 'Giải mới' }).click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'register')
    const gone = await page.evaluate(() => window.__fanroc.store.tournament())
    expect(gone === null, 'Giải mới mà giải cũ còn lưu')
    return `bục ${steps.join(' · ')} · bảng ${rows} dòng · Giải mới ⇒ ghi danh`
  })

  await test('N9i luật V4: giải lưu từ bản 0.8 (không có hệ số) ⇒ "Giải này đấu theo luật cũ (trước V4)." + Giải mới; Pit có cột "Hệ số" (1,20 cho đội đã đấu một trận × 1,20)', async (page) => {
    const seed = findSeed(1, (t) => playersIn(t, 0).length === 0)
    let t = newTournament({ names: ['Bạn 1', 'Bạn 2'], cfgs: [MAKER, MAKER], players: 1, perTeam: 4, seed })
    const ids = seatIds(t.schedule[0])
    t = record(t, 0, played(ids, ids.map(() => ({ score: 222, penalty: 0 })), 222, 120))
    const reloadHome = async () => {
      await page.reload()
      await page.waitForFunction(() => window.__fanroc?.editors && window.__fanroc.screen === 'home', null, { timeout: 60000 })
    }
    // Giải lưu từ bản 0.8: kết quả trận không có multPct (ghi qua store của game, khoá fanroc.v1.). Làm trước Pit để
    // không đua với trận máy chạy ngầm.
    const old = { ...t, results: t.results.map((r) => (r ? { teams: r.teams, matchScore: r.matchScore } : null)) }
    await open(page)
    await page.evaluate((v) => window.__fanroc.store.saveTournament(v), old)
    await reloadHome()
    await page.locator('.hm-tile[data-tile="tournament"]').click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'old')
    const note = await tn(page).locator('[data-role="old-rules"]').innerText()
    expect(note === 'Giải này đấu theo luật cũ (trước V4).', `màn giải cũ: "${note}"`)
    await shot(page, 'v4-giai-luat-cu.png')
    await tn(page).locator('button', { hasText: 'Giải mới' }).click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'register')
    expect((await page.evaluate(() => window.__fanroc.store.tournament())) === null, 'Giải mới mà giải luật cũ còn lưu')
    // Giải luật V4 đã đấu trận 1 với hệ số 1,20 ⇒ Pit, cột Hệ số.
    await page.evaluate((v) => window.__fanroc.store.saveTournament(v), t)
    await reloadHome()
    await page.locator('.hm-tile[data-tile="tournament"]').click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'pit')
    const table = tn(page).locator('[data-role="standings"]')
    const heads = await table.locator('th').allInnerTexts()
    const col = heads.indexOf('Hệ số')
    const mults = await table.locator('tr[data-id]').evaluateAll((trs, c) => trs.map((tr) => [tr.dataset.id, tr.children[c]?.textContent]), col)
    const played4 = mults.filter(([id]) => ids.includes(id))
    expect(col >= 0 && played4.length === 4 && played4.every(([, m]) => m === '1,20'), `cột: ${heads.join(' | ')} · hệ số ${mults.map((m) => m.join(':')).join(' ')}`)
    await shot(page, 'v4-pit-he-so.png')
    return `giải 0.8 ⇒ "${note}" · Giải mới ⇒ ghi danh · cột Hệ số: ${played4.map(([id, m]) => `${id} ${m}`).join(', ')}`
  })

  await test('N9d Pit: Xem nhanh trận máy ×40 (không ghi thêm) ⇒ Về Pit; Vào Xưởng (robot giữ nguyên) ⇒ Lưu ⇒ tự về Pit, nhãn "Của em v1"', async (page) => {
    const seed = findSeed(1, (t) => playersIn(t, 0).length === 0)
    let t = newTournament({ names: ['Bạn 1', 'Bạn 2'], cfgs: [MAKER, MAKER], players: 1, perTeam: 4, seed })
    const ids = seatIds(t.schedule[0])
    t = record(t, 0, played(ids, ids.map(() => ({ score: 222, penalty: 0 })), 222, 120))
    await open(page)
    await page.evaluate((v) => window.__fanroc.store.saveTournament(v), t)
    await page.reload()
    await page.waitForFunction(() => window.__fanroc?.editors && window.__fanroc.screen === 'home', null, { timeout: 60000 })
    await page.locator('.hm-tile[data-tile="tournament"]').click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'pit')
    await tn(page).locator('[data-role="machine-results"] button', { hasText: 'Xem nhanh' }).click()
    await page.waitForFunction(() => window.__fanroc.screen === 'treplay', null, { timeout: 30000 })
    const kinds = await page.evaluate(() => [0, 1, 2, 3].map((i) => window.__fanroc.session.driver(i).kind))
    const sp = await page.evaluate(() => window.__fanroc.setSpeed(40))
    const t0 = await page.evaluate(() => window.__fanroc.match.t)
    await page.waitForTimeout(1000)
    const t1 = await page.evaluate(() => window.__fanroc.match.t)
    expect(kinds.every((k) => k === 'agent') && sp === 40 && t1 - t0 > 4, `Xem nhanh: người lái ${kinds}, tốc độ ×${sp}, 1 s thật = ${(t1 - t0).toFixed(1)} s trận`)
    await fastForward(page)
    await page.locator('.sb-result:not([hidden])').waitFor({ timeout: 15000 })
    await page.locator('.sb-result button', { hasText: 'Về Pit' }).click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'pit')
    expect((await recordedN(page)) === 1, `Xem nhanh mà số trận đã ghi thành ${await recordedN(page)}`)
    // Xưởng từ Pit: không có ô đổi robot; Lưu ⇒ tự về Pit, bảng xếp hạng ghi "Của em v1".
    await tn(page).locator('button', { hasText: 'Vào Xưởng sửa chương trình' }).click()
    await page.waitForFunction(() => window.__fanroc.screen === 'workshop', null, { timeout: 30000 })
    const fixed = await page.locator('[data-role="workshop"] [data-role="tour-note"]').isVisible()
    const cfgSel = await page.locator('[data-role="workshop"] .fe-cfg').count()
    expect(fixed && cfgSel === 0, `Xưởng từ Pit: ghi chú ${fixed}, ô đổi robot ${cfgSel}`)
    await page.locator('[data-role="workshop"] button', { hasText: 'Lưu cho robot của em' }).click()
    await page.waitForFunction(() => window.__fanroc.screen === 'tournament' && window.__fanroc.tour.view === 'pit', null, { timeout: 30000 })
    const note = await tn(page).locator('.tn-note[data-ok="true"]').innerText()
    const me = await tn(page).locator('[data-role="standings"] tr[data-id="p0"]').innerText()
    expect(/Đã lưu v1/.test(note) && /Của em v1/.test(me), `Pit sau khi lưu: "${note}" · "${me.replace(/\s+/g, ' ')}"`)
    return `Xem nhanh ×${sp} (${(t1 - t0).toFixed(1)} s trận / 1 s) ⇒ Về Pit, vẫn 1 trận · Xưởng ⇒ "${note}"`
  })

  await test('N9e tải lại giữa loạt trận máy ⇒ không trùng, không mất kết quả; xác nhận Bỏ giải giữ qua lần vẽ lại', async (page) => {
    // Em đấu trận 1; trận 2, 3 toàn máy (một loạt hai trận), trận 4 của em.
    const seed = findSeed(1, (t) => playersIn(t, 0).length === 1 && !playersIn(t, 1).length && !playersIn(t, 2).length)
    let t = newTournament({ names: ['Bạn 1', 'Bạn 2'], cfgs: [MAKER, MAKER], players: 1, perTeam: 4, seed })
    const ids = seatIds(t.schedule[0])
    t = record(t, 0, played(ids, ids.map(() => ({ score: 150, penalty: 0 })), 150, 110))
    await open(page)
    await page.evaluate((v) => window.__fanroc.store.saveTournament(v), t)
    await page.reload()
    await page.waitForFunction(() => window.__fanroc?.editors && window.__fanroc.screen === 'home', null, { timeout: 60000 })
    await page.locator('.hm-tile[data-tile="tournament"]').click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'pit' && window.__fanroc.tour.busy())
    // Bấm Bỏ giải một lần (hỏi lại) rồi chờ trận máy đầu ghi: Pit vẽ lại vẫn giữ lời hỏi lại.
    await tn(page).locator('button[data-role="drop"]').click()
    await page.waitForFunction(() => window.__fanroc.store.tournament().results[1] !== null, null, { timeout: 120000 })
    const dropText = await tn(page).locator('button[data-role="drop"]').innerText()
    const focused = await page.evaluate(() => document.activeElement?.dataset?.key ?? null)
    expect(dropText === 'Bấm lần nữa để bỏ giải này' && focused === 'drop', `sau khi trận máy ghi: nút "${dropText}", tiêu điểm ${focused}`)
    const snap = await page.evaluate(() => {
      const r = window.__fanroc.store.tournament().results
      const n = r.filter((x) => x !== null).length
      location.reload()
      return { n, r1: JSON.stringify(r[1]) }
    })
    await page.waitForFunction(() => window.__fanroc?.editors && window.__fanroc.screen === 'home', null, { timeout: 60000 })
    const back = await page.evaluate(() => window.__fanroc.store.tournament().results.map((x) => x !== null))
    const nBack = back.filter(Boolean).length
    expect(nBack >= snap.n && nBack <= snap.n + 1 && back.indexOf(false) === nBack, `sau khi tải lại: ${back.map(Number).join('')} (trước ${snap.n})`)
    await page.locator('.hm-tile[data-tile="tournament"]').click()
    await waitPlayable(page)
    const end = await page.evaluate(() => window.__fanroc.store.tournament().results)
    const endN = end.filter((x) => x !== null).length
    expect(endN === 3 && end[3] === null && JSON.stringify(end[1]) === snap.r1, `xong loạt: ${end.map((x) => Number(x !== null)).join('')}, trận 2 ${JSON.stringify(end[1]) === snap.r1 ? 'giữ nguyên' : 'bị chơi lại'}`)
    return `seed ${seed} · Bỏ giải hỏi lại giữ qua lần vẽ lại · tải lại khi đã ghi ${snap.n} ⇒ ${nBack} ⇒ xong loạt ${endN} trận, không trùng`
  })

  await test('N9c giải lưu hỏng ⇒ "Không đọc được giải đang dở" + Giải mới; bộ nhớ đầy ⇒ Pit báo không lưu được; điện thoại không cuộn ngang', async (page) => {
    await open(page)
    await page.evaluate((k) => localStorage.setItem(k, '{"version":1,"seed":1,"perTeam":4,"entrants":[],"schedule":[],"results":[]}'), TOUR_KEY)
    await page.reload()
    await page.waitForFunction(() => window.__fanroc?.editors && window.__fanroc.screen === 'home', null, { timeout: 60000 })
    const tile = await page.locator('.hm-tile[data-tile="tournament"]').innerText()
    expect(/Không đọc được giải đang dở/.test(tile), `ô Giải đấu: ${tile}`)
    await page.locator('.hm-tile[data-tile="tournament"]').click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'corrupt')
    await tn(page).locator('button', { hasText: 'Giải mới' }).click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'register')
    const wide = async () => page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)
    const w1 = await wide()
    // Bộ nhớ đầy khi lưu giải: Pit phải báo, không im lặng.
    await page.evaluate((k) => {
      const set = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, v) {
        if (key === k) throw new DOMException('đầy', 'QuotaExceededError')
        return set.call(this, key, v)
      }
    }, TOUR_KEY)
    await tn(page).locator('button', { hasText: 'Bốc thăm lịch đấu' }).click()
    await tn(page).locator('button', { hasText: 'Vào Pit' }).click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'pit')
    const warn = await tn(page).locator('.tn-note[data-ok="false"]').allInnerTexts()
    const w2 = await wide()
    expect(warn.some((x) => x === 'Không lưu được giải — tải lại trang sẽ mất tiến độ'), `Pit không báo lỗi lưu: ${warn.join(' | ')}`)
    expect(w1 <= 0 && w2 <= 0, `cuộn ngang ở 390 px: ghi danh ${w1} px, Pit ${w2} px`)
    return `hỏng ⇒ Giải mới · đầy ⇒ "${warn[0]}" · không cuộn ngang`
  }, { width: 390, height: 844 })
  await test('N9f trận giải còn 0,2 s bấm Về chỗ cũ ⇒ trận bỏ không ghi, không hiện màn kết quả, đấu lại từ đầu', async (page) => {
    const seed = findSeed(1, (t) => playersIn(t, 0).length === 1)
    await open(page)
    await page.evaluate((s) => window.__fanroc.setTournamentSeed(s), seed)
    await page.locator('.hm-tile[data-tile="tournament"]').click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'register')
    await tn(page).locator('button', { hasText: 'Bốc thăm lịch đấu' }).click()
    await tn(page).locator('button', { hasText: 'Vào Pit' }).click()
    await waitPlayable(page)
    await tn(page).locator('button[data-role="play"]').click()
    await page.waitForFunction(() => window.__fanroc.screen === 'tmatch' && window.__fanroc.editors.state(0) === 'loaded', null, { timeout: 30000 })
    await skipRelease(page)
    // Tua bằng phiên đang chạy (vật lý thật) tới t ≈ 179,5 s.
    for (let k = 0; k < 120; k++) {
      const t = await page.evaluate(() => {
        const g = window.__fanroc.session
        const dt = Math.min(4, 179.5 - g.match.t)
        if (dt > 0) g.advance(dt, 1, { steps: Math.ceil(dt * 60) })
        return g.match.t
      })
      if (t >= 179.4) break
    }
    const before = await recordedN(page)
    // Cùng một lượt: tới t = 179,8 s rồi bấm Về chỗ cũ (trận chưa hết giờ ⇒ đấu lại, không ghi).
    const at = await page.evaluate(() => {
      const g = window.__fanroc.session
      while (g.match.t < 179.8 && g.match.phase !== 'end') g.advance(1 / 60, 1, { steps: 1 })
      window.__oldSession = g
      const t = g.match.t
      document.querySelector('.sh-run button[aria-label="Về chỗ cũ"]').click()
      return { t, phase: g.match.phase }
    })
    expect(at.phase === 'play', `chưa bấm đã hết giờ (t = ${at.t.toFixed(2)})`)
    await page.waitForFunction(() => window.__fanroc.session !== window.__oldSession, null, { timeout: 15000 })
    await page.waitForTimeout(800)
    const after = await recordedN(page)
    const overlay = await page.locator('.sb-result:not([hidden])').count()
    const now = await page.evaluate(() => ({ s: window.__fanroc.screen, t: window.__fanroc.match.t, old: window.__oldSession.match.phase }))
    expect(after === before, `Về chỗ cũ ở t = ${at.t.toFixed(2)} s mà trận bỏ được ghi (${before} ⇒ ${after})`)
    expect(overlay === 0, 'màn kết quả hiện sau Về chỗ cũ')
    expect(now.s === 'tmatch' && now.t < -8, `sau Về chỗ cũ: màn ${now.s}, t = ${now.t.toFixed(1)} s`)
    return `bấm ở t = ${at.t.toFixed(2)} s · phiên cũ ${now.old} · đã ghi ${before} ⇒ ${after} · đấu lại từ t = ${now.t.toFixed(1)} s`
  })

  await test('N9g trận máy lỗi ⇒ Pit báo lỗi kèm "Thử lại"; bấm Thử lại ⇒ trận máy chạy lại và ghi', async (page) => {
    const seed = findSeed(1, (t) => playersIn(t, 0).length === 0)
    await open(page)
    await page.evaluate((s) => {
      window.__fanroc.setTournamentSeed(s)
      // Lần chạy ngầm đầu tiên hỏng (giả lỗi bên trong playAgents), các lần sau chạy bình thường.
      const orig = window.setTimeout
      window.__failMachine = true
      window.setTimeout = function (fn, ms, ...a) {
        if (window.__failMachine && /playAgents/.test(new Error().stack ?? '')) {
          window.__failMachine = false
          throw new Error('giả lỗi dựng sân')
        }
        return orig.call(this, fn, ms, ...a)
      }
    }, seed)
    await page.locator('.hm-tile[data-tile="tournament"]').click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'register')
    await tn(page).locator('button', { hasText: 'Bốc thăm lịch đấu' }).click()
    await tn(page).locator('button', { hasText: 'Vào Pit' }).click()
    const retry = tn(page).locator('.tn-note[data-ok="false"] button[data-role="retry"]')
    await retry.waitFor({ timeout: 30000 })
    const note = await tn(page).locator('.tn-note[data-ok="false"]').innerText()
    expect(/Không chơi được trận máy: giả lỗi dựng sân/.test(note) && /Thử lại/.test(note), `dòng báo: ${note}`)
    expect((await recordedN(page)) === 0, 'trận máy lỗi mà đã ghi')
    await retry.click()
    await page.waitForFunction(() => window.__fanroc.store.tournament().results[0] !== null, null, { timeout: 120000 })
    await page.waitForFunction(() => !document.querySelector('.hm[data-screen="tournament"] button[data-role="retry"]'), null, { timeout: 10000 })
    return `"${note.replace(/\n/g, ' ')}" ⇒ Thử lại ⇒ ghi ${await recordedN(page)} trận máy`
  })

  await test('N9h giải hai bạn không ghi đè ⚙ › Hai bạn chơi: về màn chính ⇒ bàn phím một bạn, cài đặt vẫn Một bạn; vào lại giải ⇒ hai bạn', async (page) => {
    await open(page)
    await page.locator('.hm-tile[data-tile="tournament"]').click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'register')
    await tn(page).locator('.pk-seg button[data-value="2"]').click()
    await page.waitForFunction(() => window.__fanroc.keypads().length === 2)
    await tn(page).locator('button', { hasText: 'Thử phím' }).click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'keytest')
    await tn(page).locator('button', { hasText: 'Bốc thăm lịch đấu' }).click()
    await page.waitForFunction(() => window.__fanroc.tour.view === 'schedule')
    const stored = () => page.evaluate(() => !!window.__fanroc.store.settings().layout2p)
    const s1 = await stored()
    await go(page, 'home')
    const pads = await page.evaluate(() => window.__fanroc.keypads().length)
    const s2 = await stored()
    expect(!s1 && !s2 && pads === 1, `cài đặt Hai bạn: trong giải ${s1}, ở màn chính ${s2}; bàn phím màn chính ${pads} bạn`)
    await page.locator('.hm-tile[data-tile="tournament"]').click()
    await page.waitForFunction(() => window.__fanroc.screen === 'tournament' && window.__fanroc.keypads().length === 2, null, { timeout: 10000 })
    return `giải 2 bạn ⇒ màn chính ${pads} bạn, cài đặt vẫn Một bạn ⇒ vào lại giải 2 bạn`
  })
}

// ---------- Phép thử giao diện mới (Task 11+) ----------
async function shellTests() {
  await test('N1 vỏ kiểu VS Code: tiêu đề, bấm Khối mở/đóng khung bên, panel đáy thu gọn, nút không emoji', async (page) => {
    await open(page)
    const noEmoji = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('button')]
          .map((b) => `${b.textContent} ${b.getAttribute('aria-label') ?? ''} ${b.title}`)
          .filter((t) => /\p{Extended_Pictographic}/u.test(t)),
      )
    const badHome = await noEmoji()
    expect(!badHome.length, `nút màn chính có emoji: ${badHome.slice(0, 3).join(' | ')}`)
    await go(page, 'match')
    const title = await page.title()
    expect(title === 'ThingBot FanRoc Challenge', `tiêu đề "${title}"`)
    await devChrome(page)
    const act = page.locator('.sh-act button[data-view="blocks"]')
    const side = page.locator('[data-side="blocks"]')
    const avail = () => page.evaluate(() => innerWidth - 48)
    const stageW = () => page.locator('#stage').evaluate((e) => e.getBoundingClientRect().width)
    expect(!(await side.isVisible()), 'khung Khối đang mở sẵn (trận: mặc định ẩn)')
    await act.click()
    await page.waitForTimeout(200)
    expect(await side.isVisible(), 'bấm Khối mà khung Khối không hiện')
    const wOpen = await stageW()
    expect((await act.getAttribute('aria-pressed')) === 'true', 'biểu tượng Khối không sáng khi khung mở')
    await act.click()
    await page.waitForTimeout(200)
    expect(!(await side.isVisible()), 'bấm lại Khối mà khung Khối không ẩn')
    const w = await stageW()
    const a = await avail()
    expect(w >= 0.9 * a, `#stage rộng ${w} px < 90 % của ${a} px`)
    const ph = await page.locator('.sh-panel').evaluate((e) => e.getBoundingClientRect().height)
    expect(ph <= 30, `panel đáy cao ${ph} px (thu gọn phải ≤ 30 px)`)
    await settings(page)
    const bad = await noEmoji()
    expect(!bad.length, `nút có emoji: ${bad.slice(0, 3).join(' | ')}`)
    return `"${title}" · sân ${Math.round(wOpen)} → ${Math.round(w)} / ${a} px · panel ${ph} px`
  })

  await test('N1b thanh chạy: Chạy rồi Tạm dừng ⇒ khối sắp chạy sáng viền, thanh trạng thái "Đang chạy khối", mã Arduino hiện', async (page) => {
    await open(page)
    await go(page, 'practice')
    await page.evaluate(() => window.__fanroc.editors.sample(0, 'auto'))
    await blocksSide(page)
    await runBtn(page, 'Chạy').click()
    await page.waitForFunction(() => window.__fanroc.editors.state(0) === 'running', null, { timeout: 15000 })
    await page.waitForTimeout(600)
    await runBtn(page, 'Tạm dừng').click()
    await page.waitForTimeout(300)
    const glow = await page.locator('.fe-panel:not([hidden]) .blocklyHighlighted').count()
    const status = await page.locator('.sh-status').innerText()
    const disabled = await runBtn(page, 'Tạm dừng').isDisabled()
    expect(glow === 1, `${glow} khối sáng viền (cần đúng 1)`)
    expect(/Đang chạy khối: \S/.test(status), `thanh trạng thái: ${status.replace(/\n/g, ' | ')}`)
    expect(disabled, 'đang tạm dừng mà nút Tạm dừng vẫn bấm được')
    await page.locator('.sh-act button[data-view="code"]').click()
    await page.waitForTimeout(400)
    const code = await page.locator('.sh-code-view').innerText()
    const kw = await page.locator('.sh-code-view .k').count()
    expect(/void setup\(\)/.test(code) && kw > 3, `mã Arduino: ${code.slice(0, 60)} (${kw} từ khoá tô màu)`)
    await runBtn(page, 'Dừng').click()
    await page.waitForTimeout(200)
    const glowAfter = await page.locator('[data-side] .blocklyHighlighted').count()
    expect(glowAfter === 0, `đã Dừng mà còn ${glowAfter} khối sáng`)
    return `${status.split('\n').find((t) => t.startsWith('Đang chạy khối'))} · mã ${code.split('\n').length} dòng, ${kw} từ khoá`
  })

  await test('N0 màn chơi gọn: trận không cột biểu tượng / Serial / thanh trạng thái, 🏠 ⚙ góc phải; Xưởng đủ vỏ; Chế độ giáo viên bật lại', async (page) => {
    await open(page)
    const shown = (sel) => page.locator(sel).isVisible()
    const corner = '.sh-corner:not([hidden])'
    expect(!(await shown(corner)), 'màn chính: 🏠 ⚙ nổi trùng ⚙ của màn chính')
    await go(page, 'match')
    await page.waitForTimeout(300)
    const chrome = () => page.locator('.sh').getAttribute('data-chrome')
    expect((await chrome()) === 'game', `trận: vỏ "${await chrome()}" (cần game)`)
    for (const sel of ['.sh-act', '.sh-status', '.sh-panel']) expect(!(await shown(sel)), `trận: ${sel} còn hiện`)
    const w = await page.locator('#stage').evaluate((e) => e.getBoundingClientRect().width)
    const iw = await page.evaluate(() => innerWidth)
    expect(w >= iw - 1, `trận: sân rộng ${w} / ${iw} px`)
    expect(await shown(`${corner} button[data-view="settings"]`), 'trận: không có ⚙ góc phải')
    await go(page, 'workshop')
    expect((await chrome()) === 'dev' && (await shown('.sh-act')), 'Xưởng: thiếu cột biểu tượng')
    expect(!(await shown(corner)), 'Xưởng: 🏠 ⚙ nổi vẫn hiện')
    await go(page, 'match')
    await devChrome(page)
    expect((await shown('.sh-act')) && (await shown('.sh-status')), 'Chế độ giáo viên: trận chưa hiện đủ vỏ')
    await go(page, 'tournament')
    expect((await chrome()) === 'game', 'Chế độ giáo viên: màn ghi danh (không có khối) phải vẫn gọn')
    await page.locator(HOME).click()
    await page.waitForFunction(() => window.__fanroc.screen === 'home')
    return `sân ${Math.round(w)} / ${iw} px`
  })

  await test('N1c Serial chạm trần vẫn đếm dòng mới; thanh chạy: Dừng theo thẻ, tạm dừng + Chạy không đổi người lái, không ghế chương trình ⇒ khoá Từng khối', async (page) => {
    await open(page)
    await twoPlayers(page)
    await go(page, 'practice')
    await blocksSide(page)
    await runBtn(page, 'Chạy').click()
    await page.waitForFunction(() => window.__fanroc.editors.state(0) === 'running', null, { timeout: 15000 })
    // Bo ảo in Serial (thư giả cùng lần nạp): 7000 dòng (chạm trần 20 000 ký tự) rồi thêm 10 dòng giống hệt.
    const feed = (n) =>
      page.evaluate((n) => {
        const l = window.__fanroc.editors.link(0)
        l.receive({ type: 'snapshot', run: l.loads, snapshot: { pwm: Array(16).fill(0), running: true, serial: 'hi\n'.repeat(n) }, bus: {} })
      }, n)
    const badge = () => page.locator('.sh-act button[data-view="serial"] .sh-badge').evaluate((e) => (e.hidden ? '' : e.textContent))
    await feed(7000)
    await page.waitForTimeout(100)
    const b1 = await badge()
    await page.locator('.sh-act button[data-view="serial"]').click()
    await page.waitForTimeout(100)
    const shown = await page.locator('.sh-serial').evaluate((e) => e.textContent.length)
    const b2 = await badge()
    await page.locator('.sh-act button[data-view="serial"]').click()
    await feed(10)
    await page.waitForTimeout(100)
    const b3 = await badge()
    expect(b1 === '99+' && shown === 20000 && b2 === '' && b3 === '10', `số đỏ ${b1} → mở Serial ${b2} (${shown} ký tự) → +10 dòng: "${b3}"`)
    // Ghế 2 cho máy lái (bạn 2 không lái nữa ⇒ chương trình bạn 2 dừng); đổi sang thẻ bạn 2 ⇒ số chưa xem của bạn 1 không mang sang.
    await seat(page, 1, 'agent-medium')
    await closeSettings(page)
    await (await tab(page, 1)).click()
    await page.waitForTimeout(100)
    const b4 = await badge()
    expect(b4 === '', `đổi thẻ mà số đỏ còn "${b4}"`)
    // Tạm dừng ở thẻ bạn 2 (không chạy): Dừng khoá; Chạy chỉ chạy tiếp, Robot 2 vẫn do máy lái.
    await runBtn(page, 'Tạm dừng').click()
    await page.waitForTimeout(100)
    const stopOff = await runBtn(page, 'Dừng').isDisabled()
    await runBtn(page, 'Chạy').click()
    await page.waitForTimeout(200)
    const r2 = await page.evaluate(() => ({ paused: window.__fanroc.session.paused, kind: window.__fanroc.session.driver(1).kind, st: window.__fanroc.editors.state(1) }))
    expect(stopOff, 'thẻ bạn 2 không chạy mà Dừng vẫn bấm được khi phiên tạm dừng')
    expect(!r2.paused && r2.kind === 'agent' && (r2.st === 'idle' || r2.st === 'stopped'), `tạm dừng + Chạy: ${JSON.stringify(r2)}`)
    // Không ghế nào do chương trình lái ⇒ Chạy từng khối khoá.
    await seat(page, 0, 'agent-medium')
    await closeSettings(page)
    await page.waitForTimeout(300)
    const stepOff = await runBtn(page, 'Chạy từng khối').isDisabled()
    expect(stepOff, 'không có ghế chương trình mà Chạy từng khối vẫn bấm được')
    return `số đỏ ${b1} → ${b2 || 'ẩn'} → ${b3} · Dừng khoá · Robot 2 vẫn ${r2.kind} · Từng khối khoá`
  })

  await test('N2 trận ×40 4 agent ⇒ đếm ngược 3·2·1·BẮT ĐẦU!, màn kết quả Đỏ | chung | Xanh, tổng = match.result(), Chơi lại', async (page) => {
    await open(page)
    // Ghi lại mọi chữ đếm ngược hiện ra (mỗi lần một phần tử mới trong .sb-count).
    await page.evaluate(() => {
      window.__counts = []
      new MutationObserver(() => {
        const b = document.querySelector('.sb-count b')
        if (b && window.__counts.at(-1) !== b.textContent) window.__counts.push(b.textContent)
      }).observe(document.querySelector('.sb-count'), { childList: true })
    })
    await go(page, 'match')
    await seat(page, 0, 'agent-medium')
    await closeSettings(page)
    await runBtn(page, 'Về chỗ cũ').click()
    await page.waitForFunction(() => window.__fanroc.match.t < -9)
    await page.evaluate(() => window.__fanroc.setSpeed(4)) // ×4: mỗi mốc đếm ngược cách nhau ~15 khung
    await page.waitForFunction(() => window.__fanroc.match.phase === 'play', null, { timeout: 30000 })
    const counts = await page.evaluate(() => window.__counts)
    expect(['3', '2', '1', 'BẮT ĐẦU!'].every((c) => counts.includes(c)), `đếm ngược: ${counts.join(' · ')}`)
    // Nhãn chương trình: 4 ghế đều Máy Vừa.
    const progs = await page.locator('.sb .sb-prog').allTextContents()
    expect(progs.length === 4 && progs.every((t) => t === 'Máy Vừa'), `nhãn: ${progs.join(', ')}`)
    expect((await page.evaluate(() => window.__fanroc.setSpeed(40))) === 40, 'không lên được ×40')
    await page.waitForFunction(() => window.__fanroc.match.phase === 'end', null, { timeout: 240000 })
    await page.locator('.sb-result:not([hidden])').waitFor({ timeout: 5000 })
    const sides = await page.locator('.sb-result [data-side]').evaluateAll((es) => es.map((e) => e.dataset.side))
    expect(JSON.stringify(sides) === '["red","total","blue"]', `vùng: ${sides.join(', ')}`)
    const shown = Number(await page.locator('.sb-result [data-side="total"] .sb-big').innerText())
    const model = await page.evaluate(() => window.__fanroc.match.result())
    expect(shown === model.score.total, `màn kết quả ${shown}, mô hình ${model.score.total}`)
    // Điểm đội trên hai cột = result().teams theo ghế (Đỏ: Robot 1, 3; Xanh: Robot 2, 4).
    const red = (await page.locator('.sb-result [data-side="red"] .sb-trow b').allInnerTexts()).map(Number)
    const blue = (await page.locator('.sb-result [data-side="blue"] .sb-trow b').allInnerTexts()).map(Number)
    const want = model.teams.map((t) => t.score)
    expect(JSON.stringify(red) === JSON.stringify([want[0], want[2]]) && JSON.stringify(blue) === JSON.stringify([want[1], want[3]]), `đội đỏ ${red} xanh ${blue}, mô hình ${want}`)
    const acts = await page.locator('.sb-result .sb-acts button').allInnerTexts()
    expect(acts.includes('Chơi lại') && acts.includes('Về màn chính'), `nút: ${acts.join(', ')}`)
    expect((await page.locator('.sb-pop').count()) === 0, 'màn kết quả còn chữ báo điểm nổi')
    if (SHOTS) await page.screenshot({ path: resolve(SHOTS, 't12-result.png') })
    await page.evaluate(() => (window.__oldMatch = window.__fanroc.match))
    await page.locator('.sb-result button', { hasText: 'Chơi lại' }).click()
    await page.waitForFunction(() => window.__fanroc.match !== window.__oldMatch, null, { timeout: 30000 })
    await page.waitForTimeout(300)
    expect(await page.locator('.sb-result').isHidden(), 'Chơi lại mà màn kết quả còn hiện')
    return `đếm ngược ${counts.join(' · ')} · tổng ${shown} · đỏ ${red.join('/')} · xanh ${blue.join('/')}`
  })

  await test('N2b leo Thang Cứu Hỏa bằng bàn phím (luật V4): giữ J ⇒ Chạm "× 1,05"; nhả ⇒ treo Đất "× 1,10"; giữ W ⇒ trượt sang Nước "× 1,20"; không chữ nổi; thanh chạy dưới bảng điểm', async (page) => {
    await open(page)
    await go(page, 'match')
    await quietOthers(page)
    await skipRelease(page)
    // Robot 1 (Mẫu Maker, móc S2 / nút □ = phím J) đứng dưới thanh Đỏ ở đoạn Đất, mũi xe hướng dọc thanh sang Nước.
    const at = pointAt('red', 0.4)
    await page.evaluate((p) => window.__fanroc.robots[0].setPose(p), { x: at.x, z: at.z, yaw: barYaw('red') })
    await page.waitForTimeout(200)
    const mult = () => page.locator('.sb .sb-mult').evaluate((e) => (e.hidden ? '' : e.textContent))
    const level = () => page.evaluate(() => window.__fanroc.robots[0].climbLevel.level)
    const until = async (want, label) => {
      const t0 = Date.now()
      while (Date.now() - t0 < 5000) {
        if ((await level()) === want) return
        await page.waitForTimeout(100)
      }
      throw new Error(`${label}: mức leo "${await level()}", bảng điểm "${await mult()}"`)
    }
    await page.keyboard.down('KeyJ')
    await until('contact', 'giữ J')
    await page.waitForTimeout(400)
    const m1 = await mult()
    await page.keyboard.up('KeyJ')
    await until('ground', 'nhả J')
    await page.waitForTimeout(400)
    const m2 = await mult()
    await page.keyboard.down('KeyW')
    await until('water', 'giữ W khi treo')
    await page.keyboard.up('KeyW')
    await page.waitForTimeout(400)
    const m3 = await mult()
    expect(/× 1,05$/.test(m1) && /× 1,10$/.test(m2) && /× 1,20$/.test(m3), `dòng hệ số: "${m1}" → "${m2}" → "${m3}"`)
    const pops = await page.locator('.sb-pop').count()
    expect(pops === 0, `còn ${pops} chữ báo điểm nổi (anh Tuấn 10/11: bỏ)`)
    const sb = await page.locator('.sb').boundingBox()
    const run = await page.locator('.sh-run').boundingBox()
    expect(run.y >= sb.y + sb.height, `thanh chạy y=${run.y} đè bảng điểm (đáy ${sb.y + sb.height})`)
    if (SHOTS) await page.screenshot({ path: resolve(SHOTS, 't12-match.png') })
    return `"${m1}" → "${m2}" → "${m3}" · bảng điểm đáy ${Math.round(sb.y + sb.height)} px, thanh chạy ${Math.round(run.y)} px · không chữ nổi`
  })
}

// ---------- Thi qua mạng LAN (spec 2026-11-18-fanroc-lan-design.md) ----------
// Hai trang Chromium (hai "máy") nối hub Rust thật (`fanroc-lan-hub`, cùng mã với app) qua `?lanhub=`. Mỗi phép thử
// một hub riêng trên cổng trống.
const HUB_BIN = resolve(ROOT, 'src-tauri/target/debug/fanroc-lan-hub')
async function startHub() {
  const port = await freePort()
  const hub = spawn(HUB_BIN, [String(port)], { stdio: ['ignore', 'pipe', 'pipe'] })
  await new Promise((ok, fail) => {
    let out = ''
    hub.stdout.on('data', (d) => ((out += d), out.includes('hub ') && ok()))
    hub.once('exit', (c) => fail(new Error(`hub thoát (${c}): ${out} — chạy: cd src-tauri && cargo build --features lan-hub --bin fanroc-lan-hub`)))
    hub.once('error', fail)
  })
  return { port, stop: () => hub.kill('SIGTERM') }
}
/** Mở trang thứ hai (máy kia) trong ngữ cảnh riêng, cùng hub. */
async function otherMachine(hubPort, errors) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(`máy khách: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && !/WebSocket/.test(m.text()) && errors.push(`máy khách: ${m.text()}`))
  await page.addInitScript(FAKE_PADS)
  await openLan(page, hubPort)
  return { page, context }
}
async function openLan(page, hubPort) {
  await page.goto(`${URL_}?lanhub=ws://127.0.0.1:${hubPort}`)
  await page.waitForFunction(() => window.__fanroc?.editors && window.__fanroc.screen === 'home', null, { timeout: 60000 })
  // Vào bằng ô của màn chính như học sinh.
  await page.locator('.hm-tile[data-tile="lan"]').click()
  await page.locator('.hm[data-screen="lan"]:not([hidden])').waitFor({ timeout: 15000 })
}
const lanState = (page) => page.evaluate(() => ({ ...window.__fanroc.lan, role: window.__fanroc.lan.role, stage: window.__fanroc.lan.stage, note: window.__fanroc.lan.note, guestOnline: window.__fanroc.lan.guestOnline, screen: window.__fanroc.screen }))
/** Máy chủ tạo phòng, máy khách vào, hai bên Sẵn sàng ⇒ cả hai ở trận đang thi đấu. */
async function lanMatch(host, guest) {
  await host.locator('button[data-key="create"]').click()
  await host.waitForFunction(() => window.__fanroc.lan.role === 'host', null, { timeout: 10000 })
  await guest.locator('button[data-key="join"]').click()
  for (const p of [host, guest]) await p.waitForFunction(() => window.__fanroc.lan.stage === 'lobby', null, { timeout: 10000 })
  const names = await host.locator('.ln-side[data-side="guest"] .who').innerText()
  for (const p of [host, guest]) await p.locator('button[data-key="ready"]').click()
  for (const p of [host, guest])
    await p.waitForFunction(() => window.__fanroc.screen === 'lanmatch' && window.__fanroc.lan.stage === 'playing', null, { timeout: 30000 })
  return names
}

async function lanTests() {
  // Hub dựng một lần cho cả nhóm thì phép thử sau dính phòng của phép thử trước: mỗi phép thử một hub.
  await test('L1 LAN: tạo phòng, vào phòng, Sẵn sàng ⇒ trận hai máy; W ở máy khách lái robot Xanh trên cả hai máy', async (host, errors) => {
    const hub = await startHub()
    let other
    try {
      await openLan(host, hub.port)
      other = await otherMachine(hub.port, errors)
      const guest = other.page
      const who = await lanMatch(host, guest)
      expect((await lanState(host)).role === 'host' && (await lanState(guest)).role === 'guest', 'vai hai máy')
      const seeds = await Promise.all([host, guest].map((p) => p.evaluate(() => [window.__fanroc.lan.seed, window.__fanroc.session.seed])))
      expect(seeds[0][0] === seeds[1][0] && seeds[0][1] === seeds[1][1], `cùng seed: ${JSON.stringify(seeds)}`)
      await host.evaluate(() => window.__fanroc.lan.setTime(-0.02)) // bỏ 10 s xả bóng
      await guest.waitForFunction(() => window.__fanroc.match.phase === 'play', null, { timeout: 15000 })
      await guest.waitForFunction(() => window.__fanroc.editors.state(0) === 'running', null, { timeout: 15000 })
      const h0 = await pose(host, 1)
      const r0 = await pose(host, 0)
      await guest.keyboard.down('KeyW')
      await guest.waitForTimeout(1500)
      await guest.keyboard.up('KeyW')
      await guest.waitForTimeout(400)
      const h1 = await pose(host, 1)
      const g1 = await pose(guest, 1)
      const r1 = await pose(host, 0)
      expect(dist(h0, h1) > 0.15, `robot Xanh trên máy chủ chạy ${dist(h0, h1).toFixed(3)} m`)
      expect(dist(h1, g1) < 0.05, `máy khách vẽ đúng chỗ máy chủ (lệch ${dist(h1, g1).toFixed(3)} m)`)
      expect(dist(r0, r1) < 0.02, `robot Đỏ của máy chủ không bị W máy khách lái (${dist(r0, r1).toFixed(3)} m)`)
      const balls = await Promise.all([host, guest].map((p) => p.evaluate(() => window.__fanroc.world.balls.map((b) => b.st).join(''))))
      expect(balls[0] === balls[1], 'trạng thái 300 quả bóng hai máy giống nhau')
      return `${who.replace(/\n/g, ' / ')} · Xanh chạy ${dist(h0, h1).toFixed(2)} m · lệch hai máy ${dist(h1, g1).toFixed(3)} m`
    } finally {
      await other?.context.close()
      hub.stop()
    }
  })

  await test('L2 LAN: hết giờ ⇒ hai máy cùng bảng điểm (số của máy chủ), nút Về phòng chờ', async (host, errors) => {
    const hub = await startHub()
    let other
    try {
      await openLan(host, hub.port)
      other = await otherMachine(hub.port, errors)
      const guest = other.page
      await lanMatch(host, guest)
      await host.evaluate(() => window.__fanroc.lan.setTime(176))
      for (const p of [host, guest]) await p.locator('.sb-result:not([hidden])').waitFor({ timeout: 20000 })
      const res = await Promise.all([host, guest].map((p) => p.evaluate(() => JSON.stringify(window.__fanroc.match.result()))))
      expect(res[0] === res[1], `kết quả khác nhau:\n${res[0]}\n${res[1]}`)
      const big = await Promise.all([host, guest].map((p) => p.locator('.sb-result .sb-big').innerText()))
      expect(big[0] === big[1], `điểm trên màn kết quả: ${big}`)
      await guest.locator('.sb-result button', { hasText: 'Về phòng chờ' }).click()
      await host.locator('.sb-result button', { hasText: 'Về phòng chờ' }).click()
      for (const p of [host, guest]) await p.waitForFunction(() => window.__fanroc.screen === 'lan' && window.__fanroc.lan.stage === 'lobby', null, { timeout: 10000 })
      return `điểm ${big[0]} trên cả hai máy · về phòng chờ`
    } finally {
      await other?.context.close()
      hub.stop()
    }
  })

  await test('L3 LAN: máy khách mất mạng giữa trận (đang giữ D quay tại chỗ) ⇒ máy chủ báo, robot Xanh đứng yên, trận chạy tiếp; tắt hẳn cũng vậy', async (host, errors) => {
    const hub = await startHub()
    let other
    try {
      await openLan(host, hub.port)
      other = await otherMachine(hub.port, errors)
      const guest = other.page
      await lanMatch(host, guest)
      await host.evaluate(() => window.__fanroc.lan.setTime(-0.02))
      await guest.waitForFunction(() => window.__fanroc.editors.state(0) === 'running', null, { timeout: 15000 })
      // Quay tại chỗ (không đâm rào nên không tự dừng): nếu máy chủ còn dùng lệnh cũ thì góc còn đổi mãi.
      await guest.keyboard.down('KeyD')
      await guest.waitForTimeout(500)
      const spin0 = await pose(host, 1)
      await guest.waitForTimeout(300)
      const spin1 = await pose(host, 1)
      expect(Math.abs(spin1.yaw - spin0.yaw) > 0.05, `robot Xanh chưa quay theo phím D (${deg(spin1.yaw - spin0.yaw).toFixed(1)}°)`)
      await guest.evaluate(() => window.__fanroc.lan.mute()) // rút dây mạng: máy khách vẫn giữ D, chỉ thôi gửi
      await host.waitForFunction(() => window.__fanroc.lan.guestOnline === false, null, { timeout: 6000 })
      const note = (await lanState(host)).note ?? ''
      expect(/mất kết nối/.test(note), `lời báo máy chủ: "${note}"`)
      await host
        .waitForFunction(() => /mất kết nối/.test(document.querySelector('.ln-badge')?.textContent ?? ''), null, { timeout: 3000 })
        .catch(() => {})
      const badge = await host.locator('.ln-badge').innerText()
      expect(/mất kết nối/.test(badge), `chữ trên sân: "${badge}"`)
      await host.waitForTimeout(300)
      const a = await pose(host, 1)
      const t0 = await host.evaluate(() => window.__fanroc.match.t)
      await host.waitForTimeout(1200)
      const b = await pose(host, 1)
      const t1 = await host.evaluate(() => window.__fanroc.match.t)
      const turned = Math.abs(Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)))
      expect(dist(a, b) < 0.01 && turned < 0.02, `robot Xanh còn chạy ${dist(a, b).toFixed(3)} m / quay ${deg(turned).toFixed(1)}° khi máy khách mất mạng`)
      expect(t1 - t0 > 0.8, `trận chạy tiếp (${t0.toFixed(1)} → ${t1.toFixed(1)} s)`)
      await other.context.close() // tắt hẳn máy khách: máy chủ vẫn thi đấu
      other = null
      await host.waitForTimeout(800)
      const st = await lanState(host)
      expect(st.stage === 'playing' && st.screen === 'lanmatch', `máy chủ sau khi khách tắt: ${st.stage} / ${st.screen}`)
      return `"${note}" · Xanh đứng yên · đồng hồ ${t0.toFixed(1)} → ${t1.toFixed(1)} s`
    } finally {
      await other?.context.close()
      hub.stop()
    }
  })

  await test('L4 LAN: máy khác phiên bản giao thức ⇒ bị từ chối, máy chủ vẫn chờ', async (host) => {
    const hub = await startHub()
    try {
      await openLan(host, hub.port)
      await host.locator('button[data-key="create"]').click()
      await host.waitForFunction(() => window.__fanroc.lan.stage === 'waiting', null, { timeout: 10000 })
      const reply = await new Promise((ok, fail) => {
        const ws = new WebSocket(`ws://127.0.0.1:${hub.port}`)
        const timer = setTimeout(() => fail(new Error('không có trả lời')), 5000)
        ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', proto: 999, info: { team: 'Lạ', team2: 'Lạ 2', players: 1, robots: [], skill: 'easy', app: '9' } }))
        ws.onmessage = (e) => (clearTimeout(timer), ws.close(), ok(String(e.data)))
      })
      expect(JSON.parse(reply).reason === 'proto', `trả lời: ${reply}`)
      await host.waitForTimeout(300)
      const st = await lanState(host)
      expect(st.stage === 'waiting', `máy chủ: ${st.stage}`)
      return `trả lời ${reply} · máy chủ vẫn chờ`
    } finally {
      hub.stop()
    }
  })
}

// ---------- Giải nội bộ (spec 2026-12-25-tifa-giai-noi-bo-design.md) ----------
// Tạo giải qua giao diện, thi từng trận (trận tại chỗ tua bằng phiên đang chạy như các phép thử giải đấu; trận LAN tua đồng
// hồ ở máy Host như L2), Lưu kết quả, bảng xếp hạng, Kết thúc giải; «Lưu thành tích» với máy chủ giả (Playwright route).
const nbScr = (page) => page.locator('.hm[data-screen="noiBo"]:not([hidden])')
/** Từ màn chính: ô Giải nội bộ ⇒ Tạo giải mới ⇒ điền khung ⇒ Tạo giải; trả id giải. */
async function nbTao(page, o) {
  await page.locator('.hm-tile[data-tile="noibo"]').click()
  await nbScr(page).locator('button[data-key="tao-moi"]').click()
  const f = nbScr(page)
  await f.locator('input[aria-label="Tên giải"]').fill(o.ten)
  await f.locator('select[aria-label="Cách chơi"]').selectOption(o.cach)
  await f.locator('select[aria-label="Kiểu"]').selectOption(o.kieu)
  await f.locator('input[type="checkbox"]').setChecked(o.ai)
  await f.locator('input[aria-label="Số trận mỗi bạn"]').fill(String(o.tran))
  await f.locator('textarea[aria-label="Người chơi"]').fill(o.nguoi.join('\n'))
  const pre = await f.locator('.nb-pre').innerText()
  await f.locator('button[data-key="tao-giai"]').click()
  await page.waitForFunction((ten) => window.__fanroc.noiBo.giai?.ten === ten && document.querySelector('.hm[data-screen="noiBo"]:not([hidden]) h1')?.textContent === ten, o.ten)
  return { id: await page.evaluate(() => window.__fanroc.noiBo.giai.id), pre }
}
/** Ở màn giải: Thi trận kế (nổi bật) ⇒ điểm danh (đủ cả) ⇒ Vào trận; trả id trận. */
async function nbVaoTranKe(page) {
  const id = await page.evaluate(() => {
    const g = window.__fanroc.noiBo.giai
    return g.lich.find((t) => !g.ketQua[t.id]).id
  })
  await nbScr(page).locator(`button[data-key="thi-${id}"]`).click()
  await nbScr(page).locator('button[data-key="vao-tran"]').click()
  return id
}
/** Trận tại chỗ: (Thử phím nếu hiện) ⇒ tua tới hết ⇒ khung Kết quả ⇒ Lưu kết quả ⇒ về màn giải. Trả có Thử phím không + người lái 4 ghế. */
async function nbThiTaiCho(page) {
  const tranId = await nbVaoTranKe(page)
  await page.waitForFunction(() => window.__fanroc.screen === 'nbmatch' || window.__fanroc.tour.view === 'keytest', null, { timeout: 15000 })
  const thuPhim = await page.evaluate(() => window.__fanroc.tour.view === 'keytest')
  if (thuPhim) await page.locator('.hm[data-screen="tournament"]:not([hidden]) button', { hasText: 'Vào trận' }).click()
  await page.waitForFunction(() => window.__fanroc.screen === 'nbmatch' && window.__fanroc.session.driver(0).kind === 'program' && window.__fanroc.session.mode === 'match', null, { timeout: 30000 })
  const kinds = await page.evaluate(() => [0, 1, 2, 3].map((i) => { const d = window.__fanroc.session.driver(i); return d.kind === 'agent' ? `agent:${d.skill}` : d.kind }))
  await skipRelease(page)
  await fastForward(page)
  await nbScr(page).locator('button[data-key="luu-ket-qua"]').waitFor({ timeout: 15000 })
  const kq = await nbScr(page).innerText()
  await nbScr(page).locator('button[data-key="luu-ket-qua"]').click()
  await page.waitForFunction((t) => window.__fanroc.screen === 'noiBo' && !!window.__fanroc.noiBo.giai?.ketQua[t] && !!document.querySelector('.hm[data-screen="noiBo"]:not([hidden]) button[data-key="ket-thuc"], .hm[data-screen="noiBo"]:not([hidden]) [data-role="podium"]'), tranId, { timeout: 15000 })
  return { thuPhim, kinds, kq }
}
/** Số dòng của bảng xếp hạng (bảng cuối của màn giải, bỏ dòng tiêu đề). */
const nbDongBang = (page) => page.evaluate(() => {
  const ts = document.querySelectorAll('.hm[data-screen="noiBo"]:not([hidden]) .nb-tbl')
  return ts[ts.length - 1].querySelectorAll('tr').length - 1
})

async function noiBoTests() {
  await test('WS1 Workshop cơ cấu: không ?workshop=1 ⇒ không có ô Thiết kế; có ⇒ ô hiện; module 6 Rã, Ghép đúng thứ tự, Chạy 115°, 2 câu chọn ⇒ ✓; hỏi Cú ⇒ «Chào»; 10 robot mẫu, không nút video', async (page, errors) => {
    const FAKE = 'http://tifa-gia.test'
    const origin = new URL(URL_).origin
    const cors = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS' }
    let cuHoi = null
    await page.route(`${FAKE}/**`, (r) => {
      const rq = r.request()
      const path = new URL(rq.url()).pathname
      if (rq.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors })
      if (path === '/api/toi') return r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'mentor' }) })
      if (path === '/api/cu') {
        const b = rq.postDataJSON()
        if (!b || !Object.keys(b).length) return r.fulfill({ status: 400, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ error: 'thiếu câu hỏi' }) })
        cuHoi = b
        return r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/plain; charset=utf-8' }, body: 'Chào' })
      }
      return r.fulfill({ status: 404, headers: cors, body: '' })
    })
    const mo = async (q) => {
      await page.goto(`${URL_}${q}`)
      await page.waitForFunction(() => window.__fanroc?.editors && window.__fanroc.screen === 'home', null, { timeout: 60000 })
      await page.locator('.hm[data-screen="home"]').waitFor({ timeout: 10000 })
    }
    const tile = page.locator('.hm-tile[data-tile="thietke"]')
    // 1) thiếu ?workshop=1 ⇒ không ô (đợi đủ lâu để lời gọi /api/toi nếu có kịp xong)
    await mo(`?maychu=${FAKE}`)
    await page.waitForTimeout(1500)
    expect(!(await tile.isVisible()), 'chưa bật workshop mà vẫn có ô Thiết kế')
    // 2) có ?workshop=1 ⇒ ô hiện
    await mo(`?workshop=1&maychu=${FAKE}`)
    await tile.waitFor({ state: 'visible', timeout: 10000 })
    await tile.click()
    const scr = page.locator('.cc')
    await scr.waitFor({ timeout: 15000 })
    await scr.locator('.cc-mod[data-module="m06"]').click()
    await page.waitForFunction(() => document.querySelector('.cc-box[data-tools]')?.dataset.tools === 'xem' && document.querySelector('.cc-msg')?.hidden, null, { timeout: 30000 })
    const rangeSet = (act, frac) => scr.locator(`input[data-act="${act}"]`).evaluate((el, f) => {
      el.value = String(Number(el.min) + (Number(el.max) - Number(el.min)) * f)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }, frac)
    const nv = scr.locator('.cc-nv')
    expect((await nv.getAttribute('data-dat')) === 'false', 'nhiệm vụ đạt từ đầu')
    // Rã
    await scr.locator('.cc-modes button[data-mode="ra"]').click()
    await rangeSet('ra', 1)
    // Ghép đúng thứ tự (mỗi lần bấm dựng lại thẻ ⇒ chọn lại)
    await scr.locator('.cc-modes button[data-mode="ghep"]').click()
    for (const id of ['khung', 'thung', 'truc', 'tay', 'chan', 'vit_0', 'bong_xanh_0']) {
      await scr.locator(`button[data-part="${id}"]`).click()
      await scr.locator('.cc-dung', { hasText: 'Đúng rồi' }).waitFor({ timeout: 5000 })
    }
    await scr.locator('.cc-dung', { hasText: 'Ghép xong' }).waitFor({ timeout: 5000 })
    // Chạy tới 115°
    await scr.locator('.cc-modes button[data-mode="chay"]').click()
    await rangeSet('input', 1)
    await scr.locator('.cc-read b', { hasText: '115°' }).waitFor({ timeout: 5000 })
    // hai câu chọn: sai trước ⇒ chưa đạt; rồi đúng
    const chon = (leg, text) => nv.locator('fieldset', { hasText: leg }).locator('label', { hasText: text }).locator('input').check()
    await chon('Lật thùng từ 0°', 'Nửa vòng')
    expect((await nv.getAttribute('data-dat')) === 'false', 'đạt khi chọn sai')
    await chon('Lật thùng từ 0°', 'Khoảng một phần ba vòng')
    await chon('Ở 115°', 'Dốc xuống phía miệng thùng')
    await page.waitForFunction(() => document.querySelector('.cc-nv')?.dataset.dat === 'true', null, { timeout: 5000 })
    await scr.locator('.cc-mod[data-module="m06"] .ok').waitFor({ timeout: 5000 })
    // Cú Mentor
    const cu = scr.locator('[data-cu]')
    await cu.waitFor({ state: 'visible', timeout: 10000 })
    await cu.locator('.cu-in').fill('Thùng này in bằng nhựa gì?')
    await cu.locator('button[data-act="cuGui"]').click()
    await cu.locator('.cu-a', { hasText: 'Chào' }).waitFor({ timeout: 10000 })
    expect(cuHoi && cuHoi.module === 'm06' && cuHoi.cauHoi.startsWith('Thùng này'), `thân gửi Cú: ${JSON.stringify(cuHoi)}`)
    // 10 robot mẫu
    await scr.locator('.cc-r7 summary').click()
    const nRobot = await scr.locator('.cc-robot').count()
    const nVideo = await scr.locator('.cc-robot a').count()
    expect(nRobot === 10 && nVideo === 0, `robot ${nRobot}, nút video ${nVideo}`)
    // Lần dò POST /api/cu với thân {} trả 400 là chủ ý (khung Cú chỉ hiện khi máy chủ trả 400); trình duyệt ghi vào console.
    for (let i = errors.length - 1; i >= 0; i--) if (/status of 400/.test(errors[i])) errors.splice(i, 1)
    return 'không workshop=1 ⇒ không ô · có ⇒ ô · m06 Rã/Ghép/Chạy 115°/2 câu ⇒ ✓ · Cú «Chào» · 10 robot, 0 nút video'
  })

  await test('NB1 Giải nội bộ Một máy: 4 bạn 1v1, robot máy Vừa, 1 trận/bạn ⇒ Thử phím trước trận đầu, 2 trận tua tới hết, Lưu kết quả, bảng 4 dòng; Kết thúc giải ⇒ bục', async (page) => {
    await open(page)
    const { pre } = await nbTao(page, { ten: 'Giải lớp 7A', cach: 'mot-may', kieu: '1v1', ai: true, tran: 1, nguoi: ['An', 'Bình', 'Chi', 'Dũng'] })
    expect(/4 bạn · 1v1 · 1 trận mỗi bạn ⇒ 2 trận, khoảng 12 phút/.test(pre), `dòng xem trước: ${pre}`)
    const g0 = await page.evaluate(() => window.__fanroc.noiBo.giai)
    expect(g0.lich.length === 2 && g0.lich.every((t) => 'ai' in t.ghe[2] && 'ai' in t.ghe[3]), `lịch: ${JSON.stringify(g0.lich.map((t) => t.ghe))}`)
    const a = await nbThiTaiCho(page)
    expect(a.thuPhim, 'trận đầu có hai bạn trên máy mà không có Thử phím')
    expect(JSON.stringify(a.kinds) === '["program","program","agent:medium","agent:medium"]', `người lái trận 1: ${a.kinds.join(', ')}`)
    expect(/Kết quả · trận/.test(a.kq) && /Lưu kết quả/.test(a.kq) && /Đá lại/.test(a.kq), `khung kết quả: ${a.kq.slice(0, 120)}`)
    const b = await nbThiTaiCho(page)
    expect(!b.thuPhim, 'trận thứ hai lại hỏi Thử phím')
    const g1 = await page.evaluate(() => window.__fanroc.noiBo.giai)
    const saved = await page.evaluate((id) => window.__fanroc.noiBo.ds().find((m) => m.id === id)?.giai, g1.id)
    expect(Object.keys(g1.ketQua).length === 2 && saved && Object.keys(saved.ketQua).length === 2, `kết quả ${Object.keys(g1.ketQua).length}, trên máy ${saved ? Object.keys(saved.ketQua).length : 'không có'}`)
    const rows = await nbDongBang(page)
    expect(rows === 4, `bảng xếp hạng ${rows} dòng`)
    await nbScr(page).locator('button[data-key="ket-thuc"]').click()
    await nbScr(page).locator('button[data-key="ket-thuc"]').click()
    await nbScr(page).locator('[data-role="podium"]').waitFor({ timeout: 5000 })
    const txt = await nbScr(page).innerText()
    expect(/Bảng xếp hạng chính thức/.test(txt), 'bảng chưa thành «chính thức»')
    return `xem trước «${pre}» · Thử phím trước trận 1 · người lái ${a.kinds.join('/')} · bảng ${rows} dòng · bục`
  })

  await test('NB2 Giải nội bộ LAN: 5 bạn 2v2, robot máy tắt (có đá bù), hai máy qua hub; máy trạm 1 bạn ⇒ chặn Sẵn sàng; đặt 2 bạn ⇒ thi hết, tên phòng «<giải> · Trận n»', async (host, errors) => {
    const hub = await startHub()
    let other
    try {
      await host.goto(`${URL_}?lanhub=ws://127.0.0.1:${hub.port}`)
      await host.waitForFunction(() => window.__fanroc?.editors && window.__fanroc.screen === 'home', null, { timeout: 60000 })
      const ten = 'Giải CLB Robot'
      await nbTao(host, { ten, cach: 'lan', kieu: '2v2', ai: false, tran: 1, nguoi: ['An', 'Bình', 'Chi', 'Dũng', 'Én'] })
      const g0 = await host.evaluate(() => window.__fanroc.noiBo.giai)
      const bu = g0.lich.filter((t) => t.daBu.length)
      expect(g0.lich.length === 2 && bu.length === 1 && g0.lich.every((t) => t.ghe.every((x) => 'nguoi' in x)), `lịch: ${JSON.stringify(g0.lich)}`)
      other = await otherMachine(hub.port, errors)
      const guest = other.page
      const tenPhong = []
      let rot = null
      for (let n = 1; n <= 2; n++) {
        await nbVaoTranKe(host)
        await host.waitForFunction(() => window.__fanroc.lan.role === 'host' && window.__fanroc.lan.stage === 'waiting', null, { timeout: 15000 })
        tenPhong.push(await host.evaluate(() => window.__fanroc.lan.name))
        expect(tenPhong[n - 1] === `${ten} · Trận ${n}`, `tên phòng trận ${n}: ${tenPhong[n - 1]}`)
        await guest.locator('button[data-key="join"]').click()
        for (const p of [host, guest]) await p.waitForFunction(() => window.__fanroc.lan.stage === 'lobby', null, { timeout: 10000 })
        if (n === 1) {
          // Máy trạm mới một bạn mà trận cần 2 bạn Xanh: Host báo, không Sẵn sàng được.
          await host.waitForFunction(() => /máy trạm cần 2 bạn/.test(document.querySelector('.hm[data-screen="lan"] .ln-note')?.textContent ?? ''), null, { timeout: 5000 })
          expect(await host.locator('button[data-key="ready"]').isDisabled(), 'Host vẫn bấm được Sẵn sàng khi máy trạm thiếu bạn')
          await guest.locator('button[data-key="leave"]').click()
          await guest.evaluate(() => window.__fanroc.store.saveSettings({ ...window.__fanroc.store.settings(), layout2p: true }))
          await openLan(guest, hub.port)
          await guest.locator('button[data-key="join"]').click()
          for (const p of [host, guest]) await p.waitForFunction(() => window.__fanroc.lan.stage === 'lobby', null, { timeout: 10000 })
          await host.waitForFunction(() => !document.querySelector('.hm[data-screen="lan"] button[data-key="ready"]')?.disabled, null, { timeout: 5000 })
        }
        // Phòng chờ máy Host: cả hai ghế Xanh mang tên theo lịch (máy trạm vẫn đặt tên của nó).
        const xanh = await host.locator('.ln-side[data-side="guest"] .who').innerText()
        const canXanh = [1, 3].map((k) => g0.nguoi[g0.lich[n - 1].ghe[k].nguoi])
        expect(canXanh.every((x) => xanh.includes(x)) && !/Bạn 1/.test(xanh), `Xanh ở phòng chờ Host trận ${n}: ${xanh.replace(/\n/g, ' / ')} (cần ${canXanh.join(', ')})`)
        for (const p of [host, guest]) await p.locator('button[data-key="ready"]').click()
        for (const p of [host, guest]) await p.waitForFunction(() => window.__fanroc.screen === 'lanmatch' && window.__fanroc.lan.stage === 'playing', null, { timeout: 30000 })
        if (n === 2) {
          // Máy trạm rớt mạng quá 10 s giữa trận: trận chạy tới hết, khung Kết quả ghi lúc rớt (giờ trận).
          await host.evaluate(() => window.__fanroc.lan.setTime(65))
          await guest.evaluate(() => window.__fanroc.lan.mute())
          await host.waitForFunction(() => /quá 10 giây/.test(window.__fanroc.lan.note ?? ''), null, { timeout: 25000 })
        }
        await host.evaluate(() => window.__fanroc.lan.setTime(176))
        await nbScr(host).locator('button[data-key="luu-ket-qua"]').waitFor({ timeout: 20000 })
        const kqText = await nbScr(host).innerText()
        if (n === 2) {
          rot = /máy trạm rớt mạng lúc (\d+:\d\d)/.exec(kqText)?.[0] ?? null
          expect(rot && /lúc 1:0\d/.test(rot), `khung kết quả không ghi rớt mạng: ${kqText.slice(0, 200)}`)
        }
        await nbScr(host).locator('button[data-key="luu-ket-qua"]').click()
        await host.waitForFunction(() => window.__fanroc.screen === 'noiBo' && window.__fanroc.lan.role === null, null, { timeout: 15000 })
        await guest.waitForFunction(() => window.__fanroc.screen === 'lan' && window.__fanroc.lan.role === null, null, { timeout: 15000 })
      }
      const g1 = await host.evaluate(() => window.__fanroc.noiBo.giai)
      const kq = g1.lich.map((t) => g1.ketQua[t.id])
      expect(kq.every((k) => k && k.vang.length === 0), `kết quả: ${JSON.stringify(kq)}`)
      expect(kq[1].ghiChu === rot, `ghi chú trận 2: ${kq[1].ghiChu}`)
      const rows = await nbDongBang(host)
      expect(rows === 5, `bảng ${rows} dòng`)
      return `2 trận (1 trận có ${bu[0].daBu.length} bạn đá bù) · phòng ${tenPhong.join(' / ')} · máy trạm 1 bạn bị chặn · «${rot}» · bảng ${rows} dòng`
    } finally {
      await other?.context.close()
      hub.stop()
    }
  })

  await test('NB3 Giải nội bộ «Lưu thành tích»: máy chủ giả mất mạng ⇒ báo lỗi, giải còn nguyên sau tải lại; máy chủ trả lời ⇒ «Đã lưu lúc …», Xem trên web', async (page, errors) => {
    await page.addInitScript(() => localStorage.setItem('fanroc.giai.token', 'e2e-token'))
    const API = 'https://tifa.thing.io.vn/api/noi-bo/**'
    await page.route(API, (r) => r.abort('internetdisconnected'))
    await open(page)
    const { id } = await nbTao(page, { ten: 'Giải thử lưu', cach: 'mot-may', kieu: '1v1', ai: true, tran: 1, nguoi: ['An', 'Bình'] })
    // Một kết quả nhanh: điểm danh bỏ chọn cả hai ⇒ ghi vắng cả trận.
    const tranId = await page.evaluate(() => window.__fanroc.noiBo.giai.lich[0].id)
    await nbScr(page).locator(`button[data-key="thi-${tranId}"]`).click()
    for (const cb of await nbScr(page).locator('.nb-dd input[type="checkbox"]').all()) await cb.setChecked(false)
    await nbScr(page).locator('button[data-key="vao-tran"]', { hasText: 'Ghi vắng cả trận' }).click()
    await page.waitForFunction((t) => !!window.__fanroc.noiBo.giai.ketQua[t], tranId)
    const before = await page.evaluate(() => JSON.stringify(window.__fanroc.noiBo.giai))
    await nbScr(page).locator('button[data-key="luu-thanh-tich"]').click()
    await nbScr(page).locator('.nb-err', { hasText: 'Không kết nối được máy chủ' }).waitFor({ timeout: 10000 })
    const after = await page.evaluate(() => JSON.stringify(window.__fanroc.noiBo.giai))
    expect(before === after, 'giải đổi sau khi lưu thành tích lỗi')
    await open(page) // tải lại trang
    await page.locator('.hm-tile[data-tile="noibo"]').click()
    await nbScr(page).locator(`button[data-key="giai-${id}"]`).click()
    const reloaded = await page.evaluate(() => JSON.stringify(window.__fanroc.noiBo.giai))
    const state = await nbScr(page).locator('.nb-luu').innerText()
    expect(reloaded === before && state === 'Chưa lưu', `sau tải lại: ${state} · ${reloaded === before ? 'giải nguyên' : 'giải khác'}`)
    // Máy chủ trả lời được.
    await page.unroute(API)
    const origin = new URL(URL_).origin
    const cors = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'PUT, GET, OPTIONS' }
    let sent = null
    await page.route(API, (r) => {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors })
      sent = { body: r.request().postDataJSON(), auth: r.request().headers().authorization, url: r.request().url(), method: r.request().method() }
      return r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ phienBan: 1, luc: Date.now() }) })
    })
    await nbScr(page).locator('button[data-key="luu-thanh-tich"]').click()
    await nbScr(page).locator('.nb-luu', { hasText: 'Đã lưu lúc' }).waitFor({ timeout: 10000 })
    expect(sent && sent.method === 'PUT' && sent.url.endsWith(`/api/noi-bo/${id}`) && sent.auth === 'Bearer e2e-token' && sent.body.id === id && typeof sent.body.ungDung === 'string' && sent.body.xepHang.length === 2 && !('daLuu' in sent.body), `yêu cầu gửi: ${JSON.stringify(sent).slice(0, 200)}`)
    expect(await nbScr(page).locator('button[data-key="xem-web"]').isVisible(), 'không có nút Xem trên web')
    const daLuu = await page.evaluate((id) => window.__fanroc.noiBo.ds().find((m) => m.id === id)?.giai?.daLuu, id)
    expect(daLuu && daLuu.phienBan === 1, `daLuu trên máy: ${JSON.stringify(daLuu)}`)
    // Lỗi mạng giả của lần gửi đầu (trình duyệt ghi vào console) là chủ ý.
    for (let i = errors.length - 1; i >= 0; i--) if (/ERR_INTERNET_DISCONNECTED/.test(errors[i])) errors.splice(i, 1)
    return `lỗi mạng ⇒ báo, giải nguyên sau tải lại · trả lời ⇒ Đã lưu, PUT ${sent.url.replace(/^https?:\/\/[^/]+/, '')} (ungDung ${sent.body.ungDung})`
  })

  await test('NB4 Giải nội bộ ghi máy lỗi ⇒ giải trong bộ nhớ còn nguyên qua «Về danh sách» / màn chính, báo đỏ giữ; ghi được lại ⇒ hết báo; máy chủ giữ bản mới hơn ⇒ lời nhắc, không «Đã lưu»; cột «Trận n»', async (page) => {
    await page.addInitScript(() => localStorage.setItem('fanroc.giai.token', 'e2e-token'))
    await open(page)
    const { id } = await nbTao(page, { ten: 'Giải ghi lỗi', cach: 'mot-may', kieu: '1v1', ai: true, tran: 1, nguoi: ['An', 'Bình'] })
    const so = await nbScr(page).locator('tr[data-tran]').evaluateAll((rs) => rs.map((r) => r.firstElementChild.textContent))
    expect(so.length >= 1 && so.every((x, i) => x.startsWith(`Trận ${i + 1} · Lượt `)), `cột trận: ${so.join(' | ')}`)
    // Bộ nhớ trình duyệt từ chối ghi giải nội bộ (đầy, …).
    await page.evaluate(() => {
      const goc = Storage.prototype.setItem
      window.__nbGoc = goc
      Storage.prototype.setItem = function (k, v) { if (k === 'tifa.noiBo.v1') throw new DOMException('đầy', 'QuotaExceededError'); return goc.call(this, k, v) }
    })
    const tranId = await page.evaluate(() => window.__fanroc.noiBo.giai.lich[0].id)
    await nbScr(page).locator(`button[data-key="thi-${tranId}"]`).click()
    for (const cb of await nbScr(page).locator('.nb-dd input[type="checkbox"]').all()) await cb.setChecked(false)
    await nbScr(page).locator('button[data-key="vao-tran"]', { hasText: 'Ghi vắng cả trận' }).click()
    await nbScr(page).locator('.nb-err', { hasText: 'Không lưu được giải' }).waitFor({ timeout: 5000 })
    const coKq = () => page.evaluate((t) => !!window.__fanroc.noiBo.giai?.ketQua[t], tranId)
    const tren = () => page.evaluate(([id, t]) => !!window.__fanroc.noiBo.ds().find((m) => m.id === id)?.giai?.ketQua[t], [id, tranId])
    // Về danh sách ⇒ mở lại: vẫn có kết quả, vẫn báo đỏ.
    await nbScr(page).locator('button[data-key="ve-ds"]').click()
    await nbScr(page).locator(`button[data-key="giai-${id}"]`).click()
    expect(await coKq(), 'mở lại sau «Về danh sách» mất kết quả vừa ghi')
    expect(await nbScr(page).locator('.nb-err', { hasText: 'Không lưu được giải' }).isVisible(), 'mở lại không còn báo đỏ «Không lưu được giải»')
    // Về màn chính ⇒ ô Giải nội bộ ⇒ mở lại: vẫn còn.
    await nbScr(page).locator('button[data-key="ve-ds"]').click()
    await nbScr(page).locator('button[data-key="home"]').click()
    await page.locator('.hm-tile[data-tile="noibo"]').click()
    await nbScr(page).locator(`button[data-key="giai-${id}"]`).click()
    expect(await coKq(), 'mở lại từ màn chính mất kết quả vừa ghi')
    // Máy ghi lại được: thay đổi kế tiếp (Kết thúc giải) ghi cả bản trong bộ nhớ, hết báo đỏ.
    await page.evaluate(() => (Storage.prototype.setItem = window.__nbGoc))
    await nbScr(page).locator('button[data-key="ket-thuc"]').click()
    await nbScr(page).locator('button[data-key="ket-thuc"]').click()
    await nbScr(page).locator('[data-role="podium"]').waitFor({ timeout: 5000 })
    expect(await tren(), 'ghi lại được mà bản trên máy chưa có kết quả')
    expect(!(await nbScr(page).locator('.nb-err', { hasText: 'Không lưu được giải' }).count()), 'ghi được rồi vẫn báo đỏ')
    // Máy chủ trả phienBan lớn hơn ⇒ lời nhắc trung tính, daLuu không đổi.
    const API = 'https://tifa.thing.io.vn/api/noi-bo/**'
    const origin = new URL(URL_).origin
    const cors = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'PUT, GET, OPTIONS' }
    await page.route(API, (r) => {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors })
      return r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ phienBan: 99, luc: Date.now() }) })
    })
    await nbScr(page).locator('button[data-key="luu-thanh-tich"]').click()
    await nbScr(page).locator('.nb-cap', { hasText: 'Máy chủ đang giữ bản mới hơn của giải này' }).waitFor({ timeout: 10000 })
    const daLuu = await page.evaluate((id) => [window.__fanroc.noiBo.giai.daLuu, window.__fanroc.noiBo.ds().find((m) => m.id === id)?.giai?.daLuu], id)
    const chip = await nbScr(page).locator('.nb-luu').innerText()
    expect(daLuu[0] === null && daLuu[1] === null && chip === 'Chưa lưu', `daLuu ${JSON.stringify(daLuu)} · ${chip}`)
    return `ghi lỗi ⇒ còn kết quả qua Về danh sách / màn chính · ghi lại được ⇒ hết báo · máy chủ mới hơn ⇒ nhắc, «${chip}» · ${so.join(' | ')}`
  })
}

// ---------- Ban tổ chức + trọng tài điện thoại (spec 2026-11-18-fanroc-btc-trong-tai-design.md) ----------
// Trang BTC (fanroc.html?btc=…), trang trọng tài (trong-tai.html) và màn chiếu (man-chieu.html?san=N) nối máy chủ Rust thật
// `fanroc-btc-server` (cùng mã với app). Mỗi phép thử một máy chủ + thư mục rỗng riêng.
const BTC_BIN = resolve(ROOT, 'src-tauri/target/debug/fanroc-btc-server')
async function startBtc() {
  const port = await freePort()
  const dir = await mkdtemp(resolve(tmpdir(), 'fanroc-btc-'))
  const srv = spawn(BTC_BIN, [String(port), dir], { stdio: ['ignore', 'pipe', 'pipe'] })
  await new Promise((ok, fail) => {
    let out = ''
    srv.stdout.on('data', (d) => ((out += d), out.includes('btc ') && ok()))
    srv.once('exit', (c) => fail(new Error(`máy chủ BTC thoát (${c}): ${out} — chạy: cd src-tauri && cargo build --features btc-server --bin fanroc-btc-server`)))
    srv.once('error', fail)
  })
  return { port, ws: `ws://127.0.0.1:${port}/ws`, stop: () => srv.kill('SIGTERM') }
}
const pageUrl = (name, btc, extra = '') => `${URL_.replace('fanroc.html', name)}?${extra}btc=${encodeURIComponent(btc.ws)}`
const BTC_SIDE = { red: 'Đỏ', blue: 'Xanh' }
/** Danh sách 12 đội (sheet «Đội») ghi bằng writeXlsx ⇒ file tạm. */
async function teamsFile() {
  const rows = [['Mã đội', 'Tên đội', 'Trường', 'Tỉnh/Thành', 'Người hướng dẫn']]
  for (let i = 1; i <= 12; i++) rows.push([`D${String(i).padStart(2, '0')}`, `Đội ${i}`, `THCS số ${i}`, 'Hà Nội', `Cô ${i}`])
  const path = resolve(await mkdtemp(resolve(tmpdir(), 'fanroc-btc-doi-')), 'doi-12.xlsx')
  await writeFile(path, await writeXlsx([{ name: 'Đội', rows }]))
  return path
}
/** Trang BTC: vào màn Ban tổ chức qua Giải đấu, nhập 12 đội, sinh lịch 5 trận × 2 sân; trả số trận trong bảng lịch. */
async function btcSetup(page, btc) {
  await page.goto(pageUrl('fanroc.html', btc))
  await page.waitForSelector('.hm-tile[data-tile="tournament"]', { timeout: 60000 })
  await page.click('.hm-tile[data-tile="tournament"]')
  await page.click('[data-role="btc"]')
  await page.waitForSelector('[data-sec="teams"]')
  await page.waitForFunction(() => document.querySelector('[data-role="conn-status"]')?.textContent?.includes('đang chạy'), null, { timeout: 10000 })
  await page.setInputFiles('[data-role="import-file"]', await teamsFile())
  await page.waitForSelector('[data-role="preview"]')
  await page.click('[data-role="accept"]')
  await page.waitForFunction(() => document.querySelectorAll('[data-role="teams"] tr').length === 13)
  await page.selectOption('[data-key="rf-fields"]', '2')
  await page.selectOption('[data-key="rf-per"]', '5')
  await page.click('[data-role="make-schedule"]')
  await page.waitForSelector('[data-role="schedule"]')
  return (await page.locator('[data-role="schedule"] tr').count()) - 1
}
const fieldCard = (n) => `[data-sec="run"] [data-field="${n}"]`
const fieldCode = async (page, n) => (await page.textContent(`${fieldCard(n)} [data-role="code"]`)).trim()
/** Điện thoại trọng tài (375 × 667) vào sân `field` (0 = sân 1) bằng mã; trả {page, context}. */
async function phoneJoin(btc, field, side, code, errors) {
  const context = await browser.newContext({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true })
  // ghi lại mọi khung `op` điện thoại gửi đi (B3 phát lại một khung cũ)
  await context.addInitScript(() => {
    window.__ops = []
    const send = WebSocket.prototype.send
    WebSocket.prototype.send = function (d) {
      if (typeof d === 'string' && d.includes('"t":"op"')) window.__ops.push(d)
      return send.call(this, d)
    }
  })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(`điện thoại ${BTC_SIDE[side]}: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && !/WebSocket/.test(m.text()) && errors.push(`điện thoại ${BTC_SIDE[side]}: ${m.text()}`))
  await page.goto(pageUrl('trong-tai.html', btc))
  await page.click(`[data-act="e-field"][data-v="${field}"]`)
  await page.click(`[data-act="e-side"][data-v="${side}"]`)
  await page.fill('#rf-code', code)
  await page.click('[data-act="e-join"]')
  await page.waitForSelector('#rf-map', { timeout: 10000 })
  return { page, context }
}
/** Rãnh 1 Núi A (chọn sẵn): một lần «+» Mầm Cây ⇒ +5 điểm. */
const addSeed = (phone) => phone.click('[data-act="n-g"][data-d="1"]')
const liveRed = (page, field = 0) => page.evaluate((f) => window.__fanroc.btc.host.state.live[f]?.sheets.red?.mtn[0][0].g ?? null, field)
/** Tua đồng hồ tới hết giờ ⇒ kiểm kê; hai bên gửi; BTC Chốt ⇒ bảng kết quả có trận. */
async function finishMatch(page, phones, field = 0) {
  await page.evaluate((f) => window.__fanroc.btc.setClock(f, 189.5), field)
  await page.waitForSelector(`${fieldCard(field)}[data-phase="inventory"]`, { timeout: 5000 })
  for (const p of phones) {
    await p.click('[data-act="tab"][data-v="inv"]')
    await p.waitForSelector('[data-act="submit"]:not([disabled])', { timeout: 5000 })
    await p.click('[data-act="submit"]')
  }
  await page.waitForSelector(`${fieldCard(field)} [data-role="commit"]:not([disabled])`, { timeout: 5000 })
  await page.click(`${fieldCard(field)} [data-role="commit"]`)
  await page.waitForSelector('[data-role="results"] [data-match]', { timeout: 5000 })
}

async function btcTests() {
  await test('B1 BTC: nhập 12 đội từ Excel, sinh lịch 5 trận × 2 sân ⇒ bảng 15 trận', async (page) => {
    const btc = await startBtc()
    try {
      const n = await btcSetup(page, btc)
      expect(n === 15, `lịch có ${n} trận, cần 15`)
      const c1 = await fieldCode(page, 0)
      const c2 = await fieldCode(page, 1)
      expect(/^\d{4}$/.test(c1) && /^\d{4}$/.test(c2) && c1 !== c2, `mã sân: ${c1} / ${c2}`)
      return `12 đội · 15 trận · mã sân ${c1}, ${c2}`
    } finally {
      btc.stop()
    }
  })

  await test('B2 BTC: hai trọng tài điện thoại chấm, màn chiếu hiện điểm tạm 15, hết giờ ⇒ kiểm kê ⇒ Chốt ⇒ xếp hạng có điểm', async (page, errors) => {
    const btc = await startBtc()
    const phones = []
    let screen
    try {
      await btcSetup(page, btc)
      const code = await fieldCode(page, 0)
      await page.click(`${fieldCard(0)} [data-role="start"]`)
      await page.waitForSelector(`${fieldCard(0)}[data-phase="play"]`)
      for (const side of ['red', 'blue']) phones.push(await phoneJoin(btc, 0, side, code, errors))
      await page.waitForFunction((t) => document.querySelector(t)?.textContent?.includes('Trọng tài Đỏ: đã nối · Trọng tài Xanh: đã nối'), fieldCard(0), { timeout: 10000 })
      screen = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
      const sp = await screen.newPage()
      sp.on('pageerror', (e) => errors.push(`màn chiếu: ${e.message}`))
      sp.on('console', (m) => m.type() === 'error' && !/WebSocket/.test(m.text()) && errors.push(`màn chiếu: ${m.text()}`))
      await sp.goto(pageUrl('man-chieu.html', btc, 'san=1&'))
      await sp.waitForSelector('#sc-total', { timeout: 10000 })
      for (let i = 0; i < 3; i++) await addSeed(phones[0].page) // Đỏ: 3 bóng Rãnh 1 Núi A
      await sp.waitForFunction(() => document.querySelector('#sc-total')?.textContent?.trim() === '15', null, { timeout: 2000 })
      await finishMatch(page, phones.map((p) => p.page))
      const res = await page.textContent('[data-role="results"]')
      expect(/điểm trận 15\b/.test(res), `kết quả: ${res.slice(0, 160)}`)
      const rows = await page.locator('[data-role="standings"] tr').allInnerTexts()
      expect(rows.slice(1).some((r) => /\b15\b/.test(r)), `bảng xếp hạng chưa có điểm: ${rows.slice(0, 3).join(' | ')}`)
      await sp.waitForFunction(() => document.body.textContent.includes('ĐIỂM CHÍNH THỨC'), null, { timeout: 5000 })
      return 'màn chiếu 15 trong 2 s · chốt điểm trận 15 · xếp hạng có điểm · màn chiếu báo chính thức'
    } finally {
      for (const p of phones) await p.context.close()
      await screen?.close()
      btc.stop()
    }
  }, { width: 1440, height: 900 })

  await test('B3 BTC: điện thoại rớt mạng + sửa 2 lần ⇒ nối lại BTC khớp (không cộng đôi, khung cũ không ghi đè); tải lại trang BTC còn trận; Excel có «Kết quả»', async (page, errors) => {
    const btc = await startBtc()
    const phones = []
    try {
      await btcSetup(page, btc)
      const code = await fieldCode(page, 0)
      await page.click(`${fieldCard(0)} [data-role="start"]`)
      await page.waitForSelector(`${fieldCard(0)}[data-phase="play"]`)
      for (const side of ['red', 'blue']) phones.push(await phoneJoin(btc, 0, side, code, errors))
      const red = phones[0].page
      await addSeed(red) // trực tuyến: 1 bóng ⇒ khung op seq nhỏ
      await page.waitForFunction(() => window.__fanroc.btc.host.state.live[0]?.sheets.red?.mtn[0][0].g === 1, null, { timeout: 5000 })
      // rớt mạng: ống nối đóng, điện thoại vẫn bấm (hàng chờ giữ bản mới nhất)
      await red.evaluate(() => window.__fanroc_ref.drop())
      await addSeed(red)
      await red.waitForTimeout(300)
      await addSeed(red)
      await red.waitForTimeout(300)
      // tự nối lại (≤ 2 s) ⇒ bản mới nhất lên BTC: 3 bóng, đúng một lần
      await page.waitForFunction(() => window.__fanroc.btc.host.state.live[0]?.sheets.red?.mtn[0][0].g === 3, null, { timeout: 10000 })
      await page.waitForTimeout(500)
      expect((await liveRed(page)) === 3, `sau nối lại BTC có ${await liveRed(page)} bóng, cần 3`)
      // khung `op` cũ (seq 1, 1 bóng) tới muộn qua ống khác ⇒ BTC phải bỏ (seq đã nhận lớn hơn)
      const ops = await red.evaluate(() => window.__ops)
      expect(ops.length >= 2, `điện thoại gửi ${ops.length} khung op`)
      await red.evaluate(
        ([frame, url]) =>
          new Promise((ok) => {
            const w = new WebSocket(url)
            w.onopen = () => (w.send(frame), setTimeout(() => (w.close(), ok()), 400))
          }),
        [ops[0], btc.ws],
      )
      expect((await liveRed(page)) === 3, `khung cũ ghi đè: BTC có ${await liveRed(page)} bóng, cần 3`)
      const tam = (await page.textContent(fieldCard(0))).replace(/\s+/g, ' ')
      expect(/Điểm tạm[^0-9]*15(?!\d)/.test(tam), `thẻ sân: ${tam.slice(0, 200)}`)
      // ống phụ đã làm BTC nhớ nhầm nơi gửi khung nhìn: điện thoại nối lại cho đúng chỗ
      await red.evaluate(() => window.__fanroc_ref.drop())
      await page.waitForFunction((t) => document.querySelector(t)?.textContent?.includes('Trọng tài Đỏ: đã nối'), fieldCard(0), { timeout: 10000 })
      await finishMatch(page, phones.map((p) => p.page))
      expect(/điểm trận 15\b/.test(await page.textContent('[data-role="results"]')), 'điểm trận chốt khác 15')
      // tải lại trang BTC (máy chủ vẫn chạy): trận đã chốt còn
      await page.reload()
      await page.waitForFunction(() => window.__fanroc?.go, null, { timeout: 60000 })
      await page.evaluate(() => window.__fanroc.go('btc'))
      await page.waitForSelector('[data-role="resume"]')
      await page.click('[data-key="resume"]')
      await page.waitForSelector('[data-role="results"] [data-match]', { timeout: 5000 })
      expect(/điểm trận 15\b/.test(await page.textContent('[data-role="results"]')), 'sau tải lại mất trận đã chốt')
      // xuất Excel ⇒ sheet «Kết quả» có trận
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-role="export"]')])
      const out = resolve(await mkdtemp(resolve(tmpdir(), 'fanroc-btc-xlsx-')), 'giai.xlsx')
      await dl.saveAs(out)
      const sheets = await readXlsx(new Uint8Array(await readFile(out)))
      const kq = sheets.find((x) => x.name === 'Kết quả')?.rows ?? []
      expect(kq.length === 2 && kq[1].includes(15), `sheet Kết quả: ${JSON.stringify(kq).slice(0, 200)}`)
      return `rớt mạng + sửa 2 lần ⇒ BTC 3 bóng (15 điểm), khung cũ không ghi đè · tải lại còn trận · Excel ${kq.length - 1} trận`
    } finally {
      for (const p of phones) await p.context.close()
      btc.stop()
    }
  }, { width: 1440, height: 900 })

  await test('B4 BTC: rời màn Ban tổ chức ⇒ máy chủ vẫn chạy (điện thoại vẫn chấm), vào lại không hỏi; Mở file giải ⇒ màn chiếu tự vào lại giải mới', async (page, errors) => {
    const btc = await startBtc()
    const phones = []
    let screen
    try {
      await btcSetup(page, btc)
      const code = await fieldCode(page, 0)
      await page.click(`${fieldCard(0)} [data-role="start"]`)
      await page.waitForSelector(`${fieldCard(0)}[data-phase="play"]`)
      phones.push(await phoneJoin(btc, 0, 'red', code, errors))
      const red = phones[0].page
      screen = await browser.newContext({ viewport: { width: 1280, height: 720 } })
      const sp = await screen.newPage()
      sp.on('pageerror', (e) => errors.push(`màn chiếu: ${e.message}`))
      await sp.goto(pageUrl('man-chieu.html', btc, 'san=1&'))
      await sp.waitForSelector('#sc-clock', { timeout: 10000 })
      // rời màn: về màn chính, đợi quá chu kỳ nối lại của điện thoại
      await page.evaluate(() => window.__fanroc.go('home'))
      await page.waitForTimeout(2500)
      const st = await red.textContent('#rf-st')
      expect(st.includes('đã nối'), `điện thoại sau khi BTC rời màn: «${st}»`)
      await addSeed(red)
      await page.waitForFunction(() => window.__fanroc.btc.host.state.live[0]?.sheets.red?.mtn[0][0].g === 1, null, { timeout: 5000 })
      // vào lại: không hỏi Tiếp tục, trận vẫn đang đấu
      await page.evaluate(() => window.__fanroc.go('btc'))
      await page.waitForSelector(`${fieldCard(0)}[data-phase="play"]`, { timeout: 5000 })
      expect(!(await page.$('[data-role="resume"]')), 'vào lại màn mà vẫn hỏi Tiếp tục giải')
      // Mở file giải khác (không có trận đang đấu) ⇒ màn chiếu tự vào lại, hiện màn chờ của giải mới
      const st0 = await page.evaluate(() => window.__fanroc.btc.host.state)
      const file = resolve(await mkdtemp(resolve(tmpdir(), 'fanroc-btc-mo-')), 'giai-khac.json')
      await writeFile(file, JSON.stringify({ ...st0, id: 'e2e-giai-khac', name: 'Giải mở từ file', live: {} }))
      await page.setInputFiles('[data-role="open-file"]', file)
      await page.waitForFunction(() => window.__fanroc.btc.host.state.id === 'e2e-giai-khac', null, { timeout: 5000 })
      await sp.waitForSelector('.sc-wait', { timeout: 10000 })
      return 'rời màn 2,5 s: điện thoại vẫn «đã nối», chấm vẫn lên BTC · vào lại không hỏi · Mở file ⇒ màn chiếu vào lại giải mới'
    } finally {
      for (const p of phones) await p.context.close()
      await screen?.close()
      btc.stop()
    }
  }, { width: 1440, height: 900 })
}

let code = 1
try {
  await main()
  const bad = results.filter((r) => !r.ok).length
  console.log(`\n${results.length - bad}/${results.length} ĐẠT`)
  code = bad || !results.length ? 1 : 0
} catch (e) {
  console.error(e)
} finally {
  await browser?.close()
  stopServer()
}
process.exit(code)
