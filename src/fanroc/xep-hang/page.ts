// Trang Bảng xếp hạng đội (/xep-hang, chỉ bản server — R226): FanRoc Việt Nam và từng khu vực, xem không cần đăng nhập
// (học sinh không có tài khoản), tự cập nhật. Mentor đã đăng nhập thì đặt tên đội + khu vực ở đầu trang.
import { boDau, nhatKhuVuc, so, theoKhuVuc, type BangXepHang, type DoiXepHang } from './loc.ts'

const CSS = `
:root{color-scheme:dark;--bg:#0b1530;--top:#0f1d40;--row:#14234c;--line:#2a3d72;--ink:#f1f5ff;--dim:#afbee2;--cam:#ff7a1a;--vang:#ffd65c}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--top);color:var(--ink);font:16px/1.55 "Be Vietnam Pro",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
#app{max-width:1060px;margin:auto;padding:20px max(4vw,16px) 56px}
h1{font-size:clamp(30px,5vw,46px);line-height:1.1;margin:0;font-weight:800}h2{font-size:18px;margin:0 0 8px}p{margin:0 0 14px;max-width:68ch}a{color:#9cc6ff}.dim{color:var(--dim)}small{font-size:14px}
button,input,select{font:inherit;color:inherit}button{cursor:pointer}:focus-visible{outline:3px solid var(--vang);outline-offset:2px}
.brand{font-weight:800;font-size:15px;margin-bottom:18px;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}.brand a{font-weight:600}
nav{display:flex;gap:4px;margin:20px 0 14px;border-bottom:2px solid var(--line)}
nav a{padding:10px 14px;min-height:44px;color:var(--dim);text-decoration:none;font-weight:600;margin-bottom:-2px;border-bottom:4px solid transparent}nav a[aria-current]{color:var(--ink);border-color:var(--cam)}
.tools{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 22px}.tools>*,.doi input,.doi select{min-height:44px;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:8px 12px}.tools input,.doi input{flex:1 1 180px}
.pod{display:grid;grid-template-columns:1fr 1.15fr 1fr;align-items:end;gap:6px;max-width:760px;margin:0 auto 26px}
.pod button{border:0;background:none;padding:0;text-align:center}.pod b{display:block;font-size:clamp(15px,2.4vw,20px);line-height:1.2;overflow-wrap:anywhere}.pod i{font-style:normal;display:grid;place-content:center;margin-top:10px;border-radius:8px 8px 0 0;background:#1c3064;border-top:5px solid #c9d6f5}
.pod .p1 i{height:150px;background:#c9560a;border-color:#ffc79c}.pod .p2 i{height:112px}.pod .p3 i{height:84px;border-color:#d79a6a}.pod strong{font-size:clamp(26px,5vw,42px);line-height:1}
.nhat{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0 0 26px}.nhat button{background:var(--row);border:1px solid var(--line);border-radius:8px;padding:12px;text-align:left;line-height:1.35}.nhat button:hover{background:#1d3166}.nhat b{display:block;font-size:18px;overflow-wrap:anywhere}.nhat small{color:var(--dim)}
.list{list-style:none;margin:0 0 26px;padding:0}.list li{display:grid;grid-template-columns:44px minmax(0,1fr) auto 76px;gap:12px;align-items:center;padding:9px 12px;border-bottom:1px solid var(--line)}
.list li:nth-child(even){background:#122046}.list .rk{font-weight:800;font-size:20px}.list .tt{text-align:right;font-weight:800;font-size:20px;font-variant-numeric:tabular-nums}.list .ex{color:var(--dim);font-size:14px;font-variant-numeric:tabular-nums}
.list button{border:0;background:none;padding:4px 0;min-height:44px;text-align:left;line-height:1.25}.list button b{display:block;overflow-wrap:anywhere}.list button:hover b{text-decoration:underline}
.ghost{background:none;border:1px solid var(--line);border-radius:8px;min-height:44px;padding:10px 16px;margin-bottom:26px}.act{background:var(--cam);color:#1b0c00;border:0;border-radius:8px;min-height:44px;padding:10px 18px;font-weight:800}
.doi{background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:14px 16px;margin-bottom:18px}.doi p{margin:0}.doi form{display:flex;flex-wrap:wrap;gap:10px;margin-top:10px}.doi .hang{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;justify-content:space-between}.doi .ghost{margin:0}.err{color:#ffb3a8}.err:empty{display:none}
.trong{background:var(--bg);border-radius:10px;padding:22px;margin-bottom:26px}.trong p:last-child{margin:0}
dialog{background:var(--top);color:var(--ink);border:1px solid var(--line);border-radius:12px;width:min(520px,calc(100vw - 32px));padding:22px;max-height:88vh;overflow:auto}dialog::backdrop{background:#050a19c9}dialog h2{font-size:26px;line-height:1.2;margin:0 0 4px;overflow-wrap:anywhere}
.big{font-size:clamp(36px,6vw,54px);font-weight:800;line-height:1.1;margin-bottom:10px}.pt{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid var(--line)}.pt b{font-variant-numeric:tabular-nums}
@media(max-width:640px){.nhat{grid-template-columns:repeat(2,minmax(0,1fr))}.list li{grid-template-columns:30px minmax(0,1fr) auto;gap:2px 10px}.list .ex{grid-column:2;grid-row:2}.list .tt{grid-column:3;grid-row:1}}
`
const VN = 'FanRoc Việt Nam'
const MOI_TRANG = 20
const TAI_LAI_MS = 20_000
const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

type Tab = 'giai' | 'online'
interface CuaToi { hoSo: { ten: string; khuVuc: string } | null; giai: DoiXepHang | null; online: DoiXepHang | null; tranOnline: number }

const app = document.querySelector<HTMLElement>('#app')!
document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }))
app.innerHTML = `<div class="brand"><span>THINGBOT FANROC</span><a href="/">Về TiFa</a></div><h1>Bảng xếp hạng đội</h1>
<nav aria-label="Loại bảng"><a href="/xep-hang#giai-dau">Giải đấu</a><a href="/xep-hang#tran-online">Trận online</a></nav>
<p class="dim" id="luat"></p><div id="doi"></div>
<div class="tools"><select id="kv" aria-label="Khu vực"></select><input id="q" type="search" placeholder="Tìm tên đội" aria-label="Tìm tên đội"></div>
<p class="err" id="err" role="status"></p><div id="ds"></div><dialog id="dlg" aria-labelledby="dn"></dialog>`
const $ = <T extends HTMLElement = HTMLElement>(s: string): T => app.querySelector<T>(s)!

let bang: BangXepHang | null = null
let toi: CuaToi | null = null
let chonTab: Tab | null = null
let kv: string | null = null
let het = false
/** Đội đang hiện, theo số `data-i` của nút. */
let hien: DoiXepHang[] = []

const TAB: Record<string, Tab> = { '#giai-dau': 'giai', '#tran-online': 'online' }
/** Chưa chọn tab: Giải đấu; giải chưa có điểm mà trận online đã có thì mở Trận online. */
const tab = (): Tab => chonTab ?? (bang && !bang.giai.length && bang.online.length ? 'online' : 'giai')

function ve(): void {
  const b = bang
  if (!b) return
  const t = tab()
  app.querySelectorAll('nav a').forEach((a) => (TAB[(a as HTMLAnchorElement).hash] === t ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')))
  $('#luat').textContent = `Điểm của đội là trung bình ${b.soTran} trận tốt nhất. ${t === 'giai' ? 'Tính các trận giải đấu do Ban tổ chức ghi kết quả.' : 'Tính các trận Thi online, để luyện tập, không dùng xét hạng giải.'}`
  const ds = b[t]
  const coDoi = b.khuVuc.filter((k) => ds.some((d) => d.khuVuc === k))
  const sel = $<HTMLSelectElement>('#kv')
  const muc = [VN, ...new Set([...coDoi, ...(kv ? [kv] : [])])]
  if (muc.join('|') !== [...sel.options].map((o) => o.text).join('|')) sel.replaceChildren(...muc.map((m) => new Option(m, m)))
  sel.value = kv ?? VN

  const tim = boDau($<HTMLInputElement>('#q').value)
  const nhom = theoKhuVuc(ds, kv)
  const loc = nhom.filter((d) => boDau(d.ten).includes(tim) || (tim !== '' && boDau(d.truong).includes(tim)))
  const coHang = loc.filter((d) => d.hang !== null)
  const cho = loc.filter((d) => d.hang === null)
  hien = [...loc]
  const nut = (d: DoiXepHang, trong: string, lop = 'who') => `<button type="button" class="${lop}" data-i="${hien.indexOf(d)}">${trong}</button>`
  const ten = (d: DoiXepHang) => `<b>${esc(d.ten)}</b><small class="dim">${esc([d.truong, d.khuVuc].filter(Boolean).join(' · '))}</small>`

  let h = ''
  if (!ds.length) {
    h = `<div class="trong"><h2>Chưa có đội nào trên bảng này</h2><p>${t === 'giai'
      ? 'Điểm hiện khi giải đấu có kết quả và đội trong giải có ghi tài khoản mentor.'
      : 'Mentor đăng nhập, đặt tên đội và khu vực ở đầu trang này, rồi vào Giải đấu ảo · Thi online đấu một trận.'}</p></div>`
  } else if (!loc.length) h = `<div class="trong"><p>${tim ? 'Không có đội nào khớp tên này.' : 'Khu vực này chưa có đội.'}</p></div>`
  else {
    if (!tim && coHang.length >= 3) h += `<div class="pod">${[1, 0, 2].map((i) => nut(coHang[i], `${ten(coHang[i])}<i><strong>${so(coHang[i].diem)}</strong><small>hạng ${coHang[i].hang}</small></i>`, `p${i + 1}`)).join('')}</div>`
    const nhat = !tim && kv === null ? nhatKhuVuc(ds, b.khuVuc) : []
    if (nhat.length) h += `<h2>Nhất từng khu vực</h2><div class="nhat">${nhat.map((x) => `<button type="button" data-kv="${esc(x.khuVuc)}"><small>${esc(x.khuVuc)}</small><b>${x.doi.map((d) => esc(d.ten)).join(', ')}</b>${so(x.doi[0].diem)} điểm</button>`).join('')}</div>`
    const dong = (d: DoiXepHang) => `<li><span class="rk">${d.hang ?? '–'}</span>${nut(d, ten(d))}<span class="ex">${d.hang === null ? `cần thêm ${b.soTran - d.tot.length} trận` : d.tot.map((x) => so(x.diem)).join(' + ')}</span><span class="tt">${so(d.diem)}</span></li>`
    const cat = het || tim ? coHang : coHang.slice(0, MOI_TRANG)
    if (cat.length) h += `<ol class="list">${cat.map(dong).join('')}</ol>`
    if (cat.length < coHang.length) h += `<button type="button" class="ghost" id="het">Xem cả ${coHang.length} đội</button>`
    if (cho.length) h += `<h2>Chưa đủ ${b.soTran} trận để xếp hạng</h2><ol class="list">${cho.map(dong).join('')}</ol>`
  }
  const ds0 = $('#ds')
  if (ds0.innerHTML !== h && ds0.dataset.h !== h) {
    const f = document.activeElement instanceof HTMLElement && ds0.contains(document.activeElement) ? document.activeElement.dataset.i : undefined
    ds0.innerHTML = h
    ds0.dataset.h = h
    if (f !== undefined) ds0.querySelector<HTMLElement>(`[data-i="${f}"]`)?.focus()
  }
}

function hoSo(d: DoiXepHang): void {
  const t = bang![tab()]
  const caNuoc = t.find((x) => x.ten === d.ten && x.khuVuc === d.khuVuc && x.truong === d.truong)?.hang
  const khuVuc = theoKhuVuc(t, d.khuVuc).find((x) => x.ten === d.ten && x.truong === d.truong)?.hang
  const dlg = $<HTMLDialogElement>('#dlg')
  dlg.innerHTML = `<h2 id="dn">${esc(d.ten)}</h2><p class="dim">${esc([d.truong, d.khuVuc].filter(Boolean).join(' · '))}</p>
<div class="big">${so(d.diem)} <small class="dim">điểm trung bình</small></div>
<p>${caNuoc ? `Hạng ${khuVuc} khu vực, hạng ${caNuoc} ${VN}.` : `Cần thêm ${bang!.soTran - d.tot.length} trận để có hạng.`} Đã thi ${d.so} trận.</p>
<h2 style="font-size:18px">Trận được tính</h2>${d.tot.map((x) => `<div class="pt"><span>${esc(x.noi)}<br><small class="dim">${new Date(x.luc).toLocaleDateString('vi-VN')}</small></span><b>${so(x.diem)}</b></div>`).join('')}
<button type="button" class="ghost" id="dong" style="margin:14px 0 0">Đóng</button>`
  dlg.querySelector<HTMLButtonElement>('#dong')!.onclick = () => dlg.close()
  dlg.showModal()
}

// ── Đội của mentor đang đăng nhập ──
let suaDoi = false
function veDoi(): void {
  const o = $('#doi')
  if (!toi) {
    o.innerHTML = `<div class="doi"><div class="hang"><p>Mentor đăng nhập để đặt tên đội và khu vực.</p><a href="/dang-nhap?tiep=/xep-hang">Đăng nhập</a></div></div>`
    return
  }
  const h = toi.hoSo
  if (h && !suaDoi) {
    const hang = (d: DoiXepHang | null) => (d ? (d.hang ? `hạng ${d.hang}` : `mới có ${d.so} trận`) : 'chưa có trận')
    o.innerHTML = `<div class="doi"><div class="hang"><p>Đội của bạn: <b>${esc(h.ten)}</b>, ${esc(h.khuVuc)}. Giải đấu: ${hang(toi.giai)}. Trận online: ${hang(toi.online)}.</p><button type="button" class="ghost">Sửa</button></div></div>`
    o.querySelector('button')!.onclick = () => {
      suaDoi = true
      veDoi()
      o.querySelector('input')!.focus()
    }
    return
  }
  o.innerHTML = `<div class="doi"><p><b>Tên đội và khu vực của bạn</b><br><span class="dim">${toi.tranOnline && !h ? `Đội đã có ${toi.tranOnline} trận online, đặt tên xong là lên bảng. ` : ''}Tên này ai cũng xem được, không ghi tên học sinh.</span></p>
<form><input name="ten" required minlength="2" maxlength="40" placeholder="Tên đội" aria-label="Tên đội"><select name="kv" required aria-label="Khu vực của đội"><option value="">Chọn khu vực</option>${(bang?.khuVuc ?? []).map((k) => `<option>${esc(k)}</option>`).join('')}</select><button class="act">Lưu</button></form><p class="err" role="alert"></p></div>`
  const f = o.querySelector('form')!
  const ten = f.elements.namedItem('ten') as HTMLInputElement
  const chon = f.elements.namedItem('kv') as HTMLSelectElement
  ten.value = h?.ten ?? ''
  chon.value = h?.khuVuc ?? ''
  f.onsubmit = async (e) => {
    e.preventDefault()
    const err = o.querySelector('.err')!
    err.textContent = ''
    try {
      const r = await fetch('/api/xep-hang/cua-toi', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ten: ten.value, khuVuc: chon.value }) })
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? 'Không lưu được, thử lại nhé.')
      suaDoi = false
      await tai()
      veDoi()
    } catch (x) {
      err.textContent = x instanceof TypeError ? 'Mất kết nối, thử lại nhé.' : (x as Error).message
    }
  }
}

async function tai(): Promise<void> {
  try {
    const [a, b] = await Promise.all([fetch('/api/xep-hang', { cache: 'no-store' }), fetch('/api/xep-hang/cua-toi', { cache: 'no-store' })])
    if (!a.ok) throw new Error(((await a.json().catch(() => ({}))) as { error?: string }).error ?? 'Máy chủ đang bận.')
    bang = (await a.json()) as BangXepHang
    toi = b.ok ? ((await b.json()) as CuaToi) : null
    $('#err').textContent = ''
  } catch (e) {
    $('#err').textContent = e instanceof TypeError ? 'Mất kết nối, trang sẽ tự thử lại.' : (e as Error).message
  }
  ve()
}

$('#ds').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button')
  if (!b) return
  if (b.id === 'het') {
    het = true
    ve()
  } else if (b.dataset.kv) {
    kv = b.dataset.kv
    het = false
    ve()
    $('#kv').focus()
  } else if (b.dataset.i) hoSo(hien[Number(b.dataset.i)])
})
$('#dlg').addEventListener('click', (e) => e.target === $('#dlg') && $<HTMLDialogElement>('#dlg').close())
$('#kv').onchange = () => {
  const v = $<HTMLSelectElement>('#kv').value
  kv = v === VN ? null : v
  het = false
  ve()
}
$('#q').oninput = ve
const doiTab = () => {
  chonTab = TAB[location.hash] ?? null
  kv = null
  het = false
  ve()
}
addEventListener('hashchange', doiTab)
chonTab = TAB[location.hash] ?? null
void tai().then(veDoi)
/** Tự cập nhật; đang gõ tên đội thì chỉ vẽ lại bảng, không đụng khung nhập. */
const capNhat = () => {
  if (document.hidden) return
  void tai().then(() => {
    if (!$('#doi').querySelector('form')) veDoi()
  })
}
setInterval(capNhat, TAI_LAI_MS)
document.addEventListener('visibilitychange', capNhat)
