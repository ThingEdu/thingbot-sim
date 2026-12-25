// Trạng thái Giải nội bộ (thuần, không DOM): tạo giải, ghi kết quả/điểm danh, kết thúc, xếp hạng luật mục E.
// Mọi hàm ghi trả về BẢN MỚI (không sửa tại chỗ); `phienBan` tăng mỗi lần đổi để biết «chưa lưu».
import type { Skill } from '../agent.ts'
import { rankCore, type Played } from '../tournament.ts'
import { lichNoiBo, nguoiCua, type KieuGiai, type TranNoiBo } from './noi-bo.ts'

export type CachChoi = 'mot-may' | 'lan'
export type KetQuaGhe = { diem: number; phat: number }
/** `ghe` theo thứ tự [Đỏ0, Xanh0, Đỏ1, Xanh1]; `diem` = điểm trận chung trừ phạt của ghế đó; `vang` = chỉ số người vắng. */
export type KetQuaTran = { ghe: [KetQuaGhe, KetQuaGhe, KetQuaGhe, KetQuaGhe]; diemTran: number; heSo: number; vang: number[]; lanThi: number; luc: number; ghiChu?: string }
export interface GiaiNoiBo {
  v: 1
  id: string
  ten: string
  cach: CachChoi
  kieu: KieuGiai
  ai: { bat: boolean; muc: Skill }
  nguoi: string[]
  tranMoiNguoi: number
  seed: number
  lich: TranNoiBo[]
  ketQua: Record<string, KetQuaTran>
  ketThuc: number | null
  taoLuc: number
  phienBan: number
  daLuu: { phienBan: number; luc: number } | null
}

const PHUT_MOI_TRAN = 6
const dem = (s: string) => [...s].length
const khoa = (s: string) => s.normalize('NFC').toLowerCase()

/** Đọc ô nhập «mỗi dòng một tên»: cắt khoảng trắng, bỏ dòng rỗng, bỏ trùng (không phân biệt hoa/thường/dấu dựng sẵn), giữ bản đầu. */
export function docTenNguoi(raw: string): { ten: string[]; loi: string | null } {
  const thay = new Set<string>()
  const ten: string[] = []
  for (const dong of raw.split(/\r?\n/)) {
    const t = dong.trim().replace(/\s+/g, ' ')
    if (!t || thay.has(khoa(t))) continue
    thay.add(khoa(t))
    ten.push(t)
  }
  if (ten.some((t) => dem(t) > 30)) return { ten, loi: 'Mỗi tên tối đa 30 ký tự.' }
  if (ten.length < 2) return { ten, loi: 'Cần ít nhất 2 bạn.' }
  if (ten.length > 30) return { ten, loi: 'Tối đa 30 bạn.' }
  return { ten, loi: null }
}

export function taoGiaiNoiBo(o: { ten: string; cach: CachChoi; kieu: KieuGiai; ai: { bat: boolean; muc: Skill }; nguoi: string[]; tranMoiNguoi: number; seed: number; id: string; now: number }): GiaiNoiBo {
  const ten = o.ten.trim()
  if (dem(ten) < 1 || dem(ten) > 60) throw new Error('Tên giải cần 1–60 ký tự.')
  if (o.nguoi.length < 2 || o.nguoi.length > 30) throw new Error('Giải cần 2–30 bạn.')
  if (o.nguoi.some((t) => dem(t) < 1 || dem(t) > 30)) throw new Error('Mỗi tên cần 1–30 ký tự.')
  if (!Number.isInteger(o.tranMoiNguoi) || o.tranMoiNguoi < 1 || o.tranMoiNguoi > 6) throw new Error('Số trận mỗi bạn từ 1 đến 6.')
  if (o.cach === 'mot-may' && o.kieu !== '1v1') throw new Error('Một máy chỉ chơi kiểu 1v1.')
  const lich = lichNoiBo({ soNguoi: o.nguoi.length, kieu: o.kieu, ai: o.ai.bat, tranMoiNguoi: o.tranMoiNguoi, seed: o.seed })
  return {
    v: 1, id: o.id, ten, cach: o.cach, kieu: o.kieu, ai: { ...o.ai }, nguoi: [...o.nguoi], tranMoiNguoi: o.tranMoiNguoi, seed: o.seed,
    lich, ketQua: {}, ketThuc: null, taoLuc: o.now, phienBan: 0, daLuu: null,
  }
}

/** Số trận không phụ thuộc seed (kiểm ở test) nên dùng seed cố định; tính cả trận đá bù. */
export function xemTruoc(soNguoi: number, kieu: KieuGiai, tranMoiNguoi: number): string {
  const n = lichNoiBo({ soNguoi, kieu, ai: true, tranMoiNguoi, seed: 1 }).length
  return `${soNguoi} bạn · ${kieu} · ${tranMoiNguoi} trận mỗi bạn ⇒ ${n} trận, khoảng ${n * PHUT_MOI_TRAN} phút`
}

function canMo(g: GiaiNoiBo, tranId: string): TranNoiBo {
  if (g.ketThuc !== null) throw new Error('Giải đã kết thúc.')
  const t = g.lich.find((x) => x.id === tranId)
  if (!t) throw new Error('Không có trận này.')
  return t
}

export function ghiKetQua(g: GiaiNoiBo, tranId: string, kq: Omit<KetQuaTran, 'lanThi'>): GiaiNoiBo {
  canMo(g, tranId)
  const cu = g.ketQua[tranId]
  return { ...g, ketQua: { ...g.ketQua, [tranId]: { ...kq, lanThi: (cu?.lanThi ?? 0) + 1 } }, phienBan: g.phienBan + 1 }
}

const zero = (): KetQuaGhe => ({ diem: 0, phat: 0 })
function vangTran(g: GiaiNoiBo, t: TranNoiBo, now: number): KetQuaTran {
  return { ghe: [zero(), zero(), zero(), zero()], diemTran: 0, heSo: 0, vang: nguoiCua(t), lanThi: (g.ketQua[t.id]?.lanThi ?? 0) + 1, luc: now }
}

export function ghiVangCa(g: GiaiNoiBo, tranId: string, now: number): GiaiNoiBo {
  const t = canMo(g, tranId)
  return { ...g, ketQua: { ...g.ketQua, [tranId]: vangTran(g, t, now) }, phienBan: g.phienBan + 1 }
}

export function ketThucGiai(g: GiaiNoiBo, now: number): GiaiNoiBo {
  if (g.ketThuc !== null) throw new Error('Giải đã kết thúc.')
  const ketQua = { ...g.ketQua }
  for (const t of g.lich) if (!ketQua[t.id]) ketQua[t.id] = vangTran(g, t, now)
  return { ...g, ketQua, ketThuc: now, phienBan: g.phienBan + 1 }
}

export function tranKe(g: GiaiNoiBo): string | null {
  return g.lich.find((t) => !g.ketQua[t.id])?.id ?? null
}

export type DongXepHang = { nguoi: number; ten: string; hang: number; tong: number; tran: number; vang: number; caoNhat: number; boc: boolean }

/** Xếp hạng luật mục E. Người đá bù không tính trận đó; người vắng tính 0 điểm, hệ số 0 (tách thành một Played riêng). */
export function xepHangNoiBo(g: GiaiNoiBo): DongXepHang[] {
  const played: Played[] = []
  const tran = g.nguoi.map(() => 0)
  const vang = g.nguoi.map(() => 0)
  for (const t of g.lich) {
    const k = g.ketQua[t.id]
    if (!k) continue
    const teams: Played['teams'] = {}
    const teamsVang: Played['teams'] = {}
    t.ghe.forEach((ghe, i) => {
      if (!('nguoi' in ghe) || t.daBu.includes(ghe.nguoi)) return
      const p = ghe.nguoi
      tran[p]++
      if (k.vang.includes(p)) {
        vang[p]++
        teamsVang[String(p)] = { score: 0, penalty: 0 }
      } else teams[String(p)] = { score: k.ghe[i].diem, penalty: k.ghe[i].phat }
    })
    if (Object.keys(teams).length) played.push({ teams, matchScore: k.diemTran, multPct: k.heSo })
    if (Object.keys(teamsVang).length) played.push({ teams: teamsVang, matchScore: 0, multPct: 0 })
  }
  const st = rankCore(g.seed, g.nguoi.map((_, i) => String(i)), played, g.ketThuc === null)
  return st.map((s) => {
    const p = Number(s.id)
    return { nguoi: p, ten: g.nguoi[p], hang: s.rank, tong: s.total, tran: tran[p], vang: vang[p], caoNhat: s.best, boc: s.tieDraw }
  })
}

export const chuaLuu = (g: GiaiNoiBo): boolean => g.daLuu === null || g.daLuu.phienBan < g.phienBan
