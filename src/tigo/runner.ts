// Chạy chương trình khối của từng robot trên bo ThingBot ảo (thingblock-sim) khớp nhịp với thế giới vật lý TiGO.
// Mỗi khung: đọc cảm biến từ thế giới → đặt vào bo ảo (chỉ khi đổi) → bo ảo chạy đúng `ms` mili giây → giải mã 16 kênh
// PWM ra M1 (bánh trái) / M2 (bánh phải) → thế giới bước `ms`. Bo ảo tạo với `now: () => 0` nên luôn chạy đủ thời gian
// được giao: trang và phép thử Node cho cùng một kết quả (lời giải mẫu chạy trong phép thử là chạy y như trên trang).
import { decodePorts } from '../fanroc/ports.ts'
import type { Pose } from './field.ts'
import type { TigoWorld } from './world.ts'
import { SONAR_PINS } from './robots.ts'
import { BOOT_PIN } from './blocks-tigo.ts'

/** Phần của `Session` (thingblock-sim) mà TiGO dùng. */
export interface SessionLike {
  running: boolean
  tick(ms: number): { pwm: number[]; error?: string; running: boolean; t: number; block?: string; serial?: string }
  setInput(key: string, value: number): void
}

/** Khoá đầu vào bo ảo: mắt dò line `adc<chân>`, siêu âm TRIG IO7 ECHO IO20 (khoá của sim-extra.ts), nút BOOT IO9 (nhấn = 0). */
export const INPUT = { sonar: `adcsonar_${SONAR_PINS.trig}_${SONAR_PINS.echo}`, button: `gpio${BOOT_PIN}` } as const

export const FRAME_MS = 16

export interface TraceRow {
  t: number
  robots: { pose: Pose; m1: number; m2: number; ir: Partial<Record<number, number>>; sonar?: number | null; pressed: boolean }[]
}

export class TigoRunner {
  readonly world: TigoWorld
  readonly sessions: (SessionLike | null)[]
  /** Lỗi chạy của từng robot (dừng robot đó). */
  readonly errors: (string | undefined)[]
  /** Khối đang chạy của từng robot (để tô sáng). */
  readonly blocks: (string | undefined)[]
  readonly serial: string[]
  /** Nhật ký mỗi 100 ms để chấm bài. */
  readonly trace: TraceRow[] = []
  private last: Map<string, number>[]
  private nextTrace = 0

  constructor(world: TigoWorld, sessions: (SessionLike | null)[]) {
    this.world = world
    this.sessions = sessions
    this.errors = sessions.map(() => undefined)
    this.blocks = sessions.map(() => undefined)
    this.serial = sessions.map(() => '')
    this.last = sessions.map(() => new Map())
    for (const s of sessions) if (s) s.running = true
    this.record()
  }

  get t(): number {
    return this.world.t
  }

  /** Giữ / thả nút Start (SW) trên mạch của robot i. */
  press(i: number, down: boolean): void {
    const r = this.world.robots[i]
    if (r) r.pressed = down
  }

  private put(i: number, key: string, value: number): void {
    const m = this.last[i]
    if (m.get(key) === value) return
    m.set(key, value)
    this.sessions[i]?.setInput(key, value)
  }

  /** Chạy thêm `ms` mili giây (chia thành khung FRAME_MS). */
  run(ms: number): void {
    let left = ms
    while (left > 1e-6) {
      const h = Math.min(FRAME_MS, left)
      this.frame(h)
      left -= h
    }
  }

  private frame(ms: number): void {
    const w = this.world
    this.sessions.forEach((s, i) => {
      if (!s) return
      const r = w.robots[i]
      if (this.errors[i]) {
        w.command(i, 0, 0)
        return
      }
      const sn = w.sensors(i)
      for (const [pin, v] of Object.entries(sn.ir)) if (v !== undefined) this.put(i, `adc${pin}`, Math.round(v))
      if (sn.sonarCm !== null) this.put(i, INPUT.sonar, sn.sonarCm)
      this.put(i, INPUT.button, r.pressed ? 0 : 1)
      const snap = s.tick(ms)
      if (snap.error) {
        this.errors[i] = snap.error
        w.command(i, 0, 0)
        return
      }
      this.blocks[i] = snap.block
      if (typeof snap.serial === 'string') this.serial[i] = snap.serial
      const p = decodePorts(snap.pwm)
      w.command(i, p.M1, p.M2)
      if (p.S1 !== null) w.servo(i, p.S1)
    })
    w.step(ms / 1000)
    if (w.t + 1e-9 >= this.nextTrace) this.record()
  }

  private record(): void {
    const w = this.world
    this.trace.push({
      t: w.t,
      robots: w.robots.map((r, i) => {
        const sn = w.sensors(i)
        return { pose: { x: r.x, y: r.y, th: r.th }, m1: r.cmdL, m2: r.cmdR, ir: sn.ir, sonar: sn.sonarCm, pressed: r.pressed }
      }),
    })
    this.nextTrace = w.t + 0.1
  }
}
