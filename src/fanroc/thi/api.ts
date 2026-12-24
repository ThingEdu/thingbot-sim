// Gọi API thi nhiệm vụ online của máy chủ TiFa (Bearer; bản web cùng nguồn dùng cookie).
import { LoiApi } from '../giai/api.ts'
import { THI_PROTO, type LanChayGui, type LuotCongKhai, type LuotLaiGui, type TrangThaiDoi, type TrangThaiLuot, type VaoThi } from './types.ts'

const e = encodeURIComponent

/** Máy chủ trả cho mỗi nhịp; `ketThuc` = giờ kết thúc hiện hành (đã gồm Cộng giờ), có từ lúc Bắt đầu. */
export interface TraNhip { gioMayChu: number; trangThai: TrangThaiLuot; ketThuc?: number }

/**
 * Sau một nhịp, máy trạm có cần tải lại phòng không: lượt đổi trạng thái (Bắt đầu, hết giờ, công bố), đã bắt đầu mà
 * chưa có đề, giờ kết thúc đổi (Ban tổ chức Cộng giờ), hoặc đang có đề mà bảng đã cũ quá `cuMs`.
 */
export function canTaiPhong(r: TraNhip, luot: Pick<LuotCongKhai, 'trangThai' | 'ketThuc'>, coDe: boolean, taiLuc: number, now: number, cuMs: number): boolean {
  if (r.trangThai !== luot.trangThai) return true
  if (r.trangThai !== 'cho' && !coDe) return true
  if (r.ketThuc !== undefined && r.ketThuc !== luot.ketThuc) return true
  return coDe && now - taiLuc >= cuMs
}

export class ThiApi {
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
  private post<T>(path: string, body: unknown): Promise<T> { return this.goi<T>(path, { method: 'POST', body: JSON.stringify(body) }) }
  private doi(id: string, doiId: string) { return `/api/thi/${e(id)}/doi/${e(doiId)}` }

  async dangNhap(u: string, p: string, may: string): Promise<{ token: string; kind: string; username: string }> {
    const r = await this.post<{ token: string; kind: string; username: string }>('/api/dang-nhap', { username: u, password: p, may })
    this.token = r.token
    return r
  }
  ds(): Promise<{ luot: LuotCongKhai[]; doiCuaToi: Record<string, string[]> }> { return this.goi('/api/thi') }
  vao(id: string, doiId: string): Promise<VaoThi> { return this.goi(this.doi(id, doiId)) }
  /** Máy này nhận đội; `ep` = giành từ máy khác (người dùng đã xác nhận). */
  nhan(id: string, doiId: string, ep: boolean): Promise<VaoThi> { return this.post(this.doi(id, doiId) + '/nhan', { ep, proto: THI_PROTO }) }
  guiLan(id: string, doiId: string, x: LanChayGui): Promise<{ trung: boolean }> { return this.post(this.doi(id, doiId) + '/lan', x) }
  guiLai(id: string, doiId: string, x: LuotLaiGui): Promise<{ trung: boolean; diem: number }> { return this.post(this.doi(id, doiId) + '/lai', x) }
  nhip(id: string, doiId: string, trangThai: TrangThaiDoi, k?: number): Promise<TraNhip> {
    return this.post(this.doi(id, doiId) + '/nhip', { trangThai, ...(k === undefined ? {} : { k }) })
  }
}
