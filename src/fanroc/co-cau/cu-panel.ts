// Khung hỏi Cú Mentor cạnh khung 3D (Workshop cơ cấu). Dựng một lần khi mở màn; module / chi tiết đang chọn đọc bằng
// `ctx()` đúng lúc hỏi. Mọi chữ máy chủ gửi về đều đưa vào textContent (không HTML).
import { coCu, hoiCu, cauHoiHopLe, MAX_CAU_HOI, type LuotCu } from './cu.ts'
import type { CuPanelFactory } from './screen.ts'

const GOI_Y = ['Module này in bằng nhựa gì?', 'Dùng servo nào cho hợp?', 'Vì sao cơ cấu này không tụt?']

const CSS = `
.cc-cu { flex-shrink: 0; } .cc-cu > * { flex-shrink: 0; }
.cu-t { margin: 0; font-size: 14px; }
.cu-sug { display: flex; flex-wrap: wrap; gap: 5px; }
.cu-sug button { font: 600 12px var(--font); color: #dfe6ff; background: #ffffff14; border: 1px solid #fff3; border-radius: 14px; padding: 4px 9px; cursor: pointer; text-align: left; }
.cu-sug button:hover { background: #ffffff2a; }
.cu-sug button[disabled] { opacity: .45; cursor: default; }
.cu-log { max-height: 200px; overflow: auto; display: flex; flex-direction: column; gap: 6px; }
.cu-q, .cu-a { padding: 6px 9px; border-radius: 8px; font-size: 13px; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; }
.cu-q { background: #c2367a66; align-self: flex-end; max-width: 92%; }
.cu-q small { display: block; color: #ffd6ea; font-size: 11px; }
.cu-a { background: #ffffff14; }
.cu-a.cho { color: #aab3c7; font-style: italic; }
.cu-a.loi { background: #7a1f2a66; color: #ffd0d0; }
.cu-a .ngat { color: #ffcf5a; }
.cu-in { width: 100%; box-sizing: border-box; resize: vertical; min-height: 54px; font: 13px var(--font); color: #eef2fa; background: #0008; border: 1px solid #fff3; border-radius: 8px; padding: 6px 8px; }
.cu-bar { display: flex; align-items: center; gap: 6px; }
.cu-dem { margin-right: auto; font-size: 12px; color: #aab3c7; }
.cu-dem.qua { color: #ff9a9a; font-weight: 800; }
`

export function taoKhungCu(fetchFn: typeof fetch, base: string): CuPanelFactory {
  return (host, ctx) => {
    let huy = false
    let ac: AbortController | null = null
    let dang = false
    const lichSu: LuotCu[] = []
    let moduleTruoc: string | undefined
    host.hidden = true

    void coCu(fetchFn, base).then((bat) => {
      if (huy || !bat) return // máy chủ chưa bật Cú ⇒ không dựng khung
      dung()
      host.hidden = false
    })

    const dung = () => {
      if (!document.getElementById('cu-css')) {
        const s = document.createElement('style')
        s.id = 'cu-css'
        s.textContent = CSS
        document.head.append(s)
      }
      const el = <K extends keyof HTMLElementTagNameMap>(t: K, cls?: string, text?: string) => {
        const e = document.createElement(t)
        if (cls) e.className = cls
        if (text !== undefined) e.textContent = text
        return e
      }
      host.dataset.cu = ''
      const sug = el('div', 'cu-sug')
      const log = el('div', 'cu-log')
      log.setAttribute('aria-live', 'polite')
      log.setAttribute('aria-label', 'Hội thoại với Cú Mentor')
      const inp = el('textarea', 'cu-in')
      inp.rows = 2
      inp.placeholder = 'Hỏi Cú về module đang mở…'
      inp.setAttribute('aria-label', 'Câu hỏi cho Cú Mentor')
      const dem = el('span', 'cu-dem')
      const gui = el('button', 'cc-btn', 'Hỏi Cú')
      gui.type = 'button'
      gui.dataset.act = 'cuGui'
      const dungBtn = el('button', 'cc-btn', 'Dừng')
      dungBtn.type = 'button'
      dungBtn.dataset.act = 'cuDung'
      dungBtn.hidden = true
      const bar = el('div', 'cu-bar')
      bar.append(dem, dungBtn, gui)
      host.append(el('h4', 'cu-t', 'Hỏi Cú Mentor'), sug, log, inp, bar)

      const chips: HTMLButtonElement[] = []
      const capNhat = () => {
        dem.textContent = `${inp.value.length}/${MAX_CAU_HOI}`
        dem.classList.toggle('qua', inp.value.length > MAX_CAU_HOI)
        gui.disabled = dang || !cauHoiHopLe(inp.value)
        dungBtn.hidden = !dang
        inp.readOnly = dang
        for (const c of chips) c.disabled = dang
      }

      const gui_ = async (cau: string) => {
        if (dang || !cauHoiHopLe(cau)) return
        const c = ctx()
        dang = true
        // Đổi module: bỏ ngữ cảnh cũ (giữ nguyên khung chữ đã hiện), thêm vạch phân cách.
        if (moduleTruoc !== undefined && moduleTruoc !== c.module) {
          lichSu.length = 0
          log.append(el('div', 'cu-a', '— Module mới —'))
        }
        moduleTruoc = c.module
        const q = el('div', 'cu-q')
        q.append(document.createTextNode(cau.trim()), el('small', undefined, `Module ${c.module}${c.chiTiet ? ` · ${c.chiTiet}` : ''}`))
        const a = el('div', 'cu-a cho', 'Cú đang nghĩ…')
        log.append(q, a)
        log.scrollTop = log.scrollHeight
        inp.value = ''
        capNhat()
        ac = new AbortController()
        let got = ''
        const r = await hoiCu(
          fetchFn,
          base,
          { cauHoi: cau, module: c.module, ...(c.chiTiet ? { chiTiet: c.chiTiet } : {}), lichSu },
          (s) => {
            got += s
            a.className = 'cu-a'
            a.textContent = got
            log.scrollTop = log.scrollHeight
          },
          ac.signal,
        )
        ac = null
        if (huy) return
        if (r.ok) {
          a.className = 'cu-a'
          a.textContent = r.text
          if (r.ngat) a.append(el('span', 'ngat', r.text ? ' (bị ngắt)' : '(bị ngắt)'))
          if (r.text.trim()) lichSu.push({ vai: 'hoi', noiDung: cau.trim() }, { vai: 'dap', noiDung: r.text })
        } else {
          a.className = 'cu-a loi'
          a.textContent = r.loi
        }
        dang = false
        lichSu.splice(0, Math.max(0, lichSu.length - 6))
        capNhat()
        log.scrollTop = log.scrollHeight
        inp.focus()
      }

      for (const t of GOI_Y) {
        const b = el('button', undefined, t)
        b.type = 'button'
        b.onclick = () => void gui_(t)
        chips.push(b)
        sug.append(b)
      }
      inp.oninput = capNhat
      inp.onkeydown = (e) => {
        if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return
        e.preventDefault()
        if (!dang) void gui_(inp.value)
      }
      gui.onclick = () => void gui_(inp.value)
      dungBtn.onclick = () => ac?.abort()
      capNhat()
    }

    return () => {
      huy = true
      ac?.abort()
    }
  }
}
