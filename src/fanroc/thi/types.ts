// Kiểu dữ liệu chung của thi nhiệm vụ online (TiFa 0.9.9). Hợp đồng với máy chủ tifa-server (bản JS phản chiếu các kiểu này).
// Đề thật chỉ nằm ở máy chủ; client chỉ nhận qua API khi lượt thi ở `dangThi`.
import type { Goal, Mission } from '../missions/types.ts'
import type { Pose } from '../layout.ts'

export const THI_PROTO = 1

/** Điểm cho ⭐ / ⭐⭐ / ⭐⭐⭐. */
export type Diem3 = [number, number, number]
/** Phần đề đè lên nhiệm vụ cơ sở. */
export type GhiDe = Partial<Pick<Mission, 'title' | 'goal' | 'guide' | 'start' | 'goals' | 'stars' | 'hints' | 'maxTime' | 'balls' | 'path'>>

export interface NhiemVuThi { id: string; n: number; coSo: string; ghiDe: GhiDe; diem: Diem3 }
export interface ViecLai { id: string; ten: string; goals: Goal[]; cuoiLuot: boolean; canViecKhac: boolean; diem: number }
export interface LaiTayThi { coSo: 'don-khu-chua-chay' | 'cam-co'; start: Pose; balls: boolean; phutLuot: number; soLuot: number; viec: ViecLai[] }
export interface DeDaDung { ten: string; phut: number; lapTrinh: NhiemVuThi[]; laiTay: LaiTayThi }

export type TrangThaiLuot = 'cho' | 'dangThi' | 'het' | 'congBo'
export type TrangThaiDoi = 'chua-vao' | 'cho' | 'lap-trinh' | 'dang-chay' | 'dang-lai' | 'xong' | 'mat-ket-noi'

export interface DongBang {
  doiId: string; ten: string; truong: string; tinh: string
  nv: ({ diem: number; sao: number; giay: number } | null)[]
  lai: { diem: number; giay: number; daDung: number } | null
  tong: number; luc: number; trangThai: TrangThaiDoi; k?: number
}

export interface LuotCongKhai {
  id: string; ten: string; vung: string; dauThu: boolean; trangThai: TrangThaiLuot
  gioHen?: number; batDau?: number; ketThuc?: number
  doi: { id: string; ten: string; truong: string; tinh: string }[]
  de?: { ten: string; lapTrinh: { n: number; title: string; diem: Diem3 }[]; laiTay: { viec: { ten: string; diem: number }[]; soLuot: number; phutLuot: number } }
  bang: DongBang[]
}

export interface LanChayGui { maLan: string; nv: number; sao: 0 | 1 | 2 | 3; giay: number; program: object | null }
export interface BanGhiLai { dt: number; phim: [buoc: number, ps2: Record<string, number>][]; anh: { s: number; pose: Pose; xanhTrongKhu?: number }[] }
export interface LuotLaiGui { maLuot: string; k: number; batDauGiay: number; viec: { id: string; giay: number }[]; banGhi: BanGhiLai }
export interface VaoThi { luot: LuotCongKhai; doiId: string; de: DeDaDung | null; gioMayChu: number }
