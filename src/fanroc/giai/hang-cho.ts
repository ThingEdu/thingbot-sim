// Hàng chờ kết quả ĐÃ trọng tài xác nhận ở máy Host: lưu bền (localStorage), gửi lần lượt, mất mạng thì giữ lại.
// Mỗi lần thi có maGui riêng ⇒ máy chủ không đếm trùng khi gửi lại; thi lại = mục mới cùng tranId, gửi sau mục cũ.
import type { KV } from '../store.ts'
import type { GiaiApi, KetQuaGui } from './api.ts'

export type ChoGui = { giaiId: string; bangId: string; tranId: string; kq: KetQuaGui; luc: number }

/** Lỗi không thử lại được (dữ liệu sai, không có quyền…): bỏ mục, đi tiếp. 401/408/429: dừng, giữ để gửi sau. */
const boDuoc = (s: number) => s >= 400 && s < 500 && s !== 401 && s !== 408 && s !== 429

export class HangCho {
  private readonly kv: KV | null
  private readonly key: string
  constructor(kv: KV | null, key = 'fanroc.giai.hangCho') {
    this.kv = kv
    this.key = key
  }

  ds(): ChoGui[] {
    try {
      const v = JSON.parse(this.kv?.getItem(this.key) ?? '[]')
      return Array.isArray(v) ? v : []
    } catch { return [] }
  }
  private luu(ds: ChoGui[]) {
    try { this.kv?.setItem(this.key, JSON.stringify(ds)) } catch { /* đầy / bị chặn */ }
  }
  them(x: ChoGui): void { this.luu([...this.ds(), x]) }

  /** Gửi hết được bao nhiêu thì gửi; trả số đã gửi, lỗi bị bỏ (kèm mã trận) và lỗi làm dừng. */
  async day(api: Pick<GiaiApi, 'guiKetQua'>): Promise<{ daGui: number; loi: string | null; bo: string[] }> {
    let daGui = 0
    const bo: string[] = []
    for (;;) {
      const [x] = this.ds()
      if (!x) return { daGui, loi: null, bo }
      try {
        await api.guiKetQua(x.giaiId, x.bangId, x.tranId, x.kq)
        daGui++
      } catch (e) {
        const s = (e as { status?: number }).status ?? 0
        if (!boDuoc(s)) return { daGui, loi: (e as Error).message, bo }
        bo.push(`${x.tranId}: ${(e as Error).message}`)
      }
      this.luu(this.ds().filter((y) => y.kq.maGui !== x.kq.maGui))
    }
  }
}
