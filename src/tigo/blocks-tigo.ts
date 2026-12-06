// Khối riêng của TiGO: mắt dò line hồng ngoại (analog) trên chân IO4 / IO0 của ThingBot Core.
// ThingBlock (commit 866ff1c) chưa có khối đọc analog nên TiGO thêm một khối, sinh mã Arduino `analogRead(<chân>)` —
// đúng lệnh nạp lên mạch thật — và mã mô phỏng `$.analogRead(<chân>)` (bo ảo đọc khoá `adc<chân>`, runner.ts đặt vào).
// Khi ThingBlock có khối này (đề xuất gói `ir-line`), đổi sang khối của ThingBlock và bỏ tệp này.
import type * as SB from '@scratch/scratch-blocks'

type Blockly = typeof SB
type SimGen = typeof SB.simGenerator
type ArduinoGen = typeof SB.arduinoGenerator
type Order = typeof SB.ArduinoOrder

export const LINE_BLOCK = 'tigo_readLine'
const COLOUR = '#0FBD8C'
const SECONDARY = '#0B8E69'

export function registerTigoBlocks(Blockly: Blockly): void {
  Blockly.Blocks[LINE_BLOCK] = {
    init(this: SB.Block) {
      this.jsonInit({
        message0: 'mắt dò line %1 đọc giá trị',
        args0: [
          {
            type: 'field_dropdown',
            name: 'PIN',
            options: [
              ['trái (IO4)', '4'],
              ['phải (IO0)', '0'],
            ],
          },
        ],
        colour: COLOUR,
        secondaryColour: SECONDARY,
        extensions: ['output_number'],
      })
    },
  }
}

const pin = (block: SB.Block): string => {
  const v: unknown = block.getFieldValue('PIN')
  return v === '0' ? '0' : '4'
}

export function registerTigoGenerators(arduino: ArduinoGen, sim: SimGen, Order: Order): void {
  arduino.forBlock[LINE_BLOCK] = (block) => [`analogRead(${pin(block)})`, Order.ATOMIC]
  sim.forBlock[LINE_BLOCK] = (block) => [`$.analogRead(${pin(block)})`, Order.ATOMIC]
  sim.typeFor[LINE_BLOCK] = () => 'int'
}
