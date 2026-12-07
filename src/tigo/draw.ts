// Vẽ sân TiGO nhìn từ trên xuống lên canvas 2D: sàn, lưới, vùng, băng keo, tường, ô đích, vật phẩm, robot (khung,
// bánh, càng, mắt dò line, siêu âm) và vệt đường đi. Thuần vẽ: không giữ trạng thái ngoài vệt.
import { allTapes, type Arena, type Pt, type Rect } from './field.ts'
import type { Target } from './lessons.ts'
import { fwd, right, type Item, type RobotState, type TigoWorld } from './world.ts'

const PAD = 40

export interface View {
  scale: number
  ox: number
  oy: number
}

export function fit(canvas: HTMLCanvasElement, arena: Arena): View {
  const dpr = window.devicePixelRatio || 1
  const cw = canvas.clientWidth || 600
  const ch = canvas.clientHeight || 600
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
    canvas.width = Math.round(cw * dpr)
    canvas.height = Math.round(ch * dpr)
  }
  const scale = Math.min((cw - 2 * PAD / 2) / (arena.w + PAD), (ch - PAD) / (arena.h + PAD)) * dpr
  return { scale, ox: (canvas.width - arena.w * scale) / 2, oy: (canvas.height - arena.h * scale) / 2 }
}

const PAT_COLOR = { r: '#e03131', g: '#2f9e44', y: '#f2b705' } as const

export function drawWorld(
  canvas: HTMLCanvasElement,
  world: TigoWorld,
  opts: { targets?: Target[]; trails?: Pt[][]; labels?: string[] } = {},
): View {
  const ctx = canvas.getContext('2d')!
  const a = world.arena
  const v = fit(canvas, a)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = '#2b2f36'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.setTransform(v.scale, 0, 0, v.scale, v.ox, v.oy)

  // tường bao (gỗ)
  ctx.fillStyle = '#c79a63'
  ctx.fillRect(-25, -25, a.w + 50, a.h + 50)
  // sàn
  ctx.fillStyle = a.floorColor ?? '#fbfbf8'
  ctx.fillRect(0, 0, a.w, a.h)
  if (a.grid) {
    ctx.strokeStyle = '#e4e7ec'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    for (let x = a.grid; x < a.w; x += a.grid) (ctx.moveTo(x, 0), ctx.lineTo(x, a.h))
    for (let y = a.grid; y < a.h; y += a.grid) (ctx.moveTo(0, y), ctx.lineTo(a.w, y))
    ctx.stroke()
  }
  // vùng
  for (const z of a.zones) {
    ctx.fillStyle = z.fill
    ctx.fillRect(z.rect.x, z.rect.y, z.rect.w, z.rect.h)
    label(ctx, z.name, z.rect, '#5b6270')
  }
  // ô đích của bài
  for (const t of opts.targets ?? []) {
    ctx.fillStyle = 'rgba(47,158,68,0.18)'
    ctx.fillRect(t.rect.x, t.rect.y, t.rect.w, t.rect.h)
    label(ctx, t.label, { ...t.rect, y: t.rect.y - 44 }, '#2b8a3e')
  }
  // băng keo đen
  ctx.strokeStyle = '#16181d'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const t of allTapes(a)) {
    ctx.lineWidth = t.width
    ctx.beginPath()
    t.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
    if (t.closed) ctx.closePath()
    ctx.stroke()
  }
  // tường trong sân
  for (const w of a.walls) {
    ctx.fillStyle = '#8d6e4a'
    ctx.fillRect(w.x, w.y, w.w, w.h)
    ctx.strokeStyle = '#5c4630'
    ctx.lineWidth = 3
    ctx.strokeRect(w.x, w.y, w.w, w.h)
  }
  // vệt
  const trailColors = ['rgba(21,84,192,0.45)', 'rgba(214,40,57,0.45)']
  ;(opts.trails ?? []).forEach((tr, i) => {
    if (tr.length < 2) return
    ctx.strokeStyle = trailColors[i % 2]
    ctx.lineWidth = 4
    ctx.beginPath()
    tr.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
    ctx.stroke()
  })
  // vật phẩm tự do vẽ dưới robot, vật đang ôm vẽ trên
  const onField = (it: Item) => it.x > -200
  for (const it of world.items) if (onField(it) && it.heldBy === null) drawItem(ctx, it)
  world.robots.forEach((r, i) => drawRobot(ctx, world, r, opts.labels?.[i]))
  for (const it of world.items) if (onField(it) && it.heldBy !== null) drawItem(ctx, it)
  // viền ô đích vẽ trên cùng để luôn thấy (ô đích chỉ lớn hơn xe một chút)
  for (const t of opts.targets ?? []) {
    ctx.setLineDash([16, 10])
    ctx.strokeStyle = '#2f9e44'
    ctx.lineWidth = 6
    ctx.strokeRect(t.rect.x, t.rect.y, t.rect.w, t.rect.h)
    ctx.setLineDash([])
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  return v
}

function label(ctx: CanvasRenderingContext2D, text: string, r: Rect, color: string): void {
  ctx.fillStyle = color
  ctx.font = '600 34px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillText(text, r.x + r.w / 2, r.y + 8, r.w - 8)
}

function drawItem(ctx: CanvasRenderingContext2D, it: Item): void {
  ctx.save()
  ctx.translate(it.x, it.y)
  switch (it.kind) {
    case 'sample':
      ctx.fillStyle = '#7b2cbf'
      ctx.beginPath()
      ctx.arc(0, 0, it.r, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#e0c3fc'
      ctx.beginPath()
      ctx.arc(0, 0, it.r * 0.55, 0, Math.PI * 2)
      ctx.fill()
      break
    case 'kit':
      ctx.fillStyle = '#ffffff'
      ctx.strokeStyle = '#d62839'
      ctx.lineWidth = 3
      ctx.fillRect(-it.r, -it.r, it.r * 2, it.r * 2)
      ctx.strokeRect(-it.r, -it.r, it.r * 2, it.r * 2)
      ctx.fillStyle = '#d62839'
      ctx.fillRect(-it.r * 0.6, -2.5, it.r * 1.2, 5)
      ctx.fillRect(-2.5, -it.r * 0.6, 5, it.r * 1.2)
      break
    case 'pat':
      ctx.fillStyle = PAT_COLOR[it.color ?? 'g']
      ctx.beginPath()
      ctx.arc(0, 0, it.r + 2, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#333'
      ctx.lineWidth = 2
      ctx.stroke()
      break
    case 'beam': {
      ctx.rotate(((it.a ?? 0) * Math.PI) / 180)
      const len = it.len ?? 220
      ctx.fillStyle = '#ff922b'
      ctx.strokeStyle = '#a8581a'
      ctx.lineWidth = 3
      ctx.fillRect(-10, -len / 2, 20, len)
      ctx.strokeRect(-10, -len / 2, 20, len)
      break
    }
    default:
      ctx.fillStyle = it.fill ?? '#868e96'
      ctx.fillRect(-it.r, -it.r, it.r * 2, it.r * 2)
  }
  ctx.restore()
}

function drawRobot(ctx: CanvasRenderingContext2D, world: TigoWorld, r: RobotState, name?: string): void {
  const t = r.tpl
  ctx.save()
  ctx.translate(r.x, r.y)
  ctx.rotate(r.th)
  // hệ: +y xuống = phía sau xe (mũi xe hướng −y)
  const hw = t.w / 2
  const hl = t.l / 2
  // càng trước
  if (t.front) {
    const fw = t.front.width / 2
    ctx.fillStyle = 'rgba(80,80,90,0.35)'
    ctx.fillRect(-fw, -hl - t.front.depth, t.front.width, t.front.depth)
    ctx.strokeStyle = '#495057'
    ctx.lineWidth = 5
    ctx.beginPath()
    for (let i = 0; i <= t.front.lanes; i++) {
      const x = -fw + (t.front.width * i) / t.front.lanes
      ctx.moveTo(x, -hl)
      ctx.lineTo(x, -hl - t.front.depth)
    }
    if (t.front.kind === 'plow') (ctx.moveTo(-fw, -hl), ctx.lineTo(fw, -hl))
    ctx.stroke()
  }
  // nạng sau
  if (t.rear) {
    const rw = t.rear.width / 2
    ctx.strokeStyle = '#495057'
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.moveTo(-rw, hl + t.rear.depth)
    ctx.lineTo(-rw, hl)
    ctx.lineTo(rw, hl)
    ctx.lineTo(rw, hl + t.rear.depth)
    ctx.stroke()
    if (t.rear.kind === 'plate') {
      ctx.fillStyle = '#495057'
      ctx.fillRect(-rw, hl + t.rear.depth - 5, t.rear.width, 5)
    }
  }
  // kẹp bên trái có servo: tấm kẹp, tay móc (đỏ = đang kẹp, xanh = đã mở)
  if (t.side) {
    const x0 = -(hw + t.side.depth)
    ctx.fillStyle = '#495057'
    ctx.fillRect(x0, -t.side.width / 2, 4, t.side.width)
    const open = r.servo !== null && r.servo >= (t.side.openDeg ?? 60)
    ctx.fillStyle = '#343a40'
    ctx.fillRect(x0 + 4, -12, 20, 24)
    ctx.strokeStyle = open ? '#2b8a3e' : '#c92a2a'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(x0 + 10, 0)
    ctx.lineTo(open ? x0 + 10 : x0 - 24, open ? -26 : 0)
    ctx.stroke()
  }
  // bánh
  ctx.fillStyle = '#212529'
  const wheelY = 0
  ctx.fillRect(-hw - 12, wheelY - 32, 14, 64)
  ctx.fillRect(hw - 2, wheelY - 32, 14, 64)
  // khung
  ctx.fillStyle = t.color
  ctx.strokeStyle = '#111'
  ctx.lineWidth = 3
  roundRect(ctx, -hw, -hl, t.w, t.l, 14)
  ctx.fill()
  ctx.stroke()
  // mạch ThingBot
  ctx.fillStyle = '#0b3d2e'
  roundRect(ctx, -45, -30, 90, 60, 6)
  ctx.fill()
  ctx.fillStyle = r.pressed ? '#ffd43b' : '#adb5bd'
  ctx.beginPath()
  ctx.arc(30, 18, 7, 0, Math.PI * 2)
  ctx.fill()
  // mũi tên hướng
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  ctx.beginPath()
  ctx.moveTo(0, -hl + 10)
  ctx.lineTo(-16, -hl + 34)
  ctx.lineTo(16, -hl + 34)
  ctx.closePath()
  ctx.fill()
  // mắt dò line
  for (const s of t.line) {
    ctx.fillStyle = '#ff6b6b'
    ctx.beginPath()
    ctx.arc(s.x, -s.y, 7, 0, Math.PI * 2)
    ctx.fill()
  }
  // siêu âm
  if (t.sonar) {
    ctx.fillStyle = '#1c7ed6'
    ctx.fillRect(-30, -hl - 14, 60, 16)
    ctx.fillStyle = '#d0ebff'
    ctx.beginPath()
    ctx.arc(-14, -hl - 6, 6, 0, Math.PI * 2)
    ctx.arc(14, -hl - 6, 6, 0, Math.PI * 2)
    ctx.fill()
  }
  if (name) {
    ctx.rotate(-r.th)
    ctx.fillStyle = '#fff'
    ctx.font = '700 34px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.strokeStyle = '#000'
    ctx.lineWidth = 6
    ctx.strokeText(name, 0, 0)
    ctx.fillText(name, 0, 0)
  }
  ctx.restore()
  // tia siêu âm
  if (t.sonar) {
    const d = world.sonarMm(r)
    const f = fwd(r.th)
    const s = right(r.th)
    const o = { x: r.x + f.x * (hl + 8), y: r.y + f.y * (hl + 8) }
    ctx.strokeStyle = 'rgba(28,126,214,0.5)'
    ctx.setLineDash([10, 8])
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(o.x, o.y)
    ctx.lineTo(o.x + f.x * d, o.y + f.y * d)
    ctx.stroke()
    ctx.setLineDash([])
    void s
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** Vẽ một robot mẫu (không sân) cho thẻ "Lắp robot" / bộ sưu tập: nhìn từ trên, có chú thích cổng. */
export function drawRobotCard(canvas: HTMLCanvasElement, world: TigoWorld): void {
  const ctx = canvas.getContext('2d')!
  const dpr = window.devicePixelRatio || 1
  const cw = canvas.clientWidth || 260
  const ch = canvas.clientHeight || 260
  canvas.width = Math.round(cw * dpr)
  canvas.height = Math.round(ch * dpr)
  const scale = (Math.min(cw, ch) / 380) * dpr
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = '#f1f3f5'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const r = world.robots[0]
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2 - r.x * scale, canvas.height / 2 - (r.y - 20) * scale)
  drawRobot(ctx, world, r)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = '#495057'
  ctx.font = `${12 * dpr}px system-ui, sans-serif`
  ctx.textAlign = 'left'
  ctx.fillText('▲ mũi xe', 8 * dpr, 16 * dpr)
}
