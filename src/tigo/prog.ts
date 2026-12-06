// Bộ dựng chương trình khối (serialization JSON của scratch-blocks) cho bài học TiGO: khối ThingCore (gói CoBot của
// ThingBlock, thingcore/), khối siêu âm của ThingBlock, khối chuẩn scratch-blocks và nút BOOT của TiGO (blocks-tigo.ts).
// Không import thingcore/blocks.ts ở đây (tệp đó nạp JSON) để lessons.ts chạy thẳng được trong Node.
import { BOOT_BLOCK, SERVO_BLOCK } from './blocks-tigo.ts'
import { SONAR_PINS } from './robots.ts'

export type B = Record<string, unknown>

const shadow = (type: string, field: string, value: unknown) => ({ shadow: { type, fields: { [field]: value } } })
export const num = (v: number) => shadow('math_number', 'NUM', v)
const slot = (v: number | B) => (typeof v === 'number' ? num(v) : { ...num(0), block: v })
const textSlot = (v: number | B) => (typeof v === 'number' ? shadow('text', 'TEXT', String(v)) : { ...shadow('text', 'TEXT', ''), block: v })

/** Nối các khối lệnh thành một chồng. */
export const chain = (...bs: (B | B[] | null | undefined)[]): B | undefined =>
  bs
    .flat()
    .filter((b): b is B => !!b)
    .reduceRight<B | undefined>((next, b) => ({ ...b, ...(next ? { next: { block: next } } : {}) }), undefined)

export const hat = (type: string, x: number, y: number, ...body: (B | B[])[]): B => {
  const next = chain(...body)
  return { type, x, y, ...(next ? { next: { block: next } } : {}) }
}
/** «khi Arduino khởi động» + init ThingBot + các khối. */
export const setup = (...body: (B | B[])[]): B => hat('event_whenarduinobegin', 40, 40, init(), ...body)
export const loop = (y: number, ...body: (B | B[])[]): B => hat('event_whenarduinoloop', 40, y, ...body)
export const program = (...blocks: B[]) => ({ blocks: { languageVersion: 0, blocks } })

export const init = (): B => ({ type: 'cobotC3_init' })
export const wait = (s: number): B => ({ type: 'control_wait', inputs: { DURATION: shadow('math_positive_number', 'NUM', s) } })
export const repeat = (n: number, ...body: (B | B[])[]): B => {
  const sub = chain(...body)
  return { type: 'control_repeat', inputs: { TIMES: shadow('math_whole_number', 'NUM', n), ...(sub ? { SUBSTACK: { block: sub } } : {}) } }
}
export const forever = (...body: (B | B[])[]): B => {
  const sub = chain(...body)
  return { type: 'control_forever', inputs: sub ? { SUBSTACK: { block: sub } } : {} }
}
export const waitUntil = (cond: B): B => ({ type: 'control_wait_until', inputs: { CONDITION: { block: cond } } })
export const repeatUntil = (cond: B, ...body: (B | B[])[]): B => {
  const sub = chain(...body)
  return { type: 'control_repeat_until', inputs: { CONDITION: { block: cond }, ...(sub ? { SUBSTACK: { block: sub } } : {}) } }
}
export const ifThen = (cond: B, ...body: (B | B[])[]): B => {
  const sub = chain(...body)
  return { type: 'control_if', inputs: { CONDITION: { block: cond }, ...(sub ? { SUBSTACK: { block: sub } } : {}) } }
}
export const ifElse = (cond: B, then: (B | B[])[], otherwise: (B | B[])[]): B => {
  const a = chain(...then)
  const b = chain(...otherwise)
  return { type: 'control_if_else', inputs: { CONDITION: { block: cond }, ...(a ? { SUBSTACK: { block: a } } : {}), ...(b ? { SUBSTACK2: { block: b } } : {}) } }
}

const compare = (type: string) => (a: number | B, b: number | B): B => ({ type, inputs: { OPERAND1: textSlot(a), OPERAND2: textSlot(b) } })
export const lt = compare('operator_lt')
export const gt = compare('operator_gt')
export const and = (a: B, b: B): B => ({ type: 'operator_and', inputs: { OPERAND1: { block: a }, OPERAND2: { block: b } } })
export const or = (a: B, b: B): B => ({ type: 'operator_or', inputs: { OPERAND1: { block: a }, OPERAND2: { block: b } } })
export const not = (a: B): B => ({ type: 'operator_not', inputs: { OPERAND: { block: a } } })

/** «động cơ trái/phải tốc độ <speed> %»; speed âm = lùi. M1 = bánh trái, M2 = bánh phải. */
export const motor = (m: 1 | 2, speed: number): B => ({
  type: 'cobotC3_setMotor',
  fields: { MOTOR: m === 1 ? 'left' : 'right' },
  inputs: { SPEED: slot(speed) },
})
/** «dừng ThingCore». */
export const halt = (): B => ({ type: 'cobotC3_stop' })
/** Hai bánh: trái, phải (−100…100); cả hai 0 là khối «dừng». */
export const drive = (left: number, right: number): B[] => (left === 0 && right === 0 ? [halt()] : [motor(1, left), motor(2, right)])
export const stop = (): B[] => [halt()]
/** Chạy hai bánh `s` giây. */
export const leg = (left: number, right: number, s: number): B[] => [...drive(left, right), wait(s)]

/** «nút BOOT (Start) đang nhấn?» */
export const button = (): B => ({ type: BOOT_BLOCK })
/** «servo SG90 (IO7) quay tới deg độ». */
export const servo = (deg: number): B => ({ type: SERVO_BLOCK, inputs: { ANGLE: slot(deg) } })
/** «đọc mắt n» (1…4 từ trái sang phải): 0…4095, vạch đen số nhỏ. */
export const eye = (n: 1 | 2 | 3 | 4): B => ({ type: 'cobotC3_readEye', fields: { EYE: String(n) } })
/** «mắt n thấy vạch?» (ngưỡng mặc định 2000). */
export const onLine = (n: 1 | 2 | 3 | 4): B => ({ type: 'cobotC3_onLine', fields: { EYE: String(n) } })
/** Siêu âm cắm TRIG IO3, ECHO IO4 (robot ThingCore Siêu âm), đọc cm. */
export const sonar = (): B => ({ type: 'ultrasonic_readDistance', fields: { TRIG: SONAR_PINS.trig, ECHO: SONAR_PINS.echo, UNIT: 'CM' } })

// ---------- Hộp công cụ ----------
const block = (type: string, extra: object = {}) => ({ kind: 'block', type, ...extra })
const category = (name: string, colour: string, secondaryColour: string, contents: object[]) => ({ kind: 'category', name, colour, secondaryColour, contents })

export type Tool =
  | 'wait' | 'repeat' | 'forever' | 'if' | 'ifElse' | 'waitUntil' | 'repeatUntil'
  | 'compare' | 'logic'
  | 'button'
  | 'servo'
  | 'line' | 'pattern' | 'sonar'

/** Hộp công cụ theo bài: luôn có Sự kiện + init + set motor; mở thêm khối theo danh sách `tools`. */
export function toolbox(tools: Tool[]): object {
  const has = (t: Tool) => tools.includes(t)
  const control = [
    has('wait') && block('control_wait', { inputs: { DURATION: shadow('math_positive_number', 'NUM', 1) } }),
    has('repeat') && block('control_repeat', { inputs: { TIMES: shadow('math_whole_number', 'NUM', 4) } }),
    has('forever') && block('control_forever'),
    has('if') && block('control_if'),
    has('ifElse') && block('control_if_else'),
    has('waitUntil') && block('control_wait_until'),
    has('repeatUntil') && block('control_repeat_until'),
  ].filter(Boolean) as object[]
  const ops = [
    ...(has('compare') ? ['operator_lt', 'operator_gt'].map((t) => block(t, { inputs: { OPERAND1: shadow('text', 'TEXT', ''), OPERAND2: shadow('text', 'TEXT', '2000') } })) : []),
    ...(has('logic') ? [block('operator_and'), block('operator_or'), block('operator_not')] : []),
  ]
  const speed = (n: number) => ({ SPEED: num(n) })
  const bot = [
    block('cobotC3_init'),
    block('cobotC3_setMotor', { fields: { MOTOR: 'left' }, inputs: speed(60) }),
    block('cobotC3_drive', { inputs: speed(60) }),
    block('cobotC3_stop'),
    block('cobotC3_setTrim', { inputs: { PERCENT: num(0) } }),
    has('button') && block(BOOT_BLOCK),
    has('servo') && block(SERVO_BLOCK, { inputs: { ANGLE: num(90) } }),
  ].filter(Boolean) as object[]
  const sensors = [
    ...(has('line') ? [block('cobotC3_readEye'), block('cobotC3_onLine'), block('cobotC3_setLine', { inputs: { THRESHOLD: num(2000) } })] : []),
    ...(has('pattern') ? [block('cobotC3_pattern'), block('cobotC3_patternIs', { inputs: { PATTERN: shadow('text', 'TEXT', '0110') } })] : []),
    has('sonar') && block('ultrasonic_readDistance', { fields: { TRIG: SONAR_PINS.trig, ECHO: SONAR_PINS.echo, UNIT: 'CM' } }),
  ].filter(Boolean) as object[]
  return {
    kind: 'categoryToolbox',
    contents: [
      { ...category('Sự kiện', '#FFD500', '#CC9900', [block('event_whenarduinobegin'), block('event_whenarduinoloop')]), categorystyle: 'events_category' },
      ...(control.length ? [category('Điều khiển', '#FFAB19', '#CF8B17', control)] : []),
      ...(ops.length ? [category('Toán tử', '#59C059', '#389438', ops)] : []),
      category('ThingCore', '#0FA3A3', '#0B7A7A', bot),
      ...(sensors.length ? [category('Cảm biến', '#5C6BC0', '#3F4CA0', sensors)] : []),
    ],
  }
}

export const ALL_TOOLS: Tool[] = ['wait', 'repeat', 'forever', 'if', 'ifElse', 'waitUntil', 'repeatUntil', 'compare', 'logic', 'button', 'servo', 'line', 'pattern', 'sonar']

/** Mọi opcode trong chương trình (khối, bóng của ô nhập, khối nối tiếp). */
export function opcodes(state: object): Set<string> {
  const out = new Set<string>()
  type S = { type: string; inputs?: Record<string, { shadow?: S; block?: S }>; next?: { block?: S } }
  const visit = (b: S | undefined): void => {
    if (!b) return
    out.add(b.type)
    for (const input of Object.values(b.inputs ?? {})) (visit(input.shadow), visit(input.block))
    visit(b.next?.block)
  }
  for (const b of (state as { blocks?: { blocks?: S[] } }).blocks?.blocks ?? []) visit(b)
  return out
}
