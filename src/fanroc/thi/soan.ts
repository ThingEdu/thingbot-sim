// Khung Soạn đề (chỉ người trong SOAN_DE thấy): mẫu, điểm gợi ý, lưu ý luật, dựng thân gửi máy chủ. Thuần. Không chứa
// đề thật: tọa độ, góc, núi, ngưỡng bóng nằm ở máy chủ (đề chỉ chọn mẫu + điểm).
export const MAU_LAP_TRINH = ['toi-dich', 'quay-dau', 'leo-thang'] as const
export const MAU_LAI_TAY = ['don-lua', 'cam-co', 'leo-thang-lai', 've-xuat-phat'] as const
export type MauLapTrinh = (typeof MAU_LAP_TRINH)[number]
export type MauLaiTay = (typeof MAU_LAI_TAY)[number]

export const TEN_MAU: Record<MauLapTrinh | MauLaiTay, string> = {
  'toi-dich': 'Tới đích', 'quay-dau': 'Quay đầu', 'leo-thang': 'Leo thang cứu hỏa',
  'don-lua': 'Dọn khu chữa cháy', 'cam-co': 'Cắm cờ', 'leo-thang-lai': 'Leo thang cứu hỏa (lái tay)', 've-xuat-phat': 'Về khu xuất phát',
}
/** Điểm gợi ý ⭐ / ⭐⭐ / ⭐⭐⭐. */
export const DIEM_LAP_TRINH: Record<MauLapTrinh, [number, number, number]> = { 'toi-dich': [20, 30, 40], 'quay-dau': [10, 15, 20], 'leo-thang': [30, 45, 60] }
export const DIEM_LAI: Record<MauLaiTay, number> = { 'don-lua': 30, 'cam-co': 40, 'leo-thang-lai': 40, 've-xuat-phat': 10 }

export interface DeForm {
  ten: string; phut: number
  lapTrinh: { mau: MauLapTrinh; diem: [number, number, number] }[]
  viec: { mau: MauLaiTay; diem: number }[]
  phutLuot: number; soLuot: number
}
export interface DeGui { ten: string; phut: number; lapTrinh: DeForm['lapTrinh']; laiTay: { viec: DeForm['viec']; phutLuot: number; soLuot: number } }

/** Lưu ý luật hiện dưới ô chọn việc lái tay (máy chủ vẫn là nơi kiểm đề). */
export function goiYDe(viec: readonly MauLaiTay[]): string[] {
  const co = (m: MauLaiTay) => viec.includes(m)
  const g: string[] = []
  if (co('leo-thang-lai') && co('ve-xuat-phat')) g.push('Leo thang và về xuất phát cùng đề được, nhưng cả hai chấm ở cuối lượt: mỗi lượt đội chỉ ghi điểm một trong hai.')
  if (co('ve-xuat-phat') && !co('leo-thang-lai')) g.push('Về xuất phát chỉ tính điểm khi đội đã xong một việc khác trong lượt.')
  if (co('cam-co') && (co('don-lua') || co('leo-thang-lai'))) g.push('Cắm cờ dùng Xe Cắm Cờ, dọn lửa và leo thang dùng Mẫu Maker: phần lái tay chỉ dùng một robot nên không chọn chung.')
  return g
}

export function deTuForm(f: DeForm): DeGui {
  return {
    ten: f.ten.trim(), phut: f.phut,
    lapTrinh: f.lapTrinh.map((x) => ({ mau: x.mau, diem: [...x.diem] as [number, number, number] })),
    laiTay: { viec: MAU_LAI_TAY.flatMap((m) => f.viec.filter((v) => v.mau === m).map((v) => ({ mau: v.mau, diem: v.diem }))), phutLuot: f.phutLuot, soLuot: f.soLuot },
  }
}
