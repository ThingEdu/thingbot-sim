// Màn "Thi nhiệm vụ" ở máy trạm của đội (spec 2026-12-21-tifa-thi-nhiem-vu-online-design.md §5.4–5.8): mentor đăng
// nhập Thing Notebook, chọn lượt thi và đội của mình, vào phòng chờ; khi Ban tổ chức bấm Bắt đầu, màn thi có hai thẻ
// Lập trình (mỗi nhiệm vụ mở màn Nhiệm vụ ② quen thuộc) và Lái tay (lượt lái Skill Challenge), đồng hồ theo giờ máy chủ.
// Phần thuần (viewThi, nutLai, dongHoText, maNgauNhien) chạy được trong Node (thi.test.ts); createThi dựng DOM.
import { dungNhiemVu } from '../thi/dung.ts'
import type { DeDaDung, LuotCongKhai } from '../thi/types.ts'

export type TheThi = 'lap-trinh' | 'lai-tay'

/** `loi` (dòng báo: lỗi mạng, "Hết giờ thi", lượt lái vừa kết thúc…) là phần thêm của client, không bắt buộc. */
export type ThiView =
  | { buoc: 'dang-nhap'; loi: string | null; busy: boolean }
  | { buoc: 'chon'; luot: LuotCongKhai[]; doiCuaToi: Record<string, string[]>; loi: string | null }
  | { buoc: 'may-khac'; ten: string }
  | { buoc: 'cho'; luot: LuotCongKhai; doiTen: string; conLai: number | null; loi?: string | null }
  | { buoc: 'thi'; luot: LuotCongKhai; de: DeDaDung; conLai: number; the: TheThi; tot: (number | null)[]; laiDaDung: number; cho: number; loi?: string | null }
  | { buoc: 'het'; luot: LuotCongKhai; cho: number; loi?: string | null }

/** Trạng thái màn thi ở trang (main.ts giữ), đầu vào của viewThi. */
export interface TrangThaiThi {
  /** 'phong' = đã nhận đội; phòng chờ / đang thi / hết giờ suy ra từ lượt thi + giờ máy chủ. */
  buoc: 'dang-nhap' | 'chon' | 'may-khac' | 'phong'
  loi: string | null
  busy: boolean
  ds: LuotCongKhai[]
  doiCuaToi: Record<string, string[]>
  luot: LuotCongKhai | null
  doiId: string | null
  de: DeDaDung | null
  the: TheThi
  /** Điểm tốt nhất mỗi nhiệm vụ theo các lần chạy ở máy này (kể cả chưa gửi). */
  totMay: (number | null)[]
  laiDaDung: number
  /** Số mục còn trong hàng chờ gửi. */
  cho: number
}

const lon = (a: number | null | undefined, b: number | null | undefined): number | null =>
  a == null ? (b ?? null) : b == null ? a : Math.max(a, b)

/** View của màn thi lúc giờ máy chủ `bayGio` (ms). Thuần. */
export function viewThi(s: TrangThaiThi, bayGio: number): ThiView {
  if (s.buoc === 'dang-nhap') return { buoc: 'dang-nhap', loi: s.loi, busy: s.busy }
  if (s.buoc === 'chon' || !s.luot) return { buoc: 'chon', luot: s.ds, doiCuaToi: s.doiCuaToi, loi: s.loi }
  const l = s.luot
  const doiTen = l.doi.find((d) => d.id === s.doiId)?.ten ?? s.doiId ?? ''
  if (s.buoc === 'may-khac') return { buoc: 'may-khac', ten: doiTen }
  const het = l.trangThai === 'het' || l.trangThai === 'congBo' || (l.ketThuc !== undefined && l.trangThai === 'dangThi' && bayGio >= l.ketThuc)
  if (het) return { buoc: 'het', luot: l, cho: s.cho, loi: s.loi }
  if (l.trangThai === 'cho' || !s.de || l.ketThuc === undefined) {
    return { buoc: 'cho', luot: l, doiTen, conLai: l.trangThai === 'cho' && l.gioHen !== undefined ? Math.max(0, l.gioHen - bayGio) : null, loi: s.loi }
  }
  const hang = l.bang.find((r) => r.doiId === s.doiId)
  const tot = s.de.lapTrinh.map((_, i) => lon(hang?.nv[i]?.diem, s.totMay[i]))
  return { buoc: 'thi', luot: l, de: s.de, conLai: l.ketThuc - bayGio, the: s.the, tot, laiDaDung: s.laiDaDung, cho: s.cho, loi: s.loi }
}

/** Nút "Bắt đầu lượt lái k": tắt khi đã dùng hết lượt hoặc còn dưới 1 giây thi. */
export function nutLai(v: Extract<ThiView, { buoc: 'thi' }>): { tat: boolean; k: number; nhan: string } {
  const n = v.de.laiTay.soLuot
  if (v.laiDaDung >= n) return { tat: true, k: n, nhan: `Đã dùng hết ${n} lượt lái` }
  const k = v.laiDaDung + 1
  return { tat: v.conLai < 1000, k, nhan: `Bắt đầu lượt lái ${k}/${n}` }
}

/** "m:ss" (hoặc "h:mm:ss"), làm tròn lên giây; âm ⇒ 0:00. */
export function dongHoText(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60
  const p2 = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${p2(m)}:${p2(x)}` : `${m}:${p2(x)}`
}

/** Mã lần chạy do máy trạm sinh: [a-z0-9]{16}, khớp /^[a-z0-9]{8,30}$/ của máy chủ. */
export function maNgauNhien(): string {
  const b = new Uint8Array(16)
  globalThis.crypto.getRandomValues(b)
  return Array.from(b, (x) => (x % 36).toString(36)).join('')
}

/** Tên nhiệm vụ lập trình theo đề (đề đè tên, không thì tên nhiệm vụ cơ sở). */
export const tenNv = (de: DeDaDung, i: number): string => {
  try {
    return dungNhiemVu(de.lapTrinh[i]).title
  } catch {
    return `Nhiệm vụ ${de.lapTrinh[i]?.n ?? i + 1}`
  }
}

// ---------- DOM ----------
export interface ThiActions {
  dangNhap(u: string, p: string): void
  dangXuat(): void
  taiLai(): void
  chonDoi(luotId: string, doiId: string): void
  /** Nhận đội về máy này (đội đang ở máy khác — đã bấm hai lần). */
  nhanVe(): void
  /** Rời phòng, về danh sách lượt thi. */
  roiPhong(): void
  doiThe(t: TheThi): void
  /** Mở nhiệm vụ lập trình thứ i (0-based). */
  lamNv(i: number): void
  /** Bắt đầu lượt lái (đã xác nhận trên màn). */
  batDauLai(): void
  home(): void
}

const CSS = `
.th-in{max-width:980px}.th-cap{opacity:.85;font-size:14px;margin:4px 0 8px}.th-err{color:#ffb0b0;margin:8px 0;font-weight:700}
.th-ok{color:#a6f3c8;margin:8px 0;font-weight:700}
.th-form{display:grid;gap:8px;max-width:420px}.th-form input{padding:9px 10px;border-radius:9px;border:1px solid #ffffff33;background:#0006;color:#fff;font:inherit}
.th-in :is(.th-list,.th-form,.th-tabs,.th-card,.th-hoi) button{display:inline-flex;gap:6px;align-items:center;font:800 14px var(--font);border-radius:10px;padding:7px 14px;cursor:pointer;border:1px solid #fff4;background:#0006;color:#eef2fa}
.th-in button.main{background:#1fa860;border-color:#1fa860;color:#fff}.th-in button[disabled]{opacity:.45;cursor:not-allowed}
.th-list{display:grid;gap:10px;margin:8px 0}.th-luot{background:#0005;border:1px solid #fff2;border-radius:12px;padding:10px 14px}
.th-luot h3{margin:0 0 6px;font-size:16px}.th-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.th-clock{font:900 28px var(--font);color:#ffcf5a}.th-clock-s{font-size:24px}.th-tag{font-size:12px;padding:2px 8px;border-radius:999px;background:#ffffff22;white-space:nowrap}
.th-tabs{display:flex;gap:6px;margin:6px 0}.th-tabs button[data-on="true"]{background:#ff7a1a;border-color:#ff7a1a;color:#fff}
.th-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}
.th-card{background:#0007;border:1px solid #fff2;border-radius:12px;padding:12px;display:grid;gap:6px}
.th-card h4{margin:0;font-size:15px}.th-card small{opacity:.75}
.th-viec{margin:6px 0;padding-left:18px}.th-hoi{background:#7a4b0055;border-radius:10px;padding:10px 12px;display:grid;gap:8px;max-width:520px}
.th-side{display:grid;gap:6px;padding:8px}.th-side button{text-align:left;font:700 13px var(--font);color:#eef2fa;background:#0006;border:1px solid #fff3;border-radius:8px;padding:8px 10px;cursor:pointer}
.th-side button[aria-current="true"]{border-color:#ffcf5a;box-shadow:0 0 0 2px #ffcf5a55}.th-side h2{margin:4px 0;font-size:13px;color:#ffcf5a;text-transform:uppercase}
`

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text !== undefined) e.textContent = text
  return e
}
const btn = (text: string, onClick: () => void, cls?: string, key?: string): HTMLButtonElement => {
  const b = el('button', cls, text)
  b.type = 'button'
  b.onclick = onClick
  if (key) b.dataset.key = key
  return b
}
const acts = (...b: HTMLElement[]) => {
  const a = el('div', 'pk-acts')
  a.append(...b)
  return a
}
const injectCss = () => {
  if (document.getElementById('th-css')) return
  const s = el('style')
  s.id = 'th-css'
  s.textContent = CSS
  document.head.append(s)
}
const TRANG_THAI: Record<LuotCongKhai['trangThai'], string> = { cho: 'chờ bắt đầu', dangThi: 'đang thi', het: 'hết giờ', congBo: 'đã công bố' }

export interface ThiScreen {
  show(v: ThiView): void
  hide(): void
}

export function createThi(overlay: HTMLElement, a: ThiActions): ThiScreen {
  injectCss()
  const box = el('section', 'hm')
  box.dataset.screen = 'thi'
  box.setAttribute('aria-label', 'Thi nhiệm vụ')
  box.hidden = true
  const inner = el('div', 'hm-in th-in')
  box.append(inner)
  overlay.append(box)
  /** Bấm hai lần: "Nhận đội về máy này", "Bắt đầu lượt lái" (lần đầu hỏi lại ngay trên màn). */
  let hoiNhan = false
  let hoiLai = false
  let last: ThiView | null = null
  /** Khoá của lần vẽ trước (view trừ đồng hồ): chỉ đồng hồ đổi thì sửa chữ tại chỗ, không dựng lại nút (bấm không trượt). */
  let lastKey = ''
  const ve = () => {
    lastKey = ''
    if (last) api.show(last)
  }
  const clock = (text: string, cls = 'th-clock') => {
    const c = el(cls === 'th-clock' ? 'div' : 'span', cls, text)
    c.dataset.role = 'clock'
    return c
  }
  const clockText = (v: ThiView): string | null =>
    v.buoc === 'thi' ? `⏱ ${dongHoText(v.conLai)}` : v.buoc === 'cho' && v.luot.trangThai !== 'dangThi' && v.conLai !== null ? dongHoText(v.conLai) : null
  const loiEl = (t: string | null | undefined) => (t ? [el('div', 'th-err', t)] : [])

  const dangNhap = (v: Extract<ThiView, { buoc: 'dang-nhap' }>): HTMLElement[] => {
    const f = el('form', 'th-form')
    const u = el('input')
    u.placeholder = 'Email tài khoản mentor (Thing Notebook)'
    u.autocomplete = 'username'
    u.setAttribute('aria-label', 'Tài khoản Thing Notebook')
    const p = el('input')
    p.type = 'password'
    p.placeholder = 'Mật khẩu'
    p.autocomplete = 'current-password'
    p.setAttribute('aria-label', 'Mật khẩu')
    const go = el('button', 'main', v.busy ? 'Đang kiểm tra…' : 'Đăng nhập')
    go.type = 'submit'
    go.disabled = v.busy
    go.dataset.key = 'login'
    f.onsubmit = (e) => {
      e.preventDefault()
      a.dangNhap(u.value, p.value)
    }
    f.append(u, p, go)
    return [
      el('h1', undefined, 'Thi nhiệm vụ'),
      el('div', 'th-cap', 'Mentor đăng nhập tài khoản Thing Notebook, chọn lượt thi và đội của mình. Mỗi đội thi trên một máy.'),
      ...loiEl(v.loi),
      f,
      acts(btn('Về màn chính', a.home, undefined, 'home')),
    ]
  }

  const chon = (v: Extract<ThiView, { buoc: 'chon' }>): HTMLElement[] => {
    const list = el('div', 'th-list')
    const coDoi = v.luot.filter((l) => (v.doiCuaToi[l.id] ?? []).length)
    if (!coDoi.length) list.append(el('div', 'th-cap', 'Tài khoản này chưa có đội trong lượt thi nào. Nhờ Ban tổ chức ghi đúng email mentor khi xếp đội.'))
    for (const l of coDoi) {
      const c = el('div', 'th-luot')
      const h = el('h3', undefined, `${l.ten}${l.dauThu ? ' · đấu thử' : ''}`)
      const tag = el('span', 'th-tag', TRANG_THAI[l.trangThai])
      h.append(' ', tag)
      const row = el('div', 'th-row')
      for (const id of v.doiCuaToi[l.id] ?? []) {
        const d = l.doi.find((x) => x.id === id)
        const b = btn(d ? `${d.ten} (${d.truong})` : id, () => a.chonDoi(l.id, id), 'main', `doi-${id}`)
        b.disabled = l.trangThai === 'congBo'
        row.append(b)
      }
      c.append(h, el('div', 'th-cap', l.vung), row)
      list.append(c)
    }
    return [
      el('h1', undefined, 'Thi nhiệm vụ · chọn đội'),
      ...loiEl(v.loi),
      list,
      acts(btn('Tải lại', a.taiLai), btn('Đăng xuất', a.dangXuat), btn('Về màn chính', a.home, undefined, 'home')),
    ]
  }

  const mayKhac = (v: Extract<ThiView, { buoc: 'may-khac' }>): HTMLElement[] => {
    const go = btn(hoiNhan ? 'Bấm lần nữa: máy kia sẽ không gửi được kết quả của đội nữa' : 'Nhận đội về máy này', () => {
      if (hoiNhan) {
        hoiNhan = false
        a.nhanVe()
      } else {
        hoiNhan = true
        ve()
      }
    }, 'main', 'nhan-doi')
    return [
      el('h1', undefined, 'Đội đang thi ở máy khác'),
      el('div', 'th-cap', `${v.ten} đang do một máy khác giữ. Mỗi đội chỉ một máy gửi kết quả — chỉ nhận về máy này khi máy kia hỏng hoặc đổi máy.`),
      acts(go, btn('Chọn đội khác', a.roiPhong), btn('Về màn chính', a.home, undefined, 'home')),
    ]
  }

  const cho = (v: Extract<ThiView, { buoc: 'cho' }>): HTMLElement[] => {
    const out: HTMLElement[] = [el('h1', undefined, `${v.luot.ten} · ${v.doiTen}`), el('div', 'th-cap', 'Phòng chờ')]
    if (v.luot.trangThai === 'dangThi') out.push(el('div', 'th-clock', 'Đang tải đề…'))
    else {
      if (v.conLai !== null) out.push(clock(dongHoText(v.conLai)), el('div', 'th-cap', 'tới giờ thi'))
      out.push(el('div', 'th-cap', 'Chờ Ban tổ chức bấm Bắt đầu. Đề chưa có trên máy.'))
    }
    out.push(...loiEl(v.loi), acts(btn('Chọn đội khác', a.roiPhong), btn('Về màn chính', a.home, undefined, 'home')))
    return out
  }

  const thi = (v: Extract<ThiView, { buoc: 'thi' }>): HTMLElement[] => {
    const head = el('div', 'th-row')
    head.append(el('h1', undefined, `${v.luot.ten} · ${v.de.ten}`), clock(`⏱ ${dongHoText(v.conLai)}`, 'th-clock th-clock-s'))
    const out: HTMLElement[] = [head]
    if (v.cho) out.push(el('div', 'th-cap', `Chưa gửi được ${v.cho} kết quả (đang chờ mạng, vẫn giữ trong máy).`))
    out.push(...loiEl(v.loi))
    const tabs = el('div', 'th-tabs')
    for (const [t, ten] of [['lap-trinh', 'Lập trình'], ['lai-tay', 'Lái tay']] as const) {
      const b = btn(ten, () => {
        hoiLai = false
        a.doiThe(t)
      }, undefined, `the-${t}`)
      b.dataset.on = String(v.the === t)
      tabs.append(b)
    }
    out.push(tabs)
    if (v.the === 'lap-trinh') {
      const cards = el('div', 'th-cards')
      v.de.lapTrinh.forEach((nv, i) => {
        const c = el('div', 'th-card')
        const t = v.tot[i]
        c.append(
          el('h4', undefined, `Nhiệm vụ ${i + 1} · ${tenNv(v.de, i)}`),
          el('small', undefined, `⭐ ${nv.diem[0]} · ⭐⭐ ${nv.diem[1]} · ⭐⭐⭐ ${nv.diem[2]} điểm`),
          el('div', undefined, t === null ? 'Chưa chạy' : `Tốt nhất: ${t} điểm`),
          btn('Làm nhiệm vụ', () => a.lamNv(i), 'main', `nv-${i}`),
        )
        cards.append(c)
      })
      out.push(el('div', 'th-cap', 'Chạy bao nhiêu lần cũng được; máy chủ lấy lần tốt nhất. Bấm ▶ trước khi hết giờ thì lần đó được chấm trọn.'), cards)
    } else {
      const lt = v.de.laiTay
      const ul = el('ul', 'th-viec')
      for (const x of lt.viec) ul.append(el('li', undefined, `${x.ten} · ${x.diem} điểm${x.cuoiLuot ? ' (chấm lúc hết lượt)' : ''}`))
      const n = nutLai(v)
      const out2: HTMLElement[] = [
        el('div', 'th-cap', `${lt.soLuot} lượt, mỗi lượt ${lt.phutLuot} phút liên tục. Lái bằng bàn phím hoặc tay cầm; việc làm theo thứ tự nào cũng được, mỗi việc tính một lần. Lấy lượt tốt nhất.`),
        ul,
        el('div', 'th-cap', `Đã dùng ${v.laiDaDung}/${lt.soLuot} lượt.`),
      ]
      if (hoiLai && !n.tat) {
        const h = el('div', 'th-hoi')
        h.append(
          el('b', undefined, `Bắt đầu lượt ${n.k}? Không huỷ được.`),
          el('div', 'th-row'),
        )
        h.lastElementChild!.append(
          btn('Bắt đầu', () => {
            hoiLai = false
            a.batDauLai()
          }, 'main', 'lai-ok'),
          btn('Thôi', () => {
            hoiLai = false
            ve()
          }, undefined, 'lai-thoi'),
        )
        out2.push(h)
      } else {
        const b = btn(n.nhan, () => {
          hoiLai = true
          ve()
        }, 'main', 'lai')
        b.disabled = n.tat
        const c = el('div', 'th-card')
        c.append(b)
        out2.push(c)
      }
      out.push(...out2)
    }
    out.push(acts(btn('Rời phòng thi', a.roiPhong), btn('Về màn chính', a.home, undefined, 'home')))
    return out
  }

  const het = (v: Extract<ThiView, { buoc: 'het' }>): HTMLElement[] => [
    el('h1', undefined, `${v.luot.ten} · Hết giờ thi`),
    el('div', 'th-cap', v.luot.trangThai === 'congBo' ? 'Ban tổ chức đã công bố kết quả.' : 'Không chạy thêm được. Kết quả đã gửi được máy chủ giữ; chờ Ban tổ chức công bố.'),
    v.cho
      ? el('div', 'th-err', `Còn ${v.cho} kết quả chưa gửi — để máy mở và có mạng, máy tự gửi lại (máy chủ nhận nếu trước khi công bố).`)
      : el('div', 'th-ok', 'Mọi kết quả đã gửi lên máy chủ.'),
    ...loiEl(v.loi),
    acts(btn('Gửi lại', a.taiLai, v.cho ? 'main' : undefined, 'gui-lai'), btn('Rời phòng thi', a.roiPhong), btn('Về màn chính', a.home, undefined, 'home')),
  ]

  const api: ThiScreen = {
    show(v) {
      if (v.buoc !== 'may-khac') hoiNhan = false
      if (v.buoc !== 'thi') hoiLai = false
      last = v
      const key = JSON.stringify({ ...v, conLai: null })
      const ct = clockText(v)
      const c = inner.querySelector<HTMLElement>('[data-role="clock"]')
      if (key === lastKey && !box.hidden && (ct === null) === !c) {
        if (c && ct !== null) c.textContent = ct
        return
      }
      lastKey = key
      inner.replaceChildren(
        ...(v.buoc === 'dang-nhap' ? dangNhap(v) : v.buoc === 'chon' ? chon(v) : v.buoc === 'may-khac' ? mayKhac(v) : v.buoc === 'cho' ? cho(v) : v.buoc === 'thi' ? thi(v) : het(v)),
      )
      box.hidden = false
    },
    hide() {
      box.hidden = true
      lastKey = ''
      hoiNhan = false
      hoiLai = false
    },
  }
  return api
}

/** Khung bên "Nhiệm vụ" của màn ② khi đang thi: các nhiệm vụ của đề (không phải MISSIONS). */
export function renderThiSide(container: HTMLElement, items: { id: string; ten: string; tot: number | null }[], current: string | null, open: ((id: string) => void) | null): void {
  injectCss()
  const box = el('div', 'th-side')
  box.append(el('h2', undefined, 'Đề thi · Lập trình'))
  for (const x of items) {
    const b = btn(`${x.ten}${x.tot === null ? '' : ` · ${x.tot} điểm`}`, () => open?.(x.id))
    b.setAttribute('aria-current', String(x.id === current))
    b.disabled = !open
    box.append(b)
  }
  container.replaceChildren(box)
}
