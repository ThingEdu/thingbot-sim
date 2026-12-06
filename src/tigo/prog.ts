// Bộ dựng chương trình khối (serialization JSON của scratch-blocks) cho bài học TiGO: chỉ khối ThingBlock thật
// (thingbot-core, siêu âm), khối chuẩn scratch-blocks và khối mắt dò line của TiGO (blocks-tigo.ts).
import { LINE_BLOCK } from './blocks-tigo.ts'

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

export const init = (): B => ({ type: 'thingBotC3_init' })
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
export const not = (a: B): B => ({ type: 'operator_not', inputs: { OPERAND: { block: a } } })

/** «set motor M<m> go forward/backward at <speed>»; speed âm = lùi. */
export const motor = (m: 1 | 2, speed: number): B => ({
  type: 'thingBotC3_setMotor',
  fields: { MOTOR: String(m), DIRECTION: speed < 0 ? 'backward' : 'forward' },
  inputs: { SPEED: slot(Math.abs(speed)) },
})
/** Hai bánh: trái, phải (−100…100). */
export const drive = (left: number, right: number): B[] => [motor(1, left), motor(2, right)]
export const stop = (): B[] => drive(0, 0)
/** Chạy hai bánh `s` giây. */
export const leg = (left: number, right: number, s: number): B[] => [...drive(left, right), wait(s)]

export const led = (n: 1 | 2, brightness: number): B => ({ type: 'thingBotC3_setLed', fields: { LED: `LED_${n}` }, inputs: { BRIGHTNESS: slot(brightness) } })
export const button = (): B => ({ type: 'thingBotC3_switch' })
export const lineLeft = (): B => ({ type: LINE_BLOCK, fields: { PIN: '4' } })
export const lineRight = (): B => ({ type: LINE_BLOCK, fields: { PIN: '0' } })
/** Siêu âm cắm TRIG IO0, ECHO IO4 (đấu nối của robot ThingCore Siêu âm), đọc cm. */
export const sonar = (): B => ({ type: 'ultrasonic_readDistance', fields: { TRIG: 0, ECHO: 4, UNIT: 'CM' } })

// ---------- Hộp công cụ ----------
const block = (type: string, extra: object = {}) => ({ kind: 'block', type, ...extra })
const category = (name: string, colour: string, secondaryColour: string, contents: object[]) => ({ kind: 'category', name, colour, secondaryColour, contents })

export type Tool =
  | 'wait' | 'repeat' | 'forever' | 'if' | 'ifElse' | 'waitUntil' | 'repeatUntil'
  | 'compare' | 'logic'
  | 'led' | 'button'
  | 'line' | 'sonar'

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
    ...(has('compare') ? ['operator_lt', 'operator_gt'].map((t) => block(t, { inputs: { OPERAND1: shadow('text', 'TEXT', ''), OPERAND2: shadow('text', 'TEXT', '1500') } })) : []),
    ...(has('logic') ? [block('operator_and'), block('operator_or'), block('operator_not')] : []),
  ]
  const bot = [
    block('thingBotC3_init'),
    block('thingBotC3_setMotor', { fields: { MOTOR: '1', DIRECTION: 'forward' }, inputs: { SPEED: num(60) } }),
    has('led') && block('thingBotC3_setLed', { inputs: { BRIGHTNESS: num(100) } }),
    has('button') && block('thingBotC3_switch'),
  ].filter(Boolean) as object[]
  const sensors = [
    has('line') && block(LINE_BLOCK),
    has('sonar') && block('ultrasonic_readDistance', { fields: { TRIG: 0, ECHO: 4, UNIT: 'CM' } }),
  ].filter(Boolean) as object[]
  return {
    kind: 'categoryToolbox',
    contents: [
      { ...category('Sự kiện', '#FFD500', '#CC9900', [block('event_whenarduinobegin'), block('event_whenarduinoloop')]), categorystyle: 'events_category' },
      ...(control.length ? [category('Điều khiển', '#FFAB19', '#CF8B17', control)] : []),
      ...(ops.length ? [category('Toán tử', '#59C059', '#389438', ops)] : []),
      category('ThingCore', '#6600ff', '#4400aa', bot),
      ...(sensors.length ? [category('Cảm biến', '#0FBD8C', '#0B8E69', sensors)] : []),
    ],
  }
}

export const ALL_TOOLS: Tool[] = ['wait', 'repeat', 'forever', 'if', 'ifElse', 'waitUntil', 'repeatUntil', 'compare', 'logic', 'led', 'button', 'line', 'sonar']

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
