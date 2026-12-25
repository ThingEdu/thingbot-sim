// Lưu Giải nội bộ trên máy (localStorage). Mọi truy cập bọc try/catch: không bao giờ ném ra ngoài.
// Dạng lưu: { v: 1, giai: Record<id, unknown> }. Một giải hỏng ⇒ { id, hong: true }, các giải khác vẫn đọc được.
import type { GiaiNoiBo } from './noi-bo-giai.ts'

export const KHOA_NOI_BO = 'tifa.noiBo.v1'
/** Nơi cất bản sao chuỗi gốc khi khoá chính hỏng trước lúc bị ghi đè. */
export const KHOA_HONG = 'tifa.noiBo.v1.hong'
export const TOI_DA_GIAI = 20
export type MucLuu = { id: string; giai: GiaiNoiBo } | { id: string; hong: true }
type KV = Pick<Storage, 'getItem' | 'setItem'>

const laDoiTuong = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const laSo = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const laChuoi = (v: unknown): v is string => typeof v === 'string'
const laMangGhe = (v: unknown): boolean => Array.isArray(v) && v.length === 4

/** Kiểm cấu trúc vừa đủ để mã khác không sập khi gặp dữ liệu sửa tay (không kiểm tính công bằng của lịch). */
export function hopLeGiai(v: unknown): v is GiaiNoiBo {
  if (!laDoiTuong(v)) return false
  if (v.v !== 1 || !laChuoi(v.id) || !laChuoi(v.ten)) return false
  if (v.cach !== 'mot-may' && v.cach !== 'lan') return false
  if (v.kieu !== '1v1' && v.kieu !== '2v2') return false
  if (!laDoiTuong(v.ai) || typeof v.ai.bat !== 'boolean' || !['easy', 'medium', 'hard'].includes(v.ai.muc as string)) return false
  if (!Array.isArray(v.nguoi) || !v.nguoi.every(laChuoi)) return false
  if (!laSo(v.tranMoiNguoi) || !laSo(v.seed) || !laSo(v.taoLuc) || !laSo(v.phienBan)) return false
  if (v.ketThuc !== null && !laSo(v.ketThuc)) return false
  if (v.daLuu !== null && !(laDoiTuong(v.daLuu) && laSo(v.daLuu.phienBan) && laSo(v.daLuu.luc))) return false
  if (!Array.isArray(v.lich)) return false
  const soNguoi = v.nguoi.length
  for (const t of v.lich as unknown[]) {
    if (!laDoiTuong(t) || !laChuoi(t.id) || !laSo(t.luot) || !laMangGhe(t.ghe) || !Array.isArray(t.daBu)) return false
    for (const g of t.ghe as unknown[]) {
      if (!laDoiTuong(g)) return false
      if ('nguoi' in g && !(Number.isInteger(g.nguoi) && (g.nguoi as number) >= 0 && (g.nguoi as number) < soNguoi)) return false
    }
  }
  if (!laDoiTuong(v.ketQua)) return false
  for (const k of Object.values(v.ketQua)) {
    if (!laDoiTuong(k) || !laMangGhe(k.ghe) || !laSo(k.diemTran) || !laSo(k.heSo) || !laSo(k.lanThi) || !laSo(k.luc) || !Array.isArray(k.vang)) return false
    for (const g of k.ghe as unknown[]) if (!laDoiTuong(g) || !laSo(g.diem) || !laSo(g.phat)) return false
  }
  return true
}

export function taoIdGiai(rand: () => number = Math.random): string {
  const bang = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let s = ''
  for (let i = 0; i < 10; i++) s += bang[Math.min(bang.length - 1, Math.max(0, Math.floor(rand() * bang.length)))]
  return s
}

export function taoKhoNoiBo(kv: KV | null): { ds(): MucLuu[]; luu(g: GiaiNoiBo): boolean; xoa(id: string): boolean; daDay(): boolean } {
  /** Đọc bảng id ⇒ giá trị thô. `hong` = khoá có dữ liệu nhưng JSON hỏng / v≠1 / sai dạng (giữ chuỗi gốc để sao lưu trước khi ghi đè). */
  const doc = (): { giai: Record<string, unknown>; hong: string | null } => {
    let raw: string | null | undefined
    try { raw = kv?.getItem(KHOA_NOI_BO) } catch { return { giai: {}, hong: null } }
    if (!raw) return { giai: {}, hong: null }
    try {
      const o: unknown = JSON.parse(raw)
      if (laDoiTuong(o) && o.v === 1 && laDoiTuong(o.giai)) return { giai: o.giai, hong: null }
    } catch { /* rơi xuống: hỏng */ }
    return { giai: {}, hong: raw }
  }
  /** Ghi; nếu khoá hiện tại không đọc được thì sao lưu chuỗi gốc sang KHOA_HONG trước (chỉ khi ô sao lưu đang trống, để không đè bản cũ hơn nhưng có thể quý hơn). Sao lưu lỗi ⇒ không ghi đè, trả false. */
  const ghi = (giai: Record<string, unknown>, hong: string | null): boolean => {
    if (!kv) return false
    try {
      if (hong !== null && !kv.getItem(KHOA_HONG)) kv.setItem(KHOA_HONG, hong)
      kv.setItem(KHOA_NOI_BO, JSON.stringify({ v: 1, giai }))
      return true
    } catch { return false }
  }
  return {
    // Mới nhất trước (theo taoLuc), mục hỏng xếp cuối để không che giải đọc được.
    ds() {
      const muc = Object.entries(doc().giai).map(([id, g]): MucLuu => (hopLeGiai(g) && g.id === id ? { id, giai: g } : { id, hong: true }))
      const tot = muc.filter((m): m is { id: string; giai: GiaiNoiBo } => 'giai' in m).sort((a, b) => b.giai.taoLuc - a.giai.taoLuc)
      return [...tot, ...muc.filter((m) => 'hong' in m)]
    },
    // Giữ nguyên giá trị thô của các giải khác (kể cả hỏng) khi ghi. Giải mới khi đã đủ 20 ⇒ false, không ghi.
    luu(g) {
      const { giai, hong } = doc()
      if (!Object.hasOwn(giai, g.id) && Object.keys(giai).length >= TOI_DA_GIAI) return false
      return ghi({ ...giai, [g.id]: g }, hong)
    },
    xoa(id) {
      const { giai, hong } = doc()
      if (!Object.hasOwn(giai, id)) return false
      const { [id]: _bo, ...con } = giai
      return ghi(con, hong)
    },
    daDay: () => Object.keys(doc().giai).length >= TOI_DA_GIAI,
  }
}

export type KhoNoiBo = ReturnType<typeof taoKhoNoiBo>

/**
 * Kho trên máy + bản trong bộ nhớ của các giải chưa ghi được (lần ghi lỗi: đầy bộ nhớ trình duyệt, …). Suốt phiên app,
 * ds() / tim() ưu tiên bản trong bộ nhớ ⇒ «Về danh sách» rồi mở lại không quay về bản cũ trên máy; mỗi lần luu() kế tiếp
 * thử ghi lại, ghi được thì bỏ bản trong bộ nhớ. chuaGhi(id): giải còn chưa ghi xuống máy (màn giải giữ lời báo đỏ).
 */
export function taoKhoGiuChuaGhi(kho: KhoNoiBo): KhoNoiBo & { tim(id: string): GiaiNoiBo | null; chuaGhi(id: string): boolean } {
  const nho = new Map<string, GiaiNoiBo>()
  const ds = (): MucLuu[] => {
    const tren = kho.ds().filter((m) => !nho.has(m.id))
    const moi = [...nho.values()].map((g) => ({ id: g.id, giai: g }))
    const tot = [...tren.filter((m): m is { id: string; giai: GiaiNoiBo } => 'giai' in m), ...moi].sort((a, b) => b.giai.taoLuc - a.giai.taoLuc)
    return [...tot, ...tren.filter((m) => 'hong' in m)]
  }
  return {
    ds,
    luu(g) {
      const ok = kho.luu(g)
      if (ok) nho.delete(g.id)
      else nho.set(g.id, g)
      return ok
    },
    xoa(id) {
      const coTren = kho.ds().some((m) => m.id === id)
      const ok = coTren ? kho.xoa(id) : nho.has(id)
      if (ok) nho.delete(id)
      return ok
    },
    daDay: () => kho.daDay() || ds().length >= TOI_DA_GIAI,
    tim(id) {
      const g = nho.get(id)
      if (g) return g
      const m = kho.ds().find((x) => x.id === id)
      return m && 'giai' in m ? m.giai : null
    },
    chuaGhi: (id) => nho.has(id),
  }
}
