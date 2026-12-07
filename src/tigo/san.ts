// Tệp sân `.san.json` (FieldDef): khai báo một sân TiGO bằng dữ liệu, không viết mã. Đặc tả:
// docs/superpowers/specs/2026-12-06-san-lab-maker-viet-design.md.
// Thuần — không DOM: chạy trong trình duyệt và trong phép thử Node.
//
// Đơn vị mm, toạ độ như field.ts: gốc góc trên trái, +x sang phải, +y xuống dưới. Hướng xuất phát ghi bằng ĐỘ
// (0 = mũi xe hướng lên, dương = theo chiều kim đồng hồ) cho dễ điền tay; đổi sang radian khi nạp.
// Số chưa đo ghi `null`: sân vẫn nạp được, dùng giá trị mặc định, và kèm cảnh báo "chưa đo".
import { ARENAS, IR_WHITE, type Arena, type ArenaItem, type Pose, type Rect, type Tape, type Wall, type Zone } from './field.ts'

export const SAN_FORMAT = 'tigo-san/1'

export interface SanRect { x: number; y: number; w: number; h: number }

export interface FieldDef {
  format: typeof SAN_FORMAT
  id: string
  name: string
  version: number
  w: number
  h: number
  floor: {
    color: string
    /** Số mắt hồng ngoại (0–4095) trên nền; null = chưa đo. */
    ir: number | null
    /** Hệ số ma sát bánh – sàn; null = chưa đo. Chưa dùng trong mô phỏng (đợt L2). */
    friction: number | null
  }
  grid: number
  zones: { id: string; name: string; rect: SanRect; fill: string; tape?: boolean }[]
  tapes: { points: { x: number; y: number }[]; closed?: boolean; width: number }[]
  walls: { rect: SanRect; height: number; color?: string }[]
  items: { id: string; kind: 'box' | 'cyl' | 'ball'; x: number; y: number; size: [number, number, number]; mass: number | null; color: string }[]
  starts: { x: number; y: number; deg: number }[]
  /** Khoảng dịch cho biến thể ẩn (đợt L4); `target` = id vật hoặc "start:<số thứ tự>". */
  variants?: { target: string; dx: [number, number]; dy: [number, number]; ddeg?: [number, number] }[]
  source: string
}

export type SanResult =
  | { ok: true; arena: Arena; def: FieldDef; warnings: string[] }
  | { ok: false; errors: string[]; warnings: string[] }

const KNOWN_TOP = new Set(['format', 'id', 'name', 'version', 'w', 'h', 'floor', 'grid', 'zones', 'tapes', 'walls', 'items', 'starts', 'variants', 'source', '$comment'])

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)
const isRange = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]) && v[0] <= v[1]

/**
 * Đọc và kiểm một tệp sân (đã JSON.parse). Lỗi = không nạp được; cảnh báo = nạp được nhưng có số chưa đo hoặc trường lạ.
 * Mọi thông báo bằng tiếng Việt, kèm đường dẫn trường (vd. `walls[2].rect`) để người điền phiếu đo sửa được.
 */
export function parseSan(raw: unknown): SanResult {
  const errors: string[] = []
  const warnings: string[] = []
  const err = (m: string) => errors.push(m)
  if (!isObj(raw)) return { ok: false, errors: ['Tệp sân phải là một đối tượng JSON { … }'], warnings }
  const d = raw

  for (const k of Object.keys(d)) if (!KNOWN_TOP.has(k)) warnings.push(`Trường lạ "${k}" — bỏ qua`)
  if (d.format !== SAN_FORMAT) err(`format phải là "${SAN_FORMAT}"`)
  if (!isStr(d.id) || !/^[a-z0-9-]+$/.test(d.id)) err('id: chỉ gồm chữ thường không dấu, số, dấu gạch ngang (vd. "lab-mv-1")')
  else if (d.id in ARENAS) err(`id "${d.id}" trùng sân dựng sẵn`)
  if (!isStr(d.name)) err('name: cần tên sân')
  if (!isNum(d.version) || !Number.isInteger(d.version) || d.version < 1) err('version: số nguyên ≥ 1')
  if (!isStr(d.source)) err('source: ghi nguồn số đo (ai đo, ngày nào)')
  const W = d.w
  const H = d.h
  const sizeOk = isNum(W) && isNum(H) && W >= 200 && H >= 200 && W <= 5000 && H <= 5000
  if (!sizeOk) err('w, h: kích thước mặt sân (mm), từ 200 đến 5000')
  const w = sizeOk ? (W as number) : 0
  const h = sizeOk ? (H as number) : 0

  const ptIn = (p: { x: number; y: number }) => p.x >= 0 && p.y >= 0 && p.x <= w && p.y <= h
  const rectOf = (v: unknown, path: string): Rect | null => {
    if (!isObj(v) || !isNum(v.x) || !isNum(v.y) || !isNum(v.w) || !isNum(v.h) || v.w <= 0 || v.h <= 0) {
      err(`${path}: cần { x, y, w, h } với w, h > 0`)
      return null
    }
    const r = { x: v.x, y: v.y, w: v.w, h: v.h }
    if (sizeOk && (r.x < 0 || r.y < 0 || r.x + r.w > w || r.y + r.h > h)) err(`${path}: nằm ra ngoài sân ${w} × ${h}`)
    return r
  }
  const arr = (k: string, required: boolean): unknown[] => {
    const v = d[k]
    if (v === undefined && !required) return []
    if (!Array.isArray(v)) {
      err(`${k}: cần một danh sách [ … ]`)
      return []
    }
    return v
  }

  // nền
  let floorColor = '#fbfbf8'
  let floorIr: number | undefined
  let friction: number | undefined
  if (!isObj(d.floor)) err('floor: cần { color, ir, friction }')
  else {
    if (isColor(d.floor.color)) floorColor = d.floor.color
    else err('floor.color: mã màu dạng "#rrggbb"')
    if (d.floor.ir === null || d.floor.ir === undefined) warnings.push(`floor.ir chưa đo — dùng ${IR_WHITE}`)
    else if (isNum(d.floor.ir) && d.floor.ir >= 0 && d.floor.ir <= 4095) floorIr = d.floor.ir
    else err('floor.ir: số mắt hồng ngoại 0–4095 hoặc null')
    if (d.floor.friction === null || d.floor.friction === undefined) warnings.push('floor.friction chưa đo')
    else if (isNum(d.floor.friction) && d.floor.friction > 0 && d.floor.friction <= 2) friction = d.floor.friction
    else err('floor.friction: số trong (0, 2] hoặc null')
  }
  const grid = d.grid ?? 0
  if (!isNum(grid) || grid < 0) err('grid: ô lưới (mm), 0 = không vẽ')

  const zones: Zone[] = []
  arr('zones', true).forEach((z, i) => {
    const p = `zones[${i}]`
    if (!isObj(z)) return err(`${p}: cần { id, name, rect, fill }`)
    const r = rectOf(z.rect, `${p}.rect`)
    if (!isStr(z.id) || !isStr(z.name)) err(`${p}: cần id và name`)
    if (!isColor(z.fill)) err(`${p}.fill: mã màu "#rrggbb"`)
    if (r && isStr(z.id) && isStr(z.name) && isColor(z.fill)) zones.push({ id: z.id, name: z.name, rect: r, fill: z.fill, tape: z.tape === true })
  })

  const tapes: Tape[] = []
  arr('tapes', true).forEach((t, i) => {
    const p = `tapes[${i}]`
    if (!isObj(t) || !Array.isArray(t.points) || t.points.length < 2) return err(`${p}: cần points (ít nhất 2 điểm) và width`)
    const pts = t.points.filter((q): q is { x: number; y: number } => isObj(q) && isNum(q.x) && isNum(q.y))
    if (pts.length !== t.points.length) return err(`${p}.points: mỗi điểm là { x, y }`)
    if (sizeOk && !pts.every(ptIn)) err(`${p}: có điểm nằm ngoài sân`)
    if (!isNum(t.width) || t.width <= 0 || t.width > 100) return err(`${p}.width: bề rộng băng keo (mm), 1–100`)
    tapes.push({ points: pts.map((q) => ({ x: q.x, y: q.y })), closed: t.closed === true, width: t.width })
  })

  const walls: Wall[] = []
  arr('walls', true).forEach((v, i) => {
    const p = `walls[${i}]`
    if (!isObj(v)) return err(`${p}: cần { rect, height }`)
    const r = rectOf(v.rect, `${p}.rect`)
    if (!isNum(v.height) || v.height <= 0) err(`${p}.height: chiều cao (mm) > 0`)
    if (r && isNum(v.height) && v.height > 0) walls.push({ ...r, height: v.height })
  })
  const inWall = (p: { x: number; y: number }) => walls.some((r) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h)

  const items: ArenaItem[] = []
  const itemIds = new Set<string>()
  arr('items', false).forEach((v, i) => {
    const p = `items[${i}]`
    if (!isObj(v)) return err(`${p}: cần { id, kind, x, y, size, mass, color }`)
    if (!isStr(v.id)) return err(`${p}.id: cần mã vật`)
    if (itemIds.has(v.id)) return err(`${p}.id "${v.id}" bị trùng`)
    itemIds.add(v.id)
    if (v.kind !== 'box' && v.kind !== 'cyl' && v.kind !== 'ball') err(`${p}.kind: "box", "cyl" hoặc "ball"`)
    if (!isNum(v.x) || !isNum(v.y)) return err(`${p}: cần x, y`)
    if (sizeOk && !ptIn({ x: v.x, y: v.y })) err(`${p}: nằm ngoài sân`)
    if (inWall({ x: v.x, y: v.y })) err(`${p}: đè lên vật cản cố định`)
    const sz = v.size
    if (!Array.isArray(sz) || sz.length !== 3 || !sz.every((n) => isNum(n) && n > 0)) return err(`${p}.size: [dài, rộng, cao] mm, đều > 0`)
    if (v.mass === null || v.mass === undefined) warnings.push(`${p}.mass chưa đo`)
    else if (!isNum(v.mass) || v.mass <= 0) err(`${p}.mass: khối lượng (g) > 0 hoặc null`)
    if (!isColor(v.color)) err(`${p}.color: mã màu "#rrggbb"`)
    // TigoWorld coi mọi vật là hình tròn: lấy nửa cạnh lớn của đáy.
    items.push({ id: v.id, x: v.x, y: v.y, r: Math.max(sz[0] as number, sz[1] as number) / 2, fill: isColor(v.color) ? v.color : undefined })
  })

  const starts: Pose[] = []
  const startList = arr('starts', true)
  if (Array.isArray(d.starts) && startList.length === 0) err('starts: cần ít nhất một tư thế xuất phát')
  startList.forEach((v, i) => {
    const p = `starts[${i}]`
    if (!isObj(v) || !isNum(v.x) || !isNum(v.y) || !isNum(v.deg)) return err(`${p}: cần { x, y, deg }`)
    if (sizeOk && !ptIn({ x: v.x, y: v.y })) err(`${p}: nằm ngoài sân`)
    if (inWall({ x: v.x, y: v.y })) err(`${p}: tâm robot đè lên vật cản cố định`)
    starts.push({ x: v.x, y: v.y, th: (v.deg * Math.PI) / 180 })
  })

  arr('variants', false).forEach((v, i) => {
    const p = `variants[${i}]`
    if (!isObj(v) || !isStr(v.target)) return err(`${p}: cần target`)
    const m = /^start:(\d+)$/.exec(v.target)
    if (m ? Number(m[1]) >= starts.length : !itemIds.has(v.target)) err(`${p}.target "${v.target}": không có vật / tư thế xuất phát này`)
    if (!isRange(v.dx) || !isRange(v.dy)) err(`${p}: dx, dy là [nhỏ nhất, lớn nhất] (mm)`)
    if (v.ddeg !== undefined && !isRange(v.ddeg)) err(`${p}.ddeg: [nhỏ nhất, lớn nhất] (độ)`)
  })

  if (errors.length) return { ok: false, errors, warnings }
  const arena: Arena = {
    id: d.id as string,
    name: d.name as string,
    version: d.version as number,
    source: d.source as string,
    w,
    h,
    grid: grid as number,
    floorColor,
    floorIr,
    friction,
    zones,
    tapes,
    walls,
    items,
    starts,
  }
  return { ok: true, arena, def: d as unknown as FieldDef, warnings }
}
