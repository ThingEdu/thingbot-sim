// Trang web thi nhiệm vụ online (tifa.thing.io.vn/thi): bảng xếp hạng trực tiếp công khai (/thi/xem/<mã xem>, không đăng
// nhập), danh sách + tạo lượt thi và khung Ban tổ chức (/thi, /thi/<id>), khung Soạn đề (chỉ người trong SOAN_DE).
// Dữ liệu từ API máy chủ (cùng nguồn, cookie đăng nhập). Trang tự chứa: KHÔNG import() động, không phông/ảnh qua CSS,
// vì trang xem công khai chỉ tải được những tài sản mà thi.html liên kết trực tiếp.
import { choCongBo, doiChuaXong, dongHang } from './bang.ts'
import { DIEM_LAI, DIEM_LAP_TRINH, MAU_LAI_TAY, MAU_LAP_TRINH, TEN_MAU, deTuForm, goiYDe, type DeForm, type MauLaiTay, type MauLapTrinh } from './soan.ts'
import type { LuotCongKhai } from './types.ts'
import { chepChu } from '../ui/chep.ts'
import { docXlsx, doiTuTrang, dongDoi, ghiXlsx, tepMau } from './excel.ts'

const app = document.getElementById('app')!

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const gio = (t: number) => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

const CSS = `
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#0b1530;color:#eef2fb}
a{color:#7fb2ff}header{display:flex;flex-wrap:wrap;align-items:center;gap:14px;padding:14px 18px;background:#0f1d40;border-bottom:1px solid #22325e}
header h1{margin:0;font-size:20px;font-weight:900;flex:1;min-width:220px}header h1 b{color:#ff7a1a}
main{max-width:1100px;margin:0 auto;padding:16px}
.sub{color:#9fb0d6;font-size:14px;margin:4px 0 14px}.live{font-size:13px;color:#7fe0a0}.live.off{color:#ffb35c}
.card{background:#111f45;border:1px solid #22325e;border-radius:14px;padding:14px;margin:12px 0;overflow-x:auto}
.card h2{margin:0 0 10px;font-size:17px}table{width:100%;border-collapse:collapse;font-size:14px}
th,td{padding:7px 8px;border-bottom:1px solid #22325e;text-align:left;white-space:nowrap}th{color:#9fb0d6;font-weight:700}
td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}.tag{font-size:12px;padding:2px 8px;border-radius:999px;background:#2a3d72}
.tag.y{background:#7a4b00;color:#ffd08a}.tag.g{background:#0f5132;color:#9ff0c2}.tag.r{background:#6b1d2a;color:#ffb0b0}
.top1 td{font-weight:800;color:#ffd08a}.mo{color:#7f8fb6}.big{font-size:28px;font-weight:900;font-variant-numeric:tabular-nums}
form label,.lbl{display:block;font-size:13px;font-weight:700;margin:10px 0 4px;color:#c9d6f5}
input,textarea,select{width:100%;padding:9px 10px;border-radius:9px;border:1px solid #2a3d72;background:#0b1530;color:#fff;font:inherit}
textarea{min-height:140px;font-family:ui-monospace,Menlo,monospace;font-size:13px}
.row{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px}@media(max-width:700px){.row{grid-template-columns:1fr}}
.diem{display:grid;grid-template-columns:150px repeat(3,70px) 40px;gap:6px;align-items:center;margin:4px 0}.diem input{padding:6px 8px}
.viec{display:grid;grid-template-columns:28px 1fr 90px;gap:8px;align-items:center;margin:4px 0}.viec input[type=checkbox]{width:auto}
button{font:inherit;cursor:pointer}button.chinh{margin-top:12px;background:#ff7a1a;color:#fff;border:0;border-radius:10px;padding:10px 18px;font-weight:800}
button.phu{margin-top:10px;background:#16264f;color:#dbe4fb;border:1px solid #2a3d72;border-radius:10px;padding:8px 14px}
button.nguy{background:#c22a3a;color:#fff;border:0;border-radius:10px;padding:10px 18px;font-weight:800;margin-top:12px}
button:disabled{opacity:.45;cursor:not-allowed}.thanh{display:flex;flex-wrap:wrap;gap:10px;align-items:end}.thanh label{margin:0}.thanh input{width:90px}
.dt{display:none}
@media(max-width:700px){main{padding:10px}.card{padding:10px}th,td{padding:7px 6px}.dt{display:table-cell}span.dt{display:block;white-space:normal;font-size:12px;font-weight:400}
.mt{display:none}.bxh td.ten{white-space:normal;min-width:110px}}
.goiy{color:#ffd08a;font-size:13px;margin:6px 0}.err{color:#ff8f8f;margin-top:8px}.ok{color:#9ff0c2;margin-top:8px}
.the-ds{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:700px){.the-ds{grid-template-columns:1fr}}
.the{background:#fff;color:#111;border:1px solid #999;border-radius:8px;padding:14px 16px;break-inside:avoid;font-size:14px;line-height:1.4}
.the .td{font-size:20px;font-weight:800;overflow-wrap:anywhere}.the .mk{display:flex;gap:24px;margin:10px 0}.the .mk span{display:block;font-size:12px;color:#444}
.the .mk b{font:700 24px ui-monospace,Menlo,Consolas,monospace;letter-spacing:1px}.the button{margin-top:8px}
@media print{@page{size:A4;margin:12mm}body{background:#fff}header,.khong-in{display:none!important}main{max-width:none;padding:0}.the-ds{grid-template-columns:1fr 1fr;gap:6mm}}
.lien{display:flex;gap:8px}.lien input{flex:1}.lien button{margin-top:0}
`

function khung(tieuDe: string, phu = ''): HTMLElement {
  document.title = `${tieuDe} · TiFa`
  app.innerHTML = ''
  const st = document.createElement('style')
  st.textContent = CSS
  const head = document.createElement('header')
  head.innerHTML = `<h1>THINGBOT <b>FANROC</b> · ${esc(phu || 'Thi nhiệm vụ')}</h1>`
  const main = document.createElement('main')
  app.append(st, head, main)
  return main
}

/** Gọi API; trả dữ liệu + độ lệch giờ máy chủ (từ tiêu đề Date, độ phân giải 1 s). */
async function goi<T>(url: string, init?: RequestInit, dangNhap = true): Promise<{ j: T; lech: number | null }> {
  const r = await fetch(url, { cache: 'no-store', credentials: 'include', ...init, headers: { ...(init?.body ? { 'content-type': 'application/json' } : {}), ...(init?.headers ?? {}) } })
  const j = await r.json().catch(() => ({}))
  if (r.status === 401 && dangNhap) {
    location.href = `/dang-nhap?tiep=${encodeURIComponent(location.pathname)}`
    throw new Error('Cần đăng nhập')
  }
  if (!r.ok) throw Object.assign(new Error((j as { error?: string }).error || `Lỗi ${r.status}`), { status: r.status })
  const d = Date.parse(r.headers.get('date') ?? '')
  return { j: j as T, lech: Number.isFinite(d) ? d + 500 - Date.now() : null }
}
const get = async <T>(url: string, dangNhap = true) => (await goi<T>(url, undefined, dangNhap)).j
const gui = (url: string, method: string, body?: unknown) => goi<{ id?: string; maXem?: string; dauThuId?: string; ok?: boolean }>(url, { method, body: body === undefined ? undefined : JSON.stringify(body) }).then((x) => x.j)

// ── Bảng xếp hạng trực tiếp ───────────────────────────────────────────────────────────────────────────────────
const TT_LUOT: Record<string, string> = { cho: 'Chưa bắt đầu', dangThi: 'Đang thi', het: 'Hết giờ, chờ công bố', congBo: 'Đã công bố kết quả' }


function veBang(l: LuotCongKhai, nowSrv: number, matTu: Record<string, number>): string {
  const dong = dongHang(l, nowSrv, matTu)
  const cot = l.de?.lapTrinh.map((x) => esc(x.title)) ?? Array.from({ length: dong[0]?.o.length ?? 0 }, (_, i) => `Nhiệm vụ ${i + 1}`)
  // Điện thoại (.dt): Tổng đứng ngay sau tên đội, trường nằm dưới tên, trạng thái và điểm từng nhiệm vụ kéo ngang để xem.
  const dau = `<tr><th class="n">Hạng</th><th>Đội</th><th class="n dt">Tổng</th><th class="mt">Trường</th>${cot.map((c) => `<th class="n">${c}</th>`).join('')}<th class="n">Lái tay</th><th class="n mt">Tổng</th><th>Trạng thái</th></tr>`
  const than = dong.map((d) => `<tr class="${d.hang === 1 && d.tong > 0 ? 'top1' : ''}"><td class="n">${d.hang}</td><td class="ten">${esc(d.ten)}<span class="mo dt">${esc(d.truong)}</span></td><td class="n dt"><b>${d.tong}</b></td><td class="mo mt">${esc(d.truong)}</td>${d.o.map((o) => `<td class="n">${o}</td>`).join('')}<td class="n">${esc(d.lai)}</td><td class="n mt"><b>${d.tong}</b></td><td>${esc(d.trangThai)}</td></tr>`).join('')
  return `<table class="bxh">${dau}${than || '<tr><td>Chưa có đội.</td></tr>'}</table>`
}

function veGio(l: LuotCongKhai, nowSrv: number): string {
  const tt = l.trangThai === 'dangThi' && l.ketThuc !== undefined && nowSrv >= l.ketThuc ? 'het' : l.trangThai
  let s = `<span class="tag ${tt === 'dangThi' ? 'g' : tt === 'het' ? 'y' : ''}">${esc(TT_LUOT[tt] ?? tt)}</span>`
  if (tt === 'dangThi' && l.ketThuc !== undefined) s += ` <span class="big">${mmss(l.ketThuc - nowSrv)}</span> <span class="mo">còn lại</span>`
  if (tt === 'cho' && l.gioHen) s += ` <span class="mo">giờ hẹn ${esc(new Date(l.gioHen).toLocaleString('vi-VN'))}</span>`
  return s
}

/**
 * Tải + SSE + nhịp 1 s cho một lượt. `url`/`sse`: đường API; `dung(l)` chạy mỗi lần có dữ liệu mới; `nhip()` mỗi giây.
 * `daXoa()` khi Ban tổ chức xoá lượt. SSE chỉ báo "có đổi" ⇒ tải lại; rớt thì nối lại sau 3 s (liên tục thì 30 s); thêm tải bù 15 s/lần (hạn chót theo giờ).
 */
function theoDoi(url: string, sse: string, live: HTMLElement, dangNhap: boolean, dung: (l: LuotCongKhai) => void, nhip: () => void, daXoa: () => void) {
  let lech = 0
  const matTu: Record<string, number> = {}
  let seq = 0
  let moiNhat = 0
  const tai = async () => {
    const so = ++seq
    const { j, lech: lc } = await goi<LuotCongKhai>(url, undefined, dangNhap)
    if (so < moiNhat) return j // phản hồi cũ hơn phản hồi đã áp dụng: bỏ
    moiNhat = so
    if (lc !== null) lech = lc
    const now = Date.now() + lech
    const dangMat = new Set(j.bang.filter((b) => b.trangThai === 'mat-ket-noi').map((b) => b.doiId))
    for (const id of Object.keys(matTu)) if (!dangMat.has(id)) delete matTu[id]
    for (const id of dangMat) if (matTu[id] === undefined) matTu[id] = now // chỉ biết từ lúc trang thấy lần đầu (hiện "≥ m:ss")
    dung(j)
    return j
  }
  let loi = 0
  const noi = () => {
    const es = new EventSource(sse)
    es.onopen = () => { loi = 0; live.className = 'live'; live.textContent = `● trực tiếp · cập nhật ${gio(Date.now())}` }
    const doi = () => tai().then(() => { live.className = 'live'; live.textContent = `● trực tiếp · cập nhật ${gio(Date.now())}` }).catch(() => {})
    es.addEventListener('doi', doi)
    es.addEventListener('bat-dau', doi)
    es.addEventListener('xoa', () => { es.close(); daXoa() })
    es.onerror = () => {
      es.close()
      loi++
      live.className = 'live off'
      live.textContent = 'mất kết nối trực tiếp, đang nối lại…'
      setTimeout(() => { tai().catch(() => {}); noi() }, loi > 2 ? 30_000 : 3_000)
    }
  }
  setInterval(nhip, 1000)
  setInterval(() => { tai().catch(() => {}) }, 15_000)
  return { tai, matTu, bayGio: () => Date.now() + lech, noi }
}

async function trangXem(ma: string): Promise<void> {
  const main = khung('Bảng xếp hạng', 'Thi nhiệm vụ')
  const tieu = document.createElement('div')
  const gioEl = document.createElement('div')
  const bang = document.createElement('div')
  bang.className = 'card'
  const live = document.createElement('div')
  live.className = 'live off'
  live.textContent = 'đang tải…'
  main.append(tieu, gioEl, bang, live)
  let l: LuotCongKhai | null = null
  const ve = () => {
    if (!l) return
    bang.innerHTML = veBang(l, td.bayGio(), td.matTu)
    gioEl.innerHTML = veGio(l, td.bayGio())
  }
  const td = theoDoi(`/api/thi-xem/${ma}`, `/api/thi-xem/${ma}/su-kien`, live, false, (x) => {
    l = x
    tieu.innerHTML = `<h2 style="margin:0">${esc(x.ten)}</h2><div class="sub">${esc(x.vung)}${x.de ? ` · ${esc(x.de.ten)}` : ''}</div>`
    ve()
  }, ve, () => { l = null; gioEl.innerHTML = ''; bang.textContent = 'Ban tổ chức đã xoá lượt thi này.'; live.textContent = '' })
  await td.tai().catch(() => { live.className = 'live off'; live.textContent = 'Chưa tải được bảng — đang thử lại…'; bang.textContent = 'Chưa tải được bảng — đang thử lại…' })
  td.noi() // tải bù 15 s/lần của theoDoi tiếp tục thử
}

// ── Danh sách lượt + tạo lượt + soạn đề ───────────────────────────────────────────────────────────────────────
interface TomTat extends LuotCongKhai { maXem?: string }
interface DeTomTat { id: string; ten: string; phut: number; dauThu: boolean; daDung?: number }

async function trangDanhSach(): Promise<void> {
  const main = khung('Thi nhiệm vụ', 'Thi nhiệm vụ · Ban tổ chức')
  const toi = await get<{ kind: string; username: string }>('/api/toi')
  const ds = await get<{ luot: TomTat[]; doiCuaToi: Record<string, string[]> }>('/api/thi')
  const admin = toi.kind === 'admin'
  const dong = ds.luot.map((l) => `<tr><td>${admin ? `<a href="/thi/${esc(l.id)}">${esc(l.ten)}</a>` : esc(l.ten)}</td><td class="mo">${esc(l.vung)}</td><td>${esc(l.dauThu ? 'đấu thử' : 'thật')}</td><td>${esc(TT_LUOT[l.trangThai] ?? l.trangThai)}</td><td class="n">${l.doi.length}</td></tr>`).join('')
  const the = document.createElement('div')
  the.className = 'card'
  the.innerHTML = `<h2>Lượt thi</h2>${dong ? `<table><tr><th>Tên</th><th>Vùng</th><th>Loại</th><th>Trạng thái</th><th class="n">Số đội</th></tr>${dong}</table>` : '<div class="mo">Chưa có lượt thi nào.</div>'}${admin ? '' : '<p class="sub">Thi trong ứng dụng TiFa 0.9.9 trở lên; trang này chỉ cho Ban tổ chức điều khiển.</p>'}`
  main.append(the)
  if (!admin) return
  const de = await taiDe()
  main.append(khungTaoLuot(de.filter((x) => !x.dauThu)))
  // Khung Soạn đề: máy chủ không có cờ `soanDe` ở GET /api/thi/de (trả mảng), nên thăm dò đề đấu thử công khai bằng API chỉ
  // dành cho người soạn: 403 ⇒ không phải người soạn đề ⇒ ẩn khung.
  // 403 thì nói rõ vì sao không có khung và cách xin quyền; lỗi khác (mất mạng) thì nói là chưa kiểm được.
  let loi: { status?: number } | null = null
  try { await get('/api/thi/de/dau-thu') } catch (e) { loi = e as { status?: number } }
  main.append(loi ? khungChuaSoanDe(toi.username, loi.status === 403) : khungSoanDe(de.filter((x) => !x.dauThu)))
}

/** Danh sách đề thật (không kèm nội dung); lỗi thì rỗng. */
const taiDe = () => get<DeTomTat[]>('/api/thi/de').catch((): DeTomTat[] => [])

function khungChuaSoanDe(taiKhoan: string, chuaQuyen: boolean): HTMLElement {
  const the = document.createElement('div')
  the.className = 'card'
  the.innerHTML = `<h2>Soạn đề</h2>${chuaQuyen
    ? `<div class="goiy">Tài khoản <b>${esc(taiKhoan)}</b> tạo và điều khiển được lượt thi, nhưng chưa có quyền soạn đề.</div>
      <p class="sub">Để soạn đề mới, nhờ người quản trị máy chủ TiFa thêm tài khoản này vào danh sách người soạn đề (SOAN_DE), rồi tải lại trang. Đề do người soạn lưu sẽ tự có trong ô «Đề» ở khung Tạo lượt thi.</p>`
    : '<div class="goiy">Chưa kiểm tra được quyền soạn đề. Tải lại trang để thử lại.</div>'}`
  return the
}

const tuyChonDe = (de: DeTomTat[]) => de.map((d) => `<option value="${esc(d.id)}">${esc(d.ten)} · ${d.phut} phút${d.daDung ? ' · đã dùng' : ''}</option>`).join('') || '<option value="">(chưa có đề)</option>'

interface BanSua { ten: string; vung: string; deId: string; gioHen?: number; doi: string }
/** Mốc giờ ⇒ giá trị ô datetime-local (giờ của máy đang mở trang). */
const oGio = (t: number) => new Date(t - new Date(t).getTimezoneOffset() * 60_000).toISOString().slice(0, 16)

/** Form lượt thi: không có `sua` ⇒ tạo mới; có `sua` ⇒ sửa lượt `sua.id`, lưu xong gọi `sua.xong`. */
function khungTaoLuot(deDau: DeTomTat[], sua?: { id: string; cu: BanSua; xong: () => void }): HTMLElement {
  const the = document.createElement('div')
  the.className = 'card'
  let de = deDau
  const tuyChon = tuyChonDe(de)
  the.innerHTML = `<h2>${sua ? 'Sửa lượt thi' : 'Tạo lượt thi'}</h2>${sua ? '<div class="sub">Sửa được tới khi bấm Bắt đầu. Lượt đấu thử đổi theo cùng tên và danh sách đội.</div>' : ''}
  <form>
    <div class="row"><div><label>Tên lượt thi</label><input name="ten" required maxlength="120" placeholder="Vòng loại Hà Nội"></div>
    <div><label>Vùng</label><input name="vung" maxlength="120" placeholder="Hà Nội"></div>
    <div><label>Giờ hẹn (không bắt buộc)</label><input name="gioHen" type="datetime-local"></div></div>
    <label>Đề</label><select name="deId" required>${tuyChon}</select>
    <div class="goiy" data-da-dung hidden>Đề này đã dùng cho một lượt thi thật nên nội dung đã lộ: lượt thật khác không bắt đầu được với đề này (chỉ người soạn đề được). Hãy chọn đề chưa dùng.</div>
    <label>Danh sách đội</label>
    <div class="thanh"><button type="button" class="phu" data-excel style="margin:0">Tải danh sách từ Excel</button><button type="button" class="phu" data-mau-excel style="margin:0">Tải tệp mẫu</button><input type="file" accept=".xlsx" data-tep hidden></div>
    <div class="sub">Mỗi dòng một đội: Tên đội; Trường; Tỉnh; email mentor. Bỏ trống email mentor thì TiFa cấp mã đội và PIN cho đội đó, in thẻ dự thi sau khi ${sua ? 'lưu' : 'tạo lượt thi'}.</div>
    <div data-ket-excel></div>
    <textarea name="doi" placeholder="Rồng Lửa; THCS Lê Lợi; Hà Nội"></textarea><div class="mo" data-dem></div>
    <button class="chinh" type="submit">${sua ? 'Lưu thay đổi' : 'Tạo lượt thi (kèm lượt đấu thử)'}</button>${sua ? ' <button class="nguy" type="button" data-xoa-luot>Xoá lượt thi</button>' : ''}<div class="err" data-loi></div>
  </form>`
  const form = the.querySelector('form')!
  const sel = form.querySelector<HTMLSelectElement>('select')!
  const ta = form.querySelector('textarea')!
  if (sua) {
    const o = (n: string) => form.querySelector<HTMLInputElement>(`[name=${n}]`)!
    o('ten').value = sua.cu.ten
    o('vung').value = sua.cu.vung
    o('gioHen').value = sua.cu.gioHen ? oGio(sua.cu.gioHen) : ''
    sel.value = sua.cu.deId
    ta.value = sua.cu.doi
  }
  const canh = () => { the.querySelector<HTMLElement>('[data-da-dung]')!.hidden = !de.find((d) => d.id === sel.value)?.daDung }
  const dem = () => {
    const ds = ta.value.split(/\r?\n/).filter((x) => x.trim())
    const ma = ds.filter((x) => { const m = x.split(';')[3]?.trim() ?? ''; return !m || /^fr-/i.test(m) }).length
    the.querySelector('[data-dem]')!.textContent = `${ds.length} đội${ds.length ? ` · ${ma} đội dùng mã đội + PIN, ${ds.length - ma} đội dùng tài khoản mentor` : ''}`
  }
  const tep = the.querySelector<HTMLInputElement>('[data-tep]')!
  const ketExcel = the.querySelector<HTMLElement>('[data-ket-excel]')!
  the.querySelector('[data-excel]')!.addEventListener('click', () => tep.click())
  the.querySelector('[data-mau-excel]')!.addEventListener('click', async () => taiVe(await tepMau(), 'danh-sach-doi-mau.xlsx'))
  tep.addEventListener('change', async () => {
    const f = tep.files?.[0]
    tep.value = '' // chọn lại đúng tệp vừa sửa vẫn được
    if (!f) return
    try {
      const ds = doiTuTrang(await docXlsx(await f.arrayBuffer()))
      if (ta.value.trim() && !confirm(`Thay danh sách đang có bằng ${ds.length} đội trong «${f.name}»?`)) return
      ta.value = ds.map(dongDoi).join('\n')
      ketExcel.className = 'ok'
      ketExcel.textContent = `Đã đọc ${ds.length} đội từ «${f.name}». Kiểm tra lại danh sách rồi bấm ${sua ? '«Lưu thay đổi»' : '«Tạo lượt thi»'}.`
      dem()
    } catch (x) {
      ketExcel.className = 'err'
      ketExcel.textContent = (x as Error).message
    }
  })
  sel.addEventListener('change', canh)
  // Soạn đề lưu xong ⇒ làm mới danh sách đề ở đây (giữ lựa chọn nếu đề còn).
  document.addEventListener('thi-de-doi', (e) => {
    de = (e as CustomEvent<DeTomTat[]>).detail
    const giu = sel.value
    sel.innerHTML = tuyChonDe(de)
    if (de.some((d) => d.id === giu)) sel.value = giu
    canh()
  })
  ta.addEventListener('input', dem)
  canh()
  dem()
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    const loi = the.querySelector<HTMLElement>('[data-loi]')!
    loi.textContent = ''
    const nut = form.querySelector<HTMLButtonElement>('button[type=submit]')!
    if (nut.disabled) return
    nut.disabled = true
    const f = new FormData(form)
    const hen = String(f.get('gioHen') ?? '')
    const than = { ten: f.get('ten'), vung: f.get('vung'), deId: f.get('deId'), doi: ta.value, ...(hen ? { gioHen: new Date(hen).getTime() } : {}) }
    loi.className = 'err'
    try {
      if (sua) {
        await gui(`/api/thi/${sua.id}`, 'PUT', than)
        loi.className = 'ok'
        loi.textContent = 'Đã lưu thay đổi.'
        // Lấy lại danh sách kèm mã đội vừa cấp, để lần lưu sau (đổi tên, đổi trường) đội vẫn giữ mã.
        await get<BanSua>(`/api/thi/${sua.id}/sua`).then((x) => { ta.value = x.doi; dem() }).catch(() => {})
        nut.disabled = false
        sua.xong()
      } else location.href = `/thi/${(await gui('/api/thi', 'POST', than)).id}`
    } catch (x) { loi.textContent = (x as Error).message; nut.disabled = false }
  })
  the.querySelector<HTMLButtonElement>('[data-xoa-luot]')?.addEventListener('click', async (e) => {
    const nut = e.currentTarget as HTMLButtonElement
    if (!sua || !confirm(`Xoá lượt thi «${sua.cu.ten}» và lượt đấu thử đi kèm? Đường dẫn xem công khai cũng mất.`)) return
    nut.disabled = true
    try {
      await gui(`/api/thi/${sua.id}`, 'DELETE', {})
      location.href = '/thi'
    } catch (x) {
      const loi = the.querySelector<HTMLElement>('[data-loi]')!
      loi.className = 'err'
      loi.textContent = (x as Error).message
      nut.disabled = false
    }
  })
  return the
}

/** Lưu tệp Excel xuống máy đang mở trang. */
function taiVe(du: Uint8Array, ten: string): void {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([du as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  a.download = ten
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

// ── Thẻ dự thi (mã đội + PIN) ─────────────────────────────────────────────────────────────────────────────────
interface The { id: string; ten: string; truong: string; tinh: string; ma: string; pin: string }

async function trangThe(id: string): Promise<void> {
  const main = khung('Thẻ dự thi', 'Thi nhiệm vụ · Ban tổ chức')
  const d = await get<{ ten: string; vung: string; gioHen?: number; daCongBo: boolean; the: The[] }>(`/api/thi/${id}/the`)
  const dau = document.createElement('div')
  dau.className = 'khong-in'
  dau.innerHTML = `<h2 style="margin:0">Thẻ dự thi · ${esc(d.ten)}</h2><div class="sub">${d.the.length} đội dùng mã đội · <a href="/thi/${esc(id)}">về lượt thi</a></div>
    ${d.the.length ? `<div class="thanh"><button class="chinh" data-in style="margin:0">In thẻ</button><button class="phu" data-xuat style="margin:0">Tải Excel mã đội</button></div>
    <p class="sub">Ai có thẻ thì vào thi được bằng tên đội: đưa thẻ tận tay, không đăng lên nhóm chung. Thẻ mất thì bấm «Đổi PIN» ở thẻ đó rồi in lại.</p>` : '<p class="sub">Lượt thi này không có đội nào dùng mã đội: mọi đội đăng nhập bằng tài khoản mentor.</p>'}
    ${d.daCongBo ? '<div class="goiy">Lượt thi đã công bố kết quả, các mã này không còn dùng được.</div>' : ''}<div class="err" data-loi></div>`
  const luoi = document.createElement('div')
  luoi.className = 'the-ds'
  const ve = () => {
    luoi.innerHTML = d.the.map((t) => `<div class="the"><div>${esc(d.ten)}${d.gioHen ? ` · ${esc(new Date(d.gioHen).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }))}` : ''}</div>
      <div class="td">${esc(t.ten)}</div><div>${esc([t.truong, t.tinh].filter(Boolean).join(' · ')) || '&nbsp;'}</div>
      <div class="mk"><div><span>Mã đội</span><b>${esc(t.ma)}</b></div><div><span>PIN</span><b>${esc(t.pin)}</b></div></div>
      <div>Mở TiFa, chọn «Thi nhiệm vụ», nhập mã đội ở ô tài khoản và PIN ở ô mật khẩu. Mỗi mã dùng trên một máy.</div>
      ${d.daCongBo ? '' : `<button class="khong-in" data-pin="${esc(t.id)}">Đổi PIN</button>`}</div>`).join('')
  }
  ve()
  main.append(dau, luoi)
  dau.querySelector('[data-in]')?.addEventListener('click', () => print())
  dau.querySelector('[data-xuat]')?.addEventListener('click', async () => taiVe(await ghiXlsx([{
    ten: 'Mã đội', rong: [28, 36, 20, 16, 12], dong: [['Tên đội', 'Trường', 'Tỉnh', 'Mã đội', 'PIN'], ...d.the.map((t) => [t.ten, t.truong, t.tinh, t.ma, t.pin])],
  }]), `ma-doi-${id}.xlsx`))
  luoi.addEventListener('click', async (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-pin]')
    const t = b && d.the.find((x) => x.id === b.dataset.pin)
    if (!b || !t || !confirm(`Đổi PIN của đội «${t.ten}»? PIN cũ hết dùng được và máy đang đăng nhập của đội sẽ bị thoát.`)) return
    b.disabled = true
    const loi = dau.querySelector<HTMLElement>('[data-loi]')!
    loi.textContent = ''
    try {
      t.pin = (await goi<{ pin: string }>(`/api/thi/${id}/doi/${t.id}/pin`, { method: 'POST', body: '{}' })).j.pin
      ve()
    } catch (x) { loi.textContent = (x as Error).message; b.disabled = false }
  })
}

// ── Soạn đề ───────────────────────────────────────────────────────────────────────────────────────────────────
function khungSoanDe(ds: DeTomTat[]): HTMLElement {
  const the = document.createElement('div')
  the.className = 'card'
  let sua: string | null = null
  const state: DeForm = { ten: '', phut: 60, lapTrinh: [{ mau: 'toi-dich', diem: [...DIEM_LAP_TRINH['toi-dich']] }], viec: [{ mau: 'don-lua', diem: DIEM_LAI['don-lua'] }], phutLuot: 3, soLuot: 3 }
  const doc = <T extends HTMLElement>(s: string) => the.querySelector<T>(s)!

  const veDs = () => {
    doc('[data-ds]').innerHTML = ds.length
      ? ds.map((d) => `<tr><td>${esc(d.ten)}</td><td class="n">${d.phut} phút</td><td>${d.daDung ? '<span class="tag y">đã dùng</span>' : '<span class="tag">chưa dùng</span>'}</td><td><button class="phu" data-sua="${esc(d.id)}" style="margin:0">Mở để sửa</button></td></tr>`).join('')
      : '<tr><td class="mo">Chưa có đề.</td></tr>'
  }
  const ve = () => {
    doc<HTMLInputElement>('[name=ten]').value = state.ten
    doc<HTMLInputElement>('[name=phut]').value = String(state.phut)
    doc<HTMLInputElement>('[name=phutLuot]').value = String(state.phutLuot)
    doc<HTMLInputElement>('[name=soLuot]').value = String(state.soLuot)
    doc('[data-lt]').innerHTML = state.lapTrinh.map((x, i) => `<div class="diem" data-i="${i}"><select data-mau>${MAU_LAP_TRINH.map((m) => `<option value="${m}"${m === x.mau ? ' selected' : ''}>${esc(TEN_MAU[m])}</option>`).join('')}</select>${x.diem.map((d, k) => `<input type="number" min="0" max="5000" data-d="${k}" value="${d}" title="${'⭐'.repeat(k + 1)}">`).join('')}<button type="button" class="phu" data-xoa="${i}" style="margin:0" title="Bỏ nhiệm vụ">✕</button></div>`).join('')
    doc('[data-lai]').innerHTML = MAU_LAI_TAY.map((m) => {
      const v = state.viec.find((x) => x.mau === m)
      return `<div class="viec"><input type="checkbox" data-viec="${m}"${v ? ' checked' : ''}><span>${esc(TEN_MAU[m])}</span><input type="number" min="0" max="5000" data-diem-viec="${m}" value="${v?.diem ?? DIEM_LAI[m]}"${v ? '' : ' disabled'}></div>`
    }).join('')
    doc('[data-goiy]').innerHTML = goiYDe(state.viec.map((v) => v.mau)).map((g) => `<div class="goiy">${esc(g)}</div>`).join('')
    doc('[data-them]').toggleAttribute('disabled', state.lapTrinh.length >= 10)
  }
  the.innerHTML = `<h2>Soạn đề</h2>
  <div class="sub">Chỉ người soạn đề thấy khung này. Đề chỉ chọn mẫu và điểm; sân cụ thể (mã sân) máy chủ bốc ngẫu nhiên khi Bắt đầu và chỉ lộ cho thí sinh từ lúc đó.</div>
  <table data-ds></table>
  <div class="row"><div><label>Tên đề</label><input name="ten" maxlength="120"></div><div><label>Thời gian thi (phút, 5–120)</label><input name="phut" type="number" min="5" max="120"></div><div></div></div>
  <div class="lbl">Phần lập trình (1–10 nhiệm vụ), điểm ⭐ / ⭐⭐ / ⭐⭐⭐</div><div data-lt></div>
  <button type="button" class="phu" data-them>+ Thêm nhiệm vụ</button>
  <div class="lbl">Phần lái tay</div><div data-lai></div><div data-goiy></div>
  <div class="row"><div><label>Số phút mỗi lượt lái (1–3)</label><input name="phutLuot" type="number" min="1" max="3"></div><div><label>Số lượt lái (1–3)</label><input name="soLuot" type="number" min="1" max="3"></div><div></div></div>
  <div class="thanh"><button type="button" class="chinh" data-luu>Lưu đề mới</button><button type="button" class="phu" data-moi hidden>Soạn đề mới</button></div>
  <div data-ket></div>
  <div class="lbl">Xem trước sân</div>
  <div class="thanh"><label>Mã sân<input data-masan type="number" min="0" value="0"></label><button type="button" class="phu" data-xem style="margin:0">Xem trước</button></div>
  <div data-truoc></div>`
  veDs()
  ve()

  the.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement
    const num = (v: string) => (v === '' ? 0 : Number(v))
    if (t.name === 'ten') state.ten = t.value
    else if (t.name === 'phut') state.phut = num(t.value)
    else if (t.name === 'phutLuot') state.phutLuot = num(t.value)
    else if (t.name === 'soLuot') state.soLuot = num(t.value)
    else if (t.dataset.d !== undefined) state.lapTrinh[Number(t.closest<HTMLElement>('[data-i]')!.dataset.i)]!.diem[Number(t.dataset.d)] = num(t.value)
    else if (t.dataset.diemViec) { const v = state.viec.find((x) => x.mau === t.dataset.diemViec); if (v) v.diem = num(t.value) }
  })
  the.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement
    if (t.dataset.mau !== undefined) {
      const i = Number(t.closest<HTMLElement>('[data-i]')!.dataset.i)
      const mau = t.value as MauLapTrinh
      state.lapTrinh[i] = { mau, diem: [...DIEM_LAP_TRINH[mau]] }
      ve()
    } else if (t.dataset.viec) {
      const m = t.dataset.viec as MauLaiTay
      if (t.checked) state.viec.push({ mau: m, diem: DIEM_LAI[m] })
      else state.viec = state.viec.filter((x) => x.mau !== m)
      ve()
    }
  })
  const ketEl = doc('[data-ket]')
  const bao = (s: string, ok = false) => { ketEl.className = ok ? 'ok' : 'err'; ketEl.textContent = s }
  the.addEventListener('click', async (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('button')
    if (!t) return
    try {
      if (t.dataset.xoa !== undefined) { state.lapTrinh.splice(Number(t.dataset.xoa), 1); ve() }
      else if (t.hasAttribute('data-them')) { state.lapTrinh.push({ mau: 'toi-dich', diem: [...DIEM_LAP_TRINH['toi-dich']] }); ve() }
      else if (t.dataset.sua) {
        const d = await get<{ id: string; ten: string; phut: number; lapTrinh: DeForm['lapTrinh']; laiTay: { viec: DeForm['viec']; phutLuot: number; soLuot: number }; daDung?: number }>(`/api/thi/de/${t.dataset.sua}`)
        sua = d.id
        Object.assign(state, { ten: d.ten, phut: d.phut, lapTrinh: d.lapTrinh.map((x) => ({ mau: x.mau, diem: [...x.diem] })), viec: d.laiTay.viec.map((x) => ({ ...x })), phutLuot: d.laiTay.phutLuot, soLuot: d.laiTay.soLuot })
        doc('[data-luu]').textContent = 'Lưu thay đổi'
        doc('[data-moi]').hidden = false
        ve()
        bao(d.daDung ? 'Đề này đã dùng cho một lượt thi thật: nội dung đã lộ, lượt thật khác không dùng được nữa.' : `Đang sửa «${d.ten}».`, true)
      } else if (t.hasAttribute('data-moi')) { sua = null; doc('[data-luu]').textContent = 'Lưu đề mới'; t.hidden = true; ketEl.textContent = '' }
      else if (t.hasAttribute('data-luu')) {
        bao('')
        const body = deTuForm(state)
        if (sua) await gui(`/api/thi/de/${sua}`, 'PUT', body)
        else { const r = await gui('/api/thi/de', 'POST', body); sua = r.id ?? null; doc('[data-luu]').textContent = 'Lưu thay đổi'; doc('[data-moi]').hidden = false }
        const nay = sua && ds.find((x) => x.id === sua)
        if (nay) { nay.ten = body.ten; nay.phut = body.phut } else if (sua) ds.unshift({ id: sua, ten: body.ten, phut: body.phut, dauThu: false })
        veDs()
        document.dispatchEvent(new CustomEvent('thi-de-doi', { detail: ds.map((x) => ({ ...x })) }))
        bao('Đã lưu đề.', true)
      } else if (t.hasAttribute('data-xem')) {
        if (!sua) return bao('Lưu đề trước rồi mới xem trước sân.')
        const ma = Number(doc<HTMLInputElement>('[data-masan]').value)
        const dd = await get<{ lapTrinh: { n: number; coSo: string; ghiDe: { title?: string }; diem: number[] }[]; laiTay: { coSo: string; viec: { ten: string; diem: number }[] } }>(`/api/thi/de/${sua}/xem-truoc?maSan=${ma}`)
        doc('[data-truoc]').innerHTML = `<div class="card" style="margin:8px 0"><b>Mã sân ${ma}</b><br>${dd.lapTrinh.map((x) => `NV ${x.n}: ${esc(x.ghiDe.title ?? x.coSo)} (${x.diem.join(' / ')})`).map((s) => `<div>${s}</div>`).join('')}<div class="mo">Lái tay · robot ${esc(dd.laiTay.coSo === 'cam-co' ? 'Xe Cắm Cờ' : 'Mẫu Maker')}</div>${dd.laiTay.viec.map((v) => `<div>${esc(v.ten)} (${v.diem})</div>`).join('')}</div>`
      }
    } catch (x) { bao((x as Error).message) }
  })
  return the
}

// ── Một lượt: khung Ban tổ chức ───────────────────────────────────────────────────────────────────────────────
interface LuotBtc extends LuotCongKhai { maXem: string; deId: string; dauThuId?: string; thatId?: string; doi: (LuotCongKhai['doi'][number] & { may?: string | null; coMat?: boolean })[] }

async function trangLuot(id: string): Promise<void> {
  const main = khung('Lượt thi', 'Thi nhiệm vụ · Ban tổ chức')
  const tieu = document.createElement('div')
  const gioEl = document.createElement('div')
  const dieu = document.createElement('div')
  dieu.className = 'card'
  const bang = document.createElement('div')
  bang.className = 'card'
  const mat = document.createElement('div')
  mat.className = 'card'
  const live = document.createElement('div')
  live.className = 'live off'
  live.textContent = 'đang tải…'
  main.append(tieu, gioEl, dieu, bang, mat, live)
  let khungSua: HTMLElement | null = null // có khi lượt thật chưa bắt đầu; dựng một lần để không mất chữ đang gõ
  let l: LuotBtc | null = null
  let phutCong = '5'
  let loiCuoi = '' // lỗi máy chủ của thao tác gần nhất, giữ qua các lần vẽ lại đến khi có thao tác mới
  let dangGui = false
  /** Nút Công bố: tắt tới khi hết giờ + 60 s (máy chủ từ chối sớm hơn), đếm ngược trên nút; cập nhật mỗi giây. */
  const veCongBo = () => {
    const b = dieu.querySelector<HTMLButtonElement>('[data-cb]')
    if (!b || !l) return
    const cho = choCongBo(l, td.bayGio())
    b.disabled = cho !== 0 || dangGui
    b.textContent = cho ? `Công bố kết quả (chờ ${Math.ceil(cho / 1000)} s)` : 'Công bố kết quả'
    b.title = cho === null ? 'Chỉ công bố được khi hết giờ' : cho > 0 ? 'Chờ 60 giây sau hết giờ để máy trạm gửi nốt kết quả' : ''
  }
  const ve = () => {
    if (!l) return
    bang.innerHTML = veBang(l, td.bayGio(), td.matTu)
    gioEl.innerHTML = veGio(l, td.bayGio())
    veCongBo()
  }
  const veDieu = (x: LuotBtc) => {
    const url = `${location.origin}/thi/xem/${x.maXem}`
    dieu.innerHTML = `<h2>Điều khiển</h2>
      <div class="thanh">
        <button class="chinh" data-bd style="margin:0"${x.trangThai === 'cho' && !dangGui ? '' : ' disabled'}>Bắt đầu</button>
        <label class="lbl" style="margin:0">Cộng giờ (phút)<input data-phut type="number" min="1" max="30" value="${esc(phutCong)}"></label>
        <button class="phu" data-cong style="margin:0"${(x.trangThai === 'dangThi' || x.trangThai === 'het') && !dangGui ? '' : ' disabled'}>Cộng giờ</button>
        <button class="nguy" data-cb style="margin:0" disabled>Công bố kết quả</button>
      </div>
      <div class="lbl">Đường dẫn xem công khai (không cần đăng nhập)</div>
      <div class="lien"><input data-url readonly value="${esc(url)}"><button class="phu" data-chep>Chép</button></div>
      ${x.dauThu ? '' : `<p class="sub"><a href="/thi/${esc(x.id)}/the">Thẻ dự thi: mã đội và PIN</a> (in thẻ, tải Excel, đổi PIN)</p>`}
      ${x.dauThuId ? `<p class="sub">Có lượt đấu thử đi kèm: <a href="/thi/${esc(x.dauThuId)}">mở lượt đấu thử</a></p>` : ''}${x.thatId ? `<p class="sub">Đây là lượt đấu thử của <a href="/thi/${esc(x.thatId)}">lượt thi thật</a></p>` : ''}
      <div class="err" data-loi>${esc(loiCuoi)}</div>`
    dieu.querySelector<HTMLInputElement>('[data-phut]')!.addEventListener('input', (e) => { phutCong = (e.target as HTMLInputElement).value })
    veCongBo()
  }
  const veMat = (x: LuotBtc) => {
    mat.innerHTML = `<h2>Đội có mặt · máy</h2><table><tr><th>Đội</th><th>Có mặt</th><th>Máy giữ đội</th></tr>${x.doi.map((d) => `<tr><td>${esc(d.ten)}</td><td>${d.coMat ? '<span class="tag g">có mặt</span>' : '<span class="tag">vắng</span>'}</td><td class="mo">${esc(d.may ?? '–')}</td></tr>`).join('')}</table>`
  }
  const td = theoDoi(`/api/thi/${id}`, `/api/thi/${id}/su-kien`, live, true, (x) => {
    l = x as LuotBtc
    tieu.innerHTML = `<h2 style="margin:0">${esc(l.ten)}</h2><div class="sub">${esc(l.vung)} · ${l.dauThu ? 'lượt đấu thử' : 'lượt thi thật'} · <a href="/thi">về danh sách</a></div>`
    veDieu(l)
    veMat(l)
    ve()
    if (l.trangThai !== 'cho') khungSua?.remove()
  }, ve, () => { location.href = '/thi' })
  const lenh = async (viec: string, body?: unknown) => {
    if (dangGui) return // đang có một thao tác chưa xong
    dangGui = true
    loiCuoi = ''
    if (l) veDieu(l)
    try { await gui(`/api/thi/${id}/${viec}`, 'POST', body ?? {}); await td.tai() } catch (x) { loiCuoi = (x as Error).message }
    dangGui = false
    if (l) veDieu(l)
  }
  dieu.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest('button')
    if (!t) return
    if (t.disabled) return
    if (t.hasAttribute('data-bd')) {
      if (confirm('Bắt đầu lượt thi? Đề sẽ được bốc sân và lộ cho thí sinh ngay.')) void lenh('bat-dau')
    } else if (t.hasAttribute('data-cong')) {
      const phut = Number(dieu.querySelector<HTMLInputElement>('[data-phut]')!.value)
      if (!Number.isInteger(phut) || phut < 1 || phut > 30) {
        loiCuoi = 'Số phút cộng phải là số nguyên từ 1 đến 30.'
        if (l) veDieu(l)
      } else if (confirm(`Cộng ${phut} phút cho toàn bộ lượt thi?`)) void lenh('cong-gio', { phut })
    }
    else if (t.hasAttribute('data-cb')) {
      const chua = l ? doiChuaXong(l, td.bayGio(), td.matTu) : []
      const ds = chua.length ? `\n\nĐội chưa xong (${chua.length}) — kết quả còn trong máy các đội này sẽ không được tính:\n• ${chua.slice(0, 20).join('\n• ')}${chua.length > 20 ? `\n… và ${chua.length - 20} đội nữa` : ''}` : ''
      if (confirm(`Công bố kết quả? Sau khi công bố, không nhận thêm kết quả.${ds}`)) void lenh('cong-bo')
    } else if (t.hasAttribute('data-chep')) {
      const u = dieu.querySelector<HTMLInputElement>('[data-url]')!
      u.select()
      chepChu(u.value, () => document.execCommand('copy'))
      t.textContent = 'Đã chép'
      setTimeout(() => { t.textContent = 'Chép' }, 1500)
    }
  })
  await td.tai()
  td.noi()
  const nay = l as LuotBtc | null
  if (nay && nay.trangThai === 'cho' && !nay.dauThu) {
    const [de, cu] = await Promise.all([taiDe(), get<BanSua>(`/api/thi/${id}/sua`)])
    khungSua = khungTaoLuot(de.filter((x) => !x.dauThu), { id, cu, xong: () => void td.tai().catch(() => {}) })
    if ((l as LuotBtc | null)?.trangThai === 'cho') mat.after(khungSua)
  }
}

const mXem = /^\/thi\/xem\/([a-z2-7]{16})\/?$/.exec(location.pathname)
const mLuot = /^\/thi\/([a-z0-9]{10})\/?$/.exec(location.pathname)
const mThe = /^\/thi\/([a-z0-9]{10})\/the\/?$/.exec(location.pathname)
;(mXem ? trangXem(mXem[1]!) : mThe ? trangThe(mThe[1]!) : mLuot ? trangLuot(mLuot[1]!) : trangDanhSach()).catch((e) => {
  const main = khung('Thi nhiệm vụ')
  main.innerHTML = `<div class="card err">${esc((e as Error).message)}</div>`
})
