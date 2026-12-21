// Phiên thi ở máy trạm: số lượt lái đã dùng + lượt đang dở, lưu bền để mở lại app vẫn còn (lượt đã bắt đầu không huỷ được).
import type { KV } from '../store.ts'

export interface PhienLuu {
  luotId: string; doiId: string; daDung: number
  dangLai: { k: number; batDauGiay: number; xong: { id: string; giay: number }[] } | null
}

function hopLe(d: unknown): d is NonNullable<PhienLuu['dangLai']> {
  const x = d as PhienLuu['dangLai']
  return !!x && Number.isInteger(x.k) && x.k >= 1 && typeof x.batDauGiay === 'number' && Array.isArray(x.xong)
    && x.xong.every((v) => !!v && typeof v.id === 'string' && typeof v.giay === 'number')
}

export class PhienThi {
  private p: PhienLuu
  private readonly key: string
  private readonly kv: KV | null
  private readonly soLuot: number
  /** `soLuot` bắt buộc (đề: 3 lượt thật, 1 đấu thử). k trả về từ batDauLai đánh số từ 1. */
  constructor(kv: KV | null, luotId: string, doiId: string, soLuot: number) {
    this.kv = kv; this.soLuot = soLuot
    this.key = `fanroc.v1.thi.phien.${luotId}.${doiId}`
    this.p = { luotId, doiId, daDung: 0, dangLai: null }
    try {
      const raw = this.kv?.getItem(this.key)
      const o = raw ? JSON.parse(raw) as PhienLuu : null
      if (o && o.luotId === luotId && o.doiId === doiId && Number.isInteger(o.daDung) && o.daDung >= 0) this.p = { luotId, doiId, daDung: o.daDung, dangLai: hopLe(o.dangLai) ? o.dangLai : null }
    } catch { /* hỏng ⇒ phiên mới */ }
  }
  private luu() { try { this.kv?.setItem(this.key, JSON.stringify(this.p)) } catch { /* bị chặn */ } }

  get daDung(): number { return this.p.daDung }
  /** Bắt đầu lượt lái, trả k đánh số từ 1 (= daDung sau khi tăng). daDung tăng ngay, không huỷ được. */
  batDauLai(batDauGiay: number): number {
    if (this.p.daDung >= this.soLuot) throw new Error('Đã dùng hết lượt lái')
    if (this.p.dangLai) throw new Error('Đang có một lượt lái dở')
    const k = this.p.daDung + 1
    this.p = { ...this.p, daDung: k, dangLai: { k, batDauGiay, xong: [] } }
    this.luu(); return k
  }
  /** Đồng bộ số lượt đã dùng với máy chủ (đổi máy / xoá bộ nhớ): lấy lớn hơn, không giảm, không quá soLuot. */
  dongBo(daDungMayChu: number): void {
    const n = Math.min(this.soLuot, Math.max(this.p.daDung, Number.isFinite(daDungMayChu) ? Math.floor(daDungMayChu) : 0))
    if (n === this.p.daDung) return
    this.p = { ...this.p, daDung: n }
    this.luu()
  }
  luuTienDo(xong: { id: string; giay: number }[]): void {
    if (!this.p.dangLai) return
    this.p.dangLai = { ...this.p.dangLai, xong: xong.map((x) => ({ ...x })) }; this.luu()
  }
  ketLai(): void { this.p.dangLai = null; this.luu() }
  dangDo(): PhienLuu['dangLai'] { return this.p.dangLai }
}
