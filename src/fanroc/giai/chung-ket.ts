// Giải nhiều Host kiểu FIRST (anh Tuấn 19/12/2026): máy chủ bốc thăm chia 1–4 bảng, mỗi bảng một máy Host tên nhà khoa
// học; xong vòng bảng, Ban tổ chức chọn đội vào vòng chung kết chung. Phần thuần cho trang giải (khớp giai.mjs máy chủ).
import { QUY_MO, type BangCongKhai } from './types.ts'
import { xepHangBang } from './xep-hang.ts'

/** Tên 4 máy Host theo thứ tự (khớp NHA_KHOA_HOC của máy chủ). */
export const NHA_KHOA_HOC = ['Tạ Quang Bửu', 'Trần Đại Nghĩa', 'Lê Văn Thiêm', 'Hoàng Tụy'] as const
export const DOI_MOI_HOST = 25
/** Chung kết cần ít nhất chừng này đội (bằng số đội tối thiểu một bảng). */
export const CHUNG_KET_MIN = QUY_MO.doiMin

export const soHostGoiY = (n: number) => Math.max(1, Math.min(NHA_KHOA_HOC.length, Math.ceil(n / DOI_MOI_HOST)))

/** Xem trước chia bảng: số đội từng Host, hoặc lời báo vì sao không chia được (khớp kiểm tra của máy chủ). */
export function xemTruocChia(n: number, soHost: number): { co: number[] } | { loi: string } {
  if (n < QUY_MO.doiMin) return { loi: `Cần ít nhất ${QUY_MO.doiMin} đội (đang có ${n}).` }
  if (n > QUY_MO.doiGiai) return { loi: `Một giải tối đa ${QUY_MO.doiGiai} đội (đang có ${n}).` }
  const it = Math.floor(n / soHost)
  const nhieu = Math.ceil(n / soHost)
  if (it < QUY_MO.doiMin || nhieu > QUY_MO.doiMax) return { loi: `${n} đội chia ${soHost} Host thì mỗi bảng ${it}–${nhieu} đội — mỗi bảng phải ${QUY_MO.doiMin}–${QUY_MO.doiMax} đội.` }
  return { co: Array.from({ length: soHost }, (_, k) => it + (k < n % soHost ? 1 : 0)) }
}

export const laChungKet = (b: BangCongKhai) => b.loai === 'chung-ket'

/** Vòng bảng xong chưa: mọi bảng (trừ chung kết) đã có lịch và đủ kết quả. */
export function vongBangXong(bang: readonly BangCongKhai[]): { xong: boolean; daThi: number; tong: number; chuaLich: string[] } {
  const vb = bang.filter((b) => !laChungKet(b))
  const tong = vb.reduce((s, b) => s + b.tranDau.length, 0)
  const daThi = vb.reduce((s, b) => s + b.tranDau.filter((t) => b.ketQua[t.id]).length, 0)
  const chuaLich = vb.filter((b) => !b.tranDau.length).map((b) => b.ten)
  return { xong: vb.length > 0 && !chuaLich.length && daThi === tong, daThi, tong, chuaLich }
}

/** Mỗi bảng đưa bao nhiêu đội đầu vào chung kết: đủ ít nhất CHUNG_KET_MIN đội, không quá số đội của bảng. */
export function soDiTiep(soBang: number): number {
  return Math.ceil(CHUNG_KET_MIN / Math.max(1, soBang))
}

/** Gợi ý đội vào chung kết: `k` đội đầu bảng xếp hạng của mỗi bảng (thứ tự bảng, rồi thứ hạng). */
export function goiYChungKet(bang: readonly BangCongKhai[], k = soDiTiep(bang.filter((b) => !laChungKet(b)).length)): string[] {
  return bang.filter((b) => !laChungKet(b)).flatMap((b) => xepHangBang(b).slice(0, k).map((s) => s.id))
}
