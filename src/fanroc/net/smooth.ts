// Thi qua mạng: làm mượt ở máy khách và nhịp gửi ở máy chủ (0.9.11, R218). Ảnh chụp tới lúc dày lúc thưa; vẽ ngay ảnh
// mới nhất thì hình đứng rồi nhảy. Máy khách giữ vài ảnh, vẽ chậm hơn máy chủ một chút (đủ che độ chập chờn đang đo
// được) và trộn vị trí giữa hai ảnh — cách UrSim Tre Việt và các game online làm. Không DOM, đồng hồ do nơi gọi đưa vào.
import type { GameSession } from '../game.ts'
import type { MatchEvent } from '../match.ts'
import { PHYSICS_DT } from '../world.ts'
import { Packer } from './pack.ts'
import { capture, encode, type Snapshot } from './snapshot.ts'

/** Khoảng vẽ chậm tối thiểu / tối đa so với ảnh tới nhanh nhất, s. */
const DELAY_MIN = 0.02
const DELAY_MAX = 0.2
/** Ảnh gần đây dùng để đo mạng, s. */
const WINDOW = 3
/** Hết ảnh thì robot đi tiếp theo đà tối đa chừng này rồi đứng, s. */
const COAST = 0.1
/** Vật dời xa hơn chừng này giữa hai ảnh là đổi chỗ (không phải chạy): không trộn, m. */
const JUMP = 0.5
/** Lệch hơn chừng này thì nhảy thẳng tới giờ đúng thay vì đuổi dần, s. */
const SNAP = 0.5

const POSE = 7
const lerp = (a: number, b: number, k: number) => a + (b - a) * k

/** Chỗ từng quả bóng 'field' trong `nums` (−1: không nằm trên sân). */
function ballAt(s: Snapshot): number[] {
  let k = (s.robots.length + s.robots.filter((r) => r.flag).length) * POSE
  return [...s.balls].map((c) => (c === 'f' ? (k += 3) - 3 : -1))
}

/** Trộn `n` số từ `i` (ảnh a) tới `j` (ảnh b) vào `out`; dời quá xa thì giữ a. */
function mix(out: Float32Array, a: Float32Array, i: number, b: Float32Array, j: number, k: number, rot: boolean): void {
  if (Math.hypot(b[j] - a[i], b[j + 1] - a[i + 1], b[j + 2] - a[i + 2]) > JUMP) return
  for (let c = 0; c < 3; c++) out[i + c] = lerp(a[i + c], b[j + c], k)
  if (!rot) return
  let dot = 0
  for (let c = 3; c < POSE; c++) dot += a[i + c] * b[j + c]
  const sign = dot < 0 ? -1 : 1
  let len = 0
  for (let c = 3; c < POSE; c++) {
    out[i + c] = lerp(a[i + c], b[j + c] * sign, k)
    len += out[i + c] ** 2
  }
  len = Math.sqrt(len) || 1
  for (let c = 3; c < POSE; c++) out[i + c] /= len
}

/** Ảnh `a` với vị trí trộn sang `b` (k = 0 → a, 1 → b, > 1 → robot đi tiếp theo đà). Trạng thái, điểm giữ của a. */
export function blend(a: Snapshot, b: Snapshot, k: number): Snapshot {
  if (a.seed !== b.seed || a.robots.length !== b.robots.length || a.balls.length !== b.balls.length) return a
  const nums = a.nums.slice()
  a.robots.forEach((_, i) => mix(nums, a.nums, i * POSE, b.nums, i * POSE, k, true))
  const m = Math.min(k, 1)
  let fa = a.robots.length * POSE
  let fb = fa
  a.robots.forEach((r, i) => {
    const s = b.robots[i]
    if (r.flag && s.flag) mix(nums, a.nums, fa, b.nums, fb, m, true)
    if (r.flag) fa += POSE
    if (s.flag) fb += POSE
  })
  const ia = ballAt(a)
  const ib = ballAt(b)
  ia.forEach((i, n) => i >= 0 && ib[n] >= 0 && mix(nums, a.nums, i, b.nums, ib[n], m, false))
  const robots = a.robots.map((r, i) => {
    const s = b.robots[i]
    return { ...r, extend: lerp(r.extend, s.extend, m), armFrac: lerp(r.armFrac, s.armFrac, m), swingFrac: lerp(r.swingFrac, s.swingFrac, m), hookDeg: lerp(r.hookDeg, s.hookDeg, m) }
  })
  return { ...a, robots, nums }
}

/** Máy khách: nhận ảnh chụp lúc nào cũng được, mỗi khung hỏi `take` ảnh để vẽ. */
export class SnapshotSmoother {
  private q: Snapshot[] = []
  private prev: Snapshot | null = null
  private cur: Snapshot | null = null
  /** Mỗi ảnh gần đây: giờ máy chủ − giờ máy này lúc nhận (càng lớn = tới càng nhanh). */
  private samples: { now: number; d: number }[] = []
  private play: number | null = null
  private last = 0
  /** Nhật ký của các ảnh đã qua mà chưa đưa ra. */
  private events: { from: number; list: MatchEvent[] } | null = null

  /** `now`: giây, đồng hồ máy này. Ảnh cũ hơn ảnh đã có thì bỏ. */
  push(s: Snapshot, now: number): void {
    const newest = this.q[this.q.length - 1] ?? this.cur
    if (newest) {
      const moc = s.at !== undefined && newest.at !== undefined
      if (s.seed !== newest.seed || (s.at === undefined) !== (newest.at === undefined) || (moc && newest.at! - s.at! > 1)) this.clear()
      else if (moc ? s.at! <= newest.at! : s.frame <= newest.frame) return
    }
    this.q.push(s)
    if (s.at === undefined) return
    this.samples.push({ now, d: s.at - now })
    while (this.samples.length && this.samples[0].now < now - WINDOW) this.samples.shift()
  }

  clear(): void {
    this.q = []
    this.prev = this.cur = null
    this.samples = []
    this.play = null
    this.events = null
  }

  /** Độ trễ vẽ đang dùng, s (ảnh tới nhanh nhất = 0). */
  delay(): number {
    const n = this.samples.length
    if (!n) return DELAY_MIN
    const best = Math.max(...this.samples.map((s) => s.d))
    const late = this.samples.map((s) => best - s.d).sort((a, b) => a - b)
    const span = this.samples[n - 1].d + this.samples[n - 1].now - this.samples[0].d - this.samples[0].now
    const gap = n > 1 ? span / (n - 1) : PHYSICS_DT
    return Math.min(DELAY_MAX, Math.max(DELAY_MIN, late[Math.min(n - 1, Math.floor(n * 0.95))] + gap + 0.004))
  }

  /** Hình đang phải đứng vì ảnh mới chưa tới (đã đi hết đà). */
  get waiting(): boolean {
    const at = (this.q[this.q.length - 1] ?? this.cur)?.at
    return at !== undefined && this.play !== null && this.play >= at + COAST - 1e-6
  }

  /** Ảnh để áp vào phiên gương ở giờ `now`; null khi chưa có gì mới để vẽ. */
  take(now: number): Snapshot | null {
    const newest = this.q[this.q.length - 1] ?? this.cur
    if (!newest) return null
    // Máy chủ bản cũ (không có mốc giờ): vẽ ngay ảnh mới nhất như trước.
    if (newest.at === undefined) {
      if (!this.q.length) return null
      for (const s of this.q) this.pass(s)
      this.q = []
      return this.out(this.cur!)
    }
    const dt = Math.max(0, now - this.last)
    this.last = now
    const best = Math.max(...this.samples.map((s) => s.d))
    const want = Math.min(now + best - this.delay(), newest.at + COAST)
    if (this.play === null || Math.abs(want - this.play) > SNAP) this.play = Math.max(want, this.cur?.at ?? -Infinity)
    else {
      // Đuổi giờ đúng bằng cách chạy nhanh / chậm hơn tối đa 15 %: không thấy khựng.
      const err = want - (this.play + dt)
      this.play = Math.min(this.play + dt + Math.max(-0.15 * dt, Math.min(0.15 * dt, err)), newest.at + COAST)
    }
    while (this.q.length && this.q[0].at! <= this.play) this.pass(this.q.shift()!)
    if (!this.cur) this.pass(this.q.shift()!)
    const a = this.cur!
    const b = this.q[0]
    if (b) return this.out(blend(a, b, Math.max(0, (this.play - a.at!) / (b.at! - a.at!))))
    // Hết ảnh: robot đi tiếp theo đà của hai ảnh cuối (bóng, tay đứng yên), trừ khi trận đã hết.
    const p = this.prev
    const on = this.play - a.at!
    if (!p || on <= 0 || a.phase === 'end') return this.out(a)
    const e = blend(p, a, 1 + on / (a.at! - p.at!))
    const nums = a.nums.slice()
    nums.set(e.nums.subarray(0, a.robots.length * POSE))
    return this.out({ ...a, nums })
  }

  private pass(s: Snapshot): void {
    this.prev = this.cur
    this.cur = s
    const e = this.events
    if (!e || s.evFrom < e.from || s.evFrom > e.from + e.list.length) this.events = { from: s.evFrom, list: [...s.events] }
    else e.list.splice(s.evFrom - e.from, Infinity, ...s.events)
  }

  /** Gắn nhật ký chưa đưa; không có gì mới thì nối vào cuối với danh sách rỗng. */
  private out(s: Snapshot): Snapshot {
    const e = this.events ?? { from: this.cur!.evFrom + this.cur!.events.length, list: [] }
    this.events = null
    return { ...s, evFrom: e.from, events: e.list }
  }
}

/** Máy chủ: sau mỗi lần sân chạy `steps` bước, trả gói cần gửi (null: chưa tới nhịp / đường nghẽn). */
export class SnapshotSender {
  private frame = 0
  private steps = 0
  private sentAt = -Infinity
  private sentEvents = 0
  private readonly packer = new Packer()

  /**
   * `every`: gửi mỗi chừng này bước vật lý (1 = 60 lần/s, 2 = 30 lần/s). `acked`: máy khách báo đang có gì ⇒ chỉ gửi phần
   * đổi, nhật ký tính từ dòng nó đã có (kênh nhanh được phép mất gói); null = máy khách bản cũ, dạng đầy đủ.
   */
  next(g: GameSession, steps: number, o: { every: number; ready: boolean; resync: boolean; acked?: { fr: number; ev: number } | null }): ArrayBuffer | null {
    this.steps += steps
    if (o.resync) {
      this.sentEvents = 0
      this.sentAt = -Infinity
    }
    const end = g.match.phase === 'end'
    // Ảnh cuối trận luôn gửi: điểm và còi hết giờ ở máy khách lấy từ đó.
    if (!end && (!o.ready || this.steps - this.sentAt < o.every)) return null
    this.sentAt = this.steps
    const s = capture(g, ++this.frame, o.acked?.ev ?? this.sentEvents, this.steps * PHYSICS_DT)
    const buf = o.acked ? this.packer.pack(s, o.acked.fr) : encode(s)
    this.sentEvents = g.match.events.length
    return buf
  }
}
