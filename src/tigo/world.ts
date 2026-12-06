// Thế giới vật lý 2D của TiGO: robot ThingCore 2 bánh, tường, vật phẩm đẩy được, càng thụ động. Thuần — không DOM,
// không three.js: chạy y hệt trong trình duyệt và trong phép thử Node (lời giải mẫu của 10 bài được chạy thật ở đây).
//
// Mô hình (cố ý đơn giản, đủ để dạy):
// - Động cơ TT: lệnh −100…100 qua vùng chết 20 % (như TiFa, src/fanroc/robot.ts `ttFraction`), tốc độ mặt bánh tối
//   đa V_MAX, giới hạn gia tốc A_MAX (xe cần quãng phanh). Đế vi sai: ω = (vL − vR) / track.
// - Robot là hình chữ nhật (khung + càng) không đi xuyên tường; vật phẩm là hình tròn, bị thân xe đẩy ra, bị tường chặn;
//   vật kẹt giữa xe và tường thì xe bị đẩy lùi lại (xe "đâm").
// - Càng trước ôm vật khi xe tiến / quay, nhả khi xe lùi; nạng sau ôm dầm khi xe lùi, nhả khi xe tiến (robots.ts).
import { ARENAS, BEAM_TARGETS, floorIr, inRect, LAB_SLOTS, RFG_ZONES, type Arena, type ArenaId, type Pose, type Pt, type Rect } from './field.ts'
import { ROBOTS, type RobotId, type RobotTemplate, type Tool } from './robots.ts'
import { Phys3D, physicsReady } from './phys3d.ts'

/** Tốc độ mặt bánh khi lệnh 100 %, mm/s (động cơ TT + bánh 65 mm, pin 2 × 18650). */
export const V_MAX = 400
/** Động cơ TT không quay dưới 20 % (vùng chết). */
export const DEAD_ZONE = 20
/** Gia tốc tối đa của bánh, mm/s². */
export const A_MAX = 1600
/** Bước vật lý tối đa, s. */
export const SUB_DT = 0.004
/** Xe coi là đang tiến / lùi khi |v| vượt ngưỡng này (mm/s). */
const MOVE_EPS = 8
/** Siêu âm đo tối đa (cm). */
export const SONAR_MAX_CM = 400

export type ItemKind = 'sample' | 'kit' | 'pat' | 'beam' | 'box'
export type PatColor = 'r' | 'g' | 'y'

export interface Item {
  id: string
  kind: ItemKind
  x: number
  y: number
  /** Bán kính va chạm. */
  r: number
  /** Bệnh nhân: màu. */
  color?: PatColor
  /** Dầm: trục dài (độ, 0 = dọc theo y, 90 = ngang), dài `len`. */
  a?: number
  len?: number
  /** Đang nằm trong càng của robot nào (chỉ số), null = tự do. */
  heldBy: number | null
}

interface Hold {
  item: Item
  /** Toạ độ trong hệ xe: a tới trước, b sang phải. */
  a: number
  b: number
  /** Dầm nằm dọc theo hướng xe (kẹp bên) thay vì ngang xe. */
  along?: boolean
}

export interface RobotState {
  tpl: RobotTemplate
  x: number
  y: number
  th: number
  /** Tốc độ thật của bánh trái / phải, mm/s. */
  vL: number
  vR: number
  /** Lệnh động cơ đang nhận (−100…100). */
  cmdL: number
  cmdR: number
  front: Hold[]
  rear: Hold[]
  /** Kẹp bên trái (servo). */
  side: Hold[]
  /** Góc servo SG90 ở IO7 (độ), null = chưa điều khiển (tay móc giữ nguyên). */
  servo: number | null
  /** Quãng đã đi (mm), góc đã quay (độ, cộng dồn trị tuyệt đối). */
  travelled: number
  turned: number
  /** Số lần đâm (mới chạm tường / vật kẹt), đang đè vào vật cản. */
  bumps: number
  touching: boolean
  /** Nút Start (SW) trên mạch đang được giữ. */
  pressed: boolean
  /** Hệ số sức mạnh riêng của bánh trái / phải (1 = chuẩn) và dao động sàn hiện tại (sai số thật). */
  gainL: number
  gainR: number
  floorL: number
  floorR: number
  floorT: number
}

export interface Sensors {
  /** Số đọc của mắt hồng ngoại theo chân analog (IO4, IO3, IO1, IO0). */
  ir: Partial<Record<number, number>>
  /** Siêu âm, cm (số nguyên như thư viện Ultrasonic), hoặc null khi robot không có. */
  sonarCm: number | null
}

export interface RobotSpec {
  robot: RobotId
  pose?: Pose
}

export interface WorldOpts {
  arena: ArenaId
  robots: RobotSpec[]
  /** Vật phẩm: 'rfg' = đủ bộ đề RFG; 'samples' = chỉ 3 mẫu; 'kits' = 10 hộp thuốc trong khay; mảng = tự đặt. */
  items?: 'rfg' | 'rfg-san' | 'samples' | 'kits' | 'none' | Item[]
  /**
   * Sai số thật (robot ThingCore không có encoder): mỗi bánh mạnh / yếu khác nhau vài %, pin yếu dần theo thời gian,
   * mặt sàn làm tốc độ dao động. Cùng seed ⇒ cùng kết quả (phép thử lặp lại được). Bỏ trống = robot "hoàn hảo".
   */
  noise?: { seed: number; level?: number }
  /**
   * Động cơ vật lý: '3d' = Rapier 3D thật (như TiFa: vật có khối lượng, ma sát, va chạm thật; cần `await initPhysics()`
   * trước); 'phang' = mô hình phẳng đơn giản cũ. Mặc định '3d' khi Rapier đã nạp, không thì 'phang'.
   */
  engine?: '3d' | 'phang'
}

/** Số giả ngẫu nhiên có seed (mulberry32), 0…1. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Mức sai số mặc định (level 1): lệch 2 bánh tới ±4 %, pin tụt 8 % sau 2 phút, sàn dao động ±6 %. */
export const NOISE = { wheel: 0.04, battery: 0.08, floor: 0.06, floorPeriod: 0.25 }

export const fwd = (th: number): Pt => ({ x: Math.sin(th), y: -Math.cos(th) })
export const right = (th: number): Pt => ({ x: Math.cos(th), y: Math.sin(th) })

/** Mô hình động cơ TT: lệnh −100…100 → phần tốc độ −1…1, có vùng chết. */
export function ttFraction(cmd: number): number {
  const a = Math.min(100, Math.abs(cmd))
  if (a < DEAD_ZONE) return 0
  return (Math.sign(cmd) * (a - DEAD_ZONE)) / (100 - DEAD_ZONE)
}

const item = (id: string, kind: ItemKind, x: number, y: number, r: number, extra: Partial<Item> = {}): Item => ({ id, kind, x, y, r, heldBy: null, ...extra })

/** Bộ vật phẩm RFG (vị trí cố định kiểu Junior). Hộp thuốc và dầm nạp sẵn vào càng robot khi tạo thế giới. */
export function rfgItems(): Item[] {
  const out: Item[] = []
  ;[960, 1020, 1080].forEach((y, i) => out.push(item(`s${i}`, 'sample', 110, y, 28)))
  for (let i = 0; i < 10; i++) out.push(item(`k${i}`, 'kit', -100, -100, 13))
  ;[280, 360, 440, 520].forEach((y, i) => {
    out.push(item(`pg${i}`, 'pat', 1041, y, 10, { color: 'g' }))
    out.push(item(`pr${i}`, 'pat', 60, y, 10, { color: 'r' }))
  })
  ;[320, 480].forEach((y, i) => {
    out.push(item(`py${i}`, 'pat', 1121, y, 10, { color: 'y' }))
    out.push(item(`py${i + 2}`, 'pat', 140, y, 10, { color: 'y' }))
  })
  // luật V11: dầm lớn 280 × 60 × 20 và dầm nhỏ 250 × 60 × 20, cả hai xuất phát trong vùng xuất phát (nạp sẵn lên robot)
  out.push(item('bA', 'beam', -100, -100, 14, { a: 0, len: 280 }))
  out.push(item('bB', 'beam', -100, -100, 14, { a: 0, len: 250 }))
  return out
}

/**
 * Bộ RFG với dầm không nạp sẵn: dầm nhỏ nằm dọc trong vùng xuất phát, sát tường dưới, tâm x = `beamX` (robot đẩy nó sau
 * khi lược xong mẫu); dầm lớn để ngoài sân. Hộp thuốc vẫn nạp sẵn lên khay ủi nếu có.
 */
export function rfgSanItems(beamX = 760): Item[] {
  const out = rfgItems()
  Object.assign(out.find((i) => i.id === 'bB')!, { x: beamX, y: 1015, a: 0 })
  Object.assign(out.find((i) => i.id === 'bA')!, { x: -500, y: -500 })
  return out
}

export class TigoWorld {
  readonly arena: Arena
  readonly robots: RobotState[]
  readonly items: Item[]
  t = 0
  /** Mức sai số (0 = hoàn hảo). */
  readonly noise: number
  private rand: () => number
  /** Lõi Rapier khi chạy vật lý 3D thật, null = mô hình phẳng. */
  readonly phys: Phys3D | null = null

  constructor(opts: WorldOpts) {
    this.arena = ARENAS[opts.arena]
    this.noise = opts.noise ? (opts.noise.level ?? 1) : 0
    this.rand = rng(opts.noise?.seed ?? 1)
    const pm = (k: number) => 1 + (this.rand() * 2 - 1) * k * this.noise
    this.robots = opts.robots.map((spec, i) => {
      const tpl = ROBOTS[spec.robot]
      const pose = spec.pose ?? this.arena.starts[i] ?? this.arena.starts[0]
      return {
        tpl, x: pose.x, y: pose.y, th: pose.th, vL: 0, vR: 0, cmdL: 0, cmdR: 0, front: [], rear: [], side: [], servo: null, travelled: 0, turned: 0, bumps: 0, touching: false, pressed: false,
        gainL: pm(NOISE.wheel), gainR: pm(NOISE.wheel), floorL: 1, floorR: 1, floorT: 0,
      }
    })
    const items = opts.items ?? 'none'
    if (Array.isArray(items)) this.items = items.map((i) => ({ ...i }))
    else if (items === 'rfg') this.items = rfgItems()
    else if (items === 'rfg-san') this.items = rfgSanItems()
    else if (items === 'samples') this.items = rfgItems().filter((i) => i.kind === 'sample')
    else if (items === 'kits') this.items = rfgItems().filter((i) => i.kind === 'kit')
    else this.items = []
    const engine = opts.engine ?? (physicsReady() ? '3d' : 'phang')
    if (engine === '3d') this.phys = new Phys3D(this.solids(), this.robots, this.items)
    this.preload()
  }

  get engine(): '3d' | 'phang' {
    return this.phys ? '3d' : 'phang'
  }

  /** Vật vào càng / kẹp (cập nhật vật lý 3D). */
  private grab(r: RobotState, idx: number, h: Hold): void {
    h.item.heldBy = idx
    this.phys?.attach(idx, h.item, h.a, h.b, h.along)
  }

  /** Nhả hết vật trong một càng. */
  private drop(list: Hold[]): void {
    for (const h of list) {
      h.item.heldBy = null
      this.phys?.detach(h.item)
    }
  }

  /** Nạp sẵn: hộp thuốc vào khay ủi, dầm lớn vào kẹp bên, các dầm còn lại vào càng sau (theo thứ tự robot). */
  private preload(): void {
    const kits = this.items.filter((i) => i.kind === 'kit')
    // chỉ nạp dầm chưa đặt lên sân
    const beams = this.items.filter((i) => i.kind === 'beam' && i.x < -50 && i.x > -200)
    this.robots.forEach((r, idx) => {
      if (r.tpl.side?.kind === 'clamp') {
        const b = beams.shift()
        if (b) {
          const h: Hold = { item: b, ...this.sideSlot(r), along: true }
          r.side.push(h)
          this.grab(r, idx, h)
          this.place(r)
        }
      }
    })
    this.robots.forEach((r, idx) => {
      if (r.tpl.front?.kind === 'plow') {
        // làn giữa 6 hộp, hai làn bên mỗi làn 2 hộp
        kits.splice(0).forEach((k, j) => this.hold(r, idx, 'front', k, j < 6 ? 0 : j < 8 ? -60 : 60))
      }
      if (r.tpl.rear) {
        const b = beams.shift()
        if (b) this.hold(r, idx, 'rear', b)
      }
    })
    // Hộp / dầm không robot nào ôm: cất ra ngoài sân (không tính điểm).
    for (const i of this.items) if (i.heldBy === null && i.x < 0) i.x = i.y = -500
  }

  // ---------- càng ----------
  /** Chỗ của vật thứ n trong càng (hệ xe), hoặc null khi càng đã đầy. */
  private slot(r: RobotState, tool: Tool, side: 'front' | 'rear', it: Item, b0: number): { a: number; b: number } | null {
    if (side === 'rear') return { a: this.rearA(r), b: 0 }
    const laneW = tool.width / tool.lanes
    const lane = Math.max(0, Math.min(tool.lanes - 1, Math.floor((b0 + tool.width / 2) / laneW)))
    const centre = -tool.width / 2 + laneW * (lane + 0.5)
    const d = it.r * 2
    const cols = Math.max(1, Math.floor(laneW / d))
    const inLane = r.front.filter((h) => Math.abs(h.b - centre) < laneW / 2).length
    const col = inLane % cols
    const row = Math.floor(inLane / cols)
    const a = r.tpl.l / 2 + it.r + 2 + row * d
    // hàng đầu luôn ôm được (vật to hơn ngăn thì lòi ra ngoài, như đĩa mẫu Ø56 trong lược sâu 40); hàng sau phải còn chỗ
    if (row > 0 && a + it.r > r.tpl.l / 2 + tool.depth + it.r * 0.6) return null
    return { a, b: centre + (col - (cols - 1) / 2) * d }
  }

  /** Dầm trong càng sau: nằm trong nạng chữ U, hoặc tựa sau tấm đẩy phẳng. */
  private rearA(r: RobotState): number {
    const t = r.tpl.rear
    return t?.kind === 'plate' ? -(r.tpl.l / 2 + t.depth + 10) : -(r.tpl.l / 2 + 20)
  }

  /** Dầm trong kẹp bên trái: giữa hông xe, áp sát tấm kẹp. */
  private sideSlot(r: RobotState): { a: number; b: number } {
    return { a: 0, b: -(r.tpl.w / 2 + (r.tpl.side?.depth ?? 0) + 10) }
  }

  /** Đặt góc servo SG90 (IO7) của robot i; null = thả. */
  servo(i: number, deg: number | null): void {
    this.robots[i].servo = deg
  }

  private hold(r: RobotState, idx: number, side: 'front' | 'rear', it: Item, b0 = 0): boolean {
    const tool = side === 'front' ? r.tpl.front : r.tpl.rear
    if (!tool) return false
    const s = this.slot(r, tool, side, it, b0)
    if (!s) return false
    const h: Hold = { item: it, ...s }
    ;(side === 'front' ? r.front : r.rear).push(h)
    this.grab(r, idx, h)
    this.place(r)
    return true
  }

  private place(r: RobotState): void {
    const f = fwd(r.th)
    const s = right(r.th)
    for (const h of [...r.front, ...r.rear, ...r.side]) {
      h.item.x = r.x + f.x * h.a + s.x * h.b
      h.item.y = r.y + f.y * h.a + s.y * h.b
      if (h.item.kind === 'beam') h.item.a = ((((r.th * 180) / Math.PI + (h.along ? 0 : 90)) % 180) + 180) % 180
    }
  }

  /** Toạ độ của p trong hệ xe. */
  private local(r: RobotState, p: Pt): { a: number; b: number } {
    const dx = p.x - r.x
    const dy = p.y - r.y
    const f = fwd(r.th)
    const s = right(r.th)
    return { a: dx * f.x + dy * f.y, b: dx * s.x + dy * s.y }
  }

  private tools(r: RobotState, idx: number, v: number, w: number): void {
    const front = r.tpl.front
    if (front) {
      if (v < -MOVE_EPS) {
        this.drop(r.front)
        r.front = []
      } else if (v > MOVE_EPS || Math.abs(w) > 0.05) {
        for (const it of this.items) {
          if (it.heldBy !== null || it.kind === 'beam') continue
          const p = this.local(r, it)
          if (p.a >= r.tpl.l / 2 && p.a <= r.tpl.l / 2 + front.depth && Math.abs(p.b) <= front.width / 2) {
            const s = this.slot(r, front, 'front', it, p.b)
            if (s) {
              const h: Hold = { item: it, ...s }
              r.front.push(h)
              this.grab(r, idx, h)
            }
          }
        }
      }
    }
    const rear = r.tpl.rear
    if (rear) {
      if (v > MOVE_EPS) {
        this.drop(r.rear)
        r.rear = []
      } else if (v < -MOVE_EPS && r.rear.length === 0) {
        for (const it of this.items) {
          if (it.heldBy !== null || it.kind !== 'beam') continue
          const p = this.local(r, it)
          if (p.a <= -r.tpl.l / 2 && p.a >= -(r.tpl.l / 2 + Math.max(rear.depth, 30) + 15) && Math.abs(p.b) <= rear.width / 2) {
            const h: Hold = { item: it, a: this.rearA(r), b: 0 }
            r.rear.push(h)
            this.grab(r, idx, h)
            break
          }
        }
      }
    }
    const side = r.tpl.side
    if (side && r.servo !== null && r.servo >= (side.openDeg ?? 60) && r.side.length) {
      this.drop(r.side)
      r.side = []
    }
  }

  // ---------- va chạm ----------
  /** Hình bao của robot dùng để chặn tường: khung, càng trước, càng sau — mỗi phần một hình chữ nhật (4 góc). */
  parts(r: RobotState): Pt[][] {
    const f = fwd(r.th)
    const s = right(r.th)
    const box = (a0: number, a1: number, hw: number): Pt[] =>
      ([[a1, -hw], [a1, hw], [a0, hw], [a0, -hw]] as const).map(([a, b]) => ({ x: r.x + f.x * a + s.x * b, y: r.y + f.y * a + s.y * b }))
    const hl = r.tpl.l / 2
    const out = [box(-hl, hl, r.tpl.w / 2)]
    if (r.tpl.front) out.push(box(hl - 1, hl + r.tpl.front.depth, r.tpl.front.width / 2))
    if (r.tpl.rear) out.push(box(-(hl + r.tpl.rear.depth), -hl + 1, r.tpl.rear.width / 2))
    const sd = r.tpl.side
    if (sd) {
      const b1 = -r.tpl.w / 2 + 1
      const b0 = -(r.tpl.w / 2 + sd.depth)
      out.push(([[sd.width / 2, b0], [sd.width / 2, b1], [-sd.width / 2, b1], [-sd.width / 2, b0]] as const).map(([a, b]) => ({ x: r.x + f.x * a + s.x * b, y: r.y + f.y * a + s.y * b })))
    }
    return out
  }

  /** Thân khung (không gồm càng): 4 góc. */
  body(r: RobotState): Pt[] {
    const f = fwd(r.th)
    const s = right(r.th)
    const hl = r.tpl.l / 2
    const hw = r.tpl.w / 2
    return ([[hl, -hw], [hl, hw], [-hl, hw], [-hl, -hw]] as const).map(([a, b]) => ({ x: r.x + f.x * a + s.x * b, y: r.y + f.y * a + s.y * b }))
  }

  private solids(): Rect[] {
    const { w, h } = this.arena
    const T = 200
    return [{ x: -T, y: -T, w: w + 2 * T, h: T }, { x: -T, y: h, w: w + 2 * T, h: T }, { x: -T, y: 0, w: T, h }, { x: w, y: 0, w: T, h }, ...this.arena.walls]
  }

  /** Vector đẩy tối thiểu (SAT) để đa giác lồi `poly` ra khỏi hình chữ nhật `r`, hoặc null khi không chạm. */
  private mtv(poly: Pt[], r: Rect): Pt | null {
    const rp: Pt[] = [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }]
    const axes: Pt[] = [{ x: 1, y: 0 }, { x: 0, y: 1 }]
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]
      const b = poly[(i + 1) % poly.length]
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
      axes.push({ x: -(b.y - a.y) / len, y: (b.x - a.x) / len })
    }
    let best: Pt | null = null
    let bestD = Infinity
    for (const ax of axes) {
      const proj = (ps: Pt[]) => {
        let lo = Infinity
        let hi = -Infinity
        for (const p of ps) {
          const d = p.x * ax.x + p.y * ax.y
          lo = Math.min(lo, d)
          hi = Math.max(hi, d)
        }
        return [lo, hi]
      }
      const [a0, a1] = proj(poly)
      const [b0, b1] = proj(rp)
      const o = Math.min(a1, b1) - Math.max(a0, b0)
      if (o <= 0) return null
      if (o < bestD) {
        bestD = o
        // đẩy poly về phía tâm nó so với tâm rect
        const ca = (a0 + a1) / 2
        const cb = (b0 + b1) / 2
        const sgn = ca < cb ? -1 : 1
        best = { x: ax.x * o * sgn, y: ax.y * o * sgn }
      }
    }
    return best
  }

  /** Đẩy robot ra khỏi tường; trả về có chạm hay không. */
  private wallRobot(r: RobotState): boolean {
    let hit = false
    for (let k = 0; k < 3; k++) {
      let moved = false
      for (const s of this.solids())
        for (const part of this.parts(r)) {
          const m = this.mtv(part, s)
          if (m) {
            r.x += m.x
            r.y += m.y
            hit = moved = true
          }
        }
      if (!moved) break
    }
    return hit
  }

  /** Điểm gần nhất trên đa giác lồi tới p và p có nằm trong không. */
  private circlePoly(c: Pt, rad: number, poly: Pt[]): Pt | null {
    let inside = true
    let best = Infinity
    let push: Pt = { x: 0, y: 0 }
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]
      const b = poly[(i + 1) % poly.length]
      const ex = b.x - a.x
      const ey = b.y - a.y
      const len2 = ex * ex + ey * ey
      const t = Math.max(0, Math.min(1, ((c.x - a.x) * ex + (c.y - a.y) * ey) / len2))
      const qx = a.x + t * ex
      const qy = a.y + t * ey
      const d = Math.hypot(c.x - qx, c.y - qy)
      // pháp tuyến ngoài của cạnh (đa giác theo chiều kim đồng hồ trên màn hình: hull/body sinh ra như vậy)
      const nx = ey / Math.sqrt(len2)
      const ny = -ex / Math.sqrt(len2)
      const side = (c.x - a.x) * nx + (c.y - a.y) * ny
      if (side > 0) inside = false
      if (d < best) {
        best = d
        push = d > 1e-9 ? { x: (c.x - qx) / d, y: (c.y - qy) / d } : { x: nx, y: ny }
      }
    }
    if (inside) return this.outward(c, rad, poly)
    if (best >= rad) return null
    return { x: push.x * (rad - best), y: push.y * (rad - best) }
  }

  /** Tâm hình tròn nằm hẳn trong đa giác: đẩy ra theo cạnh gần nhất. */
  private outward(c: Pt, rad: number, poly: Pt[]): Pt {
    let best = Infinity
    let out: Pt = { x: 0, y: 0 }
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]
      const b = poly[(i + 1) % poly.length]
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      const nx = (b.y - a.y) / len
      const ny = -(b.x - a.x) / len
      const d = -((c.x - a.x) * nx + (c.y - a.y) * ny)
      if (d < best) {
        best = d
        out = { x: nx * (d + rad), y: ny * (d + rad) }
      }
    }
    return out
  }

  /** Đẩy hình tròn ra khỏi tường (hình chữ nhật); trả về có chạm hay không. */
  private wallItem(it: Item): boolean {
    let hit = false
    for (const s of this.solids()) {
      const qx = Math.max(s.x, Math.min(it.x, s.x + s.w))
      const qy = Math.max(s.y, Math.min(it.y, s.y + s.h))
      const dx = it.x - qx
      const dy = it.y - qy
      const d = Math.hypot(dx, dy)
      if (d >= it.r) continue
      hit = true
      if (d > 1e-9) {
        it.x += (dx / d) * (it.r - d)
        it.y += (dy / d) * (it.r - d)
      } else {
        // tâm nằm trong tường: đẩy ra theo mặt gần nhất
        const opts = [
          { x: s.x - it.r - it.x, y: 0 },
          { x: s.x + s.w + it.r - it.x, y: 0 },
          { x: 0, y: s.y - it.r - it.y },
          { x: 0, y: s.y + s.h + it.r - it.y },
        ].sort((a, b) => Math.abs(a.x) + Math.abs(a.y) - (Math.abs(b.x) + Math.abs(b.y)))
        it.x += opts[0].x
        it.y += opts[0].y
      }
    }
    return hit
  }

  // ---------- một bước ----------
  /** Đặt lệnh động cơ (−100…100) cho robot i: M1 bánh trái, M2 bánh phải. */
  command(i: number, m1: number, m2: number): void {
    const r = this.robots[i]
    r.cmdL = Math.max(-100, Math.min(100, m1))
    r.cmdR = Math.max(-100, Math.min(100, m2))
  }

  step(dt: number): void {
    let left = dt
    while (left > 1e-9) {
      const h = Math.min(SUB_DT, left)
      this.sub(h)
      left -= h
    }
  }

  private sub(dt: number): void {
    if (this.phys) return this.sub3d(dt, this.phys)
    this.subFlat(dt)
  }

  /** Động cơ, nhiễu, càng của robot r ở bước này; trả về (v, w) đã lệnh. */
  private motors(r: RobotState, idx: number, dt: number, battery: number): { v: number; w: number } {
    if (this.noise > 0) {
      r.floorT -= dt
      if (r.floorT <= 0) {
        r.floorT = NOISE.floorPeriod
        const f = () => 1 + (this.rand() * 2 - 1) * NOISE.floor * this.noise
        r.floorL = f()
        r.floorR = f()
      }
    }
    const ramp = (v: number, cmd: number, k: number) => {
      const target = ttFraction(cmd) * V_MAX * k
      const dv = Math.max(-A_MAX * dt, Math.min(A_MAX * dt, target - v))
      return v + dv
    }
    r.vL = ramp(r.vL, r.cmdL, r.gainL * r.floorL * battery)
    r.vR = ramp(r.vR, r.cmdR, r.gainR * r.floorR * battery)
    const v = (r.vL + r.vR) / 2
    const w = (r.vL - r.vR) / r.tpl.track
    this.tools(r, idx, v, w)
    return { v, w }
  }

  /** Một bước vật lý 3D thật (Rapier). */
  private sub3d(dt: number, P: Phys3D): void {
    this.t += dt
    const battery = 1 - NOISE.battery * this.noise * Math.min(1, this.t / 120)
    const before = this.robots.map((r, idx) => {
      const { v, w } = this.motors(r, idx, dt, battery)
      P.drive(idx, r.th, v, w)
      return { x: r.x, y: r.y, th: r.th, v }
    })
    P.step(dt)
    P.syncItems()
    this.robots.forEach((r, idx) => {
      const p = P.pose(idx)
      const b = before[idx]
      r.x = p.x
      r.y = p.y
      r.th = p.th
      const moved = Math.hypot(r.x - b.x, r.y - b.y)
      r.travelled += moved
      r.turned += Math.abs(r.th - b.th) * (180 / Math.PI)
      this.place(r)
      // tì vào tường, hoặc lệnh chạy mà xe gần như đứng yên (kẹt vật, đẩy robot khác)
      const stuck = Math.abs(b.v) > 60 && moved < Math.abs(b.v) * dt * 0.3
      const touch = P.touchingWall(idx) || stuck
      if (touch && !r.touching) r.bumps++
      r.touching = touch
    })
  }

  private subFlat(dt: number): void {
    this.t += dt
    const battery = 1 - NOISE.battery * this.noise * Math.min(1, this.t / 120)
    this.robots.forEach((r, idx) => {
      if (this.noise > 0) {
        r.floorT -= dt
        if (r.floorT <= 0) {
          r.floorT = NOISE.floorPeriod
          const f = () => 1 + (this.rand() * 2 - 1) * NOISE.floor * this.noise
          r.floorL = f()
          r.floorR = f()
        }
      }
      const ramp = (v: number, cmd: number, k: number) => {
        const target = ttFraction(cmd) * V_MAX * k
        const dv = Math.max(-A_MAX * dt, Math.min(A_MAX * dt, target - v))
        return v + dv
      }
      r.vL = ramp(r.vL, r.cmdL, r.gainL * r.floorL * battery)
      r.vR = ramp(r.vR, r.cmdR, r.gainR * r.floorR * battery)
      const v = (r.vL + r.vR) / 2
      const w = (r.vL - r.vR) / r.tpl.track
      this.tools(r, idx, v, w)
      const x0 = r.x
      const y0 = r.y
      const thMid = r.th + (w * dt) / 2
      r.th += w * dt
      r.x += Math.sin(thMid) * v * dt
      r.y += -Math.cos(thMid) * v * dt
      r.turned += Math.abs(w * dt) * (180 / Math.PI)
      let touch = this.wallRobot(r)
      this.place(r)
      // thân khung đẩy vật tự do
      const body = this.body(r)
      for (const it of this.items) {
        if (it.heldBy !== null) continue
        const m = this.circlePoly(it, it.r, body)
        if (!m) continue
        it.x += m.x
        it.y += m.y
        if (this.wallItem(it)) {
          // vật kẹt vào tường: xe không đi tiếp được
          const back = this.circlePoly(it, it.r, this.body(r))
          if (back) {
            r.x -= back.x
            r.y -= back.y
            touch = true
          }
        }
      }
      // vật đang ôm cũng không được xuyên tường: kẹt thì xe dừng
      for (const hld of [...r.front, ...r.rear, ...r.side]) {
        const it = hld.item
        const px = it.x
        const py = it.y
        if (this.wallItem(it)) {
          r.x += it.x - px
          r.y += it.y - py
          touch = true
        }
        // dầm trong kẹp bên: hai đầu dầm cũng chạm tường (xe chạy tới khi đầu dầm tì vào tường thì dừng)
        if (hld.along && it.kind === 'beam' && it.len) {
          this.place(r)
          const f = fwd(r.th)
          for (const sgn of [1, -1]) {
            const k = sgn * (it.len / 2 - 10)
            const end: Item = { ...it, x: it.x + f.x * k, y: it.y + f.y * k, r: 10 }
            const ex = end.x
            const ey = end.y
            if (this.wallItem(end)) {
              r.x += end.x - ex
              r.y += end.y - ey
              touch = true
              this.place(r)
            }
          }
        }
      }
      if (touch) this.place(r)
      r.travelled += Math.hypot(r.x - x0, r.y - y0)
      if (touch && !r.touching) r.bumps++
      r.touching = touch
    })
    // vật tự do không chồng lên nhau, không xuyên tường
    const free = this.items.filter((i) => i.heldBy === null && i.x > -200)
    for (let a = 0; a < free.length; a++)
      for (let b = a + 1; b < free.length; b++) {
        const p = free[a]
        const q = free[b]
        const dx = q.x - p.x
        const dy = q.y - p.y
        const d = Math.hypot(dx, dy)
        const min = p.r + q.r
        if (d >= min || d < 1e-9) continue
        const k = (min - d) / 2 / d
        p.x -= dx * k
        p.y -= dy * k
        q.x += dx * k
        q.y += dy * k
      }
    for (const it of free) this.wallItem(it)
  }

  // ---------- cảm biến ----------
  sensors(i: number): Sensors {
    const r = this.robots[i]
    const f = fwd(r.th)
    const s = right(r.th)
    const ir: Sensors['ir'] = {}
    for (const ls of r.tpl.line) ir[ls.pin] = floorIr(this.arena, { x: r.x + f.x * ls.y + s.x * ls.x, y: r.y + f.y * ls.y + s.y * ls.x })
    return { ir, sonarCm: r.tpl.sonar ? Math.min(SONAR_MAX_CM, Math.floor(this.sonarMm(r) / 10)) : null }
  }

  /** Siêu âm: tia từ mũi khung theo hướng xe (nón ±12°, lấy vật gần nhất) tới mặt tường gần nhất, mm. */
  sonarMm(r: RobotState): number {
    const f = fwd(r.th)
    const ox = r.x + f.x * (r.tpl.l / 2)
    const oy = r.y + f.y * (r.tpl.l / 2)
    let best = SONAR_MAX_CM * 10
    for (const deg of [-12, 0, 12]) {
      const d = fwd(r.th + (deg * Math.PI) / 180)
      for (const w of this.solids()) {
        let t0 = 0
        let t1 = 1e6
        let ok = true
        for (const [o, dd, lo, hi] of [
          [ox, d.x, w.x, w.x + w.w],
          [oy, d.y, w.y, w.y + w.h],
        ]) {
          if (Math.abs(dd) < 1e-9) {
            if (o < lo || o > hi) ok = false
            continue
          }
          let a = (lo - o) / dd
          let b = (hi - o) / dd
          if (a > b) [a, b] = [b, a]
          t0 = Math.max(t0, a)
          t1 = Math.min(t1, b)
        }
        if (ok && t0 <= t1 && t0 < best) best = t0
      }
    }
    return best
  }

  pose(i = 0): Pose {
    const r = this.robots[i]
    return { x: r.x, y: r.y, th: r.th }
  }
}

// ---------- chấm điểm RFG ----------
export interface ScoreLine {
  text: string
  got: string
  points: number
}

const BEAM_POS_TOL = 18
const BEAM_ANGLE_TOL = 10

/**
 * Bảng điểm RFG 2026–27 (tối đa 250) theo vị trí vật phẩm lúc này. Vật đang nằm trong càng robot vẫn tính theo chỗ.
 * `senior`: thêm các khoản trừ của hạng Senior (mẫu ngoài cách ly và lab −3, mẫu còn trong cách ly −5, vùng đích không
 * có hộp thuốc nào −10, bệnh nhân sai vùng −3).
 */
export function rfgScore(items: readonly Item[], senior = false): { lines: ScoreLine[]; total: number } {
  const z = RFG_ZONES
  const lines: ScoreLine[] = []
  const samples = items.filter((i) => i.kind === 'sample')
  const inLab = samples.filter((s) => LAB_SLOTS.some((slot) => inRect(s, slot))).length
  lines.push({ text: 'Mẫu bệnh phẩm vào khe lab (+15 mỗi mẫu, đủ 3 thêm +5)', got: `${inLab}/3`, points: inLab * 15 + (inLab === 3 ? 5 : 0) })
  const beams = items.filter((i) => i.kind === 'beam' && i.heldBy === null)
  let ok = 0
  for (const t of BEAM_TARGETS) {
    if (beams.some((b) => Math.abs((b.len ?? 0) - t.len) < 1 && Math.hypot(b.x - t.x, b.y - t.y) <= BEAM_POS_TOL && Math.abs((((b.a ?? 0) - t.a) % 180 + 270) % 180 - 90) <= BEAM_ANGLE_TOL)) ok++
  }
  lines.push({ text: 'Dầm đặt đúng chỗ (+25 mỗi dầm, khép kín vùng cách ly thêm +20)', got: `${ok}/2`, points: ok * 25 + (ok === 2 ? 20 : 0) })
  const kits = items.filter((i) => i.kind === 'kit')
  const kH = kits.filter((k) => inRect(k, z.H)).length
  const kL = kits.filter((k) => inRect(k, z.PL)).length
  const kR = kits.filter((k) => inRect(k, z.PR)).length
  lines.push({ text: 'Hộp thuốc vào vùng hợp lệ (+3 mỗi hộp, đúng 6 H / 2 / 2 thêm +20)', got: `${kH + kL + kR}/10`, points: (kH + kL + kR) * 3 + (kH === 6 && kL === 2 && kR === 2 ? 20 : 0) })
  const pats = items.filter((i) => i.kind === 'pat')
  const okPat = (p: Item) => (p.color === 'r' ? inRect(p, z.H) : p.color === 'g' ? inRect(p, z.RZ) : inRect(p, z.PL) || inRect(p, z.PR))
  const g = pats.filter((p) => p.color === 'g' && okPat(p)).length
  const r = pats.filter((p) => p.color === 'r' && okPat(p)).length
  const yL = pats.filter((p) => p.color === 'y' && inRect(p, z.PL)).length
  const yR = pats.filter((p) => p.color === 'y' && inRect(p, z.PR)).length
  const y = yL + yR
  const bonus = (r === 4 ? 6 : 0) + (yL === 2 && yR === 2 ? 8 : 0) + (g === 4 ? 6 : 0)
  lines.push({ text: 'Bệnh nhân đúng vùng (+5 mỗi người; đủ đỏ H +6, vàng chia 2 trạm +8, xanh RZ +6)', got: `${g + r + y}/12`, points: (g + r + y) * 5 + bonus })
  if (senior) {
    const inQ = samples.filter((s) => inRect(s, z.Q)).length
    const loose = samples.length - inLab - inQ
    lines.push({ text: 'Senior: mẫu ngoài cách ly và lab (−3), mẫu còn trong cách ly (−5)', got: `${loose} / ${inQ}`, points: -3 * loose - 5 * inQ })
    const empty = [kH, kL, kR].filter((n) => n === 0).length
    lines.push({ text: 'Senior: vùng đích (H, 2 trạm) không có hộp thuốc nào (−10 mỗi vùng)', got: `${empty}/3`, points: -10 * empty })
    const wrong = pats.filter((p) => !okPat(p)).length
    lines.push({ text: 'Senior: bệnh nhân sai vùng (−3 mỗi người)', got: `${wrong}/12`, points: -3 * wrong })
  }
  return { lines, total: lines.reduce((a, l) => a + l.points, 0) }
}
