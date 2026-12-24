// Tay cầm trên máy tính đóng vai tay PS2 (spec §4.2): bố cục chuẩn Gamepad API → tên PS2X (PSB_*, PSS_*).
// Bảng nút / cần chép từ readGamepad() của src/ftc/run.ts (nhánh spike/ursim), sửa cho nhiều tay theo thứ tự cắm.
// Tay giả PS2 cắm USB (dây 0810:0001, RF 20bc:5500) có bảng nút riêng đã đo. Tay rút ra hoặc tay lạ khác ⇒ null ⇒ trang đưa mọi khoá ps2_* về trung tính (Review Focus 1).

/** Trạng thái một tay cầm theo khoá ps2_* mà bo ảo đọc (`$.analogRead("ps2_…")`): nút 0/1, cần 0…255 (giữa 128). */
export type Ps2State = Record<string, number>

/** Số nút theo Gamepad API (bố cục "standard"): DualShock 4/5, tay USB bố cục chuẩn. */
const PS2_BUTTONS: Record<string, number> = {
  PSB_CROSS: 0, PSB_CIRCLE: 1, PSB_SQUARE: 2, PSB_TRIANGLE: 3, PSB_L1: 4, PSB_R1: 5, PSB_L2: 6, PSB_R2: 7,
  PSB_SELECT: 8, PSB_START: 9, PSB_L3: 10, PSB_R3: 11, PSB_PAD_UP: 12, PSB_PAD_DOWN: 13, PSB_PAD_LEFT: 14, PSB_PAD_RIGHT: 15,
}
const PS2_AXES: Record<string, number> = { PSS_LX: 0, PSS_LY: 1, PSS_RX: 2, PSS_RY: 3 }

/** Khoá bo ảo đọc để biết trang có gửi cần thật (0 là giá trị hợp lệ, xem sim-extra.ts). */
export const PRESENT_KEY = 'ps2_PRESENT'

/** Mọi nút nhả, mọi cần ở giữa. */
export const PS2_NEUTRAL: Ps2State = Object.freeze({
  ...Object.fromEntries(Object.keys(PS2_BUTTONS).map((k) => [`ps2_${k}`, 0])),
  ...Object.fromEntries(Object.keys(PS2_AXES).map((k) => [`ps2_${k}`, 128])),
}) as Ps2State

type PadLike = (Pick<Gamepad, 'connected' | 'mapping' | 'buttons' | 'axes'> & { id?: string }) | null

/** Bố cục một dòng tay giả PS2 cắm USB (mapping "" trên trình duyệt), đo trên tay thật bằng Chrome macOS. */
interface UsbLayout {
  buttons: Record<string, number>
  axes: Record<string, number>
  /** Trục "mũ" 8 hướng của 4 mũi tên (−1 = lên, theo chiều kim đồng hồ mỗi nấc 2/7; ngoài ±1 = không bấm). */
  hat: number
}

/** Theo "vendor:product" của tay. */
const USB_LAYOUTS: Record<string, UsbLayout> = {
  // Tay dây "USB Gamepad".
  '0810:0001': {
    buttons: { PSB_TRIANGLE: 0, PSB_CIRCLE: 1, PSB_CROSS: 2, PSB_SQUARE: 3, PSB_L1: 4, PSB_R1: 5, PSB_L2: 6, PSB_R2: 7, PSB_SELECT: 8, PSB_START: 9, PSB_L3: 10, PSB_R3: 11 },
    axes: { PSS_LX: 0, PSS_LY: 1, PSS_RX: 5, PSS_RY: 2 },
    hat: 9,
  },
  // Tay RF "Twin USB Joystick" (một đầu thu cho hai tay).
  '20bc:5500': {
    buttons: { PSB_CROSS: 0, PSB_CIRCLE: 1, PSB_SQUARE: 3, PSB_TRIANGLE: 4, PSB_L1: 6, PSB_R1: 7, PSB_L2: 8, PSB_R2: 9, PSB_SELECT: 10, PSB_START: 11, PSB_L3: 13, PSB_R3: 14 },
    axes: { PSS_LX: 0, PSS_LY: 1, PSS_RX: 2, PSS_RY: 5 },
    hat: 9,
  },
}

/** Bố cục đã đo của tay theo id trình duyệt ("… (Vendor: 0810 Product: 0001)" của Chrome, "810-1-…" của Safari). */
export function usbLayout(id = ''): UsbLayout | null {
  const m = id.match(/vendor:\s*([0-9a-f]{1,4})\s*product:\s*([0-9a-f]{1,4})/i) ?? id.match(/^([0-9a-f]{1,4})-([0-9a-f]{1,4})-/i)
  if (!m) return null
  const key = `${m[1].toLowerCase().padStart(4, '0')}:${m[2].toLowerCase().padStart(4, '0')}`
  return USB_LAYOUTS[key] ?? null
}

/** Hướng của trục mũ 8 hướng (−1 = lên, theo chiều kim đồng hồ mỗi nấc 2/7); ngoài ±1 là không bấm. */
export function hatPad(v: number): { up: boolean; right: boolean; down: boolean; left: boolean } {
  if (!(Math.abs(v) <= 1.05)) return { up: false, right: false, down: false, left: false }
  const pos = ((Math.round((v + 1) * 3.5) % 8) + 8) % 8
  return { up: pos === 7 || pos <= 1, right: pos >= 1 && pos <= 3, down: pos >= 3 && pos <= 5, left: pos >= 5 && pos <= 7 }
}

const axis = (a: number | undefined) => Math.max(0, Math.min(255, Math.round(((a ?? 0) + 1) * 127.5)))

/** Đọc một tay: bố cục chuẩn, hoặc tay giả PS2 USB đã đo (USB_LAYOUTS); tay lạ khác không biết nút nào là nút nào ⇒ null. */
export function padState(gp: PadLike): Ps2State | null {
  if (!gp || !gp.connected) return null
  const s: Ps2State = {}
  if (gp.mapping === 'standard') {
    for (const [k, i] of Object.entries(PS2_BUTTONS)) s[`ps2_${k}`] = gp.buttons[i]?.pressed ? 1 : 0
    for (const [k, i] of Object.entries(PS2_AXES)) s[`ps2_${k}`] = axis(gp.axes[i])
    return s
  }
  const usb = usbLayout(gp.id)
  if (!usb) return null
  for (const [k, i] of Object.entries(usb.buttons)) s[`ps2_${k}`] = gp.buttons[i]?.pressed ? 1 : 0
  const hat = hatPad(gp.axes[usb.hat] ?? 99)
  s.ps2_PSB_PAD_UP = hat.up ? 1 : 0
  s.ps2_PSB_PAD_DOWN = hat.down ? 1 : 0
  s.ps2_PSB_PAD_LEFT = hat.left ? 1 : 0
  s.ps2_PSB_PAD_RIGHT = hat.right ? 1 : 0
  for (const [k, i] of Object.entries(usb.axes)) s[`ps2_${k}`] = axis(gp.axes[i])
  return s
}

type SeatPad = NonNullable<PadLike> & Pick<Gamepad, 'index' | 'id'>
const browserPads = (): ArrayLike<SeatPad | null> =>
  typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : []

// ---------- Tay lạ: đoán bố cục, cài nút từng bước (học từ UrSimulator src/input/gamepad.ts + remap.ts, MIT, Khussein) ----------

/** Một nút / cần PS2 đọc từ đâu trên tay thật. */
export type Binding =
  | { kind: 'button'; index: number }
  /** Cần: giá trị = sign × trục (−1…1). */
  | { kind: 'axis'; index: number; sign: 1 | -1 }
  /** Cò bóp báo bằng trục: từ `rest` (nhả) tới `full` (bóp hết). */
  | { kind: 'axisRange'; index: number; rest: number; full: number }
  /** Mũi tên báo bằng trục: bấm khi trục gần `value` (trục mũ, hay mũi tên làm trục −1 / 1 của tay kiểu SNES). */
  | { kind: 'axisValue'; index: number; value: number }
  /** Một hướng của trục mũ 8 hướng (nhận cả đường chéo, như hatPad). */
  | { kind: 'hat'; index: number; dir: 'up' | 'right' | 'down' | 'left' }

/** Tên nút / cần PS2 (không tiền tố ps2_): PSB_CROSS … PSS_RY. */
export type Ps2Control = string
export type PadMapping = Record<Ps2Control, Binding>

/** Thứ tự cài nút từng bước (Cài nút): 4 nút mặt, 4 mũi tên, vai, Select / Start, nhấn cần, rồi hai cần. */
export const SETUP_ORDER: Ps2Control[] = [
  'PSB_CROSS', 'PSB_CIRCLE', 'PSB_SQUARE', 'PSB_TRIANGLE',
  'PSB_PAD_UP', 'PSB_PAD_DOWN', 'PSB_PAD_LEFT', 'PSB_PAD_RIGHT',
  'PSB_L1', 'PSB_R1', 'PSB_L2', 'PSB_R2', 'PSB_SELECT', 'PSB_START', 'PSB_L3', 'PSB_R3',
  'PSS_LX', 'PSS_LY', 'PSS_RX', 'PSS_RY',
]

/** Lời nhắc từng bước. */
export const SETUP_TEXT: Record<Ps2Control, string> = {
  PSB_CROSS: 'Bấm nút ✕ (dưới cùng của 4 nút bên phải)', PSB_CIRCLE: 'Bấm nút ○ (bên phải)', PSB_SQUARE: 'Bấm nút □ (bên trái)', PSB_TRIANGLE: 'Bấm nút △ (trên cùng)',
  PSB_PAD_UP: 'Bấm mũi tên LÊN', PSB_PAD_DOWN: 'Bấm mũi tên XUỐNG', PSB_PAD_LEFT: 'Bấm mũi tên TRÁI', PSB_PAD_RIGHT: 'Bấm mũi tên PHẢI',
  PSB_L1: 'Bấm L1 (vai trái trên)', PSB_R1: 'Bấm R1 (vai phải trên)', PSB_L2: 'Bóp L2 (vai trái dưới)', PSB_R2: 'Bóp R2 (vai phải dưới)',
  PSB_SELECT: 'Bấm SELECT', PSB_START: 'Bấm START', PSB_L3: 'Nhấn cần TRÁI xuống', PSB_R3: 'Nhấn cần PHẢI xuống',
  PSS_LX: 'Đẩy cần TRÁI sang PHẢI', PSS_LY: 'Đẩy cần TRÁI LÊN', PSS_RX: 'Đẩy cần PHẢI sang PHẢI', PSS_RY: 'Đẩy cần PHẢI LÊN',
}

const isStick = (c: Ps2Control) => c.startsWith('PSS_')
const isTrigger = (c: Ps2Control) => c === 'PSB_L2' || c === 'PSB_R2'

/** Bố cục chuẩn của trình duyệt dưới dạng PadMapping. */
export const STANDARD_MAPPING: PadMapping = {
  ...Object.fromEntries(Object.entries(PS2_BUTTONS).map(([k, i]) => [k, { kind: 'button', index: i } as Binding])),
  ...Object.fromEntries(Object.entries(PS2_AXES).map(([k, i]) => [k, { kind: 'axis', index: i, sign: 1 } as Binding])),
}

type RawPad = Pick<Gamepad, 'buttons' | 'axes'>
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

function readBinding(raw: RawPad, b: Binding | undefined): number {
  if (!b) return 0
  switch (b.kind) {
    case 'button': {
      const btn = raw.buttons[b.index]
      return btn ? Math.max(btn.value, btn.pressed ? 1 : 0) : 0
    }
    case 'axis':
      return clamp((raw.axes[b.index] ?? 0) * b.sign, -1, 1)
    case 'axisRange': {
      const span = b.full - b.rest
      return span === 0 ? 0 : clamp(((raw.axes[b.index] ?? b.rest) - b.rest) / span, 0, 1)
    }
    case 'axisValue':
      return Math.abs((raw.axes[b.index] ?? 99) - b.value) < 0.15 ? 1 : 0
    case 'hat':
      return hatPad(raw.axes[b.index] ?? 99)[b.dir] ? 1 : 0
  }
}

/** Đọc một tay theo bố cục `m` ra khoá ps2_* (nút 0/1, cần 0…255). */
export function readMapped(raw: RawPad, m: PadMapping): Ps2State {
  const s: Ps2State = {}
  for (const k of Object.keys(PS2_BUTTONS)) s[`ps2_${k}`] = readBinding(raw, m[k]) > 0.5 ? 1 : 0
  for (const k of Object.keys(PS2_AXES)) {
    const v = readBinding(raw, m[k])
    // Vùng chết 0,06 như UrSim: tay rẻ nằm −0,004 không thành 127.
    s[`ps2_${k}`] = m[k] && Math.abs(v) >= 0.06 ? axis(v) : 128
  }
  return s
}

/**
 * Đoán bố cục tay lạ từ tư thế nghỉ (`rest`: giá trị trục khi không chạm gì): nút theo thứ tự chuẩn, cần trái ở trục 0 / 1
 * (tay kiểu SNES: mũi tên chính là hai trục này ⇒ mũi tên lái như cần trái), cần phải ở hai trục còn lại nằm giữa,
 * trục nằm 9/7 là trục mũ (mũi tên), trục nằm ở đầu ±1 là cò L2 / R2. Sai thì "Cài nút" sửa.
 */
export function guessMapping(nButtons: number, rest: readonly number[]): PadMapping {
  const m: PadMapping = {}
  for (const [k, i] of Object.entries(PS2_BUTTONS)) if (i < nButtons) m[k] = { kind: 'button', index: i }
  const used = new Set<number>()
  const centered = (i: number) => i < rest.length && !used.has(i) && Math.abs(rest[i]) < 0.5
  if (centered(0) && centered(1)) {
    m.PSS_LX = { kind: 'axis', index: 0, sign: 1 }
    m.PSS_LY = { kind: 'axis', index: 1, sign: 1 }
    used.add(0).add(1)
  }
  const right = [2, 5, 3, 4].filter(centered).slice(0, 2)
  if (right.length === 2) {
    m.PSS_RX = { kind: 'axis', index: right[0], sign: 1 }
    m.PSS_RY = { kind: 'axis', index: right[1], sign: 1 }
    used.add(right[0]).add(right[1])
  }
  const hat = rest.findIndex((v, i) => !used.has(i) && v > 1.1 && v < 1.5)
  if (hat >= 0) {
    used.add(hat)
    for (const dir of ['up', 'right', 'down', 'left'] as const) m[`PSB_PAD_${dir.toUpperCase()}`] = { kind: 'hat', index: hat, dir }
  }
  const trig = rest.flatMap((v, i) => (!used.has(i) && Math.abs(v) > 0.9 && Math.abs(v) <= 1.01 ? [i] : []))
  if (trig.length >= 2) {
    m.PSB_L2 = { kind: 'axisRange', index: trig[0], rest: rest[trig[0]], full: -rest[trig[0]] }
    m.PSB_R2 = { kind: 'axisRange', index: trig[1], rest: rest[trig[1]], full: -rest[trig[1]] }
  }
  return m
}

/**
 * Tư thế nghỉ của một tay mới thấy: tay cắm sẵn chỉ hiện ra khi bấm một nút (có khi là mũi tên = trục), nên không lấy
 * khung đầu mà lấy giá trị mỗi trục giữ lâu nhất trong ~1,5 s đầu.
 */
export class RestTracker {
  private counts: Map<number, number>[] = []
  private frames = 0
  readonly window: number
  constructor(window = 90) {
    this.window = window
  }
  get settled(): boolean {
    return this.frames >= this.window
  }
  feed(axes: readonly number[]): void {
    if (this.settled) return
    this.frames++
    axes.forEach((v, i) => {
      const c = (this.counts[i] ??= new Map())
      const q = Math.round(v * 20) / 20
      c.set(q, (c.get(q) ?? 0) + 1)
    })
  }
  rest(): number[] {
    return this.counts.map((c) => [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0)
  }
}

const PRESS = 0.6
const AXIS_PRESS = 0.4
const BUTTON_RELEASE = 0.3
const AXIS_RELEASE = 0.2

/** Cài nút từng bước: mỗi khung đưa tư thế tay thật vào `update`; bước nào nhận được thì sang bước kế (phải nhả ra trước). */
export class PadSetup {
  readonly mapping: PadMapping = {}
  private step = 0
  private base: { buttons: number[]; axes: number[] } | null = null
  private waitRelease = false
  readonly order: Ps2Control[]
  constructor(order: Ps2Control[] = SETUP_ORDER) {
    this.order = order
  }
  get current(): Ps2Control | undefined {
    return this.order[this.step]
  }
  get index(): number {
    return this.step
  }
  get done(): boolean {
    return this.step >= this.order.length
  }
  skip(): void {
    if (!this.done) ((this.step += 1), (this.waitRelease = true))
  }
  update(raw: RawPad): Ps2Control | undefined {
    const buttons = Array.from(raw.buttons, (b) => Math.max(b.value, b.pressed ? 1 : 0))
    const axes = Array.from(raw.axes)
    // Khung đầu coi là "không chạm gì" (cò nằm −1 vẫn đúng).
    if (!this.base) return void (this.base = { buttons, axes })
    const base = this.base
    if (this.waitRelease) {
      const idle =
        buttons.every((v, i) => v < BUTTON_RELEASE || (base.buttons[i] ?? 0) >= BUTTON_RELEASE) &&
        axes.every((v, i) => Math.abs(v - (base.axes[i] ?? 0)) < AXIS_RELEASE)
      if (idle) this.waitRelease = false
      return undefined
    }
    const c = this.current
    if (!c) return undefined
    const pressed = buttons.findIndex((v, i) => v > PRESS && (base.buttons[i] ?? 0) < BUTTON_RELEASE)
    let moved = -1
    let best = AXIS_PRESS
    axes.forEach((v, i) => {
      const d = Math.abs(v - (base.axes[i] ?? 0))
      if (d > best) ((best = d), (moved = i))
    })
    let b: Binding | undefined
    if (isStick(c)) {
      if (moved >= 0) {
        // PS2: phải = 255 (trục +1), lên = 0 (trục −1).
        const want = c.endsWith('X') ? 1 : -1
        b = { kind: 'axis', index: moved, sign: (want * Math.sign(axes[moved] - (base.axes[moved] ?? 0))) as 1 | -1 }
      }
    } else if (pressed >= 0) b = { kind: 'button', index: pressed }
    else if (moved >= 0) {
      const rest = base.axes[moved] ?? 0
      const v = axes[moved]
      b = isTrigger(c)
        ? { kind: 'axisRange', index: moved, rest, full: clamp(rest + 2 * Math.sign(v - rest), -1, 1) }
        : { kind: 'axisValue', index: moved, value: Math.round(v * 100) / 100 }
    }
    if (!b) return undefined
    this.mapping[c] = b
    this.step++
    this.waitRelease = true
    return c
  }
}

/** Bố cục đã cài (Cài nút) theo id tay, lưu trong máy. */
export interface MappingStore {
  get(id: string): PadMapping | null
  set(id: string, m: PadMapping | null): void
}
export const PAD_MAPPINGS_KEY = 'tifa.padMappings'
export function localMappings(storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null): MappingStore {
  const all = (): Record<string, PadMapping> => {
    try {
      return JSON.parse(storage?.getItem(PAD_MAPPINGS_KEY) ?? '{}') ?? {}
    } catch {
      return {}
    }
  }
  return {
    get: (id) => all()[id] ?? null,
    set(id, m) {
      const a = all()
      if (m) a[id] = m
      else delete a[id]
      try {
        storage?.setItem(PAD_MAPPINGS_KEY, JSON.stringify(a))
      } catch {
        // Bộ nhớ bị chặn: bố cục chỉ giữ tới khi tắt app.
      }
    },
  }
}

/**
 * Tình trạng tay cầm của một ghế người lái: ok = bố cục chuẩn / tay đã đo; custom = đã Cài nút; guessed = tay lạ, đang
 * đoán nút (sai thì Cài nút); nonstandard = tay lạ chưa đoán được gì.
 */
export type SeatStatus = 'none' | 'ok' | 'custom' | 'guessed' | 'nonstandard' | 'lost'
/** Tay đang lái được robot (mọi tình trạng có bố cục). */
export const padUsable = (s: SeatStatus | undefined) => s === 'ok' || s === 'custom' || s === 'guessed'

/**
 * Gắn tay cầm vào ghế người lái theo lần cắm đầu tiên (ruling R26): tay cắm đầu tiên → Robot 1, tay kế → Robot 2,
 * nhớ theo `Gamepad.index` (giữ cả `id` để hiện). Tay của một ghế rút ra ⇒ ghế đó null (trung tính, Review Focus 1),
 * ghế khác giữ nguyên tay của mình; tay cắm lại đúng index đó thì về đúng ghế cũ. Không bao giờ dồn ghế.
 * Tay lạ: bố cục đã Cài nút (theo id) nếu có, không thì đoán từ tư thế nghỉ (RestTracker). Ghế đang Cài nút ⇒ trung tính.
 */
export class PadSeats {
  private readonly latched: ({ index: number; id: string } | null)[]
  private readonly rests = new Map<string, RestTracker>()
  /** Ghế đang Cài nút (robot của ghế đó đứng yên). */
  setup: { seat: number; wizard: PadSetup } | null = null

  readonly store: MappingStore

  constructor(seats = 2, store: MappingStore = localMappings()) {
    this.store = store
    this.latched = Array.from({ length: seats }, () => null)
  }

  /** Tay thật đang ở ghế `seat` (để Cài nút đọc thẳng). */
  raw(seat: number, get: () => ArrayLike<SeatPad | null> = browserPads): SeatPad | null {
    const l = this.latched[seat]
    return (l && Array.from(get()).find((p) => !!p && p.connected && p.index === l.index)) || null
  }

  /** Đổi tay của hai ghế (tay 1 ⇄ tay 2). */
  swap(): void {
    if (this.latched.length >= 2) [this.latched[0], this.latched[1]] = [this.latched[1], this.latched[0]]
  }

  read(get: () => ArrayLike<SeatPad | null> = browserPads): { pads: (Ps2State | null)[]; status: SeatStatus[]; ids: (string | null)[] } {
    const live = Array.from(get()).filter((p): p is SeatPad => !!p && p.connected)
    for (const p of live) {
      if (this.latched.some((l) => l?.index === p.index)) continue
      const free = this.latched.indexOf(null)
      if (free >= 0) this.latched[free] = { index: p.index, id: p.id }
    }
    const pads: (Ps2State | null)[] = []
    const status: SeatStatus[] = []
    this.latched.forEach((l, seat) => {
      const p = l ? live.find((q) => q.index === l.index) : undefined
      if (p && l) l.id = p.id
      let state: Ps2State | null = null
      let st: SeatStatus = !l ? 'none' : !p ? 'lost' : 'nonstandard'
      if (p) {
        const custom = this.store.get(p.id)
        const known = custom ? null : padState(p)
        if (custom) ((state = readMapped(p, custom)), (st = 'custom'))
        else if (known) ((state = known), (st = 'ok'))
        else {
          const key = `${p.index}|${p.id}`
          let t = this.rests.get(key)
          if (!t) this.rests.set(key, (t = new RestTracker()))
          t.feed(p.axes)
          const m = guessMapping(p.buttons.length, t.rest())
          if (Object.keys(m).length) ((state = readMapped(p, m)), (st = 'guessed'))
        }
      }
      if (this.setup?.seat === seat) state = null
      pads.push(state)
      status.push(st)
    })
    return { pads, status, ids: this.latched.map((l) => l?.id ?? null) }
  }
}

/**
 * Theo dõi những gì đã gửi cho một bo ảo và cho biết khoá nào cần gửi ở khung hình này: chỉ khoá đã đổi, trừ hai
 * lúc phải gửi đủ mọi khoá — vừa nạp chương trình (`reset`, bo ảo mới chưa có giá trị nào) và lúc tay vừa mất
 * (chuyển sang null), để không khoá nào kẹt ở giá trị cuối của tay đã rút.
 */
export class PadFeed {
  private sent: Ps2State | undefined
  private lost = false

  reset(): void {
    this.sent = undefined
  }

  next(pad: Ps2State | null): Ps2State {
    const target = pad ?? PS2_NEUTRAL
    const full = !this.sent || (pad === null && !this.lost)
    this.lost = pad === null
    const out: Ps2State = {}
    for (const [k, v] of Object.entries(target)) if (full || this.sent![k] !== v) out[k] = v
    this.sent = { ...target }
    return out
  }
}
