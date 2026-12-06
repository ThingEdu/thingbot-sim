// Khối riêng duy nhất của TiGO: nút BOOT trên mạch ThingCore (S2, IO9, có điện trở kéo lên ⇒ nhấn = LOW) làm nút Start
// theo luật RFG (robot tự động hoàn toàn, chạy khi trọng tài cho xuất phát). Gói CoBot của ThingBlock chưa có khối đọc
// nút, nên TiGO thêm khối này; mã Arduino `digitalRead(9) == LOW`, mã mô phỏng đọc khoá `gpio9` của bo ảo.
// Lưu ý mạch thật: IO9 cũng là chân SCL của cổng I2C (cảm biến màu), và giữ BOOT lúc cắm điện thì mạch vào chế độ nạp.
import type * as SB from '@scratch/scratch-blocks'

type SimGen = typeof SB.simGenerator
type ArduinoGen = typeof SB.arduinoGenerator
type Order = typeof SB.ArduinoOrder

export const BOOT_BLOCK = 'tigo_bootPressed'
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
}

export function registerTigoGenerators(arduino: ArduinoGen, sim: SimGen, Order: Order): void {
  arduino.forBlock[BOOT_BLOCK] = () => [`(digitalRead(${BOOT_PIN}) == LOW)`, Order.EQUALITY]
  sim.forBlock[BOOT_BLOCK] = () => [`($.digitalRead(${BOOT_PIN}) === 0)`, Order.EQUALITY]
  sim.typeFor[BOOT_BLOCK] = () => 'bool'
}
