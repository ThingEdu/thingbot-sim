// Trang xem giải đấu ảo trực tiếp (tifa.thing.io.vn/giai/<id>, sau cổng đăng nhập Thing Notebook) + khung tạo giải cho
// admin Ban tổ chức. Dữ liệu từ API máy chủ (scripts/tifa-web/server.mjs); xếp hạng tính lại ở trình duyệt bằng
// rankCore (luật mục E), không tin số do máy Host gửi. Tự làm mới khi máy chủ báo qua SSE.
import { brandStrip } from '../ui/brand.ts'
import { xepHangBang } from './xep-hang.ts'
import { QUY_MO, type BangCongKhai, type GiaiCongKhai, type GiaiTomTat, type TranDau } from './types.ts'
import { dongDoi, ghepDoi, type DoiCo } from './sua.ts'
import type { NoiBoTomTat } from './api.ts'
import { apiNoiBoWeb, dongLichWeb, dongXepHangWeb, ghiChuGiai, idTuHash } from './noi-bo-web.ts'
import { xepHangNoiBo, type DongXepHang, type GiaiNoiBo } from './noi-bo-giai.ts'
import { NHA_KHOA_HOC, CHUNG_KET_MIN, goiYChungKet, laChungKet, soHostGoiY, vongBangXong, xemTruocChia } from './chung-ket.ts'

const FPT = new URL('../assets/brand/fpt-schools.png', import.meta.url).href
const app = document.getElementById('app')!

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const gio = (t: number) => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const TRANG_THAI: Record<GiaiCongKhai['trangThai'], string> = { 'chuan-bi': 'Chuẩn bị', 'dang-thi': 'Đang thi', xong: 'Đã xong' }

const CSS = `
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#0b1530;color:#eef2fb}
a{color:#7fb2ff}header{display:flex;flex-wrap:wrap;align-items:center;gap:14px;padding:14px 18px;background:#0f1d40;border-bottom:1px solid #22325e}
header h1{margin:0;font-size:20px;font-weight:900;flex:1;min-width:220px}header h1 b{color:#ff7a1a}
.fpt{height:40px;background:#fff;border-radius:10px;padding:4px 10px}
main{max-width:1100px;margin:0 auto;padding:16px}
.sub{color:#9fb0d6;font-size:14px;margin:4px 0 14px}.live{font-size:13px;color:#7fe0a0}.live.off{color:#ffb35c}
.tabs{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}.tabs button{background:#16264f;color:#dbe4fb;border:1px solid #2a3d72;border-radius:999px;padding:7px 14px;font-weight:700;cursor:pointer}
.tabs button.on{background:#ff7a1a;border-color:#ff7a1a;color:#fff}
.card{background:#111f45;border:1px solid #22325e;border-radius:14px;padding:14px;margin:12px 0;overflow-x:auto}
.card h2{margin:0 0 10px;font-size:17px}table{width:100%;border-collapse:collapse;font-size:14px}
th,td{padding:7px 8px;border-bottom:1px solid #22325e;text-align:left;white-space:nowrap}th{color:#9fb0d6;font-weight:700}
td.n{text-align:right;font-variant-numeric:tabular-nums}.tag{font-size:12px;padding:2px 8px;border-radius:999px;background:#2a3d72}
.tag.y{background:#7a4b00;color:#ffd08a}.tag.g{background:#0f5132;color:#9ff0c2}
.do{color:#ff8f8f}.xanh{color:#8fc2ff}.mo{color:#7f8fb6}
.luot{margin:12px 0 4px;font-weight:800;color:#c9d6f5}
form label{display:block;font-size:13px;font-weight:700;margin:10px 0 4px;color:#c9d6f5}
input,textarea{width:100%;padding:9px 10px;border-radius:9px;border:1px solid #2a3d72;background:#0b1530;color:#fff;font:inherit}
textarea{min-height:140px;font-family:ui-monospace,Menlo,monospace;font-size:13px}
.row{display:grid;grid-template-columns:1fr 1fr 160px;gap:10px}@media(max-width:700px){.row{grid-template-columns:1fr}}
button.chinh{margin-top:12px;background:#ff7a1a;color:#fff;border:0;border-radius:10px;padding:10px 18px;font-weight:800;cursor:pointer}
button.phu{margin-top:10px;background:#16264f;color:#dbe4fb;border:1px solid #2a3d72;border-radius:10px;padding:8px 14px;cursor:pointer}
.quan-tri{display:flex;gap:8px;margin:4px 0 8px}.quan-tri button{margin-top:0}button.nguy-nhe{color:#ffb0b0;border-color:#7a2a3a}
button.nguy{background:#c22a3a}button:disabled{opacity:.45;cursor:not-allowed}.xoa{border-color:#7a2a3a}
.che-do{display:flex;flex-wrap:wrap;gap:14px;margin:8px 0}.che-do label{display:flex;align-items:center;gap:6px;margin:0;font-weight:700}.che-do input{width:auto}
select{padding:8px 10px;border-radius:9px;border:1px solid #2a3d72;background:#0b1530;color:#fff;font:inherit}
.ck-bang{margin:8px 0}.ck-bang td input{width:auto}.tabs button.ck{border-color:#ffd08a}
.dem{font-size:13px;margin-top:4px}.dem.do{color:#ff8f8f}.dem.vang{color:#ffd08a}.dem.ok{color:#9ff0c2}.err{color:#ff8f8f;margin-top:8px}
`

function khung(tieuDe: string): HTMLElement {
  document.title = `${tieuDe} · TiFa`
  app.innerHTML = ''
  const st = document.createElement('style')
  st.textContent = CSS
  const head = document.createElement('header')
  head.innerHTML = `<h1>THINGBOT <b>FANROC</b> · Giải đấu ảo</h1>`
  const fpt = document.createElement('img')
  fpt.src = FPT
  fpt.alt = 'FPT Schools'
  fpt.className = 'fpt'
  head.append(brandStrip(30), fpt)
  const main = document.createElement('main')
  app.append(st, head, main)
  return main
}

async function layJson<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { cache: 'no-store', ...init })
  const j = await r.json().catch(() => ({}))
  if (r.status === 401) {
    location.href = `/dang-nhap?tiep=${encodeURIComponent(location.pathname)}`
    throw new Error('Cần đăng nhập')
  }
  if (!r.ok) throw new Error((j as { error?: string }).error || `Lỗi ${r.status}`)
  return j as T
}

// ── Danh sách giải + tạo giải (admin) ─────────────────────────────────────────

async function trangDanhSach() {
  const main = khung('Giải đấu ảo')
  const [ds, toi] = await Promise.all([layJson<GiaiTomTat[]>('/api/giai'), layJson<{ kind: string }>('/api/toi')])
  // Hai tab: Giải đấu ảo (như cũ) và Giải nội bộ (chỉ đọc, #noi-bo/<id> mở thẳng một giải).
  const tabs = document.createElement('div')
  tabs.className = 'tabs'
  const ao = document.createElement('div')
  const nb = document.createElement('div')
  const nutAo = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Giải đấu ảo' })
  const nutNb = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Giải nội bộ' })
  nutAo.dataset.key = 'tab-ao'
  nutNb.dataset.key = 'tab-noi-bo'
  tabs.append(nutAo, nutNb)
  main.append(tabs, ao, nb)
  const chonTab = (noiBo: boolean) => {
    nutAo.className = noiBo ? '' : 'on'
    nutNb.className = noiBo ? 'on' : ''
    ao.hidden = noiBo
    nb.hidden = !noiBo
    if (noiBo && !nb.dataset.daTai) {
      nb.dataset.daTai = '1'
      void tabNoiBo(nb, toi.kind === 'admin')
    }
  }
  nutAo.onclick = () => { if (location.hash) history.replaceState(null, '', location.pathname); chonTab(false) }
  nutNb.onclick = () => chonTab(true)
  const card = document.createElement('div')
  card.className = 'card'
  card.innerHTML = `<h2>Các giải</h2>` + (ds.length
    ? `<table><tr><th>Giải</th><th>Khu vực</th><th>Ngày</th><th>Trạng thái</th></tr>${ds.map((g) => `<tr><td><a href="/giai/${esc(g.id)}">${esc(g.ten)}</a></td><td>${esc(g.vung)}</td><td>${esc(g.ngay)}</td><td>${esc(TRANG_THAI[g.trangThai])}</td></tr>`).join('')}</table>`
    : `<div class="mo">Chưa có giải nào.</div>`)
  ao.append(card)
  if (toi.kind === 'admin') ao.append(khungGiai())
  chonTab(/^#noi-bo(\/|$)/.test(location.hash))
  // Nút Back / đổi mã #noi-bo/<id>: vẽ lại tab Giải nội bộ (danh sách hoặc một giải), trả tiêu đề trang.
  window.addEventListener('hashchange', () => {
    const noiBo = /^#noi-bo(\/|$)/.test(location.hash)
    document.title = 'Giải đấu ảo · TiFa'
    if (noiBo) {
      nb.dataset.daTai = '1'
      void tabNoiBo(nb, toi.kind === 'admin')
    }
    chonTab(noiBo)
  })
}

// ── Tab Giải nội bộ (chỉ đọc): danh sách giải của mình + một giải (lịch, kết quả, xếp hạng do app gửi) ─────────

const apiNb = () => apiNoiBoWeb()
const loiNb = (e: unknown) => {
  const x = e as { status?: number; message?: string }
  if (x.status === 401) {
    location.href = `/dang-nhap?tiep=${encodeURIComponent(location.pathname + location.hash)}`
    return 'Cần đăng nhập'
  }
  return x.message || 'Lỗi không rõ'
}
const o = (tag: string, text?: string, cls?: string): HTMLElement => {
  const e = document.createElement(tag)
  if (text !== undefined) e.textContent = text
  if (cls) e.className = cls
  return e
}
function bang(dau: string[], hang: string[][], soCot: number[] = []): HTMLElement {
  const t = document.createElement('table')
  const h = document.createElement('tr')
  dau.forEach((d, i) => h.append(o('th', d, soCot.includes(i) ? 'n' : undefined)))
  t.append(h)
  for (const r of hang) {
    const tr = document.createElement('tr')
    r.forEach((c, i) => tr.append(o('td', c, soCot.includes(i) ? 'n' : undefined)))
    t.append(tr)
  }
  return t
}

async function tabNoiBo(goc: HTMLElement, admin: boolean) {
  const id = idTuHash(location.hash)
  if (id) return xemNoiBo(goc, id, admin)
  goc.replaceChildren(o('div', 'Đang tải…', 'mo'))
  try {
    const ds: NoiBoTomTat[] = await apiNb().dsNoiBo()
    const card = o('div', undefined, 'card')
    card.append(o('h2', 'Giải nội bộ của tôi'))
    if (!ds.length) card.append(o('div', 'Chưa có giải nội bộ nào được lưu lên máy chủ.', 'mo'))
    else {
      const t = document.createElement('table')
      const h = document.createElement('tr')
      ;['Giải', 'Kiểu', 'Số bạn', 'Đã thi', 'Trạng thái', ...(admin ? ['Chủ giải'] : [])].forEach((d) => h.append(o('th', d)))
      t.append(h)
      for (const g of ds) {
        const tr = document.createElement('tr')
        const a = Object.assign(document.createElement('a'), { href: `#noi-bo/${g.id}`, textContent: g.ten })
        const td = document.createElement('td')
        td.append(a)
        tr.append(td, o('td', g.kieu), o('td', String(g.soNguoi), 'n'), o('td', `${g.daThi}/${g.soTran}`, 'n'), o('td', g.ketThuc ? 'Đã kết thúc' : 'Đang thi'))
        if (admin) tr.append(o('td', g.chuSoHuu))
        t.append(tr)
      }
      card.append(t)
    }
    goc.replaceChildren(card)
  } catch (e) {
    goc.replaceChildren(o('div', loiNb(e), 'card err'))
  }
}

async function xemNoiBo(goc: HTMLElement, id: string, admin: boolean) {
  goc.replaceChildren(o('div', 'Đang tải…', 'mo'))
  try {
    const r: GiaiNoiBo & { xepHang?: DongXepHang[]; chuSoHuu?: string } = await apiNb().xemNoiBo(id)
    const dau = o('div', undefined, 'card')
    dau.append(o('div', r.ten, 'luot'))
    const sub = o('div', undefined, 'sub')
    sub.append(`${r.kieu} · ${r.nguoi.length} bạn · ${r.tranMoiNguoi} trận mỗi bạn · ${r.ketThuc ? 'Đã kết thúc' : 'Đang thi'}${admin && r.chuSoHuu ? ' · chủ giải ' + r.chuSoHuu : ''} · `)
    const ve = Object.assign(document.createElement('a'), { href: '#noi-bo', textContent: 'các giải nội bộ' })
    sub.append(ve)
    dau.append(sub, o('div', ghiChuGiai, 'mo'))
    document.title = `${r.ten} · TiFa`
    const bxh = o('div', undefined, 'card')
    bxh.append(o('h2', 'Bảng xếp hạng'), bang(['Hạng', 'Tên', 'Tổng', 'Trận', 'Vắng', 'Cao nhất'], (r.xepHang ?? xepHangNoiBo(r)).map(dongXepHangWeb), [2, 3, 4, 5]))
    const lich = o('div', undefined, 'card')
    const daThi = r.lich.filter((t) => r.ketQua[t.id]).length
    lich.append(o('h2', `Lịch thi đấu (${daThi}/${r.lich.length} trận)`))
    let luotCu = -1
    let rows: string[][] = []
    const xa = () => { if (rows.length) lich.append(bang(['Trận', 'Đỏ 0', 'Xanh 0', 'Đỏ 1', 'Xanh 1', 'Kết quả'], rows)); rows = [] }
    for (const t of r.lich) {
      const d = dongLichWeb(r, t)
      if (d.luot !== luotCu) { xa(); lich.append(o('div', `Lượt ${d.luot}`, 'luot')); luotCu = d.luot }
      rows.push([d.id, ...d.ghe, d.ketQua ?? 'chưa thi'])
    }
    xa()
    goc.replaceChildren(dau, bxh, lich)
  } catch (e) {
    goc.replaceChildren(o('div', loiNb(e), 'card err'))
  }
}

/** Dòng `Tên đội; Trường; Tỉnh; tài khoản mentor` → đội. */
export function docDoi(text: string): { ten: string; truong: string; tinh: string; mentor: string }[] {
  return text.split('\n').map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((x) => x[0]).map(([ten, truong = '', tinh = '', mentor = '']) => ({ ten, truong, tinh, mentor }))
}

/** Bản đầy đủ cho khung sửa (GET /api/giai/:id/sua, chỉ admin). */
interface GiaiSua {
  id: string
  ten: string
  vung: string
  ngay: string
  bang: { id: string; ten: string; host: string; doi: DoiCo[]; coLich: boolean; coKetQua: boolean }[]
}

/** Khung tạo giải; có `sua` thì là khung sửa giải đó (điền sẵn, giữ mã bảng / đội). */
function khungGiai(sua?: { g: GiaiSua; xong: () => void; huy: () => void }): HTMLElement {
  const f = document.createElement('form')
  f.className = 'card'
  f.innerHTML = `<h2>${sua ? 'Sửa giải (admin Ban tổ chức)' : 'Tạo giải (admin Ban tổ chức)'}</h2>
  <div class="sub">Một giải = một khu vực ${QUY_MO.doiGiaiChuan}–${QUY_MO.doiGiai} đội. Mỗi bảng = một cụm sân, một máy Host, ${QUY_MO.doiMin}–${QUY_MO.doiMax} đội. Đội có tài khoản mentor (Thing Notebook) thì điểm được vào <a href="/xep-hang">Bảng xếp hạng</a>; mỗi đội một tài khoản, người xem không thấy.${sua ? ' Bảng đã xếp lịch: chỉ sửa tên / trường / tỉnh / mentor của đội, giữ đủ số dòng. Bảng đã có kết quả không xoá được.' : ''}</div>
  <div class="row"><div><label>Tên giải</label><input name="ten" required maxlength="120" placeholder="FanRoc 2027 — Hà Nội"></div>
  <div><label>Khu vực</label><input name="vung" placeholder="Hà Nội"></div><div><label>Ngày</label><input name="ngay" placeholder="2027-01-01"></div></div>
  ${sua ? '' : `<div class="che-do"><label><input type="radio" name="cheDo" value="tu-chia" checked> Máy chủ bốc thăm chia bảng (kiểu FIRST, 1–4 máy Host)</label>
  <label><input type="radio" name="cheDo" value="tu-ghi"> Tự ghi từng bảng (mỗi bảng một tài khoản Host)</label></div>
  <div class="tu-chia"><div class="sub">Dán toàn bộ đội của khu vực. Máy chủ bốc thăm ngẫu nhiên chia đều vào các bảng, rải đội cùng trường sang các bảng khác nhau. Mỗi bảng là một máy Host mang tên nhà khoa học (${NHA_KHOA_HOC.join(', ')}); cả 4 máy Host đăng nhập chính tài khoản Ban tổ chức này, mỗi máy nhận một bảng. Xong vòng bảng, Ban tổ chức chọn đội vào vòng chung kết chung.</div>
  <label>Đội — mỗi dòng: Tên đội; Trường; Tỉnh; tài khoản mentor</label><textarea class="tat-ca" placeholder="Rồng Lửa; THCS Lê Lợi; Hà Nội; mentor@truong.edu.vn"></textarea>
  <div class="row"><div><label>Số máy Host</label><select name="soHost">${NHA_KHOA_HOC.map((_, k) => `<option value="${k + 1}">${k + 1}</option>`).join('')}</select></div><div class="dem xem-truoc" style="align-self:end"></div><div></div></div></div>`}
  <div class="bang"></div><button type="button" class="phu them">+ Thêm bảng (cụm sân)</button>
  <div class="dem tong"></div><button class="chinh">${sua ? 'Lưu thay đổi' : 'Tạo giải'}</button>${sua ? ' <button type="button" class="phu huy">Huỷ</button>' : ''}<div class="err"></div>`
  const ngay = f.querySelector<HTMLInputElement>('input[name="ngay"]')!
  if (!sua) ngay.type = 'date'
  const wrap = f.querySelector<HTMLElement>('.bang')!
  const tong = f.querySelector<HTMLElement>('.tong')!
  const capNhatDem = () => {
    let n = 0
    wrap.querySelectorAll<HTMLElement>('.mot-bang').forEach((b) => {
      const k = docDoi(b.querySelector('textarea')!.value).length
      n += k
      const d = b.querySelector<HTMLElement>('.dem')!
      d.textContent = `${k} đội` + (k < QUY_MO.doiMin || k > QUY_MO.doiMax ? ` — mỗi bảng ${QUY_MO.doiMin}–${QUY_MO.doiMax} đội` : '')
      d.className = `dem ${k < QUY_MO.doiMin || k > QUY_MO.doiMax ? 'do' : 'ok'}`
    })
    tong.textContent = `Tổng ${n} đội` + (n > QUY_MO.doiGiai ? ` — một khu vực tối đa ${QUY_MO.doiGiai} đội` : n < QUY_MO.doiGiaiChuan ? ` — khu vực chuẩn ${QUY_MO.doiGiaiChuan}–${QUY_MO.doiGiai} đội (thi thử thì được)` : '')
    tong.className = `dem tong ${n > QUY_MO.doiGiai ? 'do' : n < QUY_MO.doiGiaiChuan ? 'vang' : 'ok'}`
  }
  /** Đội cũ theo mã bảng (để ghép dòng với mã đội khi lưu). */
  const doiCu = new Map<string, DoiCo[]>()
  const themBang = (cu?: GiaiSua['bang'][number]) => {
    const b = document.createElement('div')
    b.className = 'mot-bang card'
    if (cu) b.dataset.id = cu.id
    const ghi = cu?.coKetQua ? 'đã có kết quả' : cu?.coLich ? 'đã xếp lịch' : ''
    b.innerHTML = `<div class="row"><div><label>Tên cụm sân</label><input class="ten-san" required placeholder="Sân Tạ Quang Bửu"></div>
      <div><label>Tài khoản Host (Thing Notebook)</label><input class="host" required placeholder="tên đăng nhập / email mentor làm Host"></div><div>${ghi ? `<label>&nbsp;</label><span class="tag y">${ghi}</span>` : ''}</div></div>
      <label>Đội — mỗi dòng: Tên đội; Trường; Tỉnh; tài khoản mentor</label><textarea placeholder="Rồng Lửa; THCS Lê Lợi; Hà Nội; mentor@truong.edu.vn"></textarea><div class="dem"></div>
      ${cu?.coKetQua ? '' : '<button type="button" class="phu bo-bang">Bỏ bảng này</button>'}`
    if (cu) {
      b.querySelector<HTMLInputElement>('.ten-san')!.value = cu.ten
      b.querySelector<HTMLInputElement>('.host')!.value = cu.host
      b.querySelector('textarea')!.value = dongDoi(cu.doi)
      doiCu.set(cu.id, cu.doi)
    }
    b.querySelector('textarea')!.addEventListener('input', capNhatDem)
    b.querySelector('.bo-bang')?.addEventListener('click', () => {
      if (wrap.querySelectorAll('.mot-bang').length <= 1) return
      b.remove()
      capNhatDem()
    })
    wrap.append(b)
    capNhatDem()
  }
  f.querySelector('.them')!.addEventListener('click', () => themBang())
  // Chế độ máy chủ tự chia (chỉ khi tạo mới).
  const tuChia = () => !sua && f.querySelector<HTMLInputElement>('input[name="cheDo"]:checked')?.value === 'tu-chia'
  const soHost = f.querySelector<HTMLSelectElement>('select[name="soHost"]')
  const tatCa = f.querySelector<HTMLTextAreaElement>('.tat-ca')
  /** Người dùng đã tự chọn số Host thì không tự gợi ý đè lên nữa. */
  let soHostTuChon = false
  const xemTruoc = () => {
    if (!soHost || !tatCa) return
    const n = docDoi(tatCa.value).length
    if (!soHostTuChon) soHost.value = String(soHostGoiY(n))
    const k = Number(soHost.value)
    const x = xemTruocChia(n, k)
    const o = f.querySelector<HTMLElement>('.xem-truoc')!
    o.textContent = 'loi' in x ? x.loi : `${n} đội → ${x.co.map((c, i) => `${NHA_KHOA_HOC[i]} ${c}`).join(' · ')}${k === soHostGoiY(n) ? ' (gợi ý ~25 đội mỗi Host)' : ''}`
    o.className = `dem xem-truoc ${'loi' in x ? 'do' : 'ok'}`
  }
  const doiCheDo = () => {
    const t = tuChia()
    const khoi = f.querySelector<HTMLElement>('.tu-chia')
    if (khoi) khoi.hidden = !t
    wrap.hidden = t
    tong.hidden = t
    f.querySelector<HTMLElement>('.them')!.hidden = t
    // Ô ẩn vẫn bị trình duyệt bắt "required": khoá lại cho khỏi chặn nút Tạo.
    wrap.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input,textarea').forEach((x) => (x.disabled = t))
    xemTruoc()
  }
  f.querySelectorAll('input[name="cheDo"]').forEach((r) => r.addEventListener('change', doiCheDo))
  tatCa?.addEventListener('input', xemTruoc)
  soHost?.addEventListener('change', () => { soHostTuChon = true; xemTruoc() })
  f.querySelector('.huy')?.addEventListener('click', () => sua!.huy())
  if (sua) {
    const v = (n: string, x: string) => ((f.elements.namedItem(n) as HTMLInputElement).value = x)
    v('ten', sua.g.ten)
    v('vung', sua.g.vung)
    v('ngay', sua.g.ngay)
    for (const b of sua.g.bang) themBang(b)
  } else themBang()
  doiCheDo()
  f.addEventListener('submit', async (e) => {
    e.preventDefault()
    const err = f.querySelector<HTMLElement>('.err')!
    err.textContent = ''
    const v = (n: string) => (f.elements.namedItem(n) as HTMLInputElement).value
    const bang = [...wrap.querySelectorAll<HTMLElement>('.mot-bang')].map((b) => {
      const dong = docDoi(b.querySelector('textarea')!.value)
      const id = b.dataset.id
      return {
        ...(id ? { id } : {}),
        ten: b.querySelector<HTMLInputElement>('.ten-san')!.value,
        host: b.querySelector<HTMLInputElement>('.host')!.value,
        doi: id ? ghepDoi(doiCu.get(id) ?? [], dong) : dong,
      }
    })
    const than = tuChia()
      ? JSON.stringify({ ten: v('ten'), vung: v('vung'), ngay: v('ngay'), tuChia: true, doi: docDoi(tatCa!.value), soHost: Number(soHost!.value) })
      : JSON.stringify({ ten: v('ten'), vung: v('vung'), ngay: v('ngay'), bang })
    try {
      if (sua) {
        await layJson('/api/giai/' + sua.g.id, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: than })
        sua.xong()
      } else {
        const { id } = await layJson<{ id: string }>('/api/giai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: than })
        location.href = `/giai/${id}`
      }
    } catch (x) {
      err.textContent = (x as Error).message
    }
  })
  return f
}

/** Khung xoá: gõ lại đúng tên giải. */
function khungXoa(ten: string, coKetQua: boolean, huy: () => void, xoa: (xacNhan: string) => Promise<void>): HTMLElement {
  const f = document.createElement('form')
  f.className = 'card xoa'
  f.innerHTML = `<h2>Xoá giải</h2>
  <div class="sub">${coKetQua ? '<b class="do">Giải đã có kết quả trận.</b> ' : ''}Xoá thì giải biến khỏi danh sách và trang xem; máy chủ vẫn giữ bản lưu, cần thì nhờ kỹ thuật lấy lại.</div>
  <label>Gõ lại đúng tên giải để xác nhận: <b>${esc(ten)}</b></label><input name="xn" autocomplete="off">
  <button class="chinh nguy">Xoá giải</button> <button type="button" class="phu huy">Huỷ</button><div class="err"></div>`
  const nut = f.querySelector<HTMLButtonElement>('.nguy')!
  const o = f.querySelector<HTMLInputElement>('input')!
  nut.disabled = true
  o.addEventListener('input', () => (nut.disabled = o.value.trim() !== ten))
  f.querySelector('.huy')!.addEventListener('click', huy)
  f.addEventListener('submit', async (e) => {
    e.preventDefault()
    try {
      await xoa(o.value)
    } catch (x) {
      f.querySelector<HTMLElement>('.err')!.textContent = (x as Error).message
    }
  })
  return f
}

/** Khung tạo vòng chung kết (admin): xếp hạng từng bảng, đánh dấu sẵn đội đầu mỗi bảng, BTC chọn lại rồi gửi. */
function khungChungKet(g: GiaiCongKhai, huy: () => void, tao: (doi: string[], tenHost: string) => Promise<void>): HTMLElement {
  const f = document.createElement('form')
  f.className = 'card'
  const vb = vongBangXong(g.bang)
  const goiY = new Set(goiYChungKet(g.bang))
  const banh = g.bang.filter((b) => !laChungKet(b))
  f.innerHTML = `<h2>Tạo vòng chung kết chung</h2>
  <div class="sub">Như FIRST: xong vòng bảng, đội mạnh của các bảng gặp nhau ở một vòng chung kết, thi trên một máy Host, xếp lịch liên minh ngẫu nhiên, điểm tính lại từ 0. Đã đánh dấu sẵn đội đầu mỗi bảng (${CHUNG_KET_MIN}–30 đội); Ban tổ chức sửa lại được (vd. đội đặc cách).</div>
  ${vb.xong ? '' : `<div class="err">Vòng bảng chưa xong: ${vb.chuaLich.length ? `chưa xếp lịch ${vb.chuaLich.map(esc).join(', ')}; ` : ''}đã thi ${vb.daThi}/${vb.tong} trận. Máy chủ chỉ nhận khi mọi bảng thi xong.</div>`}
  ${banh.map((b) => {
    const ten = new Map(b.doi.map((d) => [d.id, d]))
    return `<div class="ck-bang"><div class="luot">${esc(b.tenHost ? `Host ${b.tenHost}` : b.ten)}</div><table><tr><th></th><th>Hạng</th><th>Đội</th><th>Trường</th><th class="n">Tổng</th></tr>${xepHangBang(b).map((s) => `<tr><td><input type="checkbox" value="${esc(s.id)}"${goiY.has(s.id) ? ' checked' : ''}></td><td>${s.rank}${s.tieDraw ? '*' : ''}</td><td>${esc(ten.get(s.id)?.ten)}</td><td>${esc(ten.get(s.id)?.truong)}</td><td class="n">${s.total}</td></tr>`).join('')}</table></div>`
  }).join('')}
  <div class="row"><div><label>Máy Host thi chung kết</label><select name="tenHost">${NHA_KHOA_HOC.map((n) => `<option>${esc(n)}</option>`).join('')}</select></div><div class="dem so-chon" style="align-self:end"></div><div></div></div>
  <button class="chinh">Tạo vòng chung kết</button> <button type="button" class="phu huy">Huỷ</button><div class="err loi-gui"></div>`
  const hop = () => [...f.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')]
  const dem = () => {
    const n = hop().filter((x) => x.checked).length
    const o = f.querySelector<HTMLElement>('.so-chon')!
    o.textContent = `Đã chọn ${n} đội` + (n < CHUNG_KET_MIN || n > 30 ? ` — cần ${CHUNG_KET_MIN}–30` : '')
    o.className = `dem so-chon ${n < CHUNG_KET_MIN || n > 30 ? 'do' : 'ok'}`
  }
  hop().forEach((x) => x.addEventListener('change', dem))
  dem()
  f.querySelector('.huy')!.addEventListener('click', huy)
  f.addEventListener('submit', async (e) => {
    e.preventDefault()
    try {
      await tao(hop().filter((x) => x.checked).map((x) => x.value), (f.elements.namedItem('tenHost') as HTMLSelectElement).value)
    } catch (x) {
      f.querySelector<HTMLElement>('.loi-gui')!.textContent = (x as Error).message
    }
  })
  return f
}

// ── Một giải: xếp hạng + lịch từng bảng, tự làm mới ──────────────────────────

function veBang(b: BangCongKhai): string {
  const ten = new Map(b.doi.map((d) => [d.id, d]))
  const tenDoi = (id: string) => esc(ten.get(id)?.ten ?? id)
  const hang = xepHangBang(b)
  const tam = hang[0]?.provisional
  const bxh = `<div class="card"><h2>Xếp hạng ${tam ? '<span class="tag y">tạm tính</span>' : '<span class="tag g">chính thức</span>'}</h2>
  <table><tr><th>Hạng</th><th>Đội</th><th>Trường</th><th class="n">Tổng</th><th class="n">Hệ số</th><th class="n">Cao nhất</th><th class="n">Phạt</th></tr>
  ${hang.map((s) => `<tr><td>${s.rank}${s.tieDraw ? '*' : ''}</td><td>${tenDoi(s.id)}</td><td>${esc(ten.get(s.id)?.truong)}</td><td class="n">${s.total}</td><td class="n">${s.multSum}</td><td class="n">${s.best}</td><td class="n">${s.penalty}</td></tr>`).join('')}</table></div>`
  const theoLuot = new Map<number, TranDau[]>()
  for (const t of b.tranDau) theoLuot.set(t.luot, [...(theoLuot.get(t.luot) ?? []), t])
  const daThi = b.tranDau.filter((t) => b.ketQua[t.id]).length
  const lich = b.tranDau.length
    ? [...theoLuot.entries()].sort((x, y) => x[0] - y[0]).map(([luot, ds]) => `<div class="luot">Lượt ${luot}</div><table>${ds.map((t) => {
      const r = b.ketQua[t.id]
      const ben = (ids: string[], lop: string) => ids.map((id) => `<span class="${lop}">${tenDoi(id)}</span>${r ? ` <b>${r.doi[id]?.diem ?? '–'}</b>${r.doi[id]?.phat ? `<span class="mo"> (−${r.doi[id].phat})</span>` : ''}` : ''}`).join(' + ')
      const tt = !r ? '<span class="mo">chưa thi</span>' : `<span class="tag g">${r.lanThi > 1 ? `thi lại lần ${r.lanThi}` : 'đã xác nhận'}</span> <span class="mo">hệ số ${r.heSo}% · ${gio(r.luc)}</span>`
      return `<tr><td class="mo">${esc(t.id)}</td><td>${ben(t.do, 'do')}</td><td class="mo">vs</td><td>${ben(t.xanh, 'xanh')}</td><td>${tt}</td></tr>`
    }).join('')}</table>`).join('')
    : '<div class="mo">Máy Host chưa xếp lịch cho bảng này.</div>'
  return bxh + `<div class="card"><h2>Lịch thi đấu <span class="mo">(${daThi}/${b.tranDau.length} trận)</span></h2>${lich}</div>`
}

async function trangGiai(id: string) {
  const main = khung('Giải đấu')
  const toi = await layJson<{ kind: string }>('/api/toi')
  const admin = toi.kind === 'admin'
  /** Đang mở khung sửa / xoá thì không vẽ lại nội dung khi có cập nhật trực tiếp. */
  let dangSua = false
  let chon = ''
  let giai: GiaiCongKhai
  const dauTrang = document.createElement('div')
  const noiDung = document.createElement('div')
  main.append(dauTrang, noiDung)
  const live = document.createElement('div')
  live.className = 'live off'
  live.textContent = 'đang nối…'

  const ve = () => {
    document.title = `${giai.ten} · TiFa`
    if (!giai.bang.some((b) => b.id === chon)) chon = giai.bang[0]?.id ?? ''
    dauTrang.innerHTML = `<div style="font-size:22px;font-weight:900">${esc(giai.ten)}</div><div class="sub">${esc(giai.vung)}${giai.ngay ? ' · ' + esc(giai.ngay) : ''} · ${TRANG_THAI[giai.trangThai]} · <a href="/giai/">các giải</a></div>`
    dauTrang.append(live)
    const tabs = document.createElement('div')
    tabs.className = 'tabs'
    for (const b of giai.bang) {
      const bt = document.createElement('button')
      bt.textContent = `${laChungKet(b) ? `Chung kết${b.tenHost ? ` · Host ${b.tenHost}` : ''}` : b.tenHost ? `Host ${b.tenHost}` : b.ten} (${b.doi.length})`
      bt.className = `${b.id === chon ? 'on' : ''}${laChungKet(b) ? ' ck' : ''}`
      bt.onclick = () => { chon = b.id; ve() }
      tabs.append(bt)
    }
    dauTrang.append(tabs)
    if (admin) {
      const nut = document.createElement('div')
      nut.className = 'quan-tri'
      const sua = Object.assign(document.createElement('button'), { type: 'button', className: 'phu', textContent: 'Sửa giải' })
      const xoa = Object.assign(document.createElement('button'), { type: 'button', className: 'phu nguy-nhe', textContent: 'Xoá giải' })
      sua.dataset.key = 'sua-giai'
      xoa.dataset.key = 'xoa-giai'
      sua.onclick = () => void moSua()
      xoa.onclick = () => moXoa()
      nut.append(sua, xoa)
      if (!giai.bang.some(laChungKet)) {
        const ck = Object.assign(document.createElement('button'), { type: 'button', className: 'phu', textContent: 'Tạo vòng chung kết' })
        ck.dataset.key = 'chung-ket'
        ck.onclick = () => moChungKet()
        nut.append(ck)
      }
      dauTrang.append(nut)
    }
    if (dangSua) return
    const b = giai.bang.find((x) => x.id === chon)
    noiDung.innerHTML = b ? veBang(b) : ''
  }
  const dong = () => {
    dangSua = false
    ve()
  }
  const moSua = async () => {
    try {
      const g = await layJson<GiaiSua>(`/api/giai/${id}/sua`)
      // Vòng chung kết không sửa ở khung này (máy chủ cũng bỏ qua bảng ck gửi lên).
      g.bang = g.bang.filter((b) => b.id !== 'ck')
      dangSua = true
      noiDung.replaceChildren(khungGiai({ g, huy: dong, xong: () => { dangSua = false; void tai() } }))
    } catch (x) {
      noiDung.innerHTML = `<div class="card err">${esc((x as Error).message)}</div>`
    }
  }
  const moChungKet = () => {
    dangSua = true
    noiDung.replaceChildren(khungChungKet(giai, dong, async (doi, tenHost) => {
      await layJson(`/api/giai/${id}/chung-ket`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ doi, tenHost }) })
      dangSua = false
      chon = 'ck'
      await tai()
    }))
  }
  const moXoa = () => {
    dangSua = true
    const coKetQua = giai.bang.some((b) => Object.keys(b.ketQua).length > 0)
    noiDung.replaceChildren(khungXoa(giai.ten, coKetQua, dong, async (xacNhan) => {
      await layJson(`/api/giai/${id}`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ xacNhan }) })
      location.href = '/giai/'
    }))
  }
  const tai = async () => {
    giai = await layJson<GiaiCongKhai>(`/api/giai/${id}`)
    ve()
  }
  await tai()

  // SSE: tin chỉ báo "có đổi" ⇒ tải lại. Rớt thì nối lại sau 3 s; rớt liên tục (máy chủ đông, 503) thì 30 s.
  let loiLienTiep = 0
  let daXoa = false
  const noi = () => {
    if (daXoa) return
    const es = new EventSource(`/api/giai/${id}/su-kien`)
    es.onopen = () => { loiLienTiep = 0; live.className = 'live'; live.textContent = `● trực tiếp · cập nhật ${gio(Date.now())}` }
    es.addEventListener('xoa', () => {
      es.close()
      daXoa = true
      live.className = 'live off'
      live.textContent = 'giải này vừa bị Ban tổ chức xoá'
      noiDung.innerHTML = `<div class="card">Giải đã bị xoá. <a href="/giai/">Về danh sách giải</a></div>`
    })
    es.addEventListener('doi', () => {
      tai().then(() => { live.className = 'live'; live.textContent = `● trực tiếp · cập nhật ${gio(Date.now())}` }).catch(() => {})
    })
    es.onerror = () => {
      es.close()
      loiLienTiep++
      live.className = 'live off'
      live.textContent = 'mất kết nối trực tiếp, đang nối lại…'
      setTimeout(() => { tai().catch(() => {}); noi() }, loiLienTiep > 2 ? 30_000 : 3_000)
    }
  }
  noi()
}

const m = /\/giai\/([a-z0-9]{10})/.exec(location.pathname) ?? /[?&]id=([a-z0-9]{10})/.exec(location.search)
;(m ? trangGiai(m[1]) : trangDanhSach()).catch((e) => {
  const main = khung('Giải đấu ảo')
  main.innerHTML = `<div class="card err">${esc((e as Error).message)}</div>`
})
