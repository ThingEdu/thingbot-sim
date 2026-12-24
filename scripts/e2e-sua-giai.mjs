/**
 * Phép thử đầu-cuối sửa / xoá giải trên trang giải (bản web): cổng TiFa Server thật (../tifa-server/server.mjs hoặc
 * TIFA_SERVER=…), Notebook giả; ba trang Chromium: admin (boss), Host (host1), người xem (doi1).
 *
 *   npm run build:game && node scripts/e2e-sua-giai.mjs
 *
 * Kịch bản: admin tạo giải 2 bảng (API) → Host xếp lịch bảng 1 và gửi một kết quả → người xem không thấy nút Sửa/Xoá →
 * admin Sửa: đổi tên giải, đảo thứ tự + đổi tên một đội ở bảng 1 (đã có lịch), thêm đội + đổi Host bảng 2 → Lưu →
 * mã đội / lịch / kết quả giữ đúng → thử thêm đội vào bảng 1 ⇒ báo lỗi, không lưu → admin Xoá: nút khoá tới khi gõ đúng
 * tên → xoá ⇒ về danh sách; người xem đang mở trang thấy "Giải đã bị xoá".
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

const ACC = {
  'boss@lang.vn': { kind: 'admin', username: 'boss' },
  'host1@lang.vn': { kind: 'mentor', username: 'host1@lang.vn' },
  'doi1@lang.vn': { kind: 'mentor', username: 'doi1@lang.vn' },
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

const gate = makeGate({ root: resolve(ROOT, 'dist-game'), secret: 's'.repeat(40), fetchImpl: fakeNotebook, giaiDir: await mkdtemp(resolve(tmpdir(), 'e2e-sua-')) })
const srv = http.createServer((q, s) => gate.handle(q, s).catch(() => { if (!s.headersSent) s.writeHead(500).end() }))
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
const BASE = `http://127.0.0.1:${srv.address().port}`
const browser = await chromium.launch()
const errors = []
let ok = false
try {
  const tok = async (u) => (await (await fetch(`${BASE}/api/dang-nhap`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u, password: 'dung' }) })).json()).token
  const H = (t) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' })
  const ds = (tien) => Array.from({ length: 8 }, (_, i) => ({ ten: `${tien} ${i + 1}`, truong: 'CLB mẫu', tinh: 'Hà Nội' }))
  const tBoss = await tok('boss@lang.vn')
  const tao = await fetch(`${BASE}/api/giai`, { method: 'POST', headers: H(tBoss), body: JSON.stringify({ ten: 'Giao hữu thử', vung: 'Làng Maker', ngay: '2027-01-01', bang: [{ ten: 'Sân A', host: 'host1@lang.vn', doi: ds('Rồng') }, { ten: 'Sân B', host: 'host1@lang.vn', doi: ds('Ong') }] }) })
  const { id } = await tao.json()
  const tHost = await tok('host1@lang.vn')
  const lich = [{ id: 't1', luot: 1, do: ['d1', 'd2'], xanh: ['d3', 'd4'] }, { id: 't2', luot: 1, do: ['d5', 'd6'], xanh: ['d7', 'd8'] }]
  expect((await fetch(`${BASE}/api/giai/${id}/bang/b1/lich`, { method: 'PUT', headers: H(tHost), body: JSON.stringify({ tranDau: lich }) })).ok, 'xếp lịch')
  const kq = { maGui: 'm1', diemTran: 50, heSo: 100, doi: { d1: { diem: 50, phat: 0 }, d2: { diem: 50, phat: 0 }, d3: { diem: 20, phat: 0 }, d4: { diem: 20, phat: 0 } } }
  expect((await fetch(`${BASE}/api/giai/${id}/bang/b1/ket-qua/t1`, { method: 'PUT', headers: H(tHost), body: JSON.stringify(kq) })).ok, 'gửi kết quả')

  const trang = async (user) => {
    const page = await (await browser.newContext({ viewport: { width: 1200, height: 1000 } })).newPage()
    page.on('pageerror', (e) => errors.push(`${user}: ${e.message}`))
    await page.goto(`${BASE}/giai/${id}`)
    await page.fill('#u', user)
    await page.fill('#p', 'dung')
    await page.click('#b')
    await page.waitForSelector('text=● trực tiếp', { timeout: 15000 })
    return page
  }
  const xem = await trang('doi1@lang.vn')
  expect((await xem.locator('[data-key="sua-giai"], [data-key="xoa-giai"]').count()) === 0, 'người xem không được thấy nút Sửa / Xoá')

  const ad = await trang('boss@lang.vn')
  await ad.click('[data-key="sua-giai"]')
  await ad.waitForSelector('text=Sửa giải (admin Ban tổ chức)')
  const o = ad.locator('form textarea')
  // Bảng 1 (đã có lịch): đảo 2 dòng đầu + đổi tên "Rồng 3" thành "Rồng Vàng".
  const b1 = (await o.nth(0).inputValue()).split('\n')
  ;[b1[0], b1[1]] = [b1[1], b1[0]]
  b1[2] = 'Rồng Vàng; CLB mẫu; Hà Nội'
  await o.nth(0).fill(b1.join('\n'))
  await o.nth(1).fill((await o.nth(1).inputValue()) + '\nOng Mới; CLB mẫu; Hà Nội')
  await ad.locator('.host').nth(1).fill('host2@lang.vn')
  await ad.fill('input[name="ten"]', 'Giao hữu thử (đã sửa)')
  await ad.screenshot({ path: resolve(tmpdir(), 'e2e-sua-giai-khung.png'), fullPage: true })
  await ad.click('button.chinh')
  await ad.waitForSelector('text=Giao hữu thử (đã sửa)', { timeout: 10000 })
  await xem.waitForSelector('text=Giao hữu thử (đã sửa)', { timeout: 10000 })
  // Phiên admin giờ là của trang (một tài khoản một máy) ⇒ hỏi bằng chính trang.
  const day = await ad.evaluate((u) => fetch(u).then((r) => r.json()), `/api/giai/${id}/sua`)
  const ten1 = Object.fromEntries(day.bang[0].doi.map((d) => [d.id, d.ten]))
  expect(ten1.d1 === 'Rồng 1' && ten1.d2 === 'Rồng 2' && ten1.d3 === 'Rồng Vàng', `mã đội bảng 1 giữ đúng: ${JSON.stringify(ten1)}`)
  expect(day.bang[1].doi.length === 9 && day.bang[1].doi.at(-1).id === 'd17' && day.bang[1].host === 'host2@lang.vn', 'bảng 2 thêm đội d17, Host mới')
  const cong = await (await fetch(`${BASE}/api/giai/${id}`, { headers: H(tHost) })).json()
  expect(cong.bang[0].ketQua.t1?.doi?.d3?.diem === 20 && cong.bang[0].tranDau.length === 2, 'lịch và kết quả bảng 1 giữ nguyên')

  // Bảng 1 đã có lịch: thêm đội ⇒ máy chủ từ chối, khung báo lỗi.
  await ad.click('[data-key="sua-giai"]')
  await ad.waitForSelector('text=Sửa giải (admin Ban tổ chức)')
  await ad.locator('form textarea').nth(0).fill((await ad.locator('form textarea').nth(0).inputValue()) + '\nĐội lạ; X; Y')
  await ad.click('button.chinh')
  await ad.waitForSelector('.err:has-text("không thêm bớt đội")', { timeout: 10000 })
  await ad.click('button.huy')

  // Xoá: nút khoá tới khi gõ đúng tên.
  await ad.click('[data-key="xoa-giai"]')
  const nut = ad.locator('button.nguy')
  expect(await nut.isDisabled(), 'nút Xoá phải khoá khi chưa gõ tên')
  await ad.fill('form.xoa input', 'Giao hữu thử')
  expect(await nut.isDisabled(), 'gõ sai tên vẫn khoá')
  await ad.fill('form.xoa input', 'Giao hữu thử (đã sửa)')
  await ad.screenshot({ path: resolve(tmpdir(), 'e2e-sua-giai-xoa.png') })
  await nut.click()
  await ad.waitForURL(/\/giai\/$/, { timeout: 10000 })
  await xem.waitForSelector('text=Giải đã bị xoá', { timeout: 10000 })
  expect((await (await fetch(`${BASE}/api/giai`, { headers: H(tHost) })).json()).length === 0, 'danh sách giải rỗng sau khi xoá')
  expect(!errors.length, `lỗi trang:\n${errors.join('\n')}`)
  console.log(`✔ sửa / xoá giải: người xem không thấy nút; sửa giữ mã đội + lịch + kết quả; thêm đội vào bảng đã có lịch bị chặn; xoá cần gõ đúng tên, người xem thấy ngay · ảnh ${tmpdir()}/e2e-sua-giai-*.png`)
  ok = true
} finally {
  await browser.close()
  gate.online?.dong()
  srv.close()
  if (!ok) process.exitCode = 1
}
