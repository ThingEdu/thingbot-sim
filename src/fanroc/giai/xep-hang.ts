// Xếp hạng một bảng giải đấu ảo theo luật mục E: kết quả máy chủ → Played → rankCore (cùng mã với giải một máy).
import { rankCore, type Played, type Standing } from '../tournament.ts'
import type { BangCongKhai } from './types.ts'

/** Kết quả theo thứ tự lịch; null = trận chưa có kết quả. Chỉ lấy đúng 4 đội của trận. */
export function playedCuaBang(b: BangCongKhai): (Played | null)[] {
  return b.tranDau.map((t) => {
    const r = b.ketQua[t.id]
    if (!r) return null
    const teams: Played['teams'] = {}
    for (const id of [...t.do, ...t.xanh]) {
      const d = r.doi[id]
      if (d) teams[id] = { score: d.diem, penalty: d.phat }
    }
    return { teams, matchScore: r.diemTran, multPct: r.heSo }
  })
}

/** Bảng xếp hạng; tạm tính khi còn trận chưa có kết quả (hoặc chưa có lịch). */
export function xepHangBang(b: BangCongKhai, seed = 1): Standing[] {
  const p = playedCuaBang(b)
  return rankCore(seed, b.doi.map((d) => d.id), p, !p.length || p.some((x) => x === null))
}
