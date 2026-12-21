// Theo dõi một lượt lái tay (Skill Challenge) ở máy trạm: kiểm việc, ghi bản ghi thao tác, dựng gói gửi máy chủ. Thuần, không DOM.
// Quy tắc (spec §5.6): việc thường tính lần đầu đạt và giữ; việc `cuoiLuot` chỉ chấm ở ket(); việc `canViecKhac`
// chỉ tính khi đã xong ít nhất một việc khác.
import { grade } from '../missions/grade.ts'
import type { RunRecord } from '../missions/types.ts'
import type { Pose } from '../layout.ts'
import { PHYSICS_DT } from '../world.ts'
import { dungLaiTay } from './dung.ts'
import type { BanGhiLai, LaiTayThi, LuotLaiGui, ViecLai } from './types.ts'

/** Số lần kiểm việc tối đa mỗi giây. */
const KIEM_MOI_GIAY = 4
const r2 = (x: number) => Math.round(x * 100) / 100

/** maLuot do client sinh ở ket(): [a-z0-9]{16} (crypto.getRandomValues), khớp /^[a-z0-9]{8,30}$/ của máy chủ. */
function sinhMa(): string {
  const b = new Uint8Array(16); globalThis.crypto.getRandomValues(b)
  return Array.from(b, (x) => (x % 36).toString(36)).join('')
}

export class LuotLai {
  readonly gioiHan: number
  readonly xong: { id: string; giay: number }[] = []
  private readonly mission: ReturnType<typeof dungLaiTay>
  private readonly phim: BanGhiLai['phim'] = []
  private readonly anh: BanGhiLai['anh'] = []
  private truoc = ''
  private lanKiem = -Infinity
  private t = 0
  private ketRoi = false

  private readonly l: LaiTayThi
  private readonly k: number
  private readonly batDauGiay: number

  constructor(l: LaiTayThi, k: number, batDauGiay: number, conLaiGiay: number) {
    this.l = l; this.k = k; this.batDauGiay = batDauGiay
    this.gioiHan = Math.max(0, Math.min(l.phutLuot * 60, conLaiGiay))
    this.mission = dungLaiTay(l)
  }

  private dat(viec: ViecLai, rec: RunRecord): boolean {
    return grade({ ...this.mission, goals: viec.goals, stars: { two: [], three: [] } }, rec).done
  }
  private daXong(id: string) { return this.xong.some((x) => x.id === id) }
  private tang(t: number) { if (t > this.t) this.t = Math.min(t, this.gioiHan) }

  /** Gọi mỗi bước mô phỏng; `t` = giây trong lượt. Ghi phím khi đổi; kiểm việc thường ≤ 4 lần/giây. */
  buoc(t: number, rec: () => RunRecord, ps2: Record<string, number>): void {
    if (this.ketRoi) return
    this.tang(t)
    const p: Record<string, number> = {}
    for (const key of Object.keys(ps2).sort()) p[key] = r2(ps2[key])
    const s = JSON.stringify(p)
    if (s !== this.truoc) { this.truoc = s; this.phim.push([Math.round(t / PHYSICS_DT), p]) }
    if (t - this.lanKiem < 1 / KIEM_MOI_GIAY - 1e-9) return
    const cho = this.l.viec.filter((v) => !v.cuoiLuot && !this.daXong(v.id))
    if (!cho.length) return
    this.lanKiem = t
    const r = rec()
    for (const v of cho) {
      if (!this.dat(v, r)) continue
      if (v.canViecKhac && !this.xong.some((x) => !this.l.viec.find((y) => y.id === x.id)?.canViecKhac)) continue
      this.xong.push({ id: v.id, giay: Math.min(r2(Math.max(0, t)), this.gioiHan) })
    }
  }

  /** Gọi mỗi giây: ảnh chụp trạng thái robot cho BTC phát lại. */
  chup(t: number, pose: Pose, xanhTrongKhu?: number): void {
    const a: BanGhiLai['anh'][number] = { s: r2(t), pose: { x: r2(pose.x), z: r2(pose.z), yaw: r2(pose.yaw) } }
    if (xanhTrongKhu !== undefined) a.xanhTrongKhu = xanhTrongKhu
    this.anh.push(a)
  }

  /** Hết lượt (hoặc đội bấm "Xong lượt"): chấm việc cuoiLuot, áp canViecKhac, dựng gói gửi. Gọi một lần. */
  ket(t: number, rec: RunRecord): LuotLaiGui {
    this.tang(t)
    const tk = Math.min(r2(Math.max(0, t)), this.gioiHan)
    if (!this.ketRoi) {
      this.ketRoi = true
      const cuoi = this.l.viec.filter((v) => v.cuoiLuot && !this.daXong(v.id) && this.dat(v, rec))
      for (const v of cuoi.filter((x) => !x.canViecKhac)) this.xong.push({ id: v.id, giay: tk })
      for (const v of cuoi.filter((x) => x.canViecKhac)) {
        if (this.xong.some((x) => !this.l.viec.find((y) => y.id === x.id)?.canViecKhac)) this.xong.push({ id: v.id, giay: tk })
      }
    }
    return { maLuot: sinhMa(), k: this.k, batDauGiay: this.batDauGiay, viec: this.xong.map((x) => ({ ...x })), banGhi: { dt: PHYSICS_DT, phim: this.phim, anh: this.anh } }
  }

  get diem(): number { return this.xong.reduce((s, x) => s + (this.l.viec.find((v) => v.id === x.id)?.diem ?? 0), 0) }
  get het(): boolean { return this.t >= this.gioiHan }
}

/** Chỉ số lượt tốt nhất: điểm cao nhất; bằng điểm ⇒ giây hoàn thành việc cuối sớm hơn. Rỗng ⇒ -1. */
export function luotTotNhat(ds: { diem: number; viec: { giay: number }[] }[]): number {
  const cuoi = (d: { viec: { giay: number }[] }) => d.viec.reduce((m, v) => Math.max(m, v.giay), 0)
  let best = -1
  ds.forEach((d, i) => { if (best < 0 || d.diem > ds[best].diem || (d.diem === ds[best].diem && cuoi(d) < cuoi(ds[best]))) best = i })
  return best
}
