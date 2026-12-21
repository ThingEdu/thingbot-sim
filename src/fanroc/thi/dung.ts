// Dựng Mission từ đề thi (thuần, không DOM): nhiệm vụ cơ sở trong MISSIONS + phần đề đè lên.
import { MISSIONS } from '../missions/data.ts'
import type { Mission } from '../missions/types.ts'
import type { Diem3, LaiTayThi, NhiemVuThi } from './types.ts'

function coSo(id: string): Mission {
  const base = MISSIONS.find((m) => m.id === id)
  if (!base) throw new Error(`Không có nhiệm vụ cơ sở «${id}»`)
  return base
}

/** Nhiệm vụ lập trình: robot, hộp công cụ, chương trình đầu lấy từ cơ sở; phần đề đè lên. */
export function dungNhiemVu(nv: NhiemVuThi): Mission {
  const base = coSo(nv.coSo)
  return { ...base, kind: 'program', path: undefined, ...nv.ghiDe, id: nv.id, n: nv.n }
}

/**
 * Lượt lái tay: robot + TELEOP của cơ sở; chấm theo việc (không điều kiện ⭐). Mục tiêu / hướng dẫn viết theo việc của
 * đề — chữ của nhiệm vụ cơ sở nói ngưỡng bóng, núi khác đề (vd. "Núi A", "≤ 28 quả").
 */
export function dungLaiTay(l: LaiTayThi): Mission {
  const base = coSo(l.coSo)
  const guide = [
    ...l.viec.map((v) => `${v.ten} · ${v.diem} điểm${v.cuoiLuot ? ' (chấm lúc hết lượt)' : ''}`),
    'Lái bằng bàn phím hoặc tay cầm; việc làm theo thứ tự nào cũng được, mỗi việc tính một lần.',
    'Bấm Xong lượt hai lần để kết thúc lượt sớm (không làm lại được).',
  ]
  return {
    ...base, kind: 'drive', goals: [], stars: { two: [], three: [] }, hints: [], start: l.start, balls: l.balls, maxTime: l.phutLuot * 60, id: 'lai-tay', title: 'Lái tay',
    goal: `Lượt lái ${l.phutLuot} phút liên tục: ${l.viec.map((v) => v.ten).join('; ')}.`, guide, path: undefined,
  }
}

/** Điểm của một lần chạy theo số sao (0 sao ⇒ 0). */
export function diemLan(d: Diem3, sao: number): number {
  return sao >= 1 && sao <= 3 ? d[sao - 1] : 0
}
