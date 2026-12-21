// Bảng xếp hạng thi nhiệm vụ: dựng dòng hiển thị từ LuotCongKhai (thuần, có test). Xếp lại ở client theo luật của máy
// chủ (tổng giảm dần, bằng thì `luc` sớm hơn xếp trên) để bảng không phụ thuộc thứ tự mảng nhận về.
import type { LuotCongKhai, TrangThaiDoi } from './types.ts'

export interface DongHienThi { hang: number; ten: string; truong: string; o: string[]; lai: string; tong: number; trangThai: string }

const CHU: Record<Exclude<TrangThaiDoi, 'mat-ket-noi' | 'dang-lai'>, string> = {
  'chua-vao': 'chưa vào', cho: 'đang chờ', 'lap-trinh': 'đang lập trình', 'dang-chay': 'đang chạy', xong: 'xong',
}

const phutGiay = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/**
 * `nowMayChu` (ms, giờ máy chủ). `matTu`: đội → thời điểm (giờ máy chủ) trang thấy đội mất kết nối lần đầu; máy chủ không
 * gửi lúc mất nên chỉ biết "ít nhất" từ lúc trang này thấy lần đầu: ghi "mất kết nối (≥ m:ss)"; không có thì chỉ "mất kết nối".
 */
export function dongHang(l: LuotCongKhai, nowMayChu: number, matTu: Record<string, number> = {}): DongHienThi[] {
  const soLuot = l.de?.laiTay.soLuot
  const xep = l.bang.map((b, i) => ({ b, i })).sort((x, y) => y.b.tong - x.b.tong || x.b.luc - y.b.luc || x.i - y.i)
  let hang = 0
  return xep.map(({ b }, k) => {
    const truoc = xep[k - 1]?.b
    if (!truoc || truoc.tong !== b.tong || truoc.luc !== b.luc) hang = k + 1
    let trangThai: string
    if (b.trangThai === 'mat-ket-noi') trangThai = matTu[b.doiId] === undefined ? 'mất kết nối' : `mất kết nối (≥ ${phutGiay(nowMayChu - matTu[b.doiId]!)})`
    else if (b.trangThai === 'dang-lai') trangThai = b.k ? `đang lái (lượt ${b.k})` : 'đang lái'
    else trangThai = CHU[b.trangThai]
    return {
      hang, ten: b.ten, truong: b.truong,
      o: b.nv.map((x) => (x ? `${x.diem}${'⭐'.repeat(x.sao)}` : '–')),
      lai: b.lai ? `${b.lai.diem} (${b.lai.daDung}${soLuot ? `/${soLuot}` : ''})` : '–',
      tong: b.tong, trangThai,
    }
  })
}
