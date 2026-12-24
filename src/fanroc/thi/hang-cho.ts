// Hàng chờ kết quả thi (lần chạy lập trình, lượt lái tay): giữ trong bộ nhớ trong + lưu bền (cố gắng), gửi lần lượt;
// mất mạng thì giữ. maLan/maLuot do nơi gọi tạo ⇒ máy chủ không đếm trùng khi gửi lại.
// Bộ nhớ máy đầy / bị chặn không làm mất kết quả trong phiên: day() gửi từ bộ nhớ trong. Bản ghi thao tác của mỗi lượt
// lái nằm ở khoá riêng — bản ghi lớn không ghi được thì việc/điểm vẫn lưu bền (khởi động lại gửi với bản ghi rỗng).
import type { KV } from '../store.ts'
import type { ThiApi } from './api.ts'
import type { BanGhiLai, LanChayGui, LuotLaiGui } from './types.ts'

export type ChoThi =
  | { luotId: string; doiId: string; loai: 'lan'; x: LanChayGui }
  | { luotId: string; doiId: string; loai: 'lai'; x: LuotLaiGui }

type KVXoa = KV & { removeItem?(k: string): void }

const ma = (x: ChoThi) => (x.loai === 'lan' ? 'lan:' + x.x.maLan : 'lai:' + x.x.maLuot)
/**
 * Lỗi gửi lại cũng vô ích ⇒ bỏ mục (có báo): đề sai (400), không có quyền / không có đội (403/404), quá lớn (413), bản cũ
 * (426), 409 không phải máy khác (lượt lái đã dùng, lượt thi đã công bố…), 429 do trần số lần chạy của đội.
 */
const boDuoc = (s: number, why: string | undefined, x: ChoThi) =>
  s === 400 || s === 403 || s === 404 || s === 413 || s === 426 || (s === 409 && why !== 'may-khac') || (s === 429 && why === 'toi-da' && x.loai === 'lan')
/** Lỗi chung cho mọi mục (mất mạng, hết phiên): dừng lần đẩy này, khỏi gọi hết hàng. */
const dungHet = (s: number) => s === 0 || s === 401

export class HangChoThi {
  private readonly kv: KVXoa | null
  private readonly key: string
  private mem: ChoThi[]
  /** Mã các mục đã nằm trong bản lưu bền (việc/điểm). */
  private daLuu = new Set<string>()

  constructor(kv: KV | null, key = 'fanroc.thi.hangCho') {
    this.kv = kv
    this.key = key
    this.mem = this.doc()
    for (const x of this.mem) this.daLuu.add(ma(x))
  }

  private bgKey(maLuot: string) { return `${this.key}.banGhi.${maLuot}` }
  private doc(): ChoThi[] {
    let v: unknown
    try {
      v = JSON.parse(this.kv?.getItem(this.key) ?? '[]')
    } catch { return [] }
    if (!Array.isArray(v)) return []
    return (v as ChoThi[]).map((x) => {
      if (x?.loai !== 'lai') return x
      try {
        const s = this.kv?.getItem(this.bgKey(x.x.maLuot))
        if (s) return { ...x, x: { ...x.x, banGhi: JSON.parse(s) as BanGhiLai } }
      } catch { /* bản ghi hỏng: giữ bản rỗng */ }
      return x
    })
  }
  /** Ghi bản lưu bền của hàng (bản ghi lái thay bằng bản rỗng). true = ghi được và đọc lại khớp. */
  private luu(): boolean {
    const goc = this.mem.map((x) => (x.loai === 'lai' ? { ...x, x: { ...x.x, banGhi: { dt: x.x.banGhi.dt, phim: [], anh: [] } } } : x))
    const s = JSON.stringify(goc)
    try {
      if (!this.kv) return false
      this.kv.setItem(this.key, s)
      if (this.kv.getItem(this.key) !== s) return false
    } catch { return false }
    this.daLuu = new Set(this.mem.map(ma))
    return true
  }
  private bo(x: ChoThi) {
    const m = ma(x)
    this.mem = this.mem.filter((y) => ma(y) !== m)
    this.daLuu.delete(m)
    this.luu()
    if (x.loai === 'lai') {
      try { this.kv?.removeItem?.(this.bgKey(x.x.maLuot)) } catch { /* bị chặn */ }
    }
  }

  /** Các mục còn chờ gửi (bộ nhớ trong). */
  ds(): ChoThi[] { return [...this.mem] }
  /** Có mục chưa lưu bền được (mất nếu tắt máy trước khi gửi). */
  conChuaLuu(): boolean { return this.mem.some((x) => !this.daLuu.has(ma(x))) }

  /** Thêm một mục (luôn vào bộ nhớ trong); false = việc/điểm không lưu bền được (đầy / bị chặn) — nơi gọi phải cảnh báo. */
  them(x: ChoThi): boolean {
    this.mem.push(x)
    if (x.loai === 'lai') {
      try { this.kv?.setItem(this.bgKey(x.x.maLuot), JSON.stringify(x.x.banGhi)) } catch { /* bản ghi lớn: chỉ còn ở bộ nhớ trong */ }
    }
    this.luu()
    return this.daLuu.has(ma(x))
  }

  /**
   * Gửi mỗi mục một lần (theo thứ tự). Thành công/trùng ⇒ bỏ; lỗi vô ích (boDuoc) ⇒ bỏ + ghi lỗi; còn lại (409 may-khac,
   * 408/429/5xx) ⇒ giữ, bỏ qua, gửi tiếp mục sau — một mục hỏng không chặn kết quả của đội khác. Mất mạng / 401 ⇒ dừng.
   * `mayKhac` chỉ khi mục bị 409 may-khac là của đội đang mở (`mo`). `loi` gộp các lỗi (không lặp) của lần đẩy này.
   */
  async day(api: Pick<ThiApi, 'guiLan' | 'guiLai'>, mo: { luotId: string; doiId: string } | null = null): Promise<{ daGui: number; loi: string | null; mayKhac: boolean }> {
    let daGui = 0
    let mayKhac = false
    const loi: string[] = []
    for (const x of [...this.mem]) {
      try {
        if (x.loai === 'lan') await api.guiLan(x.luotId, x.doiId, x.x)
        else await api.guiLai(x.luotId, x.doiId, x.x)
        daGui++
        this.bo(x)
      } catch (er) {
        const s = (er as { status?: number }).status ?? 0
        const why = (er as { why?: string }).why
        const msg = (er as Error).message
        if (!loi.includes(msg)) loi.push(msg)
        if (boDuoc(s, why, x)) this.bo(x)
        else if (s === 409 && why === 'may-khac' && mo && mo.luotId === x.luotId && mo.doiId === x.doiId) mayKhac = true
        if (dungHet(s)) break
      }
    }
    if (this.conChuaLuu()) this.luu()
    return { daGui, loi: loi.length ? loi.join('; ') : null, mayKhac }
  }
}
