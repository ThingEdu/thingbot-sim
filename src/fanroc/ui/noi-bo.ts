// Màn «Giải nội bộ» (spec 2026-12-25 §6.1–6.6): danh sách giải, khung tạo, màn giải (lịch + bảng), điểm danh, kết quả.
// Màn KHÔNG tự lưu, không gọi máy chủ: chỉ gọi NoiBoActions; main.ts lo lưu máy / API. Phần thuần (nhanGhe, kiemSoBan,
// chayTrenHost) được test trong noi-bo.test.ts; phần DOM dựng theo kiểu giai-host.ts (tiền tố lớp `nb-`).
import type { Skill } from '../agent.ts'
import { docTenNguoi, taoGiaiNoiBo, tranKe, xemTruoc, xepHangNoiBo, chuaLuu, type CachChoi, type GiaiNoiBo, type KetQuaTran } from '../giai/noi-bo-giai.ts'
import { nguoiCua, type KieuGiai, type TranNoiBo } from '../giai/noi-bo.ts'
import { taoIdGiai, type MucLuu } from '../giai/noi-bo-luu.ts'
import { multText } from './tournament.ts'
import { chepChu } from './chep.ts'

export type NoiBoView = 'ds' | 'tao' | 'giai' | 'diem-danh' | 'ket-qua'

import { nhanGhe } from '../giai/noi-bo-nhan.ts'
export { nhanGhe }

const MUC: Record<Skill, string> = { easy: 'Dễ', medium: 'Vừa', hard: 'Khó' }

/** Số bạn CÓ MẶT ở mỗi bên (Đỏ = ghế 0, 2 trên Host; Xanh = ghế 1, 3 trên máy trạm). */
function demBen(t: TranNoiBo, coMat: number[]): { host: number; tram: number } {
  const co = (k: number) => {
    const x = t.ghe[k]
    return 'nguoi' in x && coMat.includes(x.nguoi) ? 1 : 0
  }
  return { host: co(0) + co(2), tram: co(1) + co(3) }
}

/** Đèn hiệu LAN (src-tauri/src/lan.rs parse_beacon) chỉ giữ 40 ký tự (code point, `chars().take(40)`) của tên phòng. */
export const TEN_PHONG_TOI_DA = 40

/**
 * Tên phòng LAN của trận thứ n (1-based, như cột «Trận n» của lịch): «<tên giải> · Trận n», tổng ≤ TEN_PHONG_TOI_DA code
 * point. Tên giải dài thì rút gọn và thêm «…» để luôn còn « · Trận n» (máy trạm nhận đúng trận). Đếm trên dạng NFC để dấu
 * tổ hợp không bị cắt rời khỏi chữ.
 */
export function tenPhongNoiBo(tenGiai: string, n: number): string {
  const duoi = ` · Trận ${n}`
  const ten = [...tenGiai.normalize('NFC')]
  const conLai = TEN_PHONG_TOI_DA - [...duoi].length
  if (ten.length <= conLai) return ten.join('') + duoi
  return ten.slice(0, Math.max(0, conLai - 1)).join('').trimEnd() + '…' + duoi
}

/** LAN mà bên Xanh không còn ai có mặt ⇒ trận chạy ngay trên máy Host (không mở phòng). Một máy: luôn false. */
export function chayTrenHost(g: GiaiNoiBo, t: TranNoiBo, coMat: number[]): boolean {
  return g.cach === 'lan' && demBen(t, coMat).tram === 0
}

const loiSoBan = (may: string, can: number) => `Trận này ${may} cần ${can} bạn — vào ⚙ › ${can === 2 ? '' : 'tắt '}Hai bạn chơi`

/**
 * Lời nhắc đỏ khi số bạn đặt trên máy (`host`, `tram` = TeamInfo.players) lệch với số bạn trận cần; null nếu khớp.
 * Chưa có máy trạm (`tram === null`) ⇒ null. Bên Xanh không còn ai có mặt thì không đòi máy trạm (trận chạy trên Host).
 */
export function kiemSoBan(g: GiaiNoiBo, t: TranNoiBo, coMat: number[], host: 1 | 2, tram: 1 | 2 | null): string | null {
  void g // `g` chưa dùng: số bạn cần chỉ phụ thuộc trận `t` và danh sách có mặt; giữ tham số cho đồng bộ chữ ký các hàm thuần
  if (tram === null) return null
  const d = demBen(t, coMat)
  const canHost = Math.max(1, d.host)
  if (host !== canHost) return loiSoBan('máy Host', canHost)
  if (d.tram >= 1 && tram !== d.tram) return loiSoBan('máy trạm', d.tram)
  return null
}

// ---- Ghế thật của một trận (thuần; main.ts dựng trận và ghi kết quả bằng các hàm này) ----
export type CachChay = 'mot-may' | 'lan'
export type GheChay = { kind: 'nguoi'; p: 0 | 1 } | { kind: 'ai' } | { kind: 'trong' }
const coMatO = (t: TranNoiBo, coMat: number[], k: number) => {
  const x = t.ghe[k]
  return 'nguoi' in x && coMat.includes(x.nguoi)
}

/**
 * Ghế thật i ⇒ chỉ số ghế k trong lịch. Tại chỗ (Một máy, hoặc trận LAN chạy trên Host): như lịch. LAN: mỗi liên minh
 * dồn bạn có mặt lên ô đầu (Đỏ0 / Xanh0) khi ô đầu của lịch không có ai mà ô sau có, vì máy một bạn lái ô 0 / ô 1.
 */
export function viTriGhe(t: TranNoiBo, coMat: number[], tren: CachChay): number[] {
  const v = [0, 1, 2, 3]
  if (tren === 'lan') {
    for (const [a, b] of [[0, 2], [1, 3]]) {
      if (!coMatO(t, coMat, a) && coMatO(t, coMat, b)) [v[a], v[b]] = [b, a]
    }
  }
  return v
}

/** Ai lái ghế thật i. Tại chỗ: bạn có mặt thứ nhất / thứ hai trên máy = bạn 0 / 1. LAN: ô 0, 1 = bạn 0 của mỗi máy; ô 2, 3 = bạn 1. */
export function gheChay(t: TranNoiBo, coMat: number[], tren: CachChay): GheChay[] {
  let p = 0
  return viTriGhe(t, coMat, tren).map((k, i): GheChay => {
    const x = t.ghe[k]
    if (coMatO(t, coMat, k)) {
      const q = tren === 'lan' ? (i < 2 ? 0 : 1) : p++
      if (q <= 1) return { kind: 'nguoi', p: q as 0 | 1 }
    }
    return 'ai' in x ? { kind: 'ai' } : { kind: 'trong' }
  })
}

/** Tên ghế thật i theo lịch; bạn vắng ghi «(vắng)» (ghế đó là ghế trống). */
export function tenGheThat(g: GiaiNoiBo, t: TranNoiBo, coMat: number[], i: number, tren: CachChay = 'mot-may'): string {
  const k = viTriGhe(t, coMat, tren)[i]
  const x = t.ghe[k]
  return 'nguoi' in x && !coMat.includes(x.nguoi) ? `${g.nguoi[x.nguoi]} (vắng)` : nhanGhe(g, t, k)
}

/**
 * Kết quả trận theo ghế của lịch từ kết quả theo ghế thật (`gheThat[i]` = điểm / phạt của ghế thật i, như giaiXacNhan):
 * ghế lịch k nhận ghế thật viTriGhe(...).indexOf(k); bạn vắng 0 điểm 0 phạt; `vang` = người của trận không có mặt.
 */
export function ketQuaTheoLich(t: TranNoiBo, coMat: number[], tren: CachChay, gheThat: { diem: number; phat: number }[], diemTran: number, heSo: number, luc: number): Omit<KetQuaTran, 'lanThi'> {
  const v = viTriGhe(t, coMat, tren)
  const ghe = [0, 1, 2, 3].map((k) => {
    const x = t.ghe[k]
    if ('nguoi' in x && !coMat.includes(x.nguoi)) return { diem: 0, phat: 0 }
    const r = gheThat[v.indexOf(k)]
    return { diem: r.diem, phat: r.phat }
  }) as KetQuaTran['ghe']
  return { ghe, diemTran, heSo, vang: nguoiCua(t).filter((p) => !coMat.includes(p)), luc }
}

/**
 * Hành động theo màn gọi:
 * - ve(): CHỈ ở màn danh sách, nút «Về màn chính» (về trang chủ).
 * - veDs(): ở màn tạo và màn giải, nút quay về danh sách giải.
 * - taoGiai: màn tạo; moGiai: danh sách, và «Quay lại» ở điểm danh; xoaGiai: danh sách (giải hỏng) và màn giải.
 * - thi: màn điểm danh (kể cả «Đá lại», đi qua điểm danh); luuKetQua/daLai: màn kết quả.
 * - ketThuc, luuThanhTich, xemWeb: màn giải. Màn tự chuyển nội bộ sang 'tao' và 'diem-danh' (không báo ra ngoài).
 */
export interface NoiBoActions {
  /** Về danh sách giải (từ màn tạo hoặc màn giải). */
  veDs(): void
  taoGiai(g: GiaiNoiBo): void
  moGiai(id: string): void
  xoaGiai(id: string): void
  ve(): void
  /** Sau điểm danh: `coMat` rỗng = ghi vắng cả trận. */
  thi(tranId: string, coMat: number[]): void
  luuKetQua(): void
  daLai(): void
  ketThuc(): void
  luuThanhTich(): void
  xemWeb(): void
}

export interface NoiBoState {
  ds?: MucLuu[]
  giai?: GiaiNoiBo
  tranId?: string
  ketQua?: { kq: KetQuaTran; rotMang?: string }
  trangThaiLuu?: string
  loi?: string
  /** Lời báo trung tính trên màn giải (không phải lỗi), vd. «Máy chủ đang giữ bản mới hơn của giải này». */
  ghiChu?: string
  /** Địa chỉ trang web của giải để chép (app desktop chưa được mở link này bằng trình duyệt). */
  lienKet?: string
}

const CSS = `
.nb-in{max-width:980px}.nb-cap{opacity:.8;font-size:14px;margin:4px 0 10px}.nb-err{color:#ffb0b0;margin:8px 0;font-weight:700}
.nb-in input,.nb-in textarea,.nb-in select{padding:9px 10px;border-radius:9px;border:1px solid #ffffff33;background:#0006;color:#fff;font:inherit}
.nb-form{display:grid;gap:10px;max-width:520px}.nb-form label{display:grid;gap:4px;font-weight:700}.nb-form textarea{min-height:140px}
.nb-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.nb-form label.nb-mo{opacity:.45}.nb-pre{font-weight:700;color:#ffd08a}
.nb-in button{display:inline-flex;gap:6px;align-items:center;font:800 14px var(--font);border-radius:10px;padding:7px 14px;cursor:pointer;border:1px solid #fff4;background:#0006;color:#eef2fa}
.nb-in button.main{background:#1fa860;border-color:#1fa860;color:#fff}.nb-in button.dan{background:#a8321f;border-color:#a8321f}.nb-in button[disabled]{opacity:.45;cursor:not-allowed}
.nb-ds{display:grid;gap:6px;margin:8px 0}.nb-ds button{display:block;width:100%;text-align:left}.nb-ds small{opacity:.7;font-weight:600}
.nb-tbl{width:100%;border-collapse:collapse;font-size:14px;margin:6px 0 12px}.nb-tbl td,.nb-tbl th{padding:6px;border-bottom:1px solid #ffffff1f;text-align:left}
.nb-tbl tr[data-ke="true"]{background:#ff7a1a33}.nb-do{color:#ff9a9a}.nb-xanh{color:#9ac8ff}
.nb-luu{display:inline-block;padding:2px 10px;border-radius:999px;background:#ffffff22;font-size:13px}.nb-luu[data-k="moi"]{background:#7a4b00;color:#ffd08a}
.nb-pod{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;align-items:end;max-width:620px;margin:10px 0}
.nb-step{text-align:center;border-radius:10px 10px 0 0;padding:10px 6px;display:grid;gap:4px;color:#221}.nb-step b{font:900 28px/1 var(--font)}
.nb-step[data-rank="1"]{background:linear-gradient(180deg,#ffd23f,#c98a00);min-height:160px}.nb-step[data-rank="2"]{background:linear-gradient(180deg,#e4e8f0,#8f97a8);min-height:120px}.nb-step[data-rank="3"]{background:linear-gradient(180deg,#f0a46a,#9a5524);min-height:90px}
.nb-in input.nb-lk{min-width:320px;flex:1;max-width:560px}
.nb-dd{display:grid;gap:6px;margin:10px 0}.nb-dd label{display:flex;gap:8px;align-items:center;font-weight:700}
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
  const a = el('div', 'nb-row')
  a.append(...b)
  return a
}
const row = (...cells: (string | HTMLElement)[]) => {
  const tr = el('tr')
  for (const c of cells) {
    const td = el('td')
    td.append(c)
    tr.append(td)
  }
  return tr
}
const gio = (ms: number) => new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
const ngay = (ms: number) => new Date(ms).toLocaleDateString('vi-VN')

export interface NoiBoScreen {
  show(v: NoiBoView, s: NoiBoState): void
  hide(): void
}

export function createNoiBoScreen(root: HTMLElement, act: NoiBoActions): NoiBoScreen {
  if (!document.getElementById('nb-css')) {
    const s = el('style')
    s.id = 'nb-css'
    s.textContent = CSS
    document.head.append(s)
  }
  const box = el('section', 'hm')
  box.dataset.screen = 'noiBo'
  box.setAttribute('aria-label', 'Giải nội bộ')
  box.hidden = true
  const inner = el('div', 'hm-in nb-in')
  box.append(inner)
  root.append(box)
  let tatPhim: (() => void) | null = null
  let ketThucLan = 0

  const loi = (s: NoiBoState) => (s.loi ? [el('div', 'nb-err', s.loi)] : [])

  // ---- Danh sách ----
  const ds = (s: NoiBoState): HTMLElement[] => {
    const list = el('div', 'nb-ds')
    const muc = s.ds ?? []
    if (!muc.length) list.append(el('div', 'nb-cap', 'Chưa có giải nội bộ nào trên máy này.'))
    for (const m of muc) {
      if ('hong' in m) {
        const r = el('div', 'nb-row')
        r.append(el('span', 'nb-err', 'Giải này bị hỏng'), btn('Xoá', () => act.xoaGiai(m.id), 'dan', `xoa-${m.id}`))
        list.append(r)
        continue
      }
      const g = m.giai
      const b = btn('', () => act.moGiai(g.id), undefined, `giai-${g.id}`)
      b.append(g.ten, el('small', undefined, ` · ${g.ketThuc !== null ? 'đã xong' : 'đang thi'} · ${ngay(g.taoLuc)} · ${g.daLuu ? (chuaLuu(g) ? 'có trận chưa lưu thành tích' : 'đã lưu thành tích') : 'chưa lưu thành tích'}`))
      list.append(b)
    }
    return [el('h1', undefined, 'Giải nội bộ'), el('div', 'nb-cap', 'Giải do nhóm tự tổ chức, lưu trên máy này.'), ...loi(s), list, acts(btn('Tạo giải mới', () => dungTao(), 'main', 'tao-moi'), btn('Về màn chính', act.ve, undefined, 'home'))]
  }
  const dungTao = () => show('tao', {})

  // ---- Khung tạo ----
  const tao = (s: NoiBoState): HTMLElement[] => {
    const f = el('form', 'nb-form')
    const ten = el('input')
    ten.placeholder = 'Tên giải'
    ten.maxLength = 60
    ten.setAttribute('aria-label', 'Tên giải')
    const cach = el('select')
    cach.setAttribute('aria-label', 'Cách chơi')
    cach.append(new Option('Một máy', 'mot-may'), new Option('Hai máy cùng LAN', 'lan'))
    const kieu = el('select')
    kieu.setAttribute('aria-label', 'Kiểu')
    kieu.append(new Option('1v1', '1v1'), new Option('2v2', '2v2'))
    const ghiChu2v2 = el('small', undefined, '')
    const aiBat = el('input')
    aiBat.type = 'checkbox'
    aiBat.checked = true
    const muc = el('select')
    muc.setAttribute('aria-label', 'Mức robot máy')
    for (const k of ['easy', 'medium', 'hard'] as Skill[]) muc.append(new Option(MUC[k], k))
    muc.value = 'medium'
    const tran = el('input')
    tran.type = 'number'
    tran.min = '1'
    tran.max = '6'
    tran.value = '3'
    tran.setAttribute('aria-label', 'Số trận mỗi bạn')
    const nguoi = el('textarea')
    nguoi.placeholder = 'Mỗi dòng một tên bạn'
    nguoi.setAttribute('aria-label', 'Người chơi')
    const pre = el('div', 'nb-pre')
    const err = el('div', 'nb-err')
    const go = el('button', 'main', 'Tạo giải')
    go.type = 'submit'
    go.dataset.key = 'tao-giai'
    const lab = (t: string, ...c: HTMLElement[]) => {
      const l = el('label')
      l.append(t, ...c)
      return l
    }
    const lKieu = lab('Kiểu', kieu, ghiChu2v2)
    const capNhat = () => {
      const mot = cach.value === 'mot-may'
      lKieu.classList.toggle('nb-mo', mot)
      ;(kieu.options[1] as HTMLOptionElement).disabled = mot
      if (mot) kieu.value = '1v1'
      ghiChu2v2.textContent = mot ? '2v2 cần hai máy LAN' : ''
      muc.disabled = !aiBat.checked
      const r = docTenNguoi(nguoi.value)
      const tm = Number(tran.value)
      const tmOk = Number.isInteger(tm) && tm >= 1 && tm <= 6
      const tenOk = [...ten.value.trim()].length >= 1
      pre.textContent = r.ten.length >= 2 && tmOk ? xemTruoc(r.ten.length, kieu.value as KieuGiai, tm) : ''
      err.textContent = nguoi.value.trim() && r.loi ? r.loi : !tmOk ? 'Số trận mỗi bạn từ 1 đến 6.' : ''
      go.disabled = !!r.loi || !tmOk || !tenOk
    }
    for (const e of [ten, cach, kieu, aiBat, muc, tran, nguoi]) {
      e.addEventListener('input', capNhat)
      e.addEventListener('change', capNhat)
    }
    f.onsubmit = (e) => {
      e.preventDefault()
      capNhat()
      if (go.disabled) return
      act.taoGiai(
        taoGiaiNoiBo({
          ten: ten.value, cach: cach.value as CachChoi, kieu: kieu.value as KieuGiai, ai: { bat: aiBat.checked, muc: muc.value as Skill },
          nguoi: docTenNguoi(nguoi.value).ten, tranMoiNguoi: Number(tran.value), seed: Math.floor(Math.random() * 2147483647), id: taoIdGiai(), now: Date.now(),
        }),
      )
    }
    const aiL = lab('Robot máy', aiBat)
    aiL.append(muc)
    f.append(lab('Tên giải', ten), lab('Cách chơi', cach), lKieu, aiL, lab('Số trận mỗi bạn (1–6)', tran), lab('Người chơi (mỗi dòng một tên)', nguoi), pre, err, go)
    capNhat()
    return [el('h1', undefined, 'Tạo giải nội bộ'), ...loi(s), f, acts(btn('Quay lại', () => act.veDs(), undefined, 've-ds'))]
  }

  // ---- Bảng + bục ----
  const bang = (g: GiaiNoiBo): HTMLElement[] => {
    const rows = xepHangNoiBo(g)
    const xong = g.ketThuc !== null
    const out: HTMLElement[] = []
    if (xong) {
      const pod = el('div', 'nb-pod')
      pod.dataset.role = 'podium'
      for (const rank of [2, 1, 3]) {
        const rs = rows.filter((x) => x.hang === rank) // đồng hạng chung một bậc
        if (!rs.length) continue
        const st = el('div', 'nb-step')
        st.dataset.rank = String(rank)
        st.append(el('b', undefined, String(rank)), el('span', undefined, rs.map((r) => r.ten).join(', ')), el('small', undefined, `${rs[0].tong} điểm`))
        pod.append(st)
      }
      out.push(pod)
    }
    const t = el('table', 'nb-tbl')
    const hd = el('tr')
    for (const h of ['Hạng', 'Tên', 'Tổng', 'Trận', 'Vắng', 'Cao nhất']) hd.append(el('th', undefined, h))
    t.append(hd)
    for (const r of rows) t.append(row(String(r.hang), r.ten, String(r.tong), String(r.tran), String(r.vang), String(r.caoNhat)))
    out.push(el('h3', undefined, xong ? 'Bảng xếp hạng chính thức' : 'Bảng xếp hạng (tạm tính)'), t)
    return out
  }

  // ---- Màn giải ----
  const giaiView = (s: NoiBoState): HTMLElement[] => {
    const g = s.giai!
    const ke = tranKe(g)
    const nChua = g.lich.filter((t) => !g.ketQua[t.id]).length
    const trang = s.trangThaiLuu ?? (g.daLuu === null ? 'Chưa lưu' : chuaLuu(g) ? 'Có trận mới chưa lưu' : `Đã lưu lúc ${gio(g.daLuu.luc)}`)
    const luu = el('span', 'nb-luu', trang)
    luu.dataset.k = trang === 'Có trận mới chưa lưu' ? 'moi' : trang.startsWith('Đã lưu') ? 'xong' : 'chua'
    const tbl = el('table', 'nb-tbl')
    g.lich.forEach((t, i) => {
      const kq = g.ketQua[t.id]
      // «Trận n» = số trận trong tên phòng LAN (tenPhongNoiBo) để trọng tài đối chiếu phòng.
      const tr = row(`Trận ${i + 1} · Lượt ${t.luot}`)
      tr.dataset.tran = String(i + 1)
      const doi = (a: number, b: number, cls: string) => {
        const c = el('td', cls, `${nhanGhe(g, t, a)} + ${nhanGhe(g, t, b)}`)
        return c
      }
      tr.append(doi(0, 2, 'nb-do'), doi(1, 3, 'nb-xanh'))
      const dc = el('td', undefined, kq ? `${kq.diemTran} điểm${kq.lanThi > 1 ? ` · đá lại ${kq.lanThi - 1} lần` : ''}${kq.vang.length === nguoiCua(t).length ? ' · vắng cả trận' : ''}` : '')
      const nut = el('td')
      if (g.ketThuc === null) nut.append(kq ? btn('Đá lại', () => thiTran(g, t.id), undefined, `da-lai-${t.id}`) : btn('Thi trận này', () => thiTran(g, t.id), t.id === ke ? 'main' : undefined, `thi-${t.id}`))
      tr.append(dc, nut)
      if (t.id === ke && g.ketThuc === null) tr.dataset.ke = 'true'
      tbl.append(tr)
    })
    // Kết thúc: bấm hai lần; Xoá: gõ lại tên.
    let kt: HTMLButtonElement
    const nhacKt = el('div', 'nb-err')
    kt = btn('Kết thúc giải', () => {
      if (ketThucLan === 0) {
        ketThucLan = 1
        kt.textContent = 'Bấm lần nữa để kết thúc'
        nhacKt.textContent = nChua > 0 ? `Còn ${nChua} trận chưa thi: các bạn trong những trận đó nhận 0 điểm trận ấy` : ''
        return
      }
      ketThucLan = 0
      act.ketThuc()
    }, 'dan', 'ket-thuc')
    const xoaTen = el('input')
    xoaTen.placeholder = 'Gõ lại tên giải để xoá'
    xoaTen.setAttribute('aria-label', 'Gõ lại tên giải để xoá')
    const xoa = btn('Xoá giải', () => act.xoaGiai(g.id), 'dan', 'xoa-giai')
    xoa.disabled = true
    xoaTen.oninput = () => {
      xoa.disabled = xoaTen.value.trim() !== g.ten
    }
    const tt = el('div', 'nb-cap', `${g.cach === 'lan' ? 'Hai máy LAN' : 'Một máy'} · ${g.kieu} · Robot máy: ${g.ai.bat ? MUC[g.ai.muc] : 'tắt'} · `)
    tt.append(luu)
    const luuTT = btn('Lưu thành tích', act.luuThanhTich, 'main', 'luu-thanh-tich')
    luuTT.disabled = Object.keys(g.ketQua).length === 0
    const hanh = acts(luuTT, ...(g.daLuu ? [btn('Xem trên web', act.xemWeb, undefined, 'xem-web')] : []))
    const lk: HTMLElement[] = []
    if (s.lienKet) {
      const o = el('input', 'nb-lk')
      o.readOnly = true
      o.value = s.lienKet
      o.setAttribute('aria-label', 'Địa chỉ trang web của giải')
      o.onfocus = () => o.select()
      const chep = btn('Sao chép', () => {
        o.select()
        chepChu(o.value, () => document.execCommand('copy'))
      }, undefined, 'sao-chep')
      const r = el('div', 'nb-row')
      r.append(el('span', 'nb-cap', 'Mở trên trình duyệt:'), o, chep)
      lk.push(r)
    }
    const cuoi = el('div', 'nb-row')
    if (g.ketThuc === null) cuoi.append(kt, nhacKt)
    cuoi.append(xoaTen, xoa)
    const ghiChu = s.ghiChu ? [Object.assign(el('div', 'nb-cap', s.ghiChu), { role: 'status' })] : []
    return [el('h1', undefined, g.ten), tt, ...loi(s), ...ghiChu, hanh, ...lk, tbl, ...bang(g), cuoi, acts(btn('Về danh sách', () => act.veDs(), undefined, 've-ds'))]
  }
  const thiTran = (g: GiaiNoiBo, tranId: string) => show('diem-danh', { giai: g, tranId })

  // ---- Điểm danh ----
  const diemDanh = (s: NoiBoState): HTMLElement[] => {
    const g = s.giai!
    const t = g.lich.find((x) => x.id === s.tranId)!
    const ds = el('div', 'nb-dd')
    const hop: { i: number; cb: HTMLInputElement }[] = []
    for (const i of nguoiCua(t)) {
      const l = el('label')
      const cb = el('input')
      cb.type = 'checkbox'
      cb.checked = true
      l.append(cb, g.nguoi[i] + (t.daBu.includes(i) ? ' (đá bù)' : ''))
      ds.append(l)
      hop.push({ i, cb })
    }
    const vao = el('button', 'main')
    vao.type = 'button'
    vao.dataset.key = 'vao-tran'
    const cap = () => {
      vao.textContent = hop.some((h) => h.cb.checked) ? 'Vào trận' : 'Ghi vắng cả trận'
    }
    for (const h of hop) h.cb.onchange = cap
    cap()
    vao.onclick = () => act.thi(t.id, hop.filter((h) => h.cb.checked).map((h) => h.i))
    return [el('h1', undefined, `Điểm danh · trận ${t.id}`), el('div', 'nb-cap', 'Bỏ chọn bạn vắng: bạn đó nhận 0 điểm trận này.'), ...loi(s), ds, acts(vao, btn('Quay lại', () => act.moGiai(g.id), undefined, 'quay-lai'))]
  }

  // ---- Kết quả ----
  const ketQuaView = (s: NoiBoState): HTMLElement[] => {
    const g = s.giai!
    const t = g.lich.find((x) => x.id === s.tranId)!
    const { kq, rotMang } = s.ketQua!
    const tbl = el('table', 'nb-tbl')
    const hd = el('tr')
    for (const h of ['Bạn', 'Điểm', 'Phạt']) hd.append(el('th', undefined, h))
    tbl.append(hd)
    t.ghe.forEach((x, k) => {
      if (!('nguoi' in x)) return
      const vang = kq.vang.includes(x.nguoi)
      tbl.append(row(`${k % 2 === 0 ? 'Đỏ' : 'Xanh'} · ${nhanGhe(g, t, k)}${vang ? ' (vắng)' : ''}`, String(vang ? 0 : kq.ghe[k].diem), String(vang ? 0 : kq.ghe[k].phat)))
    })
    const luuB = btn('Lưu kết quả', act.luuKetQua, 'main', 'luu-ket-qua')
    return [
      el('h1', undefined, `Kết quả · trận ${t.id}`),
      el('div', 'nb-cap', `Điểm trận ${kq.diemTran} · hệ số nhân ×${multText(kq.heSo)}`),
      ...(rotMang ? [el('div', 'nb-err', rotMang)] : []),
      ...(kq.ghiChu ? [el('div', 'nb-cap', kq.ghiChu)] : []),
      ...loi(s),
      tbl,
      acts(luuB, btn('Đá lại', act.daLai, undefined, 'da-lai')),
    ]
  }

  const show = (v: NoiBoView, s: NoiBoState) => {
    tatPhim?.()
    tatPhim = null
    ketThucLan = 0
    const nodes = v === 'ds' ? ds(s) : v === 'tao' ? tao(s) : v === 'giai' ? giaiView(s) : v === 'diem-danh' ? diemDanh(s) : ketQuaView(s)
    inner.replaceChildren(...nodes)
    box.hidden = false
    if (v === 'ket-qua') {
      // Enter = Lưu kết quả (mặc định).
      const fn = (e: KeyboardEvent) => {
        if (e.key === 'Enter' && !e.repeat && !(e.target instanceof HTMLButtonElement)) act.luuKetQua()
      }
      document.addEventListener('keydown', fn)
      tatPhim = () => document.removeEventListener('keydown', fn)
    }
  }

  return {
    show,
    hide() {
      tatPhim?.()
      tatPhim = null
      box.hidden = true
    },
  }
}
