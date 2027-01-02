// Đăng nhập TiFa bằng tài khoản Thing Notebook, theo cách UrSim bản Tre Việt (tuanln/UrSim-rev,
// src/net/notebookSession.ts): một phiên dùng cho mọi màn, giữ ở localStorage 'tifa.notebook'; mọi chỗ hiện "ai đang
// đăng nhập" nghe onNotebookSession, nên đăng nhập / đăng xuất ở một chỗ thì mọi chỗ (cả tab khác) đổi theo.
// Khác Tre Việt: TiFa chưa có máy chủ trung tâm, nên bước hỏi Notebook chạy ở phần Rust của app desktop
// (src-tauri/src/notebook.rs, lệnh notebook_login). Mật khẩu không được giữ; phiên chỉ có kind, username, notebookId.
// Trên trình duyệt (bản web) không đăng nhập được: báo dùng bản desktop.
// Phần thuần (đọc / ghi phiên, hết hạn) chạy được trong Node (notebook.test.ts).
import { tauriInvoke } from '../ui/external.ts'

export type NotebookKind = 'student' | 'mentor' | 'admin'

export interface NotebookSession {
  kind: NotebookKind
  username: string
  /** studentId / mentorId / "admin:<username>" của Notebook */
  notebookId: string | null
  /** Hết hạn lúc (ms): đăng nhập lại sau 14 ngày, như phiên của Tre Việt */
  until: number
}

export const STORE_KEY = 'tifa.notebook'
export const SESSION_TTL_MS = 14 * 24 * 3600 * 1000
const KINDS: readonly NotebookKind[] = ['student', 'mentor', 'admin']

interface KV {
  getItem(k: string): string | null
  setItem(k: string, v: string): void
  removeItem(k: string): void
}

function kv(): KV | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** Phiên hợp lệ từ chuỗi đã lưu, hoặc null (hỏng, sai dạng, hết hạn). */
export function parseSession(raw: string | null, now = Date.now()): NotebookSession | null {
  try {
    const s = JSON.parse(raw ?? 'null')
    if (!s || !KINDS.includes(s.kind) || typeof s.username !== 'string' || !s.username) return null
    if (typeof s.until !== 'number' || s.until <= now) return null
    return { kind: s.kind, username: s.username, notebookId: typeof s.notebookId === 'string' ? s.notebookId : null, until: s.until }
  } catch {
    return null
  }
}

const listeners = new Set<(s: NotebookSession | null) => void>()
let store: KV | null = kv()
let current: NotebookSession | null = parseSession(store?.getItem(STORE_KEY) ?? null)

/** Chỉ cho phép thử: đổi chỗ lưu (Node không có localStorage). */
export function useStore(s: KV | null): void {
  store = s
  current = parseSession(s?.getItem(STORE_KEY) ?? null)
}

/** Tài khoản Notebook đang đăng nhập, hoặc null (cả khi phiên đã hết hạn). */
export function notebookSession(now = Date.now()): NotebookSession | null {
  if (current && current.until <= now) setNotebookSession(null)
  return current
}

export function setNotebookSession(s: NotebookSession | null): void {
  current = s
  try {
    if (s) store?.setItem(STORE_KEY, JSON.stringify(s))
    else store?.removeItem(STORE_KEY)
  } catch {
    // Không lưu được: vẫn đăng nhập tới khi đóng app.
  }
  for (const f of listeners) f(s)
}

/** Gọi mỗi lần đăng nhập / đăng xuất; trả hàm để thôi nghe. */
export function onNotebookSession(f: (s: NotebookSession | null) => void): () => void {
  listeners.add(f)
  return () => listeners.delete(f)
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== STORE_KEY) return
    current = parseSession(e.newValue)
    for (const f of listeners) f(current)
  })
}

export const kindName = (k: NotebookKind): string => ({ admin: 'admin', mentor: 'mentor', student: 'học sinh' })[k]

export const WEB_ONLY_NOTE = 'Đăng nhập Thing Notebook chỉ có trong app TiFa bản desktop.'

/** Đăng nhập Thing Notebook. Được ⇒ lưu phiên và trả nó; không ⇒ ném Error có lời báo đọc được cho học sinh. */
export async function notebookLogin(username: string, password: string, w: object = globalThis, now = Date.now()): Promise<NotebookSession> {
  const invoke = tauriInvoke(w)
  if (!invoke) throw new Error(WEB_ONLY_NOTE)
  let u: { kind?: string; username?: string; notebookId?: string | null }
  try {
    u = (await invoke('notebook_login', { username, password })) as typeof u
  } catch (e) {
    throw new Error(typeof e === 'string' && e ? e : 'Không đăng nhập được, thử lại nhé.')
  }
  const s = parseSession(JSON.stringify({ ...u, until: now + SESSION_TTL_MS }), now)
  if (!s) throw new Error('Thing Notebook trả lời lạ, thử lại sau nhé.')
  setNotebookSession(s)
  return s
}

/** Khung đăng nhập / đang đăng nhập cho ⚙ Cài đặt. Tự vẽ lại khi phiên đổi. */
export function notebookPanel(): HTMLElement {
  const box = document.createElement('div')
  box.className = 'nb-panel'
  box.dataset.role = 'notebook'
  const draw = (s: NotebookSession | null) => {
    if (!box.isConnected && box.childNodes.length) return stop()
    if (s) {
      const who = document.createElement('span')
      who.textContent = `${s.username} · ${kindName(s.kind)}`
      const out = document.createElement('button')
      out.type = 'button'
      out.textContent = 'Đăng xuất'
      out.onclick = () => setNotebookSession(null)
      box.replaceChildren(who, out)
      return
    }
    if (!tauriInvoke()) {
      const n = document.createElement('span')
      n.className = 'st-note'
      n.textContent = WEB_ONLY_NOTE
      box.replaceChildren(n)
      return
    }
    const form = document.createElement('form')
    const user = Object.assign(document.createElement('input'), { autocomplete: 'username', placeholder: 'Học sinh: tên đăng nhập hoặc mã tb… · Mentor: email' })
    const pass = Object.assign(document.createElement('input'), { type: 'password', autocomplete: 'current-password', placeholder: 'Mật khẩu' })
    const go = Object.assign(document.createElement('button'), { type: 'submit', textContent: 'Đăng nhập' })
    const msg = document.createElement('span')
    msg.className = 'st-note'
    form.append(user, pass, go, msg)
    form.onsubmit = async (e) => {
      e.preventDefault()
      go.disabled = true
      msg.textContent = 'Đang đăng nhập…'
      try {
        await notebookLogin(user.value, pass.value)
      } catch (err) {
        msg.textContent = (err as Error).message
      } finally {
        go.disabled = false
        pass.value = ''
      }
    }
    box.replaceChildren(form)
  }
  const stop = onNotebookSession(draw)
  draw(notebookSession())
  return box
}
