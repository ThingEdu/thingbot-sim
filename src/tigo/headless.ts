// Bản không giao diện cho phép thử Node: như src/fanroc/headless.ts, cộng khối của TiGO.
import { useDom as fanrocUseDom } from '../fanroc/headless.ts'
import { registerTigo } from './register.ts'

export { generate, known, blockTypes, Session } from '../fanroc/headless.ts'

export function useDom(window: object): void {
  fanrocUseDom(window)
  registerTigo()
}
