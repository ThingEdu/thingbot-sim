import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kindName, notebookLogin, notebookSession, onNotebookSession, parseSession, SESSION_TTL_MS, setNotebookSession, STORE_KEY, useStore, WEB_ONLY_NOTE } from './notebook.ts'

function memory() {
  const m = new Map<string, string>()
  return { m, kv: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } }
}

test('parseSession: chỉ nhận phiên đúng dạng, còn hạn', () => {
  const now = 1000
  assert.deepEqual(parseSession(JSON.stringify({ kind: 'student', username: 'an', notebookId: 's1', until: 2000 }), now), { kind: 'student', username: 'an', notebookId: 's1', until: 2000 })
  assert.equal(parseSession(JSON.stringify({ kind: 'student', username: 'an', until: 500 }), now), null, 'hết hạn')
  assert.equal(parseSession(JSON.stringify({ kind: 'boss', username: 'an', until: 2000 }), now), null, 'vai trò lạ')
  assert.equal(parseSession(JSON.stringify({ kind: 'mentor', username: '', until: 2000 }), now), null)
  assert.equal(parseSession('{hỏng', now), null)
  assert.equal(parseSession(null, now), null)
  assert.equal(parseSession(JSON.stringify({ kind: 'admin', username: 'x', until: 2000 }), now)?.notebookId, null)
})

test('setNotebookSession: lưu, báo người nghe, đăng xuất thì xoá', () => {
  const { m, kv } = memory()
  useStore(kv)
  const seen: (string | null)[] = []
  const stop = onNotebookSession((s) => seen.push(s?.username ?? null))
  setNotebookSession({ kind: 'mentor', username: 'co@truong.vn', notebookId: 'm1', until: Date.now() + 1000 })
  assert.equal(notebookSession()?.username, 'co@truong.vn')
  assert.ok(m.get(STORE_KEY)?.includes('co@truong.vn'))
  setNotebookSession(null)
  assert.equal(notebookSession(), null)
  assert.equal(m.has(STORE_KEY), false)
  stop()
  assert.deepEqual(seen, ['co@truong.vn', null])
})

test('notebookSession: phiên hết hạn tự đăng xuất', () => {
  const { kv } = memory()
  useStore(kv)
  setNotebookSession({ kind: 'student', username: 'an', notebookId: null, until: 5000 })
  assert.equal(notebookSession(4000)?.username, 'an')
  assert.equal(notebookSession(6000), null)
})

test('notebookLogin: trình duyệt ⇒ báo dùng bản desktop', async () => {
  await assert.rejects(notebookLogin('an', 'pw', {}), { message: WEB_ONLY_NOTE })
})

test('notebookLogin: app desktop gọi notebook_login, lưu phiên 14 ngày, không lưu mật khẩu', async () => {
  const { m, kv } = memory()
  useStore(kv)
  const calls: unknown[] = []
  const w = { __TAURI_INTERNALS__: { invoke: async (cmd: string, args: unknown) => (calls.push([cmd, args]), { kind: 'student', username: 'an', notebookId: 's-42' }) } }
  const s = await notebookLogin('An', 'bimat', w, 1000)
  assert.deepEqual(calls, [['notebook_login', { username: 'An', password: 'bimat' }]])
  assert.deepEqual(s, { kind: 'student', username: 'an', notebookId: 's-42', until: 1000 + SESSION_TTL_MS })
  assert.equal(m.get(STORE_KEY)?.includes('bimat'), false)
  setNotebookSession(null)
})

test('notebookLogin: lời báo lỗi của Rust chuyển nguyên cho học sinh', async () => {
  useStore(memory().kv)
  const w = { __TAURI_INTERNALS__: { invoke: async () => { throw 'Sai tên đăng nhập hoặc mật khẩu Thing Notebook. Mentor đăng nhập bằng email.' } } }
  await assert.rejects(notebookLogin('an', 'x', w), /Sai tên đăng nhập/)
  assert.equal(notebookSession(), null)
})

test('kindName', () => {
  assert.equal(kindName('student'), 'học sinh')
  assert.equal(kindName('mentor'), 'mentor')
})
