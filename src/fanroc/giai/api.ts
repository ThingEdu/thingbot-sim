// Gọi API giải đấu ảo của máy chủ TiFa từ máy Host (bản desktop dùng Bearer; bản web cùng nguồn dùng cookie).
import type { GiaiCongKhai, GiaiTomTat, TranDau } from './types.ts'
import { xepHangNoiBo, type DongXepHang, type GiaiNoiBo } from './noi-bo-giai.ts'

export const MAY_CHU = 'https://tifa.thing.io.vn'

/** Địa chỉ máy chủ: bản web chạy ngay trên máy chủ ⇒ cùng nguồn; `?maychu=` để thử (e2e); còn lại máy chủ thật. */
export function mayChu(loc: { host: string; origin: string; search: string } = globalThis.location): string {
  const q = new URLSearchParams(loc?.search ?? '').get('maychu')
  if (q && /^https?:\/\//.test(q)) return q.replace(/\/$/, '')
  if (loc?.host === 'tifa.thing.io.vn') return loc.origin
  return MAY_CHU
}

export type KetQuaGui = { maGui: string; doi: Record<string, { diem: number; phat: number }>; diemTran: number; heSo: number; ghiChu?: string }

/** Mã máy (giữ trong máy): máy chủ cho một tài khoản Ban tổ chức mở nhiều máy Host, mỗi máy nhận một bảng. */
export const MA_MAY_KEY = 'tifa.maMay'
export function maMay(kv: Pick<Storage, 'getItem' | 'setItem'> | null = (() => { try { return globalThis.localStorage ?? null } catch { return null } })()): string {
  try {
    const cu = kv?.getItem(MA_MAY_KEY)
    if (cu && /^[A-Za-z0-9_-]{4,40}$/.test(cu)) return cu
  } catch { /* bị chặn */ }
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789'
  const moi = 'm' + Array.from(crypto.getRandomValues(new Uint8Array(15)), (b) => abc[b % abc.length]).join('')
  try { kv?.setItem(MA_MAY_KEY, moi) } catch { /* bị chặn: mỗi lần mở app một mã */ }
  return moi
}
/** Tình trạng nhận bảng của các bảng tài khoản này làm Host: máy này giữ, máy khác giữ; không có = chưa ai nhận. */
export type NhanBang = Record<string, 'may-nay' | 'may-khac'>

/** Một dòng trong danh sách giải nội bộ đã lưu trên máy chủ (đúng trường `tomTat` của noi-bo.mjs). */
export type NoiBoTomTat = { id: string; ten: string; kieu: string; cach: string; soNguoi: number; soTran: number; daThi: number; ketThuc: number | null; luuLuc: number; chuSoHuu: string }

export class LoiApi extends Error {
  readonly status: number
  /** Lý do ngắn máy đọc được từ thân lỗi (vd. 'may-khac'), nếu máy chủ có gửi. */
  why?: string
  constructor(message: string, status: number, why?: string) {
    super(message)
    this.status = status
    if (why) this.why = why
  }
}

export class GiaiApi {
  readonly base: string
  token: string | null
  private readonly f: typeof fetch
  constructor(base: string, token: string | null, f: typeof fetch = (...a) => fetch(...a)) {
    this.base = base
    this.token = token
    this.f = f
  }

  // 'same-origin': bản web cùng nguồn vẫn gửi cookie; app desktop khác nguồn chỉ dùng Bearer (máy chủ không cho CORS kèm cookie).
  private async goi<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = { ...(init.body ? { 'content-type': 'application/json' } : {}) }
    if (this.token) headers.authorization = `Bearer ${this.token}`
    let r: Response
    try {
      r = await this.f(this.base + path, { ...init, headers, credentials: 'same-origin', cache: 'no-store' })
    } catch {
      throw new LoiApi('Không kết nối được máy chủ TiFa (kiểm tra mạng).', 0)
    }
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new LoiApi((j as { error?: string }).error || `Lỗi máy chủ ${r.status}`, r.status, (j as { why?: string }).why)
    return j as T
  }

  async dangNhap(username: string, password: string, may?: string): Promise<{ token: string; kind: string; username: string }> {
    const r = await this.goi<{ token: string; kind: string; username: string }>('/api/dang-nhap', { method: 'POST', body: JSON.stringify({ username, password, ...(may ? { may } : {}) }) })
    this.token = r.token
    return r
  }
  /** Ai đang đăng nhập (Bearer, hoặc cookie khi bản web chạy ngay trên máy chủ). */
  toi(): Promise<{ kind: string; username: string }> { return this.goi('/api/toi') }
  danhSach(): Promise<GiaiTomTat[]> { return this.goi('/api/giai') }
  cuaToi(id: string): Promise<{ giai: GiaiCongKhai; bangHost: string[]; nhan?: NhanBang }> { return this.goi(`/api/giai/${encodeURIComponent(id)}/cua-toi`) }
  /** Máy này nhận bảng (giải nhiều Host chung tài khoản); `ep` = giành từ máy khác (người dùng đã xác nhận). */
  async nhanBang(id: string, bangId: string, ep = false): Promise<void> {
    await this.goi(`/api/giai/${encodeURIComponent(id)}/bang/${encodeURIComponent(bangId)}/nhan`, { method: 'POST', body: JSON.stringify({ ep }) })
  }
  async datLich(id: string, bangId: string, tranDau: TranDau[]): Promise<void> {
    await this.goi(`/api/giai/${encodeURIComponent(id)}/bang/${encodeURIComponent(bangId)}/lich`, { method: 'PUT', body: JSON.stringify({ tranDau }) })
  }
  async guiKetQua(id: string, bangId: string, tranId: string, kq: KetQuaGui): Promise<void> {
    await this.goi(`/api/giai/${encodeURIComponent(id)}/bang/${encodeURIComponent(bangId)}/ket-qua/${encodeURIComponent(tranId)}`, { method: 'PUT', body: JSON.stringify(kq) })
  }
  /** Nộp cả giải nội bộ một lần (máy chủ ghi đè theo phienBan); `daLuu` chỉ có ở máy khách nên bỏ. */
  luuNoiBo(g: GiaiNoiBo, ungDung: string): Promise<{ phienBan: number; luc: number }> {
    const { daLuu: _bo, ...than } = g
    return this.goi(`/api/noi-bo/${encodeURIComponent(g.id)}`, { method: 'PUT', body: JSON.stringify({ ...than, ungDung, xepHang: xepHangNoiBo(g) }) })
  }
  dsNoiBo(): Promise<NoiBoTomTat[]> { return this.goi('/api/noi-bo') }
  xemNoiBo(id: string): Promise<GiaiNoiBo & { xepHang: DongXepHang[]; chuSoHuu: string }> { return this.goi(`/api/noi-bo/${encodeURIComponent(id)}`) }
}
