// Nhật ký mạng sau trận (0.9.11, R222): mỗi trận hai máy, mỗi giây một dòng, để thử trên nhiều máy rồi gửi lại tìm chỗ
// giật. Chỉ nằm trong bộ nhớ tới khi người chơi bấm «Lưu nhật ký mạng»; không tự gửi đi đâu. Không ghi tên đội, tài
// khoản, mã phòng hay địa chỉ mạng.
import type { Route } from './direct.ts'

export type Duong = Route | 'lan'
/** Một giây của trận. */
export interface Dong {
  /** Giây từ lúc vào trận; giờ trận. */
  s: number
  t: number
  /** Khung hình đã vẽ; khoảng lâu nhất giữa hai lần vẽ, ms (cửa sổ ẩn thì không tính). */
  fps: number
  veLau: number
  an: boolean
  ping: number | null
  duong: Duong
  /** Máy khách: ảnh nhận được, khoảng lâu nhất giữa hai ảnh, ms; số lần hình phải đứng chờ ảnh; độ trễ vẽ để làm mượt, ms. */
  nhan?: number
  nhanLau?: number
  dung?: number
  tre?: number
  /** App desktop: CPU cả máy %, RAM đang dùng MB. */
  cpu?: number
  ram?: number
}
export interface May {
  cpu: number
  ram_mb: number
  tong_mb: number
}
/** Trạng thái ở mỗi nhịp. */
export interface Nhip {
  t: number
  an: boolean
  ping: number | null
  duong: Duong
  /** Lời báo đang hiện (rớt mạng, máy chủ đứng). */
  bao: string | null
  /** Chỉ máy khách. */
  cho?: boolean
  tre?: number
}

/** Tối đa chừng này dòng (một trận ~3,5 phút; nối lại nhiều lần cũng không phình). */
const MAX = 1200

export class NhatKyMang {
  readonly dong: Dong[] = []
  readonly suKien: { s: number; viec: string }[] = []
  /** Máy có bao nhiêu RAM, MB (app desktop). */
  tongRam: number | null = null
  private readonly t0: number
  private moc: number
  private ve = { n: 0, last: null as number | null, lau: 0 }
  private anh = { n: 0, last: null as number | null, lau: 0, dung: 0, dangDung: false }
  private may: May | null = null
  private truoc: { an: boolean; duong: Duong; bao: string | null } | null = null
  private readonly vai: 'chu' | 'khach'

  constructor(vai: 'chu' | 'khach', now: number) {
    this.vai = vai
    this.t0 = this.moc = now
  }
  /** Vừa vẽ một khung hình. */
  veXong(now: number): void {
    dem(this.ve, now)
  }
  /** Máy khách: vừa nhận một ảnh chụp. */
  nhanAnh(now: number): void {
    dem(this.anh, now)
  }
  docMay(m: May): void {
    this.may = m
    this.tongRam = m.tong_mb
  }
  nhip(now: number, x: Nhip): void {
    const s = Math.round((now - this.t0) / 100) / 10
    const p = this.truoc
    const ghi = (viec: string) => this.suKien.length < MAX && this.suKien.push({ s, viec })
    if (!p || p.duong !== x.duong) ghi(`đường nối: ${x.duong}`)
    if (x.an !== (p?.an ?? false)) ghi(x.an ? 'rời cửa sổ TiFa' : 'quay lại cửa sổ TiFa')
    if (x.bao !== (p?.bao ?? null)) ghi(x.bao ?? 'hết cảnh báo')
    this.truoc = { an: x.an, duong: x.duong, bao: x.bao }
    if (x.an) this.ve.last = null
    if (x.cho && !this.anh.dangDung) this.anh.dung++
    this.anh.dangDung = !!x.cho
    if (now - this.moc < 1000 || this.dong.length >= MAX) return
    const giay = (now - this.moc) / 1000
    this.moc = now
    const d: Dong = { s: Math.round(s), t: Math.round(x.t * 10) / 10, fps: Math.round(this.ve.n / giay), veLau: Math.round(this.ve.lau), an: x.an, ping: x.ping === null ? null : Math.round(x.ping), duong: x.duong }
    if (this.vai === 'khach') Object.assign(d, { nhan: Math.round(this.anh.n / giay), nhanLau: Math.round(Math.max(this.anh.lau, this.anh.last === null ? 0 : now - this.anh.last)), dung: this.anh.dung, tre: Math.round((x.tre ?? 0) * 1000) })
    if (this.may) Object.assign(d, { cpu: Math.round(this.may.cpu), ram: this.may.ram_mb })
    this.dong.push(d)
    this.ve.n = this.ve.lau = this.anh.n = this.anh.lau = this.anh.dung = 0
  }
  /** Tóm tắt để đọc nhanh, đặt ở đầu tệp. */
  tomTat() {
    const nhin = this.dong.filter((d) => !d.an)
    const ping = this.dong.flatMap((d) => (d.ping === null ? [] : [d.ping])).sort((a, b) => a - b)
    const fps = nhin.map((d) => d.fps).sort((a, b) => a - b)
    const o = (a: number[], q: number) => (a.length ? a[Math.min(a.length - 1, Math.floor(a.length * q))] : null)
    const cpu = this.dong.flatMap((d) => (d.cpu === undefined ? [] : [d.cpu]))
    return {
      vai: this.vai === 'chu' ? 'chủ phòng (Đỏ)' : 'máy khách (Xanh)',
      giay: this.dong.length,
      fpsGiua: o(fps, 0.5),
      fpsThap: o(fps, 0.05),
      pingGiua: o(ping, 0.5),
      pingCao: o(ping, 0.95),
      giayRoiCuaSo: this.dong.length - nhin.length,
      ...(this.vai === 'khach' ? { soLanHinhDung: this.dong.reduce((a, d) => a + (d.dung ?? 0), 0) } : {}),
      duong: [...new Set(this.dong.map((d) => d.duong))],
      cpuTrungBinh: cpu.length ? Math.round(cpu.reduce((a, b) => a + b, 0) / cpu.length) : null,
      ramCaoNhatMB: Math.max(0, ...this.dong.map((d) => d.ram ?? 0)) || null,
      ramMayMB: this.tongRam,
    }
  }
  tep(may: Record<string, unknown>): Uint8Array {
    return new TextEncoder().encode(JSON.stringify({ loai: 'tifa-nhat-ky-mang', tomTat: this.tomTat(), may, suKien: this.suKien, dong: this.dong }, null, 1))
  }
}

function dem(o: { n: number; last: number | null; lau: number }, now: number): void {
  o.n++
  if (o.last !== null) o.lau = Math.max(o.lau, now - o.last)
  o.last = now
}

/** `tifa-mang-chu-20270102-2014.json` */
export const tenTep = (vai: 'chu' | 'khach', d: Date): string => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `tifa-mang-${vai}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`
}
