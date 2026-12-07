// Sân của TiGO (ThingBot Robot for Good): hằng số thuần, đơn vị milimét, không phụ thuộc đồ hoạ.
// Toạ độ nhìn từ trên xuống: gốc ở góc trên trái, +x sang phải, +y xuống dưới (về phía vùng xuất phát).
// Hướng robot `th` (radian): 0 = mũi xe hướng lên (−y), dương = quay theo chiều kim đồng hồ.
//
// Sân RFG theo luật Robot for Good 2026–2027 "Health Emergencies" (ITU + WHO, rulebook V7). Số đo CÓ trong luật: mỗi đội
// một sân 1181 × 1143 mm (vừa trong tấm 1,2 × 1,2 m), tường cao 65 mm; vùng xuất phát 480 × 280 mm ở mép dưới, viền băng
// keo đen 20 mm; vùng hồi phục (RZ) nằm TRONG vùng xuất phát; bệnh viện H giữa mép trên, 2 trạm y tế (PCC) ở hai góc trên;
// vùng cách ly ở góc dưới trái, lấy 2 tường sân làm 2 cạnh, 2 dầm khép 2 cạnh còn lại thành hình gần vuông, dầm phải chạm
// vạch đen; lab 3 khe 60 mm cạnh vùng cách ly; 12 nhãn bệnh nhân Ø20 mm, 6 nhãn mỗi bên hông sân. Vật: mẫu Ø56 mm, hộp
// thuốc 25 × 25 × 20 mm, bệnh nhân 20 × 20 mm, dầm tiết diện 60 × 20 mm.
// KHÔNG có trong luật (chỉ có hình vẽ): kích thước H / PCC / RZ / vùng cách ly, độ dài dầm, chỗ đặt lab và nhãn bệnh nhân —
// TiGO ước lượng (vùng cách ly 220 × 220 = độ dài dầm 220 mm). Sửa ở đây khi có bản vẽ kích thước của ban tổ chức.

export type Rect = { x: number; y: number; w: number; h: number }
export type Pt = { x: number; y: number }
export type Pose = { x: number; y: number; th: number }

/** Một vùng dán trên sân: tên hiển thị, màu tô, có viền đen (băng keo) hay không. */
export interface Zone {
  id: string
  name: string
  rect: Rect
  fill: string
  /** Viền băng keo đen 19 mm (cảm biến dò line thấy được). */
  tape?: boolean
}

/** Đường băng keo đen (dò line): polyline, rộng `width` mm. */
export interface Tape {
  points: Pt[]
  closed?: boolean
  width: number
}

/** Năm sân dựng sẵn trong mã. Sân nạp từ tệp `.san.json` (san.ts) có id tuỳ ý, đăng ký qua `registerArena`. */
export type BuiltinArenaId = 'tap' | 'vach' | 'line' | 'tuong' | 'rfg'
export type ArenaId = BuiltinArenaId | (string & {})

/** Vật cản cố định; `height` (mm) chỉ dùng để vẽ 3D, mặc định bằng tường bao 65 mm. */
export type Wall = Rect & { height?: number }

/** Vật đặt sẵn trên sân nạp từ tệp (TigoWorld biến thành vật phẩm loại 'box'). */
export interface ArenaItem {
  id: string
  x: number
  y: number
  /** Bán kính va chạm (mm). */
  r: number
  fill?: string
}

export interface Arena {
  id: ArenaId
  name: string
  /** Phiên bản số đo (sân từ tệp). */
  version?: number
  /** Nguồn số đo (sân từ tệp). */
  source?: string
  /** Màu nền để vẽ (sân từ tệp). */
  floorColor?: string
  /** Số mắt hồng ngoại đọc trên nền sân; mặc định IR_WHITE. */
  floorIr?: number
  /** Hệ số ma sát bánh – sàn (sân từ tệp). Chưa dùng trong mô phỏng — đợt L2 đối chiếu thật – ảo. */
  friction?: number
  /** Vật đặt sẵn, dùng khi thế giới không được chỉ định vật phẩm khác. */
  items?: ArenaItem[]
  w: number
  h: number
  /** Ô lưới vẽ trên sàn (mm), 0 = không vẽ. */
  grid: number
  zones: Zone[]
  tapes: Tape[]
  /** Vật cản cố định cao (tường, hộp) — robot không đi xuyên, siêu âm thấy. */
  walls: Wall[]
  /** Tư thế xuất phát gợi ý của robot 1, 2. */
  starts: Pose[]
}

export const rect = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h })
export const inRect = (p: Pt, r: Rect): boolean => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h

// ---------- Sân RFG 2026–2027 ----------
export const RFG_W = 1181
export const RFG_H = 1143

/** Vùng của sân RFG (ước lượng theo hình vẽ luật). */
export const RFG_ZONES = {
  /** Bệnh viện (H) giữa mép trên. */
  H: rect(440, 0, 300, 210),
  /** Trạm y tế (PCC) hai góc trên. */
  PL: rect(0, 0, 230, 190),
  PR: rect(951, 0, 230, 190),
  /** Vùng cách ly (Q) góc dưới trái. */
  Q: rect(0, 883, 270, 260),
  /** Vùng xuất phát (S) 480 × 280 giữa mép dưới. */
  S: rect(350, 863, 480, 280),
  /** Vùng hồi phục (RZ) cho bệnh nhân xanh: nằm trong vùng xuất phát (luật 2.5), lấy dải 130 mm bên phải. */
  RZ: rect(700, 863, 130, 280),
  /** Phòng xét nghiệm (Lab) có 3 khe xếp dọc, sát tường trái. */
  LAB: rect(0, 595, 70, 210),
} as const

/** 3 khe của phòng lab xếp dọc theo tường trái (tâm y 630 / 700 / 770: khe 60 + vách 10, ƯỚC LƯỢNG như bản thiết kế
 *  robot mẫu), mỗi khe sâu 70 × rộng 60 mm. */
export const LAB_SLOTS: Rect[] = [630, 700, 770].map((y) => rect(0, y - 30, 70, 60))

/**
 * Chỗ đặt 2 dầm khép kín vùng cách ly (luật V11: mỗi dầm chạm một tường cố định, hai dầm chạm nhau ở một đầu; không có
 * vạch băng keo). Tâm dầm, trục dài (0 = dọc, 90 = ngang) và chiều dài: dầm lớn 280 ngang từ tường trái theo mép trên của
 * vùng cách ly, dầm nhỏ 250 dọc từ tường dưới theo mép phải. Toạ độ góc vùng cách ly là ƯỚC LƯỢNG.
 */
export const BEAM_TARGETS: { x: number; y: number; a: number; len: number }[] = [
  { x: 140, y: 883, a: 90, len: 280 },
  { x: 270, y: 1018, a: 0, len: 250 },
]

const RFG: Arena = {
  id: 'rfg',
  name: 'Sân Robot for Good 2026–27',
  w: RFG_W,
  h: RFG_H,
  grid: 0,
  zones: [
    { id: 'H', name: 'Bệnh viện H', rect: RFG_ZONES.H, fill: '#f8d7da', tape: true },
    { id: 'PL', name: 'Trạm y tế', rect: RFG_ZONES.PL, fill: '#fff1c2', tape: true },
    { id: 'PR', name: 'Trạm y tế', rect: RFG_ZONES.PR, fill: '#fff1c2', tape: true },
    { id: 'Q', name: 'Vùng cách ly', rect: RFG_ZONES.Q, fill: '#e3e7ee', tape: false },
    { id: 'S', name: 'Xuất phát', rect: RFG_ZONES.S, fill: '#eef6ff', tape: true },
    { id: 'RZ', name: 'Hồi phục', rect: RFG_ZONES.RZ, fill: '#d9f2e0', tape: true },
    { id: 'LAB', name: 'Lab', rect: RFG_ZONES.LAB, fill: '#e6ddf7', tape: true },
  ],
  tapes: [],
  walls: [],
  starts: [
    { x: 495, y: 1030, th: -Math.PI / 2 },
    { x: 705, y: 1000, th: 0 },
  ],
}

// ---------- Sân tập (lưới 10 cm) và các biến thể cho bài học ----------
const TAP: Arena = {
  id: 'tap',
  name: 'Sân tập 1,2 × 1,2 m',
  w: 1200,
  h: 1200,
  grid: 100,
  zones: [],
  tapes: [],
  walls: [],
  starts: [{ x: 300, y: 1000, th: 0 }],
}

/** Sân tập có một vạch đen ngang (bài dừng ở vạch). */
const VACH: Arena = {
  ...TAP,
  id: 'vach',
  name: 'Sân tập có vạch đen',
  tapes: [{ points: [{ x: 100, y: 450 }, { x: 1100, y: 450 }], width: 19 }],
  starts: [{ x: 600, y: 1000, th: 0 }],
}

/** Đường dò line: một vòng chữ nhật bo góc, băng keo đen 19 mm. */
export const LINE_LOOP: Pt[] = (() => {
  const pts: Pt[] = []
  const x0 = 250
  const x1 = 950
  const y0 = 250
  const y1 = 950
  const r = 200
  const arc = (cx: number, cy: number, a0: number, a1: number) => {
    for (let i = 0; i <= 12; i++) {
      const a = a0 + ((a1 - a0) * i) / 12
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r })
    }
  }
  // đi theo chiều kim đồng hồ (nhìn từ trên), bắt đầu cạnh trái phía dưới
  pts.push({ x: x0, y: y1 - r })
  arc(x0 + r, y0 + r, Math.PI, 1.5 * Math.PI)
  arc(x1 - r, y0 + r, 1.5 * Math.PI, 2 * Math.PI)
  arc(x1 - r, y1 - r, 0, 0.5 * Math.PI)
  arc(x0 + r, y1 - r, 0.5 * Math.PI, Math.PI)
  return pts
})()

const LINE: Arena = {
  ...TAP,
  id: 'line',
  name: 'Đường dò line',
  zones: [{ id: 'FIN', name: 'Đích', rect: rect(870, 560, 160, 120), fill: '#d9f2e0' }],
  tapes: [{ points: LINE_LOOP, closed: true, width: 19 }],
  starts: [{ x: 250, y: 780, th: 0 }],
}

/** Sân tập có tường phía trước (bài siêu âm). */
const TUONG: Arena = {
  ...TAP,
  id: 'tuong',
  name: 'Sân tập có tường',
  walls: [rect(300, 180, 600, 40)],
  starts: [{ x: 600, y: 1000, th: 0 }],
}

export const ARENAS: Record<BuiltinArenaId, Arena> = { tap: TAP, vach: VACH, line: LINE, tuong: TUONG, rfg: RFG }

const extraArenas = new Map<string, Arena>()

/** Đăng ký (hoặc thay) một sân nạp từ tệp. Không được trùng id sân dựng sẵn. */
export function registerArena(a: Arena): void {
  if (a.id in ARENAS) throw new Error(`Mã sân "${a.id}" trùng sân dựng sẵn`)
  extraArenas.set(a.id, a)
}

export const extraArenaList = (): Arena[] => [...extraArenas.values()]

export function arenaById(id: ArenaId): Arena {
  const a = (ARENAS as Record<string, Arena>)[id] ?? extraArenas.get(id)
  if (!a) throw new Error(`Không có sân "${id}"`)
  return a
}

// ---------- Mặt sàn dưới mắt hồng ngoại ----------
/** Số mắt hồng ngoại đọc (analogRead 0…4095): sàn trắng phản xạ nhiều ⇒ số lớn; băng keo đen ⇒ số nhỏ.
 *  Cùng thang với mắt hồng ngoại của thingblock-sim (bóng trắng 3500, đen 300). */
export const IR_WHITE = 3400
export const IR_BLACK = 300
/** Ngưỡng gợi ý cho học sinh: dưới số này là "thấy vạch đen". */
export const IR_THRESHOLD = 2000

const distToSeg = (p: Pt, a: Pt, b: Pt): number => {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** Khoảng cách từ p tới đường băng keo gần nhất. */
export function distToTape(p: Pt, tapes: readonly Tape[]): number {
  let best = Infinity
  for (const t of tapes) {
    const n = t.points.length
    const segs = t.closed ? n : n - 1
    for (let i = 0; i < segs; i++) best = Math.min(best, distToSeg(p, t.points[i], t.points[(i + 1) % n]) - t.width / 2)
  }
  return best
}

/** Viền băng keo của các vùng có `tape`, như đoạn thẳng rộng 19 mm. */
const zoneTapes = (a: Arena): Tape[] =>
  a.zones
    .filter((z) => z.tape)
    .map((z) => {
      const { x, y, w, h } = z.rect
      return { points: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }], closed: true, width: 19 }
    })

const tapeCache = new WeakMap<Arena, Tape[]>()
export function allTapes(a: Arena): Tape[] {
  let t = tapeCache.get(a)
  if (!t) {
    t = [...a.tapes, ...zoneTapes(a)]
    tapeCache.set(a, t)
  }
  return t
}

/**
 * Số mắt hồng ngoại đọc khi đặt tại p (mắt nhìn một đốm Ø ~6 mm): trên băng keo đen là IR_BLACK, mép băng keo chuyển
 * dần trong 6 mm, sàn có màu (vùng tô) phản xạ kém hơn sàn trắng một chút. Ngoài sân: không phản xạ (như mép bàn).
 */
export function floorIr(a: Arena, p: Pt): number {
  if (p.x < 0 || p.y < 0 || p.x > a.w || p.y > a.h) return 80
  const d = distToTape(p, allTapes(a))
  let base = a.floorIr ?? IR_WHITE
  for (const z of a.zones) if (inRect(p, z.rect)) base = 2900
  if (d <= 0) return IR_BLACK
  if (d >= 6) return base
  return Math.round(IR_BLACK + ((base - IR_BLACK) * d) / 6)
}
