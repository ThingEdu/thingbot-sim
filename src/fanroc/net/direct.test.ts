import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEAD_MS, directTransport } from './direct.ts'
import { pair, type Data } from './transport.ts'

const flush = async () => {
  for (let i = 0; i < 30; i++) await new Promise((r) => setTimeout(r, 0))
}

/** WebRTC giả: hai đầu gặp nhau qua mã trong sdp; `net.up` tắt thì gói trên kênh nhanh mất hết. */
function fakeRtc() {
  const net = { up: true, made: [] as RTCConfiguration[] }
  const offers = new Map<string, Pc>()
  class Chan {
    readyState = 'connecting'
    bufferedAmount = 0
    binaryType = ''
    peer: Chan | null = null
    onopen?: () => void
    onmessage?: (e: { data: Data }) => void
    onclose?: () => void
    send(d: Data) {
      if (net.up) queueMicrotask(() => this.peer?.onmessage?.({ data: d }))
    }
  }
  class Pc {
    connectionState = 'new'
    localDescription: { type: string; sdp: string } | null = null
    remoteDescription: unknown = null
    chan: Chan | null = null
    ondatachannel?: (e: { channel: Chan }) => void
    onicecandidate?: (e: { candidate: { toJSON(): unknown } | null }) => void
    onconnectionstatechange?: () => void
    createDataChannel() {
      return (this.chan = new Chan())
    }
    async createOffer() {
      return { type: 'offer', sdp: `o${offers.size}` }
    }
    async createAnswer() {
      return { type: 'answer', sdp: 'a' }
    }
    async setLocalDescription(d: { type: string; sdp: string }) {
      this.localDescription = d
      if (d.type === 'offer') offers.set(d.sdp, this)
      this.onicecandidate?.({ candidate: { toJSON: () => ({ candidate: d.type }) } })
    }
    async setRemoteDescription(d: { type: string; sdp: string }) {
      this.remoteDescription = d
      if (d.type !== 'offer') return
      const o = offers.get(d.sdp)!
      const c = new Chan()
      c.peer = o.chan
      o.chan!.peer = c
      this.ondatachannel?.({ channel: c })
      setTimeout(() => {
        for (const x of [c, o.chan!]) {
          x.readyState = 'open'
          x.onopen?.()
        }
      }, 0)
    }
    async addIceCandidate() {
      assert.ok(this.remoteDescription, 'ứng viên chỉ thêm sau khi có mô tả bên kia')
    }
    async getStats() {
      return new Map()
    }
    close() {
      this.connectionState = 'closed'
    }
  }
  return { net, make: (c: RTCConfiguration) => (net.made.push(c), new Pc() as unknown as RTCPeerConnection) }
}

async function two(o: { only?: 'turn' | 'tram' } = {}) {
  let clock = 0
  const now = () => clock
  const [a, b] = pair()
  const viaRelay: Data[] = []
  const raw = b.send
  b.send = (d) => (viaRelay.push(d), raw(d))
  const rtc = fakeRtc()
  const ice = async () => [{ urls: 'stun:x' }]
  const host = directTransport(a, { host: true, ice, make: rtc.make, now, ...o })
  const guest = directTransport(b, { host: false, ice, make: rtc.make, now, ...o })
  const got: Data[] = []
  host.onMessage = (d) => got.push(d)
  await flush()
  return { host, guest, got, viaRelay, rtc, a, b, pass: (ms: number) => (clock += ms) }
}

test('đi thẳng: cổng robot và ảnh đi kênh nhanh, thư phải tới nơi đi qua trạm', async () => {
  const s = await two()
  assert.equal(s.guest.route(), 'thang')
  s.viaRelay.length = 0
  s.guest.send('{"t":"in","ports":[]}')
  s.guest.send(new ArrayBuffer(4))
  assert.equal(s.viaRelay.length, 0)
  s.guest.send('{"t":"ready","on":true}')
  s.guest.sendSure!(new ArrayBuffer(8))
  assert.equal(s.viaRelay.length, 2)
  await flush()
  assert.equal(s.got.length, 4, 'chủ phòng nhận đủ, không thấy thư dàn xếp hay thư dò')
})

test('đi thẳng: kênh nhanh chết ⇒ tự về trạm, sống lại ⇒ tự quay lại', async () => {
  const s = await two()
  s.rtc.net.up = false
  s.pass(DEAD_MS + 1)
  assert.equal(s.guest.route(), 'tram')
  s.viaRelay.length = 0
  s.guest.send('{"t":"in","ports":[]}')
  assert.equal(s.viaRelay.length, 1)
  s.rtc.net.up = true
  s.pass(300)
  s.host.send('{"t":"pong","at":1}') // mỗi lần gửi kèm một thư dò
  s.guest.send('{"t":"in","ports":[]}')
  await flush()
  assert.equal(s.guest.route(), 'thang')
  assert.equal(s.host.route(), 'thang')
})

test('đi thẳng: ép TURN thì chỉ dùng trạm Cloudflare; ép trạm thì không dò; máy kia bản cũ thì ở lại trạm', async () => {
  const turn = await two({ only: 'turn' })
  assert.ok(turn.rtc.net.made.every((c) => c.iceTransportPolicy === 'relay'))
  const tram = await two({ only: 'tram' })
  assert.equal(tram.rtc.net.made.length, 0)
  assert.equal(tram.guest.route(), 'tram')
  const [a, b] = pair()
  const thay: Data[] = []
  a.onMessage = (d) => thay.push(d)
  const g = directTransport(b, { host: false, ice: async () => [], make: fakeRtc().make })
  await flush()
  g.send('{"t":"hello"}')
  await flush()
  assert.equal(g.route(), 'tram')
  assert.equal(thay[thay.length - 1], '{"t":"hello"}')
})
