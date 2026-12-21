// Phiên thi ở máy trạm: số lượt lái đã dùng + lượt đang dở, lưu bền để mở lại app vẫn còn (lượt đã bắt đầu không huỷ được).
import type { KV } from '../store.ts'

export interface PhienLuu {
  luotId: string; doiId: string; daDung: number
  dangLai: { k: number; batDauGiay: number; xong: { id: string; giay: number }[] } | null
}

export class PhienThi {
  private p: PhienLuu
  private readonly key: string
  private readonly kv: KV | null
  private readonly soLuot: number
  /** `soLuot` mặc định 3 (lái tay lượt thật); đấu thử truyền 1. */
  constructor(kv: KV | null, luotId: string, doiId: string, soLuot = 3) {
    this.kv = kv; this.soLuot = soLuot
    this.key = `fanroc.v1.thi.phien.${luotId}.${doiId}`
    this.p = { luotId, doiId, daDung: 0, dangLai: null }
    try {
      const raw = this.kv?.getItem(this.key)
      const o = raw ? JSON.parse(raw) as PhienLuu : null
      if (o && o.luotId === luotId && o.doiId === doiId && Number.isInteger(o.daDung) && o.daDung >= 0) this.p = { luotId, doiId, daDung: o.daDung, dangLai: o.dangLai ?? null }
    } catch { /* hỏng ⇒ phiên mới */ }
  }
  private luu() { try { this.kv?.setItem(this.key, JSON.stringify(this.p)) } catch { /* bị chặn */ } }

  get daDung(): number { return this.p.daDung }
  /** Bắt đầu lượt lái, trả k (0-based). daDung tăng ngay, không huỷ được. */
  batDauLai(batDauGiay: number): number {
    if (this.p.daDung >= this.soLuot) throw new Error('Đã dùng hết lượt lái')
    if (this.p.dangLai) throw new Error('Đang có một lượt lái dở')
    const k = this.p.daDung
    this.p = { ...this.p, daDung: k + 1, dangLai: { k, batDauGiay, xong: [] } }
    this.luu(); return k
  }
  luuTienDo(xong: { id: string; giay: number }[]): void {
    if (!this.p.dangLai) return
    this.p.dangLai = { ...this.p.dangLai, xong: xong.map((x) => ({ ...x })) }; this.luu()
  }
  ketLai(): void { this.p.dangLai = null; this.luu() }
  dangDo(): PhienLuu['dangLai'] { return this.p.dangLai }
}
