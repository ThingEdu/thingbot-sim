/**
 * Phép thử đầu-cuối chuyển tab khi thi online (R218, R219): hai trình duyệt thật có cửa sổ (chủ phòng, máy khách) qua trạm
 * /ws-online thật của tifa-server; mở một tab khác đè lên tab TiFa nên trình duyệt ẩn tab đó thật (vòng vẽ dừng hẳn).
 *
 *   npm run build:game && CHROMIUM=<tệp chạy Chrome> xvfb-run -a -s "-screen 0 2240x800x24" node scripts/e2e-chuyen-tab.mjs   (máy có màn hình: bỏ xvfb-run)
 *
 * Kịch bản: đổi robot ở phòng chờ → vào trận → chủ phòng sang tab khác 5 s: giờ trận ở cả hai máy vẫn chạy → máy khách sang tab khác 5 s: chủ
 * phòng vẫn thấy máy khách, quay lại vẫn trong trận → hết giờ, hai máy cùng kết quả. `DO=1` in thêm RAM / CPU máy chủ
 * phòng; `DUONG=thang|turn|tram` kiểm đường nối (R221; `turn` cần một trạm TURN: `TURN=<url>,<tên>,<mật khẩu>`, ví dụ
 * coturn chạy tại chỗ: turnserver -n --lt-cred-mech --user tifa:thu --realm tifa); `ANH=<đầu tên tệp>` chụp bảng chọn robot; `GOC=<thư mục>` chạy bản build khác (so bản cũ: chỉ đo, không kiểm).
 */
import http from 'node:http'
import { execFileSync, spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const GOC = resolve(process.env.GOC ?? ROOT)
const CU = !!process.env.GOC
const { makeGate } = await import(pathToFileURL(resolve(process.env.TIFA_SERVER ?? resolve(ROOT, '../tifa-server/server.mjs'))).href)
const CHROMIUM = process.env.CHROMIUM ?? 'chromium'
const expect = (c, msg) => {
  if (c) return
  if (CU) console.log(`  (bản cũ) ✘ ${msg}`)
  else throw new Error(msg)
}
const ngu = (ms) => new Promise((r) => setTimeout(r, ms))
/** Hỏi lại `f` tới khi có giá trị; quá giờ thì lỗi. */
const cho = async (f, ms, ten) => {
  for (const het = Date.now() + ms; Date.now() < het; await ngu(150)) {
    const v = await f()
    if (v) return v
  }
  throw new Error(`quá giờ: ${ten}`)
}

const fakeNotebook = async (url, init = {}) => {
  if (url.endsWith('/api/auth/login')) {
    const b = JSON.parse(init.body)
    return new Response('{}', { headers: { 'set-cookie': `tn_session=${encodeURIComponent(b.email ?? b.login)}; Path=/` } })
  }
  return Response.json({ kind: 'mentor', username: decodeURIComponent(/tn_session=([^;]+)/.exec(init.headers.cookie)[1]) })
}
// Trạm TURN thử đóng vai Cloudflare: cổng trả mã của nó qua /api/online/ice.
const [turnUrl, turnUser, turnPass] = (process.env.TURN ?? '').split(',')
const turnFetch = async () => Response.json({ iceServers: [{ urls: [turnUrl.replace(/^turn/, 'stun')] }, { urls: [turnUrl], username: turnUser, credential: turnPass }] })
const DUONG = process.env.DUONG ?? ''
const gate = makeGate({ ...(turnUrl ? { turnKeyId: 'thu', turnToken: 'thu', turnFetch } : {}), root: resolve(GOC, 'dist-game'), secret: 'o'.repeat(40), fetchImpl: fakeNotebook, giaiDir: await mkdtemp(resolve(tmpdir(), 'e2e-tab-')) })
const srv = http.createServer((q, s) => gate.handle(q, s).catch(() => { if (!s.headersSent) s.writeHead(500).end() }))
srv.on('upgrade', (q, s) => gate.upgrade(q, s))
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
const BASE = `http://127.0.0.1:${srv.address().port}`

/**
 * Mỗi máy một trình duyệt riêng, điều khiển thẳng bằng giao thức DevTools: Playwright luôn giả "trang đang được nhìn" nên
 * tab bị đè không ẩn thật.
 */
const may = async (user, x) => {
  const dir = await mkdtemp(resolve(tmpdir(), 'e2e-tab-hs-'))
  const proc = spawn(CHROMIUM, [`--user-data-dir=${dir}`, '--remote-debugging-port=0', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', ...(process.env.CHROMIUM_ARGS?.split(' ') ?? []), `--window-position=${x},0`, '--window-size=1100,760', 'about:blank'], { stdio: 'ignore' })
  const cong = await cho(async () => (await readFile(resolve(dir, 'DevToolsActivePort'), 'utf8').catch(() => '')).split('\n')[0], 20000, 'trình duyệt mở')
  const tabs = async () => (await (await fetch(`http://127.0.0.1:${cong}/json`)).json()).filter((t) => t.type === 'page')
  const tab = await cho(async () => (await tabs())[0], 10000, 'tab đầu')
  const ws = new WebSocket(tab.webSocketDebuggerUrl)
  await new Promise((r, x) => ((ws.onopen = r), (ws.onerror = x)))
  let n = 0
  const doi = new Map()
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data)
    doi.get(m.id)?.(m)
    doi.delete(m.id)
  }
  const gui = (method, params = {}) => new Promise((r, x) => {
    doi.set(++n, (m) => (m.error ? x(new Error(m.error.message)) : r(m.result)))
    ws.send(JSON.stringify({ id: n, method, params }))
  })
  const chay = async (f, ...a) => {
    const r = await gui('Runtime.evaluate', { expression: `(${f})(...${JSON.stringify(a)})`, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  const m = {
    dir,
    chay,
    cho: (f, ms, ten) => cho(() => chay(f).catch(() => null), ms, `${user}: ${ten}`),
    bam: async (css) => {
      await m.cho(`() => !!document.querySelector(${JSON.stringify(css)})`, 15000, css)
      await chay((c) => document.querySelector(c).click(), css)
    },
    go: (css, v) => chay((c, x) => {
      const o = document.querySelector(c)
      o.value = x
      o.dispatchEvent(new Event('input', { bubbles: true }))
    }, css, v),
    chup: async (tep) => writeFile(tep, Buffer.from((await gui('Page.captureScreenshot', { format: 'png' })).data, 'base64')),
    /** Mở một tab trắng đè lên; trả hàm đóng nó và về tab TiFa. */
    async de() {
      const t = await (await fetch(`http://127.0.0.1:${cong}/json/new?about:blank`, { method: 'PUT' })).json()
      return async () => {
        await fetch(`http://127.0.0.1:${cong}/json/close/${t.id}`)
        await gui('Page.bringToFront')
      }
    },
    dong: () => {
      ws.close()
      proc.kill()
    },
  }
  await gui('Page.navigate', { url: `${BASE}/?maychu=${BASE}${DUONG && DUONG !== 'thang' ? `&duong=${DUONG}` : ''}` })
  await m.cho(() => !!document.querySelector('#u'), 15000, 'màn đăng nhập')
  await m.go('#u', user)
  await m.go('#p', 'dung')
  await m.bam('#b')
  await m.cho(() => !!window.__fanroc?.editors && window.__fanroc.screen === 'home', 40000, 'màn chính').catch(async (e) => { throw new Error(`${e.message}: ${await chay(() => `${location.href} ${document.body.innerText.slice(0, 300)}`)}`) })
  await m.bam('.hm-tile[data-tile="online"]')
  await m.bam('button[data-key="thi-online"]')
  await m.cho(() => window.__fanroc.screen === 'lan', 15000, 'màn Thi online')
  return m
}
const lan = (m) => m.chay(() => ({ t: window.__fanroc.match?.t ?? window.__fanroc.game?.match.t, stage: window.__fanroc.lan.stage, note: window.__fanroc.lan.note, on: window.__fanroc.lan.guestOnline, hidden: document.hidden }))
/** Đè một tab khác lên tab TiFa `ms`, trong lúc đó đo ở hai máy. */
async function sangTab(m, ms, khac) {
  const truoc = await Promise.all([lan(m), lan(khac)])
  const ve = await m.de()
  await ngu(ms)
  const sau = await Promise.all([lan(m), lan(khac)])
  await ve()
  await ngu(3000)
  return { truoc, sau, ve: await Promise.all([lan(m), lan(khac)]) }
}
/** RAM (PSS, MB) và CPU (giây) của mọi tiến trình thuộc trình duyệt có hồ sơ `dir` (Linux). */
async function taiNguyen(dir) {
  const ps = execFileSync('ps', ['-eo', 'pid,ppid,args']).toString().split('\n').slice(1).map((l) => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l)).filter(Boolean)
  const ids = new Set(ps.filter((p) => p[3].includes(dir)).map((p) => p[1]))
  for (let n = -1; n !== ids.size; ) {
    n = ids.size
    for (const p of ps) if (ids.has(p[2])) ids.add(p[1])
  }
  const loai = {}
  for (const id of ids) {
    try {
      const pss = Number(/^Pss:\s+(\d+)/m.exec(await readFile(`/proc/${id}/smaps_rollup`, 'utf8'))?.[1] ?? 0) / 1024
      const st = (await readFile(`/proc/${id}/stat`, 'utf8')).split(') ')[1].split(' ')
      const k = /--type=([\w-]+)/.exec(ps.find((p) => p[1] === id)?.[3] ?? '')?.[1] ?? 'chinh'
      const x = (loai[k] ??= { mb: 0, cpu: 0 })
      x.mb += pss
      x.cpu += (Number(st[11]) + Number(st[12])) / 100
    } catch {}
  }
  return loai
}

let chu, khach
let ok = false
try {
  ;[chu, khach] = await Promise.all([may('doi1@lang.vn', 0), may('doi2@lang.vn', 1120)])
  await chu.bam('button[data-key="create"]')
  await chu.cho(() => window.__fanroc.lan.role === 'host', 15000, 'tạo phòng')
  const ma = (await chu.cho(() => document.querySelector('[data-key="ma-phong"] .ln-ip')?.textContent, 10000, 'mã phòng')).trim()
  await khach.go('.ln-row input', ma)
  await khach.bam('button[data-key="join"]')
  for (const m of [chu, khach]) await m.cho(() => window.__fanroc.lan.stage === 'lobby', 15000, 'lobby')
  if (!CU) {
    // Đổi robot ngay ở phòng chờ: máy kia thấy, Sẵn sàng rồi thì hết đổi, vào trận đúng robot.
    const ROBOT = [[chu, khach, 'host', 'sort'], [khach, chu, 'guest', 'ui']]
    for (const [m, kia, ben, robot] of ROBOT) {
      await m.bam('button[data-key="doi-robot-0"]')
      await ngu(2500) // qua vài nhịp đo mạng: bảng chọn không được tự đóng
      const ten = await m.chay((r) => document.querySelector(`[data-key="chon-robot"] [data-robot="${r}"] h4`).textContent, robot)
      if (process.env.ANH) await m.chup(`${process.env.ANH}-${ben}.png`)
      await m.bam(`[data-key="chon-robot"] [data-robot="${robot}"]`)
      for (const x of [m, kia]) await cho(() => x.chay((b, t) => document.querySelector(`.ln-side[data-side="${b}"] .who`).textContent.includes(t), ben, ten), 5000, `robot mới của ${ben} hiện ở hai máy`)
      await m.bam('button[data-key="doi-robot-0"]')
    }
    await chu.bam('button[data-key="ready"]')
    await chu.cho(() => !document.querySelector('[data-key="doi-robot-0"]'), 3000, 'Sẵn sàng thì ẩn nút Đổi robot')
    await khach.bam('button[data-key="ready"]')
    for (const m of [chu, khach]) {
      await m.cho(() => window.__fanroc.screen === 'lanmatch' && window.__fanroc.lan.stage === 'playing', 60000, 'dựng trận')
      const r = await m.chay(() => window.__fanroc.robots.slice(0, 2).map((x) => x.cfg.type))
      expect(r.join() === 'sort,ui', `trận dùng robot đã đổi (${r})`)
    }
    console.log('✔ đổi robot ở phòng chờ')
  } else for (const m of [chu, khach]) await m.bam('button[data-key="ready"]')
  for (const m of [chu, khach]) await m.cho(() => window.__fanroc.lan.stage === 'playing', 60000, 'playing')
  await ngu(2000)
  if (DUONG) {
    const r = await Promise.all([chu, khach].map((m) => m.chay(() => window.__fanroc.lan.route)))
    console.log('đường nối:', r.join(' / '))
    expect(r.every((x) => x === DUONG), `hai máy nối bằng đường ${DUONG}`)
  }
  if (process.env.DO) {
    const a = await taiNguyen(chu.dir)
    await ngu(10000)
    const b = await taiNguyen(chu.dir)
    const fps = await chu.chay(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => (++n, performance.now() - t > 1000 ? r(n) : requestAnimationFrame(f)); requestAnimationFrame(f) }))
    console.log('khung hình máy chủ phòng:', fps, '/ giây')
    console.log('máy chủ phòng:', Object.entries(b).map(([k, v]) => `${k} ${v.mb.toFixed(0)} MB, CPU ${((v.cpu - (a[k]?.cpu ?? 0)) * 10).toFixed(0)} % một nhân`).join(' · '), '| tổng RAM', Object.values(b).reduce((s, v) => s + v.mb, 0).toFixed(0), 'MB')
  }
  const A = await sangTab(chu, 5000, khach)
  console.log('chủ phòng rời 5 s:', JSON.stringify(A))
  expect(A.sau[0].hidden, 'tab chủ phòng ẩn thật')
  expect(Math.abs(A.sau[0].t - A.truoc[0].t) > 3.5, 'giờ trận chạy tiếp ở máy chủ phòng lúc ẩn')
  expect(Math.abs(A.sau[1].t - A.truoc[1].t) > 3.5, 'máy khách vẫn thấy trận chạy')
  const B = await sangTab(khach, 5000, chu)
  console.log('máy khách rời 5 s:', JSON.stringify(B))
  expect(B.sau[0].hidden, 'tab máy khách ẩn thật')
  expect(B.sau[1].on === true, 'chủ phòng vẫn thấy máy khách lúc nó ẩn')
  expect(B.ve[0].stage === 'playing' && B.ve[0].note === null, 'máy khách quay lại vẫn trong trận')
  if (CU) await ngu(9000), console.log('máy khách 9 s sau:', JSON.stringify(await lan(khach)))
  await chu.chay(() => window.__fanroc.lan.setTime(176))
  if (!CU) {
    for (const m of [chu, khach]) await m.cho(() => !!document.querySelector('.sb-result')?.innerText, 40000, 'màn kết quả')
    const kq = await Promise.all([chu, khach].map((m) => m.chay(() => document.querySelector('.sb-result').innerText)))
    const diem = (s) => (s.match(/-?\d+/g) ?? []).slice(0, 2).join(':')
    expect(diem(kq[0]) === diem(kq[1]), `hai máy cùng kết quả: ${diem(kq[0])} / ${diem(kq[1])}`)
    const nk = await Promise.all([chu, khach].map((m) => m.chay(() => window.__fanroc.lan.nhatKy())))
    console.log('nhật ký mạng:', JSON.stringify(nk.map(({ suKien, ...t }) => t)))
    for (const k of nk) {
      expect(k.giay > 10 && k.giayRoiCuaSo >= 4, 'nhật ký mạng ghi đủ giây và lúc rời cửa sổ')
      expect(k.suKien.filter((e) => /cửa sổ/.test(e.viec)).length === 2, 'nhật ký ghi lúc rời và lúc quay lại')
    }
    await khach.chay(() => [...document.querySelectorAll('.sb-result button')].find((b) => b.textContent === 'Lưu nhật ký mạng').click())
    await khach.cho(() => [...document.querySelectorAll('.sb-result button')].some((b) => b.textContent.startsWith('Đã lưu: tifa-mang-khach-')), 5000, 'lưu tệp nhật ký')
    console.log(`✔ chuyển tab khi thi online: trận không đứng, máy khách không rớt, hai máy cùng kết quả ${diem(kq[0])}`)
  }
  ok = true
} finally {
  chu?.dong()
  khach?.dong()
  gate.online.dong()
  srv.close()
  if (!ok) process.exitCode = 1
}
process.exit()
