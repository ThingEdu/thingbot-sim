// Màn «Workshop cơ cấu» (mentor, bản web máy chủ TiFa). Tệp này chỉ là vỏ: màn thật (co-cau/screen.ts) và khung 3D
// (co-cau/view.ts, GLTFLoader) được import động khi mở màn, nên gói trang thi đấu không nặng thêm. Rời màn ⇒ giải phóng
// WebGL. `cu` (khung hỏi Cú Mentor) cắm sau.
import { injectCss } from './home.ts'
import type { CuPanelFactory } from '../co-cau/screen.ts'

export interface CoCauScreen {
  readonly shown: boolean
  show(): void
  hide(): void
}

export function createCoCauScreen(root: HTMLElement, on: { home(): void; cu?: CuPanelFactory }): CoCauScreen {
  injectCss()
  const box = document.createElement('section')
  box.className = 'hm'
  box.dataset.screen = 'coCau'
  box.setAttribute('aria-label', 'Workshop cơ cấu')
  box.hidden = true
  root.append(box)
  let screen: { dispose(): void } | null = null
  /** Lần hiện màn: import động xong sau khi đã rời màn thì bỏ. */
  let token = 0

  const release = () => {
    token++
    screen?.dispose()
    screen = null
  }
  const dangTai = () => {
    const p = document.createElement('p')
    p.className = 'hm-in'
    p.textContent = 'Đang mở Workshop cơ cấu…'
    box.replaceChildren(p)
  }
  return {
    get shown() {
      return !box.hidden
    },
    show() {
      release()
      box.hidden = false
      dangTai()
      const mine = token
      Promise.all([import('../co-cau/screen.ts'), import('../co-cau/view.ts')])
        .then(([s, v]) => {
          if (mine !== token) return
          screen = s.createCoCauScreen(box, { view: v.createCoCauView, back: on.home, cu: on.cu })
          box.querySelector<HTMLElement>('[data-act="home"]')?.focus()
        })
        .catch((e: unknown) => {
          if (mine !== token) return
          console.warn('Workshop cơ cấu:', e)
          const p = document.createElement('div')
          p.className = 'hm-in'
          const b = document.createElement('button')
          b.type = 'button'
          b.className = 'hm-link'
          b.dataset.act = 'home'
          b.textContent = 'Về màn chính'
          b.onclick = on.home
          p.append('Máy này chưa mở được Workshop cơ cấu (cần WebGL). ', b)
          box.replaceChildren(p)
        })
    },
    hide() {
      box.hidden = true
      release()
      box.replaceChildren()
    },
  }
}
