// Khối riêng duy nhất của TiGO: nút BOOT trên mạch ThingCore (S2, IO9, có điện trở kéo lên ⇒ nhấn = LOW) làm nút Start
// theo luật RFG (robot tự động hoàn toàn, chạy khi trọng tài cho xuất phát). Gói CoBot của ThingBlock chưa có khối đọc
// nút, nên TiGO thêm khối này; mã Arduino `digitalRead(9) == LOW`, mã mô phỏng đọc khoá `gpio9` của bo ảo.
// Lưu ý mạch thật: IO9 cũng là chân SCL của cổng I2C (cảm biến màu), và giữ BOOT lúc cắm điện thì mạch vào chế độ nạp.
import type * as SB from '@scratch/scratch-blocks'

type SimGen = typeof SB.simGenerator
type ArduinoGen = typeof SB.arduinoGenerator
type Order = typeof SB.ArduinoOrder

export const BOOT_BLOCK = 'tigo_bootPressed'
/** Khối servo SG90 cắm thẳng chân IO7 (mạch ThingCore không có cổng servo; anh Tuấn 06/12/2026). */
export const SERVO_BLOCK = 'tigo_servo'
/** Chân tín hiệu servo (hàng chân P4). Trùng robots.ts SERVO_PIN. */
export const SERVO_GPIO = 7
/** Trong mô phỏng servo đi qua kênh S1 (12) của PCA9685 ảo, như bánh xe đi qua M1/M2 (xem thingcore/sim.ts). */
export const SERVO_SIM_CHANNEL = 12
/** Chân nút BOOT. */
export const BOOT_PIN = 9

export function registerTigoBlocks(Blockly: typeof SB): void {
  Blockly.Blocks[BOOT_BLOCK] = {
    init(this: SB.Block) {
      this.jsonInit({
        message0: 'nút BOOT (Start) đang nhấn?',
        tooltip: 'Đúng khi nút BOOT (IO9) trên mạch ThingCore đang được nhấn. Dùng làm nút Start của trọng tài.',
        colour: '#0FA3A3',
        extensions: ['output_boolean'],
      })
    },
  }
  Blockly.Blocks[SERVO_BLOCK] = {
    init(this: SB.Block) {
      this.jsonInit({
        message0: 'servo SG90 (IO7) quay tới %1 độ',
        args0: [{ type: 'input_value', name: 'ANGLE', check: 'Number' }],
        tooltip: 'Quay servo SG90 cắm chân IO7 tới góc 0…180°. Xe Đặt Dầm: 0° kẹp dầm, 90° nhả dầm.',
        colour: '#0FA3A3',
        extensions: ['shape_statement'],
      })
    },
  }
}

export function registerTigoGenerators(arduino: ArduinoGen, sim: SimGen, Order: Order): void {
  arduino.forBlock[BOOT_BLOCK] = () => [`(digitalRead(${BOOT_PIN}) == LOW)`, Order.EQUALITY]
  sim.forBlock[BOOT_BLOCK] = () => [`($.digitalRead(${BOOT_PIN}) === 0)`, Order.EQUALITY]
  sim.typeFor[BOOT_BLOCK] = () => 'bool'

  arduino.forBlock[SERVO_BLOCK] = (block: SB.Block) => {
    arduino.globals.set(
      'tigo_servo',
      [
        `#define TIGO_SERVO_PIN ${SERVO_GPIO}  // servo SG90: dây cam vào IO7, đỏ 5V, nâu GND`,
        '// Quay servo tới góc 0..180: xung 50 Hz, 0,5 ms (0°) … 2,5 ms (180°), PWM 16 bit.',
        'void tigoServo(int deg) {',
        '\tdeg = constrain(deg, 0, 180);',
        '\tledcWrite(TIGO_SERVO_PIN, map(deg, 0, 180, 1638, 8192));',
        '}',
      ].join('\n'),
    )
    arduino.setups.set('tigo_servo', 'ledcAttach(TIGO_SERVO_PIN, 50, 16);  // servo SG90 ở IO7')
    return `tigoServo(${arduino.valueToCode(block, 'ANGLE', Order.NONE) || '0'});`
  }
  sim.forBlock[SERVO_BLOCK] = (block: SB.Block) => {
    sim.globals.set(
      'tigo_servo',
      [
        'function tigoServo(deg) {',
        '  deg = $.constrain($.toInt(deg), 0, 180);',
        `  if (typeof pwm !== 'undefined') pwm.setPWM(${SERVO_SIM_CHANNEL}, 0, 102 + $.idiv($.imul(deg, 410), 180));`,
        '}',
      ].join('\n'),
    )
    return `tigoServo(${sim.valueToCode(block, 'ANGLE', Order.NONE) || '0'});`
  }
}
