// Phần thuần của máy Host giải đấu ảo: xếp lịch một bảng, đổi kết quả trận LAN thành kết quả gửi máy chủ, trạng thái trận.
import { makeSchedule } from '../btc/schedule.ts'
import type { KetQuaGui } from './api.ts'
import type { ChoGui } from './hang-cho.ts'
import type { BangCongKhai, TranDau } from './types.ts'

/** Lịch một bảng: một sân (mỗi lượt một trận), mỗi đội `perTeam` trận; đội đấu thêm (cho tròn trận) đã nằm trong lịch. */
export function lichBang(doiIds: string[], perTeam: number, seed: number): TranDau[] {
  const { matches } = makeSchedule({ teamIds: doiIds, perTeam, fields: 1, seed, roundId: 't' })
  return matches.map((m) => {
    const ids = [...m.red, ...m.blue]
    if (ids.some((s) => s === null)) throw new Error('Lịch có ghế trống — không dùng được cho giải ảo')
    return { id: m.id, luot: m.slot + 1, do: [m.red[0]!, m.red[1]!], xanh: [m.blue[0]!, m.blue[1]!] }
  })
}

/** Ghế trận LAN theo thứ tự [Đỏ 0, Xanh 0, Đỏ 1, Xanh 1] (máy Host = Đỏ) → mã đội của trận. */
export const gheDoi = (t: TranDau): [string, string, string, string] => [t.do[0], t.xanh[0], t.do[1], t.xanh[1]]

/** Kết quả trận LAN (điểm / phạt theo ghế) → kết quả gửi máy chủ, mỗi lần xác nhận một mã gửi mới. */
export function ketQuaTuTran(t: TranDau, ghe: { score: number; penalty: number }[], diemTran: number, heSo: number, ghiChu: string, maGui: string): KetQuaGui {
  const ids = gheDoi(t)
  const doi: KetQuaGui['doi'] = {}
  ids.forEach((id, k) => (doi[id] = { diem: Math.max(0, Math.round(ghe[k].score)), phat: Math.max(0, Math.round(ghe[k].penalty)) }))
  return { maGui, doi, diemTran: Math.round(diemTran), heSo: Math.round(heSo), ...(ghiChu.trim() ? { ghiChu: ghiChu.trim() } : {}) }
}

export type TrangThaiTran = { kind: 'chua' } | { kind: 'cho' } | { kind: 'xong'; lanThi: number }

/** Trận đang chờ gửi (đã xác nhận, chưa lên máy chủ) ưu tiên hơn kết quả máy chủ đang có. */
export function trangThaiTran(b: BangCongKhai, tranId: string, cho: ChoGui[], giaiId: string): TrangThaiTran {
  if (cho.some((x) => x.giaiId === giaiId && x.bangId === b.id && x.tranId === tranId)) return { kind: 'cho' }
  const r = b.ketQua[tranId]
  return r ? { kind: 'xong', lanThi: r.lanThi } : { kind: 'chua' }
}
