// Trang xem giải đấu ảo trực tiếp (tifa.thing.io.vn/giai/<id>, sau cổng đăng nhập Thing Notebook) + khung tạo giải cho
// admin Ban tổ chức. Dữ liệu từ API máy chủ (scripts/tifa-web/server.mjs); xếp hạng tính lại ở trình duyệt bằng
// rankCore (luật mục E), không tin số do máy Host gửi. Tự làm mới khi máy chủ báo qua SSE.
import { brandStrip } from '../ui/brand.ts'
import { xepHangBang } from './xep-hang.ts'
import { QUY_MO, type BangCongKhai, type GiaiCongKhai, type GiaiTomTat, type TranDau } from './types.ts'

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
  const card = document.createElement('div')
  card.className = 'card'
  card.innerHTML = `<h2>Các giải</h2>` + (ds.length
    ? `<table><tr><th>Giải</th><th>Khu vực</th><th>Ngày</th><th>Trạng thái</th></tr>${ds.map((g) => `<tr><td><a href="/giai/${esc(g.id)}">${esc(g.ten)}</a></td><td>${esc(g.vung)}</td><td>${esc(g.ngay)}</td><td>${esc(TRANG_THAI[g.trangThai])}</td></tr>`).join('')}</table>`
    : `<div class="mo">Chưa có giải nào.</div>`)
  main.append(card)
  if (toi.kind === 'admin') main.append(khungTaoGiai())
}

/** Dòng `Tên đội; Trường; Tỉnh` → đội. */
export function docDoi(text: string): { ten: string; truong: string; tinh: string }[] {
  return text.split('\n').map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((x) => x[0]).map(([ten, truong = '', tinh = '']) => ({ ten, truong, tinh }))
}

function khungTaoGiai(): HTMLElement {
  const f = document.createElement('form')
  f.className = 'card'
  f.innerHTML = `<h2>Tạo giải (admin Ban tổ chức)</h2>
  <div class="sub">Một giải = một khu vực ${QUY_MO.doiGiaiChuan}–${QUY_MO.doiGiai} đội. Mỗi bảng = một cụm sân, một máy Host, ${QUY_MO.doiMin}–${QUY_MO.doiMax} đội.</div>
  <div class="row"><div><label>Tên giải</label><input name="ten" required maxlength="120" placeholder="FanRoc 2027 — Hà Nội"></div>
  <div><label>Khu vực</label><input name="vung" placeholder="Hà Nội"></div><div><label>Ngày</label><input name="ngay" type="date"></div></div>
  <div class="bang"></div><button type="button" class="phu them">+ Thêm bảng (cụm sân)</button>
  <div class="dem tong"></div><button class="chinh">Tạo giải</button><div class="err"></div>`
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
  const themBang = () => {
    const b = document.createElement('div')
    b.className = 'mot-bang card'
    b.innerHTML = `<div class="row"><div><label>Tên cụm sân</label><input class="ten-san" required placeholder="Sân Tạ Quang Bửu"></div>
      <div><label>Tài khoản Host (Thing Notebook)</label><input class="host" required placeholder="email mentor làm Host"></div><div></div></div>
      <label>Đội — mỗi dòng: Tên đội; Trường; Tỉnh</label><textarea placeholder="Rồng Lửa; THCS Lê Lợi; Hà Nội"></textarea><div class="dem"></div>`
    b.querySelector('textarea')!.addEventListener('input', capNhatDem)
    wrap.append(b)
    capNhatDem()
  }
  f.querySelector('.them')!.addEventListener('click', themBang)
  themBang()
  f.addEventListener('submit', async (e) => {
    e.preventDefault()
    const err = f.querySelector<HTMLElement>('.err')!
    err.textContent = ''
    const v = (n: string) => (f.elements.namedItem(n) as HTMLInputElement).value
    const bang = [...wrap.querySelectorAll<HTMLElement>('.mot-bang')].map((b) => ({
      ten: b.querySelector<HTMLInputElement>('.ten-san')!.value,
      host: b.querySelector<HTMLInputElement>('.host')!.value,
      doi: docDoi(b.querySelector('textarea')!.value),
    }))
    try {
      const { id } = await layJson<{ id: string }>('/api/giai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ten: v('ten'), vung: v('vung'), ngay: v('ngay'), bang }) })
      location.href = `/giai/${id}`
    } catch (x) {
      err.textContent = (x as Error).message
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
      bt.textContent = `${b.ten} (${b.doi.length})`
      bt.className = b.id === chon ? 'on' : ''
      bt.onclick = () => { chon = b.id; ve() }
      tabs.append(bt)
    }
    dauTrang.append(tabs)
    const b = giai.bang.find((x) => x.id === chon)
    noiDung.innerHTML = b ? veBang(b) : ''
  }
  const tai = async () => {
    giai = await layJson<GiaiCongKhai>(`/api/giai/${id}`)
    ve()
  }
  await tai()

  // SSE: tin chỉ báo "có đổi" ⇒ tải lại. Rớt thì nối lại sau 3 s; rớt liên tục (máy chủ đông, 503) thì 30 s.
  let loiLienTiep = 0
  const noi = () => {
    const es = new EventSource(`/api/giai/${id}/su-kien`)
    es.onopen = () => { loiLienTiep = 0; live.className = 'live'; live.textContent = `● trực tiếp · cập nhật ${gio(Date.now())}` }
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
