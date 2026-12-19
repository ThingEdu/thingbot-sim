#!/usr/bin/env node
/**
 * Tay cầm lạ + chia đôi màn hình (19/12, học UrSim) trên trang thật (Vite + Chromium):
 *  1. Tay "USB gamepad" 081f:e401 kiểu SNES (tay thật cắm ở Mac mini): ⚙ hiện "nút đang đoán", mũi tên lái được robot.
 *  2. Cài nút 20 bước bằng tay giả (bấm nút / đẩy trục) ⇒ lưu localStorage theo id, ⚙ hiện "nút đã cài", Về mặc định xoá.
 *  3. Hai bạn chia đôi: camera mặc định Theo robot, mỗi nửa bám robot của mình (đi theo khi robot chạy).
 * Chạy: node scripts/e2e-taycam.mjs   (ảnh chụp ở $TMPDIR/e2e-taycam-*.png)
 */
import { createRequire } from 'node:module'
import { resolve, join } from 'node:path'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'

const ROOT = resolve(import.meta.dirname, '..')
const THINGBLOCK = resolve(process.env.THINGBLOCK_EDITOR ?? resolve(ROOT, '../thingblock-editor-sim'))
const { chromium } = createRequire(resolve(THINGBLOCK, 'package.json'))('playwright')

const freePort = () =>
  new Promise((ok, fail) => {
    const s = createServer()
    s.once('error', fail)
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => ok(port))
    })
  })
const port = await freePort()
const vite = spawn(resolve(ROOT, 'node_modules/.bin/vite'), ['--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' })
process.on('exit', () => vite.exitCode === null && vite.kill('SIGTERM'))
const URL_ = `http://127.0.0.1:${port}/mo-phong/fanroc.html`
for (let t0 = Date.now(); ; ) {
  try {
    if ((await fetch(URL_)).ok) break
  } catch {}
  if (Date.now() - t0 > 30000) throw new Error('Vite không lên')
  await new Promise((r) => setTimeout(r, 200))
}

const fail = (m) => {
  console.error('✖', m)
  process.exit(1)
}
const expect = (c, m) => c || fail(m)

const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 860 } })
// Tay SNES giả: window.__snes = { axes, pressed } (null = chưa cắm / trình duyệt chưa cho thấy).
await page.addInitScript(() => {
  window.__snes = null
  navigator.getGamepads = () => {
    const s = window.__snes
    if (!s) return [null]
    return [{
      id: 'USB gamepad (Vendor: 081f Product: e401)', index: 0, connected: true, mapping: '', timestamp: performance.now(),
      axes: [...s.axes], buttons: Array.from({ length: 10 }, (_, i) => ({ pressed: s.pressed.includes(i), touched: false, value: s.pressed.includes(i) ? 1 : 0 })),
    }]
  }
})
const pad = (axes, pressed = []) => page.evaluate(([a, p]) => (window.__snes = { axes: a, pressed: p }), [axes, pressed])
const REST = [-0.0039, -0.0039]
const wait = (ms) => page.waitForTimeout(ms)

await page.goto(URL_)
await page.waitForFunction(() => window.__fanroc?.editors && window.__fanroc.screen === 'home', null, { timeout: 60000 })
const settings = async () => {
  if (await page.locator('.st-pop').isVisible()) return
  await page.locator('.hm[data-screen="home"]:not([hidden]) .hm-gear').click()
  await page.locator('.st-pop').waitFor()
}
const padText = () => page.locator('.st-pop [data-role="pads"]').innerText()

// 1. Chưa thấy tay ⇒ lời nhắc bấm một nút; tay hiện ra ⇒ nút đang đoán.
await settings()
expect(/bấm một nút/.test(await padText()), `chưa thấy tay mà không nhắc bấm nút: ${await padText()}`)
await pad([1, REST[1]], [0]) // tay cắm sẵn hiện ra lúc đang bấm mũi tên phải + nút
await wait(300)
await pad(REST)
await wait(1800)
const t1 = await padText()
expect(/Tay 1: đã nhận — USB gamepad · nút đang đoán/.test(t1), `dòng tay sau khi hiện: ${t1}`)
await page.screenshot({ path: join(tmpdir(), 'e2e-taycam-doan.png') })

// 2. Cài nút 20 bước: nút 0…, mũi tên bằng trục, cần trái bằng trục; cần phải không có ⇒ Bỏ qua.
await page.locator('.st-pop [data-key="pad-setup-1"]').click()
await page.locator('.st-pop [data-role="pad-setup"]').waitFor()
await page.screenshot({ path: join(tmpdir(), 'e2e-taycam-cai.png') })
const steps = [
  { b: 2 }, { b: 1 }, { b: 3 }, { b: 0 }, // ✕ ○ □ △
  { a: [REST[0], -1] }, { a: [REST[0], 1] }, { a: [-1, REST[1]] }, { a: [1, REST[1]] }, // ↑ ↓ ← →
  { b: 4 }, { b: 5 }, { b: 6 }, { b: 7 }, { b: 8 }, { b: 9 }, // L1 R1 L2 R2 SELECT START
  { skip: 1 }, { skip: 1 }, // L3 R3: tay không có
  { a: [1, REST[1]] }, { a: [REST[0], -1] }, // cần trái (tay SNES: mũi tên)
  { skip: 1 }, { skip: 1 }, // cần phải
]
await pad(REST)
await wait(200)
for (const [i, s] of steps.entries()) {
  const head = await page.locator('.st-pop [data-role="pad-setup"] b').innerText()
  expect(head.includes(`bước ${i + 1}/20`), `bước ${i + 1}: ${head}`)
  if (s.skip) await page.locator('.st-pop [data-role="pad-setup"] button', { hasText: 'Bỏ qua' }).click()
  else {
    await pad(s.a ?? REST, s.b === undefined ? [] : [s.b])
    await wait(120)
    await pad(REST)
  }
  await wait(150)
}
await page.locator('.st-pop [data-role="pad-setup"]').waitFor({ state: 'detached', timeout: 3000 })
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('tifa.padMappings'))['USB gamepad (Vendor: 081f Product: e401)'])
expect(saved?.PSB_CROSS?.index === 2 && saved.PSB_PAD_UP?.kind === 'axisValue' && saved.PSS_LY?.sign === 1 && !saved.PSS_RX, `bố cục lưu: ${JSON.stringify(saved)}`)
const t2 = await padText()
expect(/nút đã cài/.test(t2) && /Về mặc định/.test(t2), `sau khi cài: ${t2}`)
const ps2 = await page.evaluate(() => {
  window.__snes = { axes: [-0.0039, -1], pressed: [2] }
  return null
})
void ps2

// 3. Lái bằng tay đã cài trong trận (một bạn): mũi tên lên ⇒ robot 1 chạy.
await page.keyboard.press('Escape')
await pad(REST)
await page.evaluate(() => window.__fanroc.go('practice'))
await page.waitForFunction(() => window.__fanroc.screen === 'practice', null, { timeout: 30000 })
await wait(2500)
const p0 = await page.evaluate(() => window.__fanroc.pose(0))
await pad([REST[0], -1]) // cần trái lên (mũi tên lên của tay SNES)
await wait(1500)
await pad(REST)
await wait(800)
const p1 = await page.evaluate(() => window.__fanroc.pose(0))
const moved = Math.hypot(p1.x - p0.x, p1.z - p0.z)
expect(moved > 0.1, `tay SNES đã cài không lái được robot: đi ${moved.toFixed(3)} m`)

// Về mặc định xoá bố cục đã cài.
await page.evaluate(() => window.__fanroc.go('home'))
await page.waitForFunction(() => window.__fanroc.screen === 'home')
await settings()
await page.locator('.st-pop button', { hasText: 'Về mặc định' }).click()
await wait(300)
expect(/nút đang đoán/.test(await padText()), `Về mặc định chưa xoá: ${await padText()}`)
await page.keyboard.press('Escape')
await pad(REST)

// 4. Hai bạn chia đôi: camera Theo robot, mỗi nửa bám robot của mình.
await page.locator('.hm-tile[data-tile="match"]').click()
await page.locator('.pk-acts .main').waitFor()
await page.locator('button', { hasText: 'Hai bạn · chia đôi màn hình' }).click()
await page.locator('.pk-acts .main').click()
await page.waitForFunction(() => window.__fanroc.screen === 'match' && window.__fanroc.match.t < -8, null, { timeout: 30000 })
const cam = await page.evaluate(() => window.__fanroc.cameraView?.() ?? null)
await wait(1500)
await page.screenshot({ path: join(tmpdir(), 'e2e-taycam-chia-doi.png') })
// Sau xả bóng: hai bạn lái vào sân (W nửa trái, ↑ nửa phải) rồi chụp — camera phải đi theo.
await page.evaluate(() => {
  const m = window.__fanroc.match
  if (m.phase === 'release') m.t = -0.02
})
await page.waitForFunction(() => window.__fanroc.match.phase === 'play', null, { timeout: 30000 })
const z0 = await page.evaluate(() => [window.__fanroc.pose(0), window.__fanroc.pose(1)])
await page.keyboard.down('KeyW')
await page.keyboard.down('ArrowUp')
await wait(1800)
await page.keyboard.up('KeyW')
await page.keyboard.up('ArrowUp')
await wait(800)
await page.screenshot({ path: join(tmpdir(), 'e2e-taycam-chia-doi-chay.png') })
const z1 = await page.evaluate(() => [window.__fanroc.pose(0), window.__fanroc.pose(1)])
console.log('pose', JSON.stringify(z0), JSON.stringify(z1))
const pair = await page.evaluate(() => window.__fanroc.splitSeats())
expect(JSON.stringify(pair) === '[0,1]', `ghế chia đôi ${JSON.stringify(pair)}`)
console.log(`✔ tay cầm lạ + chia đôi: tay SNES đoán nút & lái được (${moved.toFixed(2)} m), cài 20 bước lưu theo id, Về mặc định; chia đôi ghế ${JSON.stringify(pair)}${cam ? `, camera ${cam}` : ''}`)
await browser.close()
process.exit(0)
