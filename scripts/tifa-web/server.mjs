#!/usr/bin/env node
// Cổng đăng nhập cho bản web TiFa (tifa.thing.io.vn, anh Tuấn 19/12/2026): chỉ tài khoản Thing Notebook loại MENTOR
// (mỗi đội một tài khoản) hoặc admin mới vào được; tài khoản học sinh bị chặn. Đăng nhập giống Treviet (UrSim-rev
// server/cuMentor.ts): gọi Notebook /api/auth/login rồi /api/auth/me một lần, KHÔNG giữ mật khẩu, tự cấp cookie
// ký HMAC 14 ngày. Sau đó phục vụ bản tĩnh dist-game (thư mục ROOT). Không phụ thuộc gói ngoài (Node ≥ 22).
//
// MỘT TÀI KHOẢN MỘT MÁY (anh Tuấn 19/12): mỗi lần đăng nhập cấp một mã phiên mới, máy đăng nhập sau thắng; máy cũ
// bị đẩy ra ở lần gọi kế tiếp. Trang game đã tải sẵn thì đoạn canh gác chèn vào html hỏi /api/toi mỗi 20 s và phủ
// thông báo lên màn chơi khi phiên không còn. Phiên hiện hành của mỗi tài khoản lưu ở SESSIONS (khởi động lại vẫn giữ).
//
// Biến môi trường: ROOT (thư mục dist-game), PORT (8795), BIND (127.0.0.1), TIFA_SECRET (bắt buộc, ≥ 32 ký tự),
//   NOTEBOOK_URL (https://notebook.thing.ai.vn), LOGIN_LOG (tệp jsonl ghi ai vào lúc nào; rỗng = không ghi),
//   SESSIONS (tệp json phiên hiện hành; rỗng = chỉ trong bộ nhớ),
//   GIAI_DIR (thư mục dữ liệu giải đấu ảo; rỗng = tắt API giải), SSE_MAX (trần kết nối xem trực tiếp, 500).
//
// GIẢI ĐẤU ẢO (19/12): xem giải phải đăng nhập (mentor/admin); app TiFa máy Host dùng `Authorization: Bearer`
// (token trả về khi đăng nhập), CORS chỉ cho nguồn app Tauri. Chỉ Host của bảng ghi lịch/kết quả (giai.mjs).
import http from 'node:http'
import crypto from 'node:crypto'
import { readFile, stat, appendFile, writeFile, rename } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { LoiGiai, taoGiai, datLich, ghiKetQua, congKhai } from './giai.mjs'
import { makeKho } from './kho.mjs'

export const ALLOWED_KINDS = ['mentor', 'admin']
const TTL_MS = 14 * 24 * 3600 * 1000
const COOKIE = 'tifa_s'
const LOGINS_PER_MINUTE = 10
const NOTEBOOK_TIMEOUT_MS = 15_000
const API_BODY_MAX = 256 * 1024
const SSE_PING_MS = 25_000
const APP_ORIGINS = new Set(['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost'])

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
}

export function makeGate({ root, secret, notebookUrl = 'https://notebook.thing.ai.vn', loginLog = '', sessionsFile = '', giaiDir = '', sseMax = 500, fetchImpl = fetch, now = () => Date.now() }) {
  if (!secret || secret.length < 32) throw new Error('TIFA_SECRET phải dài ít nhất 32 ký tự')
  const ROOT = resolve(root)
  const nb = notebookUrl.replace(/\/$/, '')
  const sign = (p) => crypto.createHmac('sha256', secret).update(p).digest('base64url')
  const tries = new Map()
  /** Tài khoản → mã phiên đang được dùng (máy đăng nhập gần nhất). */
  const current = new Map()
  if (sessionsFile) {
    try {
      for (const [u, sid] of Object.entries(JSON.parse(readFileSync(sessionsFile, 'utf8')))) if (typeof sid === 'string') current.set(u, sid)
    } catch {}
  }
  let saving = Promise.resolve()
  const saveSessions = () => {
    if (!sessionsFile) return saving
    const data = JSON.stringify(Object.fromEntries(current))
    saving = saving.then(() => writeFile(sessionsFile + '.tmp', data).then(() => rename(sessionsFile + '.tmp', sessionsFile))).catch(() => {})
    return saving
  }

  /** Cấp phiên mới cho tài khoản: phiên cũ (máy khác) hết hiệu lực ngay. */
  function startSession(user) {
    const sid = crypto.randomBytes(12).toString('base64url')
    current.set(user.username, sid)
    saveSessions()
    return token(user, sid)
  }
  function token(user, sid = current.get(user.username) ?? '') {
    const p = Buffer.from(JSON.stringify({ k: user.kind, u: user.username, s: sid, e: now() + TTL_MS })).toString('base64url')
    return `${p}.${sign(p)}`
  }
  /** Người dùng của cookie, hoặc null; `why` = 'khac-may' khi chữ ký đúng nhưng tài khoản đã vào ở máy khác. */
  function check(t) {
    const u = verifySig(t)
    if (!u) return { user: null, why: 'chua' }
    if (current.get(u.username) !== u.sid) return { user: null, why: 'khac-may' }
    return { user: { kind: u.kind, username: u.username }, sid: u.sid, why: '' }
  }
  const verify = (t) => check(t).user
  function verifySig(t) {
    const [p, s] = (t ?? '').split('.')
    if (!p || !s) return null
    const want = Buffer.from(sign(p))
    const got = Buffer.from(s)
    if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null
    try {
      const { k, u, s, e } = JSON.parse(Buffer.from(p, 'base64url').toString())
      return ALLOWED_KINDS.includes(k) && typeof u === 'string' && typeof s === 'string' && s && typeof e === 'number' && e > now() ? { kind: k, username: u, sid: s } : null
    } catch {
      return null
    }
  }
  const cookieOf = (req) => {
    const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(req.headers.cookie ?? '')
    return m ? m[1] : null
  }
  const bearerOf = (req) => {
    const m = /^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization ?? ''))
    return m ? m[1] : null
  }
  /** Xác thực bằng cookie (trình duyệt) hoặc Bearer (app TiFa máy Host). */
  const auth = (req) => check(bearerOf(req) ?? cookieOf(req))
  const ipOf = (req) => String(req.headers['cf-connecting-ip'] ?? req.socket.remoteAddress ?? '')
  function allow(ip) {
    const t = now()
    const list = (tries.get(ip) ?? []).filter((x) => t - x < 60_000)
    if (list.length >= LOGINS_PER_MINUTE) return false
    list.push(t)
    tries.set(ip, list)
    return true
  }
  const json = (res, code, body, headers = {}) => {
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers })
    res.end(JSON.stringify(body))
  }

  /** Hỏi Notebook: trả { user } (đúng tài khoản, kind bất kỳ) hoặc { code, error }. */
  async function notebookLogin(username, password) {
    const adult = username.includes('@')
    const r = await fetchImpl(`${nb}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(adult ? { mode: 'adult', email: username, username, password } : { mode: 'student', login: username, username, password }),
      signal: AbortSignal.timeout(NOTEBOOK_TIMEOUT_MS),
    })
    if (r.status === 400 || r.status === 401) return { code: 401, error: adult ? 'Sai email hoặc mật khẩu Thing Notebook.' : 'Sai tên đăng nhập hoặc mật khẩu Thing Notebook. Mentor đăng nhập bằng email.' }
    if (r.status === 403 || r.status === 429) {
      const said = await r.json().catch(() => ({}))
      return { code: r.status, error: said.error || 'Thing Notebook không cho đăng nhập lúc này.' }
    }
    if (!r.ok) return { code: 503, error: 'Thing Notebook đang bảo trì, thử lại sau ít phút nhé.' }
    const cookies = r.headers.getSetCookie().map((c) => /^(tn_session|tn_access|tn_refresh)=([^;]+)/.exec(c)).filter((m) => m && m[2] !== '')
    if (!cookies.length) {
      const said = await r.json().catch(() => ({}))
      if (said.status === 'password_change_required') return { code: 403, error: 'Thing Notebook yêu cầu đổi mật khẩu: vào notebook.thing.ai.vn đăng nhập, đổi mật khẩu rồi quay lại.' }
      return { code: 503, error: 'Thing Notebook trả lời lạ, thử lại sau nhé.' }
    }
    const me = await fetchImpl(`${nb}/api/auth/me`, { headers: { cookie: cookies.map((m) => `${m[1]}=${m[2]}`).join('; ') }, signal: AbortSignal.timeout(NOTEBOOK_TIMEOUT_MS) })
    const who = await me.json()
    if (typeof who?.kind !== 'string') return { code: 401, error: 'Sai tên đăng nhập hoặc mật khẩu Thing Notebook.' }
    return { user: { kind: who.kind, username: String(who.username || username).toLowerCase() } }
  }

  async function login(req, res) {
    if (req.method !== 'POST') return json(res, 405, { error: 'method not allowed' })
    if (!allow(ipOf(req))) return json(res, 429, { error: 'Thử quá nhiều lần, chờ một phút rồi thử lại.' })
    let body
    try {
      body = JSON.parse(await readBody(req, 4096))
    } catch {
      return json(res, 400, { error: 'Nhập tài khoản và mật khẩu Thing Notebook.' })
    }
    const username = typeof body?.username === 'string' ? body.username.trim().toLowerCase() : ''
    const password = typeof body?.password === 'string' ? body.password : ''
    if (username.length < 2 || username.length > 254 || !password || password.length > 200) return json(res, 400, { error: 'Nhập tài khoản và mật khẩu Thing Notebook.' })
    let got
    try {
      got = await notebookLogin(username, password)
    } catch {
      return json(res, 503, { error: 'Không kết nối được Thing Notebook, thử lại sau nhé.' })
    }
    if (!got.user) return json(res, got.code, { error: got.error })
    if (!ALLOWED_KINDS.includes(got.user.kind)) {
      return json(res, 403, { error: 'TiFa web chỉ dành cho tài khoản mentor của đội (mỗi đội một tài khoản). Tài khoản học sinh chưa vào được — nhờ mentor của đội đăng nhập.' })
    }
    if (loginLog) appendFile(loginLog, JSON.stringify({ t: new Date(now()).toISOString(), u: got.user.username, k: got.user.kind, ip: ipOf(req) }) + '\n').catch(() => {})
    const tok = startSession(got.user)
    const secure = req.headers['x-forwarded-proto'] === 'https' || !!req.headers['cf-connecting-ip'] ? '; Secure' : ''
    json(res, 200, { ok: true, ...got.user, token: tok }, { 'set-cookie': `${COOKIE}=${tok}; Path=/; Max-Age=${TTL_MS / 1000}; HttpOnly; SameSite=Lax${secure}` })
  }

  async function serveStatic(req, res, path) {
    const rel = normalize(decodeURIComponent(path)).replace(/^([/\\])+/, '')
    let file = resolve(ROOT, rel || 'index.html')
    if (file !== ROOT && !file.startsWith(ROOT + sep)) return text(res, 403, 'Không được phép')
    try {
      if ((await stat(file)).isDirectory()) file = join(file, 'index.html')
      const ext = extname(file).toLowerCase()
      let data = await readFile(file)
      if (ext === '.html') data = Buffer.from(data.toString().replace(/<\/body>/i, `${GUARD}</body>`))
      res.writeHead(200, {
        'content-type': MIME[ext] ?? 'application/octet-stream',
        // Tệp trong assets/ mang mã băm ⇒ lưu lâu; trang html luôn hỏi lại (để đổi bản là thấy ngay).
        'cache-control': rel.startsWith('assets/') ? 'private, max-age=604800, immutable' : 'no-cache',
      })
      res.end(req.method === 'HEAD' ? undefined : data)
    } catch {
      text(res, 404, 'Không tìm thấy')
    }
  }

  // ── Giải đấu ảo ─────────────────────────────────────────────────────────────
  const kho = giaiDir ? makeKho(giaiDir) : null
  const xem = new Map() // id giải → Set<res> đang nghe SSE
  const ssePhien = new Map() // sid → { res, dong } (một phiên một kết nối)
  let sseSo = 0
  const khoa = new Map() // id giải → chuỗi Promise: đọc-sửa-ghi tuần tự
  function suaGiai(id, fn) {
    const lan = (khoa.get(id) ?? Promise.resolve()).catch(() => {}).then(async () => {
      const g = await kho.doc(id)
      if (!g) throw new LoiGiai(404, 'Không có giải này.')
      const { moi, nhatKy, tra } = fn(g)
      await kho.ghi(moi, nhatKy)
      phat(id, moi)
      return tra
    })
    khoa.set(id, lan)
    lan.finally(() => { if (khoa.get(id) === lan) khoa.delete(id) }).catch(() => {})
    return lan
  }
  function phat(id, g) {
    const capNhat = Math.max(...g.bang.map((b) => b.capNhat), g.taoLuc ?? 0)
    for (const r of xem.get(id) ?? []) r.write(`event: doi\ndata: ${JSON.stringify({ capNhat })}\n\n`)
  }
  function moSse(req, res, id, sid) {
    const cu = ssePhien.get(sid)
    if (cu) {
      cu.dong() // trả chỗ ngay, không chờ sự kiện đóng
      cu.res.end()
    }
    if (sseSo >= sseMax) return json(res, 503, { error: 'Trang xem đang đông, tự thử lại sau 30 giây.', thuLaiSau: 30 })
    sseSo++
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no', connection: 'keep-alive' })
    res.write(': chao\n\n')
    const set = xem.get(id) ?? new Set()
    xem.set(id, set)
    set.add(res)
    const ping = setInterval(() => res.write(': ping\n\n'), SSE_PING_MS)
    ping.unref?.()
    let xong = false
    const dong = () => {
      if (xong) return
      xong = true
      clearInterval(ping)
      sseSo--
      set.delete(res)
      if (!set.size) xem.delete(id)
      if (ssePhien.get(sid)?.res === res) ssePhien.delete(sid)
    }
    ssePhien.set(sid, { res, dong })
    res.on('close', dong)
    res.on('finish', dong)
  }
  async function docThan(req) {
    try {
      return JSON.parse(await readBody(req, API_BODY_MAX))
    } catch (e) {
      throw new LoiGiai(e?.message === 'too big' ? 413 : 400, 'Dữ liệu gửi lên không hợp lệ.')
    }
  }
  async function apiGiai(req, res, p, user, sid) {
    if (!kho) return json(res, 404, { error: 'Chưa bật giải đấu trên máy chủ này.' })
    const parts = p.split('/').slice(3) // ['', 'api', 'giai', ...]
    const [id, a, bangId, b, tranId, ...du] = parts
    const m = req.method
    try {
      if (!id) {
        if (m === 'GET') return json(res, 200, await kho.danhSach())
        if (m === 'POST') {
          if (user.kind !== 'admin') throw new LoiGiai(403, 'Chỉ admin Ban tổ chức được tạo giải.')
          const g = taoGiai(await docThan(req), user.username, now())
          await kho.ghi(g, { boi: user.username, viec: 'tao' })
          return json(res, 201, { id: g.id })
        }
      } else if (!a && m === 'GET') {
        const g = await kho.doc(id)
        if (!g) throw new LoiGiai(404, 'Không có giải này.')
        return json(res, 200, congKhai(g))
      } else if (a === 'cua-toi' && !bangId && m === 'GET') {
        const g = await kho.doc(id)
        if (!g) throw new LoiGiai(404, 'Không có giải này.')
        return json(res, 200, { giai: congKhai(g), bangHost: g.bang.filter((x) => x.host === user.username).map((x) => x.id) })
      } else if (a === 'su-kien' && !bangId && m === 'GET') {
        if (!(await kho.doc(id))) throw new LoiGiai(404, 'Không có giải này.')
        return moSse(req, res, id, sid)
      } else if (a === 'bang' && bangId && b === 'lich' && !tranId && m === 'PUT') {
        const than = await docThan(req)
        await suaGiai(id, (g) => ({ moi: datLich(g, bangId, user, than?.tranDau, now()), nhatKy: { boi: user.username, viec: 'lich', bangId } }))
        return json(res, 200, { ok: true })
      } else if (a === 'bang' && bangId && b === 'ket-qua' && tranId && !du.length && m === 'PUT') {
        const than = await docThan(req)
        const lanThi = await suaGiai(id, (g) => {
          const moi = ghiKetQua(g, bangId, tranId, user, than, now())
          const r = moi.bang.find((x) => x.id === bangId).ketQua[tranId]
          return { moi, nhatKy: { boi: user.username, viec: 'ket-qua', bangId, tranId, lanThi: r.lanThi, maGui: r.maGui }, tra: r.lanThi }
        })
        return json(res, 200, { ok: true, lanThi })
      }
      return json(res, 404, { error: 'Không có đường này.' })
    } catch (e) {
      if (e instanceof LoiGiai) return json(res, e.http, { error: e.message })
      throw e
    }
  }

  return {
    token,
    verify,
    startSession,
    flush: () => saving,
    async handle(req, res) {
      const url = new URL(req.url ?? '/', 'http://x')
      const p = url.pathname
      const origin = String(req.headers.origin ?? '')
      if (p.startsWith('/api/') && APP_ORIGINS.has(origin)) {
        res.setHeader('access-control-allow-origin', origin)
        res.setHeader('access-control-allow-headers', 'authorization, content-type')
        res.setHeader('access-control-allow-methods', 'GET, POST, PUT, OPTIONS')
        res.setHeader('vary', 'origin')
        if (req.method === 'OPTIONS') {
          res.writeHead(204)
          return res.end()
        }
      }
      if (p === '/health') return text(res, 200, 'ok')
      if (p === '/api/dang-nhap') return login(req, res)
      if (p === '/dang-xuat') {
        const u = verify(cookieOf(req))
        if (u) {
          current.delete(u.username)
          saveSessions()
        }
        res.writeHead(302, { location: '/dang-nhap', 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax` })
        return res.end()
      }
      if (p === '/api/toi') {
        const { user, why } = auth(req)
        return json(res, user ? 200 : 401, user ?? { error: why === 'khac-may' ? 'Tài khoản đội đã đăng nhập ở máy khác.' : 'chưa đăng nhập', why })
      }
      if (p === '/dang-nhap') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
        return res.end(LOGIN_PAGE)
      }
      if (p === '/api/giai' || p.startsWith('/api/giai/')) {
        const a = auth(req)
        if (!a.user) return json(res, 401, { error: a.why === 'khac-may' ? 'Tài khoản đã đăng nhập ở máy khác.' : 'Cần đăng nhập Thing Notebook.', why: a.why })
        return apiGiai(req, res, p, a.user, a.sid)
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return text(res, 405, 'method not allowed')
      const seen = check(cookieOf(req))
      const laTrangGiai = p === '/giai' || p.startsWith('/giai/')
      if (!seen.user) {
        const isPage = p === '/' || p.endsWith('.html') || laTrangGiai
        if (!isPage) return text(res, 401, 'Cần đăng nhập')
        const why = seen.why === 'khac-may' ? '&ly-do=khac-may' : ''
        res.writeHead(302, { location: `/dang-nhap?tiep=${encodeURIComponent(p + url.search)}${why}`, 'cache-control': 'no-store' })
        return res.end()
      }
      return serveStatic(req, res, laTrangGiai ? '/giai.html' : p)
    },
  }
}

function text(res, code, s) {
  res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
  res.end(s)
}

function readBody(req, max) {
  return new Promise((ok, fail) => {
    let n = 0
    const parts = []
    req.on('data', (c) => {
      n += c.length
      if (n > max) {
        fail(new Error('too big'))
        req.destroy()
      } else parts.push(c)
    })
    req.on('end', () => ok(Buffer.concat(parts).toString()))
    req.on('error', fail)
  })
}

/** Chèn vào mọi trang html: hỏi phiên mỗi 20 s (và khi quay lại tab); mất phiên thì phủ kín màn chơi. */
const GUARD = `<script>(()=>{let off=false;const show=(m)=>{if(off)return;off=true;const d=document.createElement('div');d.id='tifa-gate-off';d.style.cssText='position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;background:#0b1530ee;color:#fff;font:600 18px system-ui,sans-serif;text-align:center;padding:24px';d.innerHTML='<div><div style="font-size:22px;font-weight:900;margin-bottom:10px">'+m+'</div><div style="opacity:.8;margin-bottom:18px">Mỗi tài khoản đội chỉ dùng trên một máy cùng lúc.</div><a href="/dang-nhap" style="background:#ff7a1a;color:#fff;padding:10px 22px;border-radius:10px;text-decoration:none">Đăng nhập lại</a></div>';document.body.append(d)};const ping=async()=>{if(off)return;try{const r=await fetch('/api/toi',{cache:'no-store'});if(r.status===401){const j=await r.json().catch(()=>({}));show(j.why==='khac-may'?'Tài khoản đội vừa đăng nhập ở máy khác':'Phiên đăng nhập đã hết')}}catch{}};setInterval(ping,20000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)ping()})})()</script>`

const LOGIN_PAGE = `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Đăng nhập · TiFa — ThingBot FanRoc Challenge</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:radial-gradient(circle at 30% 20%,#1d3a7a,#0b1530 70%);color:#fff}
.card{width:min(420px,92vw);background:#fff;color:#1b2333;border-radius:18px;padding:28px 28px 22px;box-shadow:0 20px 60px #0008}
h1{margin:0 0 4px;font-size:24px;font-weight:900;letter-spacing:.5px}h1 b{color:#ff7a1a}
p.sub{margin:0 0 18px;color:#5a6478;font-size:14px;line-height:1.45}
label{display:block;font-size:13px;font-weight:700;margin:12px 0 6px;color:#38425a}
input{width:100%;padding:11px 12px;border:1.5px solid #cfd5e2;border-radius:10px;font-size:16px}input:focus{outline:none;border-color:#2f6fe0}
button{margin-top:18px;width:100%;padding:12px;border:0;border-radius:10px;background:#ff7a1a;color:#fff;font-size:16px;font-weight:800;cursor:pointer}button:disabled{opacity:.6}
.err{min-height:20px;margin-top:12px;color:#c62828;font-size:14px;line-height:1.4}
.foot{margin-top:14px;font-size:12px;color:#7a8396;text-align:center}.foot a{color:#2f6fe0}
</style></head><body>
<form class="card" id="f">
<h1>THINGBOT <b>FANROC</b> CHALLENGE</h1>
<p class="sub">Đăng nhập bằng <b>tài khoản mentor của đội</b> trên Thing Notebook (mỗi đội một tài khoản). Mentor đăng nhập bằng email.</p>
<label for="u">Email / tên đăng nhập Thing Notebook</label><input id="u" autocomplete="username" required>
<label for="p">Mật khẩu</label><input id="p" type="password" autocomplete="current-password" required>
<button id="b">Vào TiFa</button>
<div class="err" id="e" role="alert"></div>
<script>if(new URLSearchParams(location.search).get('ly-do')==='khac-may')document.getElementById('e').textContent='Tài khoản đội đã đăng nhập ở máy khác. Đăng nhập lại ở đây thì máy kia sẽ bị thoát.'</script>
<div class="foot">Chưa có tài khoản đội? Liên hệ Ban tổ chức FanRoc · <a href="https://notebook.thing.ai.vn" target="_blank" rel="noopener">notebook.thing.ai.vn</a></div>
</form>
<script>
const f=document.getElementById('f'),b=document.getElementById('b'),e=document.getElementById('e')
f.addEventListener('submit',async(ev)=>{ev.preventDefault();b.disabled=true;e.textContent='';b.textContent='Đang kiểm tra…'
try{const r=await fetch('/api/dang-nhap',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:document.getElementById('u').value,password:document.getElementById('p').value})})
const d=await r.json().catch(()=>({}))
if(r.ok){const t=new URLSearchParams(location.search).get('tiep');location.replace(t&&t.startsWith('/')&&!t.startsWith('//')?t:'/');return}
e.textContent=d.error||'Không đăng nhập được, thử lại nhé.'}catch{e.textContent='Mất kết nối, thử lại nhé.'}
b.disabled=false;b.textContent='Vào TiFa'})
</script></body></html>`

// Chạy trực tiếp: node server.mjs
if (import.meta.url === `file://${process.argv[1]}`) {
  const gate = makeGate({
    root: process.env.ROOT ?? '.',
    secret: process.env.TIFA_SECRET ?? '',
    notebookUrl: process.env.NOTEBOOK_URL || undefined,
    loginLog: process.env.LOGIN_LOG ?? '',
    sessionsFile: process.env.SESSIONS ?? '',
    giaiDir: process.env.GIAI_DIR ?? '',
    sseMax: Number(process.env.SSE_MAX || 500),
  })
  const port = Number(process.env.PORT ?? 8795)
  const bind = process.env.BIND ?? '127.0.0.1'
  http.createServer((req, res) => gate.handle(req, res).catch(() => { if (!res.headersSent) text(res, 500, 'Lỗi máy chủ') })).listen(port, bind, () => console.log(`tifa-gate ${bind}:${port} → ${resolve(process.env.ROOT ?? '.')}`))
}
