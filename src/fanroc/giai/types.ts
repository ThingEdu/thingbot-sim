// Kiểu dữ liệu giải đấu ảo như máy chủ trả cho người xem (khớp congKhai() trong scripts/tifa-web/giai.mjs).

export interface DoiGiai { id: string; ten: string; truong: string; tinh: string }
export interface TranDau { id: string; luot: number; do: [string, string]; xanh: [string, string] }
export interface DiemDoi { diem: number; phat: number }
export interface LanThiDau { maGui: string; doi: Record<string, DiemDoi>; diemTran: number; heSo: number; ghiChu: string; luc: number; lanThi: number }
export interface KetQuaDau extends LanThiDau { lichSu: LanThiDau[] }
export interface BangCongKhai {
  id: string
  ten: string
  coHost: boolean
  doi: DoiGiai[]
  tranDau: TranDau[]
  ketQua: Record<string, KetQuaDau>
  capNhat: number
  /** Giải nhiều Host kiểu FIRST: tên nhà khoa học của máy Host bảng này. */
  tenHost?: string
  /** Vòng chung kết chung (sau vòng bảng). */
  loai?: 'chung-ket'
  /** Đã có máy Host nhận bảng. */
  daNhan?: boolean
}
export interface GiaiCongKhai {
  id: string
  ten: string
  vung: string
  ngay: string
  trangThai: 'chuan-bi' | 'dang-thi' | 'xong'
  taoLuc: number
  bang: BangCongKhai[]
}
export interface GiaiTomTat { id: string; ten: string; vung: string; ngay: string; trangThai: GiaiCongKhai['trangThai'] }

/** Giới hạn quy mô (anh Tuấn chốt 19/12/2026) — khớp GIOI_HAN của máy chủ. */
export const QUY_MO = { doiMin: 8, doiMax: 30, doiGiai: 100, doiGiaiChuan: 50 } as const
