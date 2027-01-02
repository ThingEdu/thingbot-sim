// Phần thuần của trang Bảng xếp hạng: lọc theo khu vực, hạng trong khu vực, đội nhất từng khu vực. Điểm và thứ tự do
// máy chủ tính (tifa-server/xep-hang.mjs: trung bình các trận tốt nhất); trang không tính lại điểm.
export interface TranTot { diem: number; noi: string; luc: number }
export interface DoiXepHang {
  /** Hạng FanRoc Việt Nam; null = chưa đủ số trận. */
  hang: number | null
  ten: string
  truong: string
  khuVuc: string
  diem: number
  /** Tổng số trận đã thi. */
  so: number
  /** Các trận tốt nhất được tính, cao trước. */
  tot: TranTot[]
}
export interface BangXepHang { luc: number; soTran: number; khuVuc: string[]; giai: DoiXepHang[]; online: DoiXepHang[] }

/** Đội của một khu vực (null = cả nước), giữ thứ tự, hạng đánh lại trong khu vực; đồng hạng cả nước thì đồng hạng khu vực. */
export function theoKhuVuc(ds: readonly DoiXepHang[], khuVuc: string | null): DoiXepHang[] {
  if (khuVuc === null) return [...ds]
  const ra: DoiXepHang[] = []
  let truoc = null as { caNuoc: number | null; hang: number | null } | null
  for (const d of ds) {
    if (d.khuVuc !== khuVuc) continue
    const hang: number | null = d.hang === null ? null : truoc?.caNuoc === d.hang ? truoc.hang : ra.length + 1
    truoc = { caNuoc: d.hang, hang }
    ra.push({ ...d, hang })
  }
  return ra
}

/** Đội hạng nhất từng khu vực (đồng hạng thì kể hết), theo thứ tự danh sách khu vực; khu vực chưa có đội đủ trận thì bỏ. */
export function nhatKhuVuc(ds: readonly DoiXepHang[], khuVuc: readonly string[]): { khuVuc: string; doi: DoiXepHang[] }[] {
  return khuVuc.map((k) => ({ khuVuc: k, doi: theoKhuVuc(ds, k).filter((d) => d.hang === 1) })).filter((x) => x.doi.length)
}

/** Bỏ dấu để tìm "rong lua" ra "Rồng Lửa". */
export const boDau = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim()

/** 97.5 → "97,5". */
export const so = (n: number): string => String(n).replace('.', ',')
