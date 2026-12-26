// Màn «Workshop cơ cấu» (mentor, bản web máy chủ TiFa). Tạm là khung giữ chỗ; Task 5 thay bằng màn thật.
import { injectCss } from './home.ts'

export interface CoCauScreen {
  readonly shown: boolean
  show(): void
  hide(): void
}

export function createCoCauScreen(root: HTMLElement, on: { home(): void }): CoCauScreen {
  injectCss()
  const box = document.createElement('section')
  box.className = 'hm'
  box.dataset.screen = 'coCau'
  box.setAttribute('aria-label', 'Workshop cơ cấu')
  box.hidden = true
  const inner = document.createElement('div')
  inner.className = 'hm-in'
  const h = document.createElement('h2')
  h.textContent = 'Workshop cơ cấu — đang dựng'
  const back = document.createElement('button')
  back.type = 'button'
  back.className = 'hm-link'
  back.dataset.act = 'home'
  back.textContent = 'Về màn chính'
  back.onclick = on.home
  inner.append(h, back)
  box.append(inner)
  root.append(box)
  return {
    get shown() {
      return !box.hidden
    },
    show() {
      box.hidden = false
      back.focus()
    },
    hide() {
      box.hidden = true
    },
  }
}
