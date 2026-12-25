// Nhãn ghế của Giải nội bộ (thuần, không import UI): dùng chung cho màn app và trang web /giai/.
import type { Skill } from '../agent.ts'
import type { GiaiNoiBo } from './noi-bo-giai.ts'
import type { TranNoiBo } from './noi-bo.ts'

const MUC: Record<Skill, string> = { easy: 'Dễ', medium: 'Vừa', hard: 'Khó' }

/** Nhãn một ghế trong lịch: tên, «🤖 Robot máy · Vừa», «—» (ghế trống); người đá bù thêm « (đá bù)». */
export function nhanGhe(g: GiaiNoiBo, t: TranNoiBo, k: number): string {
  const x = t.ghe[k]
  if ('nguoi' in x) return g.nguoi[x.nguoi] + (t.daBu.includes(x.nguoi) ? ' (đá bù)' : '')
  if ('ai' in x) return `🤖 Robot máy · ${MUC[g.ai.muc]}`
  return '—'
}
