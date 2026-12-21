// Hàng chờ kết quả thi (lần chạy lập trình, lượt lái tay): lưu bền, gửi lần lượt; mất mạng thì giữ.
// maLan/maLuot do nơi gọi tạo ⇒ máy chủ không đếm trùng khi gửi lại.
import type { KV } from '../store.ts'
import type { ThiApi } from './api.ts'
import type { LanChayGui, LuotLaiGui } from './types.ts'

export type ChoThi =
  | { luotId: string; doiId: string; loai: 'lan'; x: LanChayGui }
  | { luotId: string; doiId: string; loai: 'lai'; x: LuotLaiGui }

const ma = (x: ChoThi) => (x.loai === 'lan' ? 'lan:' + x.x.maLan : 'lai:' + x.x.maLuot)
/** Lỗi gửi lại cũng vô ích (đề sai, quá lớn, bản cũ): bỏ mục. */
const boDuoc = (s: number) => s === 400 || s === 413 || s === 426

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
  them(x: ChoThi): void { this.luu([...this.ds(), x]) }

  /** Gửi lần lượt. Thành công/trùng ⇒ bỏ; 400/413/426 ⇒ bỏ + ghi lỗi; 409 may-khac ⇒ dừng giữ; 401/408/429/5xx/mạng ⇒ dừng giữ. */
  async day(api: Pick<ThiApi, 'guiLan' | 'guiLai'>): Promise<{ daGui: number; loi: string | null; mayKhac: boolean }> {
    let daGui = 0
    let loi: string | null = null
    for (;;) {
      const [x] = this.ds()
      if (!x) return { daGui, loi, mayKhac: false }
      try {
        if (x.loai === 'lan') await api.guiLan(x.luotId, x.doiId, x.x)
        else await api.guiLai(x.luotId, x.doiId, x.x)
        daGui++
      } catch (er) {
        const s = (er as { status?: number }).status ?? 0
        const msg = (er as Error).message
        if (!boDuoc(s)) return { daGui, loi: msg, mayKhac: s === 409 && (er as { why?: string }).why === 'may-khac' }
        loi = msg
      }
      const m = ma(x)
      this.luu(this.ds().filter((y) => ma(y) !== m))
    }
  }
}
