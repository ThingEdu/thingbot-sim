// Đăng ký một lần: khối ThingBlock thật (thingbot-core, siêu âm…) qua src/blocks.ts, cộng khối mắt dò line của TiGO.
import * as ScratchBlocks from '@scratch/scratch-blocks'
import { registerThingBlocks } from '../blocks.ts'
import { registerTigoBlocks, registerTigoGenerators } from './blocks-tigo.ts'

let done = false
export function registerTigo(): void {
  registerThingBlocks()
  if (done) return
  registerTigoBlocks(ScratchBlocks)
  registerTigoGenerators(ScratchBlocks.arduinoGenerator, ScratchBlocks.simGenerator, ScratchBlocks.ArduinoOrder)
  done = true
}
