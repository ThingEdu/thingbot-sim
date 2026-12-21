// Hàng chờ kết quả thi (lần chạy lập trình, lượt lái tay): lưu bền, gửi lần lượt; mất mạng thì giữ.
// maLan/maLuot do nơi gọi tạo ⇒ máy chủ không đếm trùng khi gửi lại.
import type { KV } from '../store.ts'
import type { ThiApi } from './api.ts'
import type { LanChayGui, LuotLaiGui } from './types.ts'

export type ChoThi =
  | { luotId: string; doiId: string; loai: 'lan'; x: LanChayGui }
  | { luotId: string; doiId: string; loai: 'lai'; x: LuotLaiGui }

const ma = (x: ChoThi) => (x.loai === 'lan' ? 'lan:' + x.x.maLan : 'lai:' + x.x.maLuot)
/** Lỗi gửi lại cũng vô ích (đề sai, quá lớn, bản cũ; 409 không phải máy khác: lượt lái đã dùng, lượt thi đã công bố…): bỏ mục. */
const boDuoc = (s: number, why?: string) => s === 400 || s === 413 || s === 426 || (s === 409 && why !== 'may-khac')

export class HangChoThi {
  private readonly kv: KV | null
  private readonly key: string
  constructor(kv: KV | null, key = 'fanroc.thi.hangCho') {
    this.kv = kv
    this.key = key
  }

  ds(): ChoThi[] {
    try {
      const v = JSON.parse(this.kv?.getItem(this.key) ?? '[]')
      return Array.isArray(v) ? v : []
    } catch { return [] }
  }
  private luu(ds: ChoThi[]) {
    try { this.kv?.setItem(this.key, JSON.stringify(ds)) } catch { /* đầy / bị chặn */ }
  }
  /** Thêm một mục; false = không ghi được vào bộ nhớ máy (đầy / bị chặn) — nơi gọi phải cảnh báo. */
  them(x: ChoThi): boolean {
    const ds = [...this.ds(), x]
    this.luu(ds)
    try {
      return this.kv?.getItem(this.key) === JSON.stringify(ds)
    } catch { return false }
  }

  /** Gửi lần lượt. Thành công/trùng ⇒ bỏ; 400/413/426, 409 không may-khac ⇒ bỏ + ghi lỗi; 409 may-khac ⇒ dừng giữ;
   *  401/408/429/5xx/mạng ⇒ dừng giữ. `loi` gộp mọi lỗi của lần đẩy này (lỗi mục đã bỏ vẫn giữ khi mục sau dừng hàng). */
  async day(api: Pick<ThiApi, 'guiLan' | 'guiLai'>): Promise<{ daGui: number; loi: string | null; mayKhac: boolean }> {
    let daGui = 0
    const loi: string[] = []
    const ket = () => (loi.length ? loi.join('; ') : null)
    for (;;) {
      const [x] = this.ds()
      if (!x) return { daGui, loi: ket(), mayKhac: false }
      try {
        if (x.loai === 'lan') await api.guiLan(x.luotId, x.doiId, x.x)
        else await api.guiLai(x.luotId, x.doiId, x.x)
        daGui++
      } catch (er) {
        const s = (er as { status?: number }).status ?? 0
        const why = (er as { why?: string }).why
        loi.push((er as Error).message)
        if (!boDuoc(s, why)) return { daGui, loi: ket(), mayKhac: s === 409 && why === 'may-khac' }
      }
      const m = ma(x)
      this.luu(this.ds().filter((y) => ma(y) !== m))
    }
  }
}
