// Thi online (spec 2026-12-19-tifa-giai-dau-ao-online-design.md §4.3): cùng phòng chờ / trận như Thi qua mạng LAN,
// chỉ khác đường nối — WebSocket tới trạm chuyển `wss://tifa.thing.io.vn/ws-online` (kho riêng ThingEdu/tifa-server)
// thay cho hub LAN trên máy. Thư đầu tiên là lời chào {t:'mo'|'vao', token}; trạm trả {t:'ok', ma} rồi chuyển nguyên
// như hub LAN (HostRoom / GuestRoom giữ nguyên). Phải đăng nhập Thing Notebook; kết quả trận online không vào giải,
// chỉ vào bảng xếp hạng luyện tập của máy chủ (guiKetQuaOnline).
import type { Transport } from './transport.ts'
import { wsTransport } from './transport.ts'
import type { LanBackend, LanRoom } from './backend.ts'
import { PROTO } from './room.ts'
import { directTransport, type DirectOpts } from './direct.ts'

/** Đường nối chung cho màn phòng chờ: LAN (hub trên máy) hoặc online (trạm chuyển trên máy chủ). */
export interface NetBackend {
  readonly desktop: boolean
  readonly online: boolean
  /** Mở phòng: `open()` cho đường truyền của chủ phòng; `addrs` là địa chỉ / mã phòng để bạn nhập. */
  host(name: string): Promise<{ open: () => Promise<Transport>; addrs: string[] }>
  stopHost(): Promise<void>
  rooms(): Promise<LanRoom[]>
  /** Vào phòng: trả hàm mở đường truyền (gọi lại được khi nối lại). */
  join(addr: string): Promise<() => Promise<Transport>>
  leave(): Promise<void>
}

export function lanNetBackend(b: LanBackend, open: (url: string) => Promise<Transport> = wsTransport): NetBackend {
  return {
    desktop: b.desktop,
    online: false,
    async host(name) {
      const { url, addrs } = await b.host(name)
      return { open: () => open(url), addrs }
    },
    stopHost: () => b.stopHost(),
    rooms: () => b.rooms(),
    async join(addr) {
      const url = await b.join(addr)
      return () => open(url)
    },
    leave: () => b.leave(),
  }
}

/** https://máy-chủ → wss://máy-chủ/ws-online. */
export function onlineWsUrl(base: string): string {
  const u = new URL(base)
  u.protocol = u.protocol === 'http:' ? 'ws:' : 'wss:'
  u.pathname = '/ws-online'
  u.search = ''
  return u.toString()
}

/** Mã phòng 6 ký tự (bỏ chữ dễ nhầm), gõ thường hay có cách cũng nhận. */
export function chuanMa(s: string): string {
  return s.replace(/[\s-]/g, '').toUpperCase()
}

const LOI: Record<string, string> = {
  chua: 'Cần đăng nhập Thing Notebook để thi online.',
  'khac-may': 'Tài khoản đã đăng nhập ở máy khác.',
  day: 'Phòng đã đủ hai máy.',
}

/** Chào trạm trên đường truyền vừa mở: xong khi trạm trả `ok` (trả mã phòng), lỗi khi `loi` / đóng / quá giờ. */
export function chao(t: Transport, hello: Record<string, unknown>, timeoutMs = 8000): Promise<{ ma: string; ten: string }> {
  return new Promise((ok, fail) => {
    let xong = false
    const het = (e: Error | null, v?: { ma: string; ten: string }) => {
      if (xong) return
      xong = true
      clearTimeout(timer)
      t.onMessage = undefined
      t.onClose = undefined
      if (e) {
        t.close()
        fail(e)
      } else ok(v!)
    }
    const timer = setTimeout(() => het(new Error('Máy chủ không trả lời.')), timeoutMs)
    t.onMessage = (d) => {
      let m: { t?: string; ma?: string; ten?: string; why?: string; error?: string } | null = null
      try {
        m = typeof d === 'string' ? JSON.parse(d) : null
      } catch {}
      if (m?.t === 'ok' && typeof m.ma === 'string') het(null, { ma: m.ma, ten: String(m.ten ?? '') })
      else if (m?.t === 'loi') het(new Error(LOI[m.why ?? ''] ?? m.error ?? 'Máy chủ từ chối.'))
      else het(new Error('Máy chủ trả lời lạ.'))
    }
    t.onClose = () => het(new Error('Mất nối với máy chủ.'))
    t.send(JSON.stringify(hello))
  })
}

/**
 * Hết trận online: máy chủ phòng gửi điểm hai đội [Đỏ, Xanh] cho Bảng xếp hạng (máy chủ tự biết hai tài khoản của phòng).
 * Trả câu báo cho thẻ kết quả; máy chủ bản cũ (404) thì không báo gì. Mất mạng thì thử lại hai lần.
 */
export async function guiKetQuaOnline(o: { base: string; token: string | null; fetchImpl?: typeof fetch; choMs?: number }, kq: { ma: string; tran: number; diem: [number, number] }): Promise<string> {
  const f = o.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a))
  for (let lan = 0; ; lan++) {
    try {
      const r = await f(new URL('/api/online/ket-qua', o.base).toString(), {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(o.token ? { authorization: `Bearer ${o.token}` } : {}) },
        credentials: 'same-origin',
        body: JSON.stringify(kq),
        signal: AbortSignal.timeout(8000),
      })
      if (r.ok) return 'Điểm trận đã vào Bảng xếp hạng'
      if (r.status === 404) return ''
      if (r.status < 500) return `Trận chưa vào Bảng xếp hạng: ${((await r.json().catch(() => ({}))) as { error?: string }).error ?? 'máy chủ từ chối.'}`
    } catch { /* mất mạng: thử lại */ }
    if (lan >= 2) return 'Chưa gửi được điểm lên Bảng xếp hạng (mất mạng)'
    await new Promise((ok) => setTimeout(ok, o.choMs ?? 3000))
  }
}

export interface OnlineOpts {
  base: string
  /** Token Bearer của Thing Notebook (bản cài); null = dùng cookie cổng (bản web cùng nguồn). */
  token: string | null
  open?: (url: string) => Promise<Transport>
  fetchImpl?: typeof fetch
  /** Dò đường đi thẳng / TURN (direct.ts); phép thử ép đường hoặc thay WebRTC. */
  direct?: Pick<DirectOpts, 'only' | 'make'>
}

/** Máy chủ chưa có API cấp đường (bản cũ) hoặc chưa đặt khoá TURN: vẫn dò nối thẳng bằng STUN miễn phí. */
export const STUN: RTCIceServer[] = [{ urls: 'stun:stun.cloudflare.com:3478' }]

export function onlineBackend(o: OnlineOpts): NetBackend {
  const url = onlineWsUrl(o.base)
  const open = o.open ?? ((u: string) => wsTransport(u, 8000))
  const f = o.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a))
  const tok = o.token ? { token: o.token } : {}
  /** Khoá TURN dùng tạm do máy chủ TiFa xin Cloudflare; khoá gốc không bao giờ xuống máy. */
  const ice = async (): Promise<RTCIceServer[]> => {
    try {
      const r = await f(new URL('/api/online/ice', o.base).toString(), {
        headers: o.token ? { authorization: `Bearer ${o.token}` } : {},
        credentials: 'same-origin',
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      })
      const { iceServers } = (r.ok ? await r.json() : {}) as { iceServers?: RTCIceServer[] }
      return Array.isArray(iceServers) && iceServers.length ? iceServers : STUN
    } catch {
      return STUN
    }
  }
  const di = (t: Transport, host: boolean) => directTransport(t, { host, ice, ...o.direct })
  return {
    desktop: true,
    online: true,
    async host(name) {
      const t = await open(url)
      const { ma } = await chao(t, { t: 'mo', ten: name, proto: PROTO, ...tok })
      let first: Transport | null = t
      return {
        addrs: [ma],
        open: async () => {
          if (!first) throw new Error('Phòng đã đóng.')
          const x = first
          first = null
          return di(x, true)
        },
      }
    },
    stopHost: async () => {},
    async rooms() {
      const r = await f(new URL('/api/online/phong', o.base).toString(), {
        headers: o.token ? { authorization: `Bearer ${o.token}` } : {},
        credentials: 'same-origin',
        cache: 'no-store',
      })
      if (!r.ok) return []
      const ds = (await r.json()) as { ma: string; ten: string; proto?: number }[]
      return ds.map((p) => ({ name: p.ten, addr: p.ma, proto: p.proto ?? 0 }))
    },
    async join(addr) {
      const ma = chuanMa(addr)
      if (!/^[A-Z0-9]{6}$/.test(ma)) throw new Error('Mã phòng gồm 6 chữ / số.')
      return async () => {
        const t = await open(url)
        await chao(t, { t: 'vao', ma, ...tok })
        return di(t, false)
      }
    },
    leave: async () => {},
  }
}
