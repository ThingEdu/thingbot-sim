// Hàm thuần cho tab «Giải nội bộ» trên trang web /giai/ (chỉ đọc): dựng dòng lịch / xếp hạng thành chữ thường,
// phần DOM dùng textContent nên tên người dùng nhập không bao giờ thành HTML.
import type { DongXepHang, GiaiNoiBo } from './noi-bo-giai.ts'
import type { TranNoiBo } from './noi-bo.ts'
import { nhanGhe } from './noi-bo-nhan.ts'
import { GiaiApi } from './api.ts'

export const ghiChuGiai = 'Giải do nhóm tự tổ chức, điểm do máy của nhóm ghi.'

/** `#noi-bo/<id>` → id (10 ký tự a-z0-9, luật của máy chủ), không khớp → null. */
export function idTuHash(hash: string): string | null {
  const m = /^#noi-bo\/([a-z0-9]{10})$/.exec(hash)
  return m ? m[1] : null
}

/** Một dòng lịch: lượt, mã trận, 4 ghế [Đỏ0, Xanh0, Đỏ1, Xanh1], và kết quả (null = chưa thi). */
export function dongLichWeb(g: GiaiNoiBo, t: TranNoiBo): { luot: number; id: string; ghe: string[]; ketQua: string | null } {
  const ghe = [0, 1, 2, 3].map((k) => nhanGhe(g, t, k))
  const r = g.ketQua[t.id]
  if (!r) return { luot: t.luot, id: t.id, ghe, ketQua: null }
  let s = `điểm trận ${r.diemTran}`
  if (r.vang.length) s += ` · vắng: ${r.vang.map((i) => g.nguoi[i] ?? '?').join(', ')}`
  return { luot: t.luot, id: t.id, ghe, ketQua: s }
}

/** Các ô của một dòng bảng xếp hạng: Hạng · Tên · Tổng · Trận · Vắng · Cao nhất (số của máy chủ, không tính lại). */
export function dongXepHangWeb(x: DongXepHang): string[] {
  return [`${x.hang}${x.boc ? '*' : ''}`, x.ten, String(x.tong), String(x.tran), String(x.vang), String(x.caoNhat)]
}

/**
 * API của tab «Giải nội bộ» trên trang web: cùng nguồn (đường dẫn tương đối, cookie phiên của trang) như tab Giải đấu ảo,
 * nên chạy được trên bất kỳ máy chủ nào đang phục vụ trang (không gọi sang máy chủ TiFa mặc định).
 */
export const apiNoiBoWeb = (f?: typeof fetch): GiaiApi => new GiaiApi('', null, f)
