// Bộ xếp lịch Giải nội bộ (thuần, không DOM). Trận FanRoc là hợp tác: cả 4 ghế chung một điểm trận,
// nên lịch cân «trận lệch» (cùng sân với robot máy / ghế trống; đá bù tính riêng) và tránh lặp người cùng sân.
import { mulberry32 } from '../rng.ts'

export type KieuGiai = '1v1' | '2v2'
/** nguoi = chỉ số trong danh sách tên. */
export type GheNoiBo = { nguoi: number } | { ai: true } | { trong: true }
export type TranNoiBo = { id: string; luot: number; ghe: [GheNoiBo, GheNoiBo, GheNoiBo, GheNoiBo]; daBu: number[] }

/** Chỉ số người ở 4 ghế, theo thứ tự ghế (bỏ ghế robot/trống). */
export const nguoiCua = (t: TranNoiBo): number[] => t.ghe.flatMap((g) => ('nguoi' in g ? [g.nguoi] : []))

type Ghe4 = [GheNoiBo, GheNoiBo, GheNoiBo, GheNoiBo]
type Nhap = { ghe: Ghe4; daBu: number[] }

/** Số liệu cộng dồn qua các lượt. */
type TrangThai = {
  tran: number[] // số trận đã chơi (kể cả đá bù) — dùng làm tiêu chí phụ khi chọn người đá bù
  bu: number[] // số lần đá bù
  lech: number[] // số lần ở trận lệch (nhóm thiếu người của 2v2)
  chung: number[][] // số lần hai người cùng sân
  rb: number[] // (số lần Đỏ) − (số lần Xanh)
}

const nguoiGhe = (n: number): GheNoiBo => ({ nguoi: n })

export function lichNoiBo(o: { soNguoi: number; kieu: KieuGiai; ai: boolean; tranMoiNguoi: number; seed: number }): TranNoiBo[] {
  const n = o.soNguoi
  const st: TrangThai = {
    tran: new Array(n).fill(0),
    bu: new Array(n).fill(0),
    lech: new Array(n).fill(0),
    chung: Array.from({ length: n }, () => new Array(n).fill(0)),
    rb: new Array(n).fill(0),
  }
  const lich: TranNoiBo[] = []
  for (let luot = 1; luot <= o.tranMoiNguoi; luot++) {
    let tot: Nhap[] | null = null
    let diemTot = Infinity
    for (let k = 0; k < 64; k++) {
      const rng = mulberry32(o.seed * 1000 + luot * 64 + k)
      const perm = tronMang(n, rng)
      const tran = o.kieu === '1v1' ? xep1v1(perm, o.ai, st) : xep2v2(perm, o.ai, st)
      const diem = chamDiem(tran, st)
      if (diem < diemTot) {
        diemTot = diem
        tot = tran
      }
    }
    tot!.forEach((t, i) => {
      lich.push({ id: `t${luot}-${i + 1}`, luot, ghe: t.ghe, daBu: t.daBu })
      ghiNhan(t, st)
    })
  }
  return lich
}

/** Fisher–Yates theo PRNG. */
function tronMang(n: number, rng: () => number): number[] {
  const a = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const gheMay = (ai: boolean): GheNoiBo => (ai ? { ai: true } : { trong: true })

/** Ghi nhận một trận vào số liệu cộng dồn. */
function ghiNhan(t: Nhap, st: TrangThai) {
  const ng = nguoiCua({ id: '', luot: 0, ghe: t.ghe, daBu: t.daBu })
  const lechTran = t.ghe.some((g) => !('nguoi' in g))
  for (const p of ng) st.tran[p]++
  for (const p of t.daBu) st.bu[p]++
  for (let i = 0; i < 4; i++) {
    const g = t.ghe[i]
    if (!('nguoi' in g)) continue
    st.rb[g.nguoi] += i % 2 === 0 ? 1 : -1
    if (lechTran && !t.daBu.includes(g.nguoi)) st.lech[g.nguoi]++
    for (let j = i + 1; j < 4; j++) {
      const h = t.ghe[j]
      if ('nguoi' in h) {
        st.chung[g.nguoi][h.nguoi]++
        st.chung[h.nguoi][g.nguoi]++
      }
    }
  }
}

/** Điểm phạt của một cách xếp cả lượt: ít lặp người cùng sân trước, rồi lệch Đỏ/Xanh. */
function chamDiem(tran: Nhap[], st: TrangThai): number {
  let lap = 0
  let mau = 0
  for (const t of tran) {
    const ng = nguoiCua({ id: '', luot: 0, ghe: t.ghe, daBu: t.daBu })
    for (let i = 0; i < ng.length; i++) for (let j = i + 1; j < ng.length; j++) lap += st.chung[ng[i]][ng[j]] ** 2
    t.ghe.forEach((g, i) => {
      if ('nguoi' in g) mau += Math.abs(st.rb[g.nguoi] + (i % 2 === 0 ? 1 : -1))
    })
  }
  return lap * 1000 + mau
}

/** Chọn cặp (đỏ, xanh) sao cho người đang «nợ» Đỏ (rb thấp) ngồi Đỏ. */
function huongCap(a: number, b: number, st: TrangThai): [number, number] {
  return st.rb[a] <= st.rb[b] ? [a, b] : [b, a]
}

/** Chọn người đá bù: ít lần đá bù nhất, rồi ít trận nhất, rồi theo thứ tự trộn; không thuộc `loai`. */
function chonBu(perm: number[], loai: number[], tam: { bu: number[]; tran: number[] }): number {
  let tot = -1
  for (const p of perm) {
    if (loai.includes(p)) continue
    if (tot < 0 || tam.bu[p] < tam.bu[tot] || (tam.bu[p] === tam.bu[tot] && tam.tran[p] < tam.tran[tot])) tot = p
  }
  return tot
}

function xep1v1(perm: number[], ai: boolean, st: TrangThai): Nhap[] {
  const x = gheMay(ai)
  const res: Nhap[] = []
  let dsap = perm
  let cuoi: Nhap | null = null
  if (perm.length % 2 === 1) {
    // Bạn thừa L đá với bạn đá bù B (B đã có trận chính thức ở cặp khác trong lượt).
    const B = chonBu(perm, [], st)
    const L = [...perm].reverse().find((p) => p !== B)!
    dsap = perm.filter((p) => p !== L)
    const [d, xa] = huongCap(L, B, st)
    cuoi = { ghe: [nguoiGhe(d), nguoiGhe(xa), x, x], daBu: [B] }
  }
  for (let i = 0; i < dsap.length; i += 2) {
    const [d, xa] = huongCap(dsap[i], dsap[i + 1], st)
    res.push({ ghe: [nguoiGhe(d), nguoiGhe(xa), x, x], daBu: [] })
  }
  if (cuoi) res.push(cuoi)
  return res
}

function xep2v2(perm: number[], ai: boolean, st: TrangThai): Nhap[] {
  const n = perm.length
  const r = n < 4 ? n : n % 4
  const rank = new Map(perm.map((p, i) => [p, i]))
  const coBu = !ai && n >= 4 // tắt robot máy mà đủ người ⇒ lấp ghế thiếu bằng bạn đá bù
  // Nhóm thiếu người: những bạn ít ở trận lệch nhất (cứng); hoà thì ưu tiên bạn đã đá bù nhiều
  // (vì họ không đá bù được ở trận này), rồi theo thứ tự trộn.
  // Khi coBu, ghế thiếu là bạn đá bù nên lech luôn 0 ⇒ chính bu quyết định thứ tự ở đây.
  const ngan = [...perm]
    .sort((a, b) => st.lech[a] - st.lech[b] || (coBu ? st.bu[b] - st.bu[a] : 0) || rank.get(a)! - rank.get(b)!)
    .slice(0, r)
  const dayDu = perm.filter((p) => !ngan.includes(p))
  const res: Nhap[] = []
  for (let i = 0; i < dayDu.length; i += 4) {
    let [g0, g1, g2, g3] = dayDu.slice(i, i + 4)
    // Hai bạn Đỏ (g0,g2) nên là bên đang «nợ» Đỏ.
    if (st.rb[g0] + st.rb[g2] > st.rb[g1] + st.rb[g3]) [g0, g1, g2, g3] = [g1, g0, g3, g2]
    res.push({ ghe: [nguoiGhe(g0), nguoiGhe(g1), nguoiGhe(g2), nguoiGhe(g3)], daBu: [] })
  }
  if (r > 0) {
    const s = [...ngan].sort((a, b) => st.rb[a] - st.rb[b])
    const tam = { bu: [...st.bu], tran: [...st.tran] }
    const daBu: number[] = []
    const lap = (): GheNoiBo => {
      if (!coBu) return gheMay(ai)
      const b = chonBu(perm, [...ngan, ...daBu], tam)
      daBu.push(b)
      tam.bu[b]++
      tam.tran[b]++
      return nguoiGhe(b)
    }
    let ghe: Ghe4
    // r=3: Đỏ 2 bạn, Xanh 1 bạn + 1 ghế máy; r=2: mỗi bên 1 bạn + 1 ghế máy; r=1: 1 bạn, 3 ghế máy.
    if (r === 3) ghe = [nguoiGhe(s[0]), nguoiGhe(s[2]), nguoiGhe(s[1]), lap()]
    else if (r === 2) {
      const a = lap()
      ghe = [nguoiGhe(s[0]), nguoiGhe(s[1]), a, lap()]
    } else {
      const a = lap()
      const b = lap()
      ghe = [nguoiGhe(s[0]), a, b, lap()]
    }
    res.push({ ghe, daBu })
  }
  return res
}
