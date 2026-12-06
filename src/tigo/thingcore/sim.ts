// Mã mô phỏng cho khối ThingCore (khối CoBot của ThingBlock): cùng ý nghĩa với generator.ts từng dòng. ThingBlock chưa có
// bản mô phỏng cho gói này, nên TiGO viết. Bo ảo của thingblock-sim chưa ghi lại xung ledcWrite, nên hai bánh được đặt
// lên kênh M1 / M2 của PCA9685 ảo (đúng kênh và thang mà runner.ts / decodePorts đọc) — chỉ là cách nối bên trong mô
// phỏng, mã Arduino vẫn là mã CoBot thật (ledcWrite trên IO2/IO10 và IO6/IO5). Mắt 1…4 đọc `$.analogRead(<chân>)`.
import type { Block } from '@scratch/scratch-blocks'
import type { RegisterSimGenerators } from '@thingblock/resource/shared/types'

/** Chân mắt 1…4 (trái → phải) và tốc độ hai bánh theo kiểu chạy, như generator.ts. */
export const EYE_PINS = [4, 3, 1, 0]
const MOVE_WHEELS: Record<string, [number, number]> = {
  forward: [1, 1],
  backward: [-1, -1],
  turnLeft: [0, 1],
  turnRight: [1, 0],
  spinLeft: [-1, 1],
  spinRight: [1, -1],
}

const BOARD = [
  'const pwm = $.hw.Adafruit_PWMServoDriver();',
  // kênh PCA9685 ảo của M1 (bánh trái) và M2 (bánh phải): [A = lùi, B = tiến], như src/fanroc/ports.ts
  'const COBOT_LEFT = [2, 3], COBOT_RIGHT = [4, 5];',
  `const cobotEyePins = [${EYE_PINS.join(', ')}];`,
  'let cobotTrim = 0;',
  'let cobotLineThreshold = 2000;',
  'let cobotLineBelow = true;',
  'function cobotMotor(side, speed) {',
  '  speed = $.constrain($.toInt(speed), -100, 100);',
  '  const duty = $.idiv($.imul(Math.abs(speed), 4095), 100);',
  '  pwm.setPWM(side[0], 0, speed < 0 ? duty : 0);',
  '  pwm.setPWM(side[1], 0, speed > 0 ? duty : 0);',
  '}',
  'function cobotWheels(left, right) {',
  '  left = $.constrain($.toInt(left), -100, 100);',
  '  right = $.idiv($.imul($.constrain($.toInt(right), -100, 100), 100 + cobotTrim), 100);',
  '  if (Math.abs(right) > 100) {',
  '    left = $.idiv($.imul(left, 100), Math.abs(right));',
  '    right = right > 0 ? 100 : -100;',
  '  }',
  '  cobotMotor(COBOT_LEFT, left);',
  '  cobotMotor(COBOT_RIGHT, right);',
  '}',
  'function cobotEye(n) {',
  '  return $.analogRead(cobotEyePins[$.constrain(n, 1, 4) - 1]);',
  '}',
  'function cobotOnLine(n) {',
  '  const r = cobotEye(n);',
  '  return cobotLineBelow ? r <= cobotLineThreshold : r >= cobotLineThreshold;',
  '}',
  'function cobotPattern() {',
  '  let p = "";',
  '  for (let n = 1; n <= 4; n++) p += cobotOnLine(n) ? "1" : "0";',
  '  return p;',
  '}',
  'function cobotPatternIs(want) {',
  '  const now = cobotPattern();',
  '  want = String(want);',
  '  for (let i = 0; i < 4 && i < want.length; i++) {',
  '    const w = want.charAt(i);',
  '    if ((w === "0" || w === "1") && w !== now.charAt(i)) return false;',
  '  }',
  '  return true;',
  '}',
].join('\n')

export const registerThingCoreSim: RegisterSimGenerators = (generator, Order) => {
  const field = (block: Block, name: string, fallback: string): string => {
    const v: unknown = block.getFieldValue(name)
    return typeof v === 'string' ? v : fallback
  }
  const board = () => {
    generator.globals.set('cobot_board', BOARD)
    generator.setups.set('cobot_board', 'pwm.begin();')
  }
  const num = (block: Block, name: string) => generator.inputAs(block, name, 'int')
  const eye = (block: Block) => Math.min(4, Math.max(1, Number(field(block, 'EYE', '1')) || 1))

  generator.forBlock.cobotC3_init = () => (board(), '')
  generator.forBlock.cobotC3_drive = (block) => {
    board()
    const [l, r] = MOVE_WHEELS[field(block, 'MOVE', 'forward')] ?? MOVE_WHEELS.forward
    const s = num(block, 'SPEED')
    const w = (k: number) => (k === 0 ? '0' : k > 0 ? `(${s})` : `-(${s})`)
    return `cobotWheels(${w(l)}, ${w(r)});`
  }
  generator.forBlock.cobotC3_stop = () => (board(), 'cobotWheels(0, 0);')
  generator.forBlock.cobotC3_setMotor = (block) => {
    board()
    const side = field(block, 'MOTOR', 'left') === 'right' ? 'COBOT_RIGHT' : 'COBOT_LEFT'
    return `cobotMotor(${side}, ${num(block, 'SPEED')});`
  }
  generator.forBlock.cobotC3_setTrim = (block) => (board(), `cobotTrim = ${num(block, 'PERCENT')};`)
  generator.forBlock.cobotC3_readEye = (block) => (board(), [`cobotEye(${eye(block)})`, Order.ATOMIC])
  generator.typeFor.cobotC3_readEye = () => 'int'
  generator.forBlock.cobotC3_onLine = (block) => (board(), [`cobotOnLine(${eye(block)})`, Order.ATOMIC])
  generator.typeFor.cobotC3_onLine = () => 'bool'
  generator.forBlock.cobotC3_setLine = (block) => {
    board()
    const below = field(block, 'SIDE', 'below') !== 'above'
    return `cobotLineBelow = ${below};\ncobotLineThreshold = ${num(block, 'THRESHOLD')};`
  }
  generator.forBlock.cobotC3_pattern = () => (board(), ['cobotPattern()', Order.ATOMIC])
  generator.typeFor.cobotC3_pattern = () => 'String'
  generator.forBlock.cobotC3_patternIs = (block) => {
    board()
    return [`cobotPatternIs(${generator.valueToCode(block, 'PATTERN', Order.NONE) || '""'})`, Order.ATOMIC]
  }
  generator.typeFor.cobotC3_patternIs = () => 'bool'
  // Đèn hồng ngoại / đèn trắng: sàn ảo luôn được chiếu sáng, không đổi gì trong mô phỏng.
  generator.forBlock.cobotC3_irLight = () => (board(), '')
  generator.forBlock.cobotC3_whiteLight = () => (board(), '')
}
