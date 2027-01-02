// Ảnh chụp sân gọn (0.9.11, R220): chỉ gửi phần đổi so với ảnh mà máy khách báo đã có (`fr` trong thư 'in'), số thực
// làm tròn 0,2 mm — vừa một gói mạng thay cho ~5,7 KB. Mất gói nào cũng không sao: ảnh sau vẫn tính từ ảnh máy khách có.
//
// [u32 0x80000000 | độ dài JSON][JSON][đệm tới bội 2][Int16: số vật đổi, chỉ số từng vật, rồi số của chúng].
// Vật: robot (7 số), cờ rơi (7 số), bóng trên sân (3 số). Bit cao của u32 phân biệt với dạng cũ (snapshot.ts).
import type { PortValues } from '../ports.ts'
import { decode, type RobotSnap, type Snapshot } from './snapshot.ts'

const FLAG = 0x80000000
const POS = 5000
const ROT = 32767
/** Số ảnh gần nhất hai bên giữ làm mốc (3 s ở 30 lần/s). */
const KEEP = 90

type Item = { key: string; at: number; n: 3 | 7 }
type Head = Partial<Omit<Snapshot, 'nums' | 'robots' | 'ports'>> & { seed: number; frame: number; b: number; r?: (Partial<RobotSnap> | 0)[]; p?: (Partial<PortValues> | 0)[] }

/** Các vật trong `nums`, đúng thứ tự `capture` xếp. */
function items(robots: readonly { flag: boolean }[], balls: string): Item[] {
  const out: Item[] = []
  let at = 0
  const add = (key: string, n: 3 | 7) => {
    out.push({ key, at, n })
    at += n
  }
  robots.forEach((_, i) => add(`r${i}`, 7))
  robots.forEach((r, i) => r.flag && add(`c${i}`, 7))
  for (let i = 0; i < balls.length; i++) if (balls[i] === 'f') add(`b${i}`, 3)
  return out
}

/** Số nguyên gửi đi: quay giữ đủ 15 bit, robot và cờ tới 0,2 mm, bóng tới 1 mm (bóng nằm yên run nhẹ thì khỏi gửi lại). */
const q = (v: number, k: number, n: 3 | 7) => Math.max(-32767, Math.min(32767, n === 3 ? Math.round(v * 1000) * 5 : Math.round(v * (k < 3 ? POS : ROT))))
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const r3 = (v: number) => Math.round(v * 1000) / 1000
/** Cổng robot chỉ để vẽ (con lăn, cửa xả): 0,1 là đủ. */
const r1 = (p: PortValues) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 10) / 10 : v]))

/** Mỗi phần tử chỉ giữ trường đã đổi so với ảnh mốc; 0: y nguyên. Cả dãy y nguyên thì undefined. */
function diff(now: readonly object[], base: readonly object[] | undefined): (object | 0)[] | undefined {
  const r = now.map((x, i) => {
    const o = base?.[i] as Record<string, unknown> | undefined
    const d = Object.entries(x).filter(([k, v]) => !o || !same(v, o[k]))
    return d.length ? Object.fromEntries(d) : 0
  })
  return r.some((x) => x !== 0) ? r : undefined
}
const join = <T extends object>(base: readonly T[] | undefined, d: readonly (Partial<T> | 0)[] | undefined): T[] =>
  base ? base.map((x, i) => (d?.[i] ? { ...x, ...(d[i] as Partial<T>) } : x)) : ((d ?? []) as T[])
/** Trường luôn gửi: nhỏ, hoặc không được suy từ ảnh mốc. */
const ALWAYS = new Set(['seed', 'frame', 'at', 't', 'evFrom', 'events'])

export function pack(s: Snapshot, base: Snapshot | null): ArrayBuffer {
  const { nums, robots, ports, ...top } = s
  const head: Record<string, unknown> = { b: base?.frame ?? 0 }
  for (const [k, v] of Object.entries(top)) {
    if (ALWAYS.has(k) || !base || !same(v, (base as unknown as Record<string, unknown>)[k])) head[k] = k === 't' || k === 'at' ? r3(v as number) : v
  }
  const r = diff(robots, base?.robots)
  if (r) head.r = r
  const p = diff(ports.map(r1), base?.ports.map(r1))
  if (p) head.p = p
  const old = new Map(base ? items(base.robots, base.balls).map((it) => [it.key, it]) : [])
  const idx: number[] = []
  const val: number[] = []
  items(robots, s.balls).forEach((it, i) => {
    const o = old.get(it.key)
    const v = Array.from({ length: it.n }, (_, k) => q(nums[it.at + k], k, it.n))
    if (o && v.every((x, k) => x === q(base!.nums[o.at + k], k, it.n))) return
    idx.push(i)
    val.push(...v)
  })
  const json = new TextEncoder().encode(JSON.stringify(head))
  const off = 4 + json.length + (json.length % 2)
  const buf = new ArrayBuffer(off + 2 * (1 + idx.length + val.length))
  new DataView(buf).setUint32(0, (FLAG | json.length) >>> 0, true)
  new Uint8Array(buf, 4, json.length).set(json)
  new Int16Array(buf, off).set([idx.length, ...idx, ...val])
  return buf
}

function unpack(buf: ArrayBuffer, base: (frame: number) => Snapshot | undefined): Snapshot | null {
  try {
    const n = (new DataView(buf).getUint32(0, true) & ~FLAG) >>> 0
    const { b, r, p, ...top } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as Head
    const from = b ? base(b) : undefined
    if (b && (!from || from.seed !== top.seed)) return null
    const robots = join(from?.robots, r)
    const ports = join(from?.ports, p)
    const s = { ...from, ...top, robots, ports } as Snapshot
    const list = items(robots, s.balls)
    const nums = new Float32Array(list.reduce((a, it) => a + it.n, 0))
    const data = new Int16Array(buf, 4 + n + (n % 2))
    const count = data[0]
    const changed = new Map<number, number>()
    for (let k = 0, at = 1 + count; k < count; k++) {
      const i = data[1 + k]
      changed.set(i, at)
      at += list[i].n
    }
    const old = new Map(from ? items(from.robots, from.balls).map((it) => [it.key, it]) : [])
    for (let i = 0; i < list.length; i++) {
      const it = list[i]
      const at = changed.get(i)
      const o = old.get(it.key)
      if (at === undefined && !o) return null
      for (let k = 0; k < it.n; k++) nums[it.at + k] = at !== undefined ? data[at + k] / (k < 3 ? POS : ROT) : from!.nums[o!.at + k]
    }
    s.nums = nums
    return s
  } catch {
    return null
  }
}

/** Giữ ảnh gần đây theo số khung. */
class History {
  private readonly m = new Map<number, Snapshot>()
  get(frame: number): Snapshot | undefined {
    return this.m.get(frame)
  }
  add(s: Snapshot): void {
    this.m.set(s.frame, s)
    if (this.m.size > KEEP) this.m.delete(this.m.keys().next().value!)
  }
}

/** Máy chủ: gói ảnh theo ảnh mốc máy khách báo; máy khách bản cũ không báo (`fr` undefined) thì nơi gọi dùng dạng cũ. */
export class Packer {
  private readonly sent = new History()
  pack(s: Snapshot, fr: number): ArrayBuffer {
    const buf = pack(s, this.sent.get(fr) ?? null)
    this.sent.add(s)
    return buf
  }
}

/** Máy khách: đọc cả dạng gọn lẫn dạng cũ; `frame` / `events` để báo lại máy chủ. */
export class Unpacker {
  /** Ảnh mới nhất đã có (0: chưa có). */
  frame = 0
  /** Số dòng nhật ký đã có liền mạch từ đầu. */
  events = 0
  private readonly got = new History()
  read(buf: ArrayBuffer): Snapshot | null {
    if (buf.byteLength < 4) return null
    const packed = new DataView(buf).getUint32(0, true) >= FLAG
    const s = packed ? unpack(buf, (f) => this.got.get(f)) : decode(buf)
    if (!s) return null
    if (packed) this.got.add(s)
    if (s.frame > this.frame) this.frame = s.frame
    if (s.evFrom <= this.events) this.events = Math.max(this.events, s.evFrom + s.events.length)
    return s
  }
}
