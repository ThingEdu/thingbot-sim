// Đăng ký một lần: khối ThingBlock thật (thingbot-core, siêu âm… qua src/blocks.ts), khối ThingCore (gói CoBot của
// ThingBlock, thingcore/) và nút BOOT của TiGO.
import * as ScratchBlocks from '@scratch/scratch-blocks'
import { registerThingBlocks } from '../blocks.ts'
import { registerTigoBlocks, registerTigoGenerators } from './blocks-tigo.ts'
import { registerBlocks as registerThingCoreBlocks } from './thingcore/blocks.ts'
import { registerGenerators as registerThingCoreGenerators } from './thingcore/generator.ts'
import { registerThingCoreSim } from './thingcore/sim.ts'

let done = false
export function registerTigo(): void {
  registerThingBlocks()
  if (done) return
  registerThingCoreBlocks(ScratchBlocks)
  registerThingCoreGenerators(ScratchBlocks.arduinoGenerator, ScratchBlocks.ArduinoOrder)
  registerThingCoreSim(ScratchBlocks.simGenerator, ScratchBlocks.ArduinoOrder)
  registerTigoBlocks(ScratchBlocks)
  registerTigoGenerators(ScratchBlocks.arduinoGenerator, ScratchBlocks.simGenerator, ScratchBlocks.ArduinoOrder)
  done = true
}
