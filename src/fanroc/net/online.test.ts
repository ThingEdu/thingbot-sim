import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chao, chuanMa, lanNetBackend, onlineBackend, onlineWsUrl, guiKetQuaOnline } from './online.ts'
import { pair, type Transport } from './transport.ts'
import { PROTO } from './room.ts'

const tick = () => new Promise((r) => setTimeout(r, 0))

test('onlineWsUrl: https → wss, http → ws, luôn /ws-online; chuanMa bỏ cách, viết hoa', () => {
  assert.equal(onlineWsUrl('https://tifa.thing.io.vn'), 'wss://tifa.thing.io.vn/ws-online')
  assert.equal(onlineWsUrl('http://127.0.0.1:8795/giai/?x=1'), 'ws://127.0.0.1:8795/ws-online')
  assert.equal(chuanMa(' ab3 x-9k '), 'AB3X9K')
})

test('chao: gửi lời chào, ok ⇒ mã phòng và nhả onMessage; loi ⇒ lỗi tiếng Việt và đóng; đóng giữa chừng ⇒ lỗi', async () => {
  const [a, b] = pair()
  const got: string[] = []
  b.onMessage = (d) => {
    got.push(String(d))
    b.send(JSON.stringify({ t: 'ok', ma: 'ABC234', ten: 'P' }))
  }
  assert.deepEqual(await chao(a, { t: 'mo', ten: 'P' }), { ma: 'ABC234', ten: 'P' })
  assert.deepEqual(JSON.parse(got[0]), { t: 'mo', ten: 'P' })
  assert.equal(a.onMessage, undefined)

  const [c, d] = pair()
  let dong = false
  d.onClose = () => (dong = true)
  d.onMessage = () => d.send(JSON.stringify({ t: 'loi', why: 'day', error: 'x' }))
  await assert.rejects(chao(c, { t: 'vao', ma: 'X' }), /đủ hai máy/)
  await tick()
  await tick()
  assert.equal(dong, true)

  const [e, f] = pair()
  f.onMessage = () => f.close()
  await assert.rejects(chao(e, { t: 'vao' }), /Mất nối/)

  const [g] = pair()
  await assert.rejects(chao(g, { t: 'vao' }, 20), /không trả lời/)
})

test('onlineBackend: mở phòng gửi proto + token, addrs = [mã]; vào phòng chuẩn hoá mã và mỗi lần open chào lại', async () => {
  const hellos: Record<string, unknown>[] = []
  const urls: string[] = []
  const open = async (url: string): Promise<Transport> => {
    urls.push(url)
    const [a, b] = pair()
    b.onMessage = (d) => {
      const h = JSON.parse(String(d))
      hellos.push(h)
      b.send(JSON.stringify(h.t === 'mo' ? { t: 'ok', ma: 'QWE234', ten: h.ten } : { t: 'ok', ma: h.ma, ten: 'P' }))
    }
    return a
  }
  const n = onlineBackend({ base: 'https://tifa.thing.io.vn', token: 'TK', open })
  assert.equal(n.online, true)
  const h = await n.host('Đội A')
  assert.deepEqual(h.addrs, ['QWE234'])
  assert.deepEqual(hellos[0], { t: 'mo', ten: 'Đội A', proto: PROTO, token: 'TK' })
  await h.open()
  await assert.rejects(h.open(), /đã đóng/)
  const o = await n.join(' qwe 234 ')
  await o()
  await o()
  assert.deepEqual(hellos.slice(1), [{ t: 'vao', ma: 'QWE234', token: 'TK' }, { t: 'vao', ma: 'QWE234', token: 'TK' }])
  assert.ok(urls.every((u) => u === 'wss://tifa.thing.io.vn/ws-online'))
  await assert.rejects(n.join('12'), /6 chữ/)
})

test('onlineBackend.rooms: hỏi /api/online/phong kèm Bearer; lỗi ⇒ rỗng; bản web không token thì không gửi Bearer', async () => {
  const seen: [string, RequestInit | undefined][] = []
  const fetchImpl = (async (u: string, init?: RequestInit) => {
    seen.push([u, init])
    return Response.json([{ ma: 'AAA222', ten: 'Đội B', proto: PROTO }])
  }) as typeof fetch
  const n = onlineBackend({ base: 'https://tifa.thing.io.vn', token: 'TK', fetchImpl })
  assert.deepEqual(await n.rooms(), [{ name: 'Đội B', addr: 'AAA222', proto: PROTO }])
  assert.equal(seen[0][0], 'https://tifa.thing.io.vn/api/online/phong')
  assert.deepEqual(seen[0][1]?.headers, { authorization: 'Bearer TK' })
  const web = onlineBackend({ base: 'https://tifa.thing.io.vn', token: null, fetchImpl: (async () => new Response('{}', { status: 401 })) as typeof fetch })
  assert.deepEqual(await web.rooms(), [])
})

test('lanNetBackend: bọc hub LAN, open mở WebSocket tới địa chỉ hub', async () => {
  const opened: string[] = []
  const n = lanNetBackend(
    { desktop: true, host: async () => ({ url: 'ws://127.0.0.1:1', addrs: ['10.0.0.2'] }), stopHost: async () => {}, rooms: async () => [], join: async () => 'ws://127.0.0.1:2', leave: async () => {} },
    async (u) => (opened.push(u), pair()[0]),
  )
  assert.equal(n.online, false)
  const h = await n.host('x')
  assert.deepEqual(h.addrs, ['10.0.0.2'])
  await h.open()
  await (await n.join('10.0.0.2'))()
  assert.deepEqual(opened, ['ws://127.0.0.1:1', 'ws://127.0.0.1:2'])
})

test('guiKetQuaOnline: gửi đúng thân và token; máy chủ cũ 404 thì im; từ chối thì nói lý do; mất mạng thử lại', async () => {
  const kq = { ma: 'ABC234', tran: 7, diem: [120, 110] as [number, number] }
  const goi: [string, RequestInit][] = []
  const voi = (...tra: (Response | Error)[]) => guiKetQuaOnline({ base: 'https://x.vn', token: 'tk', choMs: 0, fetchImpl: (async (u: string, i: RequestInit) => {
    goi.push([u, i])
    const r = tra.shift()!
    if (r instanceof Error) throw r
    return r
  }) as typeof fetch }, kq)
  assert.match(await voi(Response.json({ ok: true })), /đã vào/)
  assert.equal(goi[0][0], 'https://x.vn/api/online/ket-qua')
  assert.deepEqual(JSON.parse(goi[0][1].body as string), kq)
  assert.equal((goi[0][1].headers as Record<string, string>).authorization, 'Bearer tk')
  assert.equal(await voi(new Response('', { status: 404 })), '')
  assert.match(await voi(Response.json({ error: 'Trận chưa đủ giờ.' }, { status: 409 })), /chưa đủ giờ/)
  assert.match(await voi(new Error('mất'), Response.json({ ok: true })), /đã vào/)
  assert.match(await voi(new Error('a'), new Error('b'), new Error('c')), /Chưa gửi được/)
})
