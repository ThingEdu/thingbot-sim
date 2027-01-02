// Thi online đi thẳng (0.9.11, R221): hai máy vào phòng qua trạm /ws-online như cũ, rồi tự dò đường WebRTC cho phần cần
// nhanh (ảnh chụp sân, cổng robot, ping). Trình duyệt chọn theo thứ tự: nối thẳng → trạm TURN của Cloudflare. Chưa có
// hoặc đứt đường nhanh thì mọi thứ đi qua trạm /ws-online như bản trước, không phải làm gì thêm.
//
// Kênh nhanh không giữ thứ tự, không gửi lại: gói mất thì gói sau thay. Thư phải tới nơi (sẵn sàng, bắt đầu, hết trận,
// ảnh cuối trận) luôn đi qua trạm. Dàn xếp WebRTC là thư {t:'rtc'} qua trạm; máy bản cũ bỏ qua thư lạ ⇒ vẫn chơi được.
import type { Data, Transport } from './transport.ts'

/** Đường đang đi: thẳng, qua Cloudflare, hay qua máy chủ TiFa. */
export type Route = 'thang' | 'turn' | 'tram'

/** Không thấy gì trên kênh nhanh chừng này ms ⇒ tạm đi qua trạm. */
export const DEAD_MS = 800
const PROBE_MS = 250
/** Kênh nhanh còn đọng hơn chừng này byte ⇒ bỏ gói. */
const FAST_BACKLOG = 32 * 1024
/** Thư chữ được phép mất / tới lộn xộn. */
const FAST = /^\{"t":"(in|ping|pong)"/

type Signal = { t: 'rtc'; s: string; hi?: 1; sdp?: RTCSessionDescriptionInit; ice?: RTCIceCandidateInit }

export interface DirectOpts {
  /** Chủ phòng mở lời (offer) khi nghe máy khách chào. */
  host: boolean
  ice: () => Promise<RTCIceServer[]>
  /** Chỉ cho đi TURN (phép thử), hoặc tắt hẳn đường nhanh. */
  only?: 'turn' | 'tram' | null
  make?: (c: RTCConfiguration) => RTCPeerConnection
  now?: () => number
}

export function directTransport(relay: Transport, o: DirectOpts): Transport & { route(): Route } {
  const make = o.make ?? (typeof RTCPeerConnection === 'undefined' ? null : (c: RTCConfiguration) => new RTCPeerConnection(c))
  const now = o.now ?? (() => performance.now())
  let pc: RTCPeerConnection | null = null
  let fast: RTCDataChannel | null = null
  let sid = ''
  let heard = -Infinity
  let probed = -Infinity
  let viaTurn = false
  let closed = false
  let early: RTCIceCandidateInit[] = []

  const signal = (m: Omit<Signal, 't' | 's'>) => relay.send(JSON.stringify({ t: 'rtc', s: sid, ...m }))
  const drop = () => {
    const p = pc
    pc = null
    fast = null
    heard = -Infinity
    early = []
    p?.close()
  }
  const open = async (s: string): Promise<RTCPeerConnection | null> => {
    drop()
    sid = s
    const iceServers = await o.ice().catch(() => [])
    if (closed || sid !== s) return null
    const p = make!({ iceServers, ...(o.only === 'turn' ? { iceTransportPolicy: 'relay' } : {}) })
    pc = p
    p.onicecandidate = (e) => e.candidate && pc === p && signal({ ice: e.candidate.toJSON() })
    p.onconnectionstatechange = () => {
      if (pc !== p) return
      if (p.connectionState === 'connected') void xemDuong(p)
      else if (p.connectionState === 'failed') drop()
    }
    p.ondatachannel = (e) => attach(p, e.channel)
    return p
  }
  /** Đường trình duyệt chọn có qua TURN không (chỉ để hiện cho người dùng). */
  const xemDuong = async (p: RTCPeerConnection) => {
    const st = await p.getStats().catch(() => null)
    const all: Record<string, { type: string; selectedCandidatePairId?: string; localCandidateId?: string; remoteCandidateId?: string; candidateType?: string; state?: string; nominated?: boolean }> = {}
    st?.forEach((v: { id: string }) => (all[v.id] = v as never))
    const list = Object.values(all)
    const pair = all[list.find((v) => v.type === 'transport' && v.selectedCandidatePairId)?.selectedCandidatePairId ?? ''] ?? list.find((v) => v.type === 'candidate-pair' && v.nominated && v.state === 'succeeded')
    if (pc === p) viaTurn = [pair?.localCandidateId, pair?.remoteCandidateId].some((id) => all[id ?? '']?.candidateType === 'relay')
  }
  const attach = (p: RTCPeerConnection, c: RTCDataChannel) => {
    if (pc !== p) return
    fast = c
    c.binaryType = 'arraybuffer'
    c.onopen = () => probe(true)
    c.onmessage = (e) => {
      if (fast !== c) return
      heard = now()
      if (e.data !== '') t.onMessage?.(e.data as Data)
    }
    c.onclose = () => fast === c && drop()
  }
  const gui = (d: Data) => {
    try {
      fast?.send(d as string)
    } catch {} // kênh vừa đóng: gói sau đi qua trạm
  }
  const probe = (force = false) => {
    if (fast?.readyState !== 'open' || (!force && now() - probed < PROBE_MS)) return
    probed = now()
    gui('')
  }
  const alive = () => fast?.readyState === 'open' && now() - heard < DEAD_MS

  const onSignal = async (m: Signal) => {
    if (!make || o.only === 'tram') return
    try {
      if (m.hi && o.host) {
        const p = await open(m.s)
        if (!p) return
        attach(p, p.createDataChannel('nhanh', { ordered: false, maxRetransmits: 0 }))
        await p.setLocalDescription(await p.createOffer())
        signal({ sdp: { type: 'offer', sdp: p.localDescription!.sdp } })
        return
      }
      if (m.s !== sid) return
      if (m.ice) {
        if (pc?.remoteDescription) await pc.addIceCandidate(m.ice)
        else early.push(m.ice)
      } else if (m.sdp) {
        const cho = early
        const p = m.sdp.type === 'offer' ? await open(sid) : pc
        if (!p) return
        await p.setRemoteDescription(m.sdp)
        for (const c of [...cho, ...early.splice(0)]) await p.addIceCandidate(c)
        if (m.sdp.type !== 'offer') return
        await p.setLocalDescription(await p.createAnswer())
        signal({ sdp: { type: 'answer', sdp: p.localDescription!.sdp } })
      }
    } catch {
      drop() // dò hỏng: cứ đi qua trạm
    }
  }

  const t: Transport & { route(): Route } = {
    send(d) {
      probe()
      // Ảnh chụp và cổng robot đi kênh nhanh khi nó còn sống; gửi hỏng hay nghẽn thì bỏ, gói sau thay.
      if (alive() && (typeof d !== 'string' || FAST.test(d))) {
        if (fast!.bufferedAmount <= FAST_BACKLOG) gui(d)
        return
      }
      relay.send(d)
    },
    sendSure: (d) => relay.send(d),
    backlog: () => (alive() ? fast!.bufferedAmount : (relay.backlog?.() ?? 0)),
    close() {
      closed = true
      drop()
      relay.close()
    },
    route: () => (alive() ? (viaTurn ? 'turn' : 'thang') : 'tram'),
  }
  relay.onMessage = (d) => {
    if (typeof d === 'string' && d.startsWith('{"t":"rtc"')) {
      try {
        void onSignal(JSON.parse(d) as Signal)
      } catch {}
      return
    }
    t.onMessage?.(d)
  }
  relay.onClose = () => {
    drop()
    t.onClose?.()
  }
  if (!o.host && make && o.only !== 'tram') {
    sid = Math.random().toString(36).slice(2, 10)
    signal({ hi: 1 })
  }
  return t
}
