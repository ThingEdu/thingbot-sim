// Màn "Giải đấu ảo — máy Host" (spec 2026-12-19-tifa-giai-dau-ao-online-design.md §4.2): máy Host của một cụm sân đăng
// nhập Thing Notebook, chọn giải / bảng mình làm Host, xếp lịch, mở từng trận qua LAN; hết trận trọng tài xác nhận rồi
// mới đẩy kết quả lên máy chủ (mất mạng thì xếp hàng chờ). Máy trạm (máy đội) không cần màn này, không cần đăng nhập.
import { trangThaiTran } from '../giai/host.ts'
import type { ChoGui } from '../giai/hang-cho.ts'
import type { NhanBang } from '../giai/api.ts'
import type { BangCongKhai, GiaiCongKhai, GiaiTomTat, TranDau } from '../giai/types.ts'

export type GiaiHostView =
  | { buoc: 'dang-nhap'; loi: string | null; busy: boolean; mayChu: string }
  | { buoc: 'chon'; ds: GiaiTomTat[]; loi: string | null; busy: boolean; ten: string }
  | { buoc: 'bang'; giai: GiaiCongKhai; bangHost: string[]; nhan: NhanBang; bangId: string | null; cho: ChoGui[]; loi: string | null; busy: boolean; ten: string }

export interface GiaiHostActions {
  dangNhap(u: string, p: string): void
  dangXuat(): void
  chonGiai(id: string): void
  /** Thi online với đội ở xa (trạm chuyển trên máy chủ); không vào giải. */
  thiOnline(): void
  veDanhSach(): void
  chonBang(id: string): void
  /** Nhận bảng đang chọn về máy này (bảng đang ở máy Host khác — đã hỏi lại). */
  nhanBang(): void
  xepLich(perTeam: number): void
  thi(t: TranDau): void
  guiLai(): void
  taiLai(): void
  home(): void
}

export interface XacNhanView {
  tranId: string
  /** Theo thứ tự ghế [Đỏ 0, Xanh 0, Đỏ 1, Xanh 1]. */
  doi: { ten: string; ben: 'do' | 'xanh'; diem: number; phat: number }[]
  diemTran: number
  heSo: number
  lanThi: number
}

const CSS = `
.gh-in{max-width:980px}.gh-cap{opacity:.8;font-size:14px;margin:4px 0 10px}.gh-err{color:#ffb0b0;margin:8px 0;font-weight:700}
.gh-form{display:grid;gap:8px;max-width:420px}.gh-form input,.gh-row input,.gh-xn textarea{padding:9px 10px;border-radius:9px;border:1px solid #ffffff33;background:#0006;color:#fff;font:inherit}
.gh-list{display:grid;gap:6px;margin:8px 0}.gh-online{background:#0b7f8f33;border:1px solid #0b7f8f;border-radius:12px;padding:12px 14px;margin:10px 0;max-width:640px}.gh-online h3{margin:0 0 4px}.gh-list button{text-align:left}
.gh-in :is(.gh-tbl,.gh-tabs,.gh-list,.gh-sync,.gh-form,.gh-online) button{display:inline-flex;gap:6px;align-items:center;font:800 14px var(--font);border-radius:10px;padding:7px 14px;cursor:pointer;border:1px solid #fff4;background:#0006;color:#eef2fa}
.gh-in :is(.gh-tbl,.gh-sync,.gh-form,.gh-online) button.main{background:#1fa860;border-color:#1fa860;color:#fff}.gh-in button[disabled]{opacity:.45;cursor:not-allowed}
.gh-list button{display:block;width:100%}.gh-list small{opacity:.7;font-weight:600}
.gh-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.gh-tabs button[data-on="true"]{background:#ff7a1a;border-color:#ff7a1a;color:#fff}
.gh-tbl{width:100%;border-collapse:collapse;font-size:14px}.gh-tbl td{padding:6px 6px;border-bottom:1px solid #ffffff1f}
.gh-do{color:#ff9a9a}.gh-xanh{color:#9ac8ff}.gh-tag{font-size:12px;padding:2px 8px;border-radius:999px;background:#ffffff22;white-space:nowrap}
.gh-tag[data-k="xong"]{background:#0f5132;color:#a6f3c8}.gh-tag[data-k="cho"]{background:#7a4b00;color:#ffd08a}
.gh-sync{margin:8px 0;padding:8px 12px;border-radius:10px;background:#7a4b0055}.gh-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.gh-xn{position:fixed;inset:0;z-index:40;display:grid;place-items:center;background:#0009}
.gh-xn .pk-acts button{font:800 15px var(--font)}.gh-xn>div{width:min(640px,94vw);background:#0f1d40;color:#eef2fb;border-radius:16px;padding:18px 20px;box-shadow:0 20px 60px #000a}
.gh-xn h2{margin:0 0 4px}.gh-xn textarea{width:100%;min-height:54px;margin-top:6px}
.gh-xn table{width:100%;border-collapse:collapse;margin:10px 0}.gh-xn td{padding:6px;border-bottom:1px solid #ffffff1f}.gh-xn td.n{text-align:right}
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
/** Tên bảng trên màn Host: "Host Tạ Quang Bửu" (giải nhiều Host) / tên sân; vòng chung kết ghi rõ. */
export const tenBang = (b: BangCongKhai) => `${b.loai === 'chung-ket' ? 'Chung kết · ' : ''}${b.tenHost ? `Host ${b.tenHost}` : b.ten}`
const acts = (...b: HTMLElement[]) => {
  const a = el('div', 'pk-acts')
  a.append(...b)
  return a
}

export interface GiaiHostScreen {
  show(v: GiaiHostView): void
  hide(): void
  /** Bảng trọng tài xác nhận cuối trận (phủ lên sân). */
  xacNhan(v: XacNhanView, cb: { xacNhan(ghiChu: string): void; thiLai(): void }): void
  dongXacNhan(): void
}

export function createGiaiHost(root: HTMLElement, act: GiaiHostActions): GiaiHostScreen {
  if (!document.getElementById('gh-css')) {
    const s = el('style')
    s.id = 'gh-css'
    s.textContent = CSS
    document.head.append(s)
  }
  const box = el('section', 'hm')
  box.dataset.screen = 'giaiHost'
  box.setAttribute('aria-label', 'Giải đấu ảo — máy Host')
  box.hidden = true
  const inner = el('div', 'hm-in gh-in')
  box.append(inner)
  root.append(box)
  let xn: HTMLElement | null = null
  /** Bảng đang hỏi lại "Nhận bảng về máy này" (bấm lần hai mới nhận). */
  let hoiNhan: string | null = null

  const dangNhap = (v: Extract<GiaiHostView, { buoc: 'dang-nhap' }>): HTMLElement[] => {
    const f = el('form', 'gh-form')
    const u = el('input')
    u.placeholder = 'Email tài khoản Host (Thing Notebook)'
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
      act.dangNhap(u.value, p.value)
    }
    f.append(u, p, go)
    return [
      el('h1', undefined, 'Giải đấu ảo · Thi online'),
      el('div', 'gh-cap', 'Đăng nhập tài khoản Thing Notebook (mentor của đội) để thi online với đội ở xa hoặc làm máy Host của giải.'),
      el('div', 'gh-cap', 'Máy Host của cụm sân đăng nhập tài khoản Thing Notebook được Ban tổ chức giao làm Host bảng. Máy các đội (máy trạm) không cần đăng nhập, chỉ vào phòng LAN của máy Host.'),
      ...(v.loi ? [el('div', 'gh-err', v.loi)] : []),
      f,
      el('div', 'gh-cap', `Máy chủ: ${v.mayChu}`),
      el('div', 'gh-cap', 'Không đăng nhập vẫn đấu với AI hoặc thi qua mạng LAN.'),
      acts(btn('Về màn chính', act.home, undefined, 'home')),
    ]
  }

  const chon = (v: Extract<GiaiHostView, { buoc: 'chon' }>): HTMLElement[] => {
    const list = el('div', 'gh-list')
    if (!v.ds.length) list.append(el('div', 'gh-cap', v.busy ? 'Đang tải…' : 'Chưa có giải nào. Ban tổ chức tạo giải ở tifa.thing.io.vn/giai/.'))
    for (const g of v.ds) {
      const b = btn('', () => act.chonGiai(g.id), undefined, `giai-${g.id}`)
      b.append(`${g.ten}`, el('small', undefined, ` · ${g.vung}${g.ngay ? ' · ' + g.ngay : ''}`))
      list.append(b)
    }
    const online = el('div', 'gh-online')
    online.append(
      el('h3', undefined, 'Thi online'),
      el('div', 'gh-cap', 'Đấu với đội ở xa qua Internet: một máy tạo phòng, gửi mã 6 ký tự cho đội bạn. Không tính vào giải.'),
      btn('Thi online', act.thiOnline, 'main', 'thi-online'),
    )
    return [
      el('h1', undefined, 'Giải đấu ảo · Thi online'),
      el('div', 'gh-cap', `Đăng nhập: ${v.ten}`),
      ...(v.loi ? [el('div', 'gh-err', v.loi)] : []),
      online,
      el('h3', undefined, 'Giải đấu ảo — máy Host chọn giải'),
      list,
      acts(btn('Tải lại', act.taiLai), btn('Đăng xuất', act.dangXuat), btn('Về màn chính', act.home, undefined, 'home')),
    ]
  }

  const veBang = (v: Extract<GiaiHostView, { buoc: 'bang' }>, b: BangCongKhai): HTMLElement[] => {
    const ten = new Map(b.doi.map((d) => [d.id, d.ten]))
    const out: HTMLElement[] = []
    if (v.nhan[b.id] === 'may-khac') {
      // Bấm hai lần (như Giải phóng ghế ở màn BTC): lần đầu hỏi lại ngay trên nút.
      const hoi = hoiNhan === b.id
      const go = btn(hoi ? 'Bấm lần nữa: máy kia sẽ không gửi được kết quả bảng này' : 'Nhận bảng về máy này', () => {
        if (hoi) {
          hoiNhan = null
          act.nhanBang()
        } else {
          hoiNhan = b.id
          inner.replaceChildren(...bang(v))
        }
      }, 'main', 'nhan-bang')
      go.disabled = v.busy
      out.push(el('div', 'gh-cap', `${tenBang(b)} đang do một máy Host khác (cùng tài khoản Ban tổ chức) giữ. Mỗi bảng chỉ một máy Host gửi kết quả — chọn bảng khác, hoặc nhận về máy này nếu máy kia hỏng.`), acts(go))
      return out
    }
    if (!b.tranDau.length) {
      const per = el('input')
      per.type = 'number'
      per.min = '3'
      per.max = '10'
      per.value = '4'
      per.style.width = '70px'
      per.setAttribute('aria-label', 'Số trận mỗi đội')
      const row = el('div', 'gh-row')
      row.append(el('span', undefined, `Bảng có ${b.doi.length} đội · mỗi đội thi`), per, el('span', undefined, 'trận (3–10)'))
      const go = btn('Xếp lịch & đẩy lên', () => act.xepLich(Math.min(10, Math.max(3, Math.round(Number(per.value) || 4)))), 'main', 'xep-lich')
      go.disabled = v.busy
      out.push(el('div', 'gh-cap', 'Chưa có lịch. Xếp một lần cho cả bảng (một sân, mỗi lượt một trận); lịch đẩy lên máy chủ để mọi người theo dõi.'), row, acts(go))
      return out
    }
    const tbl = el('table', 'gh-tbl')
    for (const t of b.tranDau) {
      const tr = el('tr')
      const tt = trangThaiTran(b, t.id, v.cho, v.giai.id)
      const tag = el('span', 'gh-tag', tt.kind === 'chua' ? 'chưa thi' : tt.kind === 'cho' ? 'chờ gửi' : tt.lanThi > 1 ? `đã xác nhận (lần ${tt.lanThi})` : 'đã xác nhận')
      tag.dataset.k = tt.kind
      const play = btn(tt.kind === 'chua' ? 'Thi trận này' : 'Thi lại', () => act.thi(t), tt.kind === 'chua' ? 'main' : undefined, `thi-${t.id}`)
      play.disabled = v.busy
      const c = (s: string | HTMLElement, cls?: string) => {
        const td = el('td', cls)
        td.append(s)
        return td
      }
      tr.append(c(`Lượt ${t.luot}`), c(`${ten.get(t.do[0])} + ${ten.get(t.do[1])}`, 'gh-do'), c('vs'), c(`${ten.get(t.xanh[0])} + ${ten.get(t.xanh[1])}`, 'gh-xanh'), c(tag), c(play))
      tbl.append(tr)
    }
    out.push(tbl)
    return out
  }

  const bang = (v: Extract<GiaiHostView, { buoc: 'bang' }>): HTMLElement[] => {
    const mine = v.giai.bang.filter((b) => v.bangHost.includes(b.id))
    const out: HTMLElement[] = [el('h1', undefined, v.giai.ten), el('div', 'gh-cap', `${v.giai.vung} · Host: ${v.ten}`)]
    if (v.loi) out.push(el('div', 'gh-err', v.loi))
    if (v.cho.length) {
      const s = el('div', 'gh-sync gh-row')
      const go = btn('Gửi lại', act.guiLai, 'main', 'gui-lai')
      go.disabled = v.busy
      s.append(el('span', undefined, `Chưa đồng bộ ${v.cho.length} trận (đã xác nhận, đang chờ mạng)`), go)
      out.push(s)
    }
    if (!mine.length) {
      out.push(el('div', 'gh-cap', 'Tài khoản này không làm Host bảng nào của giải. Nhờ Ban tổ chức ghi đúng email Host khi tạo giải.'))
    } else {
      if (mine.length > 1 && !mine.some((b) => v.nhan[b.id] === 'may-nay')) {
        out.push(el('div', 'gh-cap', 'Tài khoản Ban tổ chức làm Host nhiều bảng: mỗi máy Host chọn MỘT bảng của mình (máy chọn trước giữ bảng đó).'))
      }
      const tabs = el('div', 'gh-tabs')
      for (const b of mine) {
        const may = v.nhan[b.id] === 'may-nay' ? ' · máy này' : v.nhan[b.id] === 'may-khac' ? ' · máy khác giữ' : ''
        const t = btn(`${tenBang(b)} (${b.doi.length} đội)${may}`, () => act.chonBang(b.id), undefined, `bang-${b.id}`)
        t.dataset.on = String(b.id === v.bangId)
        tabs.append(t)
      }
      out.push(tabs)
      const b = mine.find((x) => x.id === v.bangId)
      if (b) out.push(...veBang(v, b))
    }
    out.push(acts(btn('Tải lại', act.taiLai), btn('Chọn giải khác', act.veDanhSach), btn('Đăng xuất', act.dangXuat), btn('Về màn chính', act.home, undefined, 'home')))
    return out
  }

  return {
    show(v) {
      inner.replaceChildren(...(v.buoc === 'dang-nhap' ? dangNhap(v) : v.buoc === 'chon' ? chon(v) : bang(v)))
      box.hidden = false
    },
    hide() {
      box.hidden = true
    },
    xacNhan(v, cb) {
      xn?.remove()
      const wrap = el('div', 'gh-xn')
      wrap.dataset.screen = 'giaiXacNhan'
      const d = el('div')
      const tbl = el('table')
      const hd = el('tr')
      hd.append(el('td', undefined, 'Đội'), el('td', 'n', 'Điểm'), el('td', 'n', 'Phạt'))
      tbl.append(hd)
      for (const x of v.doi) {
        const tr = el('tr')
        tr.append(el('td', x.ben === 'do' ? 'gh-do' : 'gh-xanh', `${x.ben === 'do' ? 'Đỏ' : 'Xanh'} · ${x.ten}`), el('td', 'n', String(x.diem)), el('td', 'n', String(x.phat)))
        tbl.append(tr)
      }
      const note = el('textarea')
      note.placeholder = 'Ghi chú của trọng tài (không bắt buộc), vd. máy Xanh treo 5 giây'
      note.setAttribute('aria-label', 'Ghi chú trọng tài')
      const ok = btn('Xác nhận & đẩy lên', () => cb.xacNhan(note.value), 'main', 'xac-nhan')
      const again = btn('Thi lại trận này (máy sự cố)', cb.thiLai, undefined, 'thi-lai')
      d.append(
        el('h2', undefined, `Trọng tài xác nhận · trận ${v.tranId}${v.lanThi > 1 ? ` (lần thi ${v.lanThi})` : ''}`),
        el('div', 'gh-cap', `Điểm trận ${v.diemTran} · hệ số nhân ${v.heSo}%. Chỉ khi xác nhận kết quả mới được gửi lên máy chủ.`),
        tbl,
        note,
        acts(ok, again),
      )
      wrap.append(d)
      root.append(wrap)
      xn = wrap
      ok.focus()
    },
    dongXacNhan() {
      xn?.remove()
      xn = null
    },
  }
}
