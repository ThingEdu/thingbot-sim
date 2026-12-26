// Bộ giải động học thuần (không three.js). Quaternion [x,y,z,w].
import type { ModuleDef, Joint, TrangThaiCoc, Vec3 } from './types.ts';

const kep = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Giải giá trị khớp từ input. `values` chứa giá trị TUYỆT ĐỐI của các khớp
 * revolute/slider (khớp `fixed` không có trong `values`). Khớp không bị dẫn
 * và không phải input giữ giá trị `at` (mặc định 0).
 * Thứ tự: kẹp input theo [min,max] → kẹp `limit` → cóc → lan truyền `drive`.
 * `drive` tính tương đối so với tư thế GLB: b = at_b + ratio × (from − at_from).
 * Cóc (`ratchet`): khi `nhaCoc=false`, giữ giá trị lớn nhất theo dấu (lưu trong state.coc).
 */
export function solve(
  def: ModuleDef,
  input: number,
  state: TrangThaiCoc,
): { values: Record<string, number>; state: TrangThaiCoc } {
  const coc = { ...state.coc };
  const values: Record<string, number> = {};
  const byId = new Map<string, Joint>();
  for (const j of def.joints) if (j.kind !== 'fixed') byId.set(j.id, j);

  const finish = (j: Joint, raw: number): number => {
    let v = raw;
    if (j.limit) v = kep(v, j.limit[0], j.limit[1]);
    if (j.ratchet) {
      if (state.nhaCoc) {
        coc[j.id] = v;
      } else {
        const giu = coc[j.id];
        if (giu !== undefined && j.ratchet * v < j.ratchet * giu) v = giu;
        coc[j.id] = v;
      }
    }
    return v;
  };

  const dangTinh = new Set<string>();
  const tinh = (id: string): number => {
    if (id in values) return values[id];
    const j = byId.get(id);
    if (!j) return 0;
    if (dangTinh.has(id)) throw new Error(`vòng drive tại khớp "${id}"`);
    dangTinh.add(id);
    let raw: number;
    if (id === def.input.joint) raw = kep(input, def.input.min, def.input.max);
    else if (j.drive) {
      const from = byId.get(j.drive.from);
      raw = (j.at ?? 0) + j.drive.ratio * (tinh(j.drive.from) - (from?.at ?? 0));
    }
    else raw = j.at ?? 0;
    dangTinh.delete(id);
    return (values[id] = finish(j, raw));
  };
  for (const id of byId.keys()) tinh(id);
  return { values, state: { coc, nhaCoc: state.nhaCoc } };
}

// ---------- Phép biến đổi cứng (thuần) ----------
export type Quat = [number, number, number, number];
export interface Delta { pos: Vec3; quat: Quat }

const quatNhan = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
function quatXoayVec(q: Quat, v: Vec3): Vec3 {
  // v' = v + 2w(u×v) + 2u×(u×v)
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [
    v[0] + w * tx + (y * tz - z * ty),
    v[1] + w * ty + (z * tx - x * tz),
    v[2] + w * tz + (x * ty - y * tx),
  ];
}
const tru = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cong = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const chuanHoa = (a: Vec3): Vec3 => {
  const n = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
const dongNhat = (): Delta => ({ pos: [0, 0, 0], quat: [0, 0, 0, 1] });
/** điểm p sau biến đổi d: q·p + pos */
export const apDelta = (d: Delta, p: Vec3): Vec3 => cong(quatXoayVec(d.quat, p), d.pos);

/**
 * Với mỗi chi tiết: biến đổi cứng áp LÊN TRÊN tư thế GLB (p' = quat·p + pos, p ở khung đã lắp).
 * `values` là giá trị tuyệt đối khớp; khớp thiếu trong `values` coi như bằng `at` (không dịch).
 * Revolute: xoay cả cây con (value−at) quanh trục qua origin; slider: tịnh tiến (value−at)·axis;
 * fixed: chuyển tiếp delta của cha. Origin/axis của khớp được đưa qua delta của cha trước.
 */
export function poseDeltas(def: ModuleDef, values: Record<string, number>): Record<string, Delta> {
  const out: Record<string, Delta> = {};
  const conCua = new Map<string, Joint[]>();
  const laCon = new Set<string>();
  for (const j of def.joints) {
    laCon.add(j.b);
    (conCua.get(j.a) ?? conCua.set(j.a, []).get(j.a)!).push(j);
  }
  const duyet = (id: string, d: Delta) => {
    out[id] = d;
    for (const j of conCua.get(id) ?? []) {
      let dc = d;
      if (j.kind !== 'fixed') {
        const x = (values[j.id] ?? j.at ?? 0) - (j.at ?? 0);
        const truc = chuanHoa(quatXoayVec(d.quat, j.axis));
        if (j.kind === 'revolute') {
          const goc = chuanHoa(truc);
          const s = Math.sin(x / 2);
          const qr: Quat = [goc[0] * s, goc[1] * s, goc[2] * s, Math.cos(x / 2)];
          const o = apDelta(d, j.origin);
          // R quanh o: p' = qr·(p−o)+o ; sau đó áp delta cha: p'' = qr·p' ... (cha áp trước)
          // delta con = (xoay quanh o') ∘ d, với o' = d(origin)
          const q = quatNhan(qr, d.quat);
          const pos = cong(quatXoayVec(qr, tru(d.pos, o)), o);
          dc = { pos, quat: q };
        } else {
          const t: Vec3 = [truc[0] * x, truc[1] * x, truc[2] * x];
          dc = { pos: cong(d.pos, t), quat: d.quat };
        }
      }
      duyet(j.b, dc);
    }
  };
  const ids = new Set(def.parts.map((p) => p.id));
  for (const j of def.joints) { ids.add(j.a); ids.add(j.b); }
  for (const id of ids) if (!laCon.has(id)) duyet(id, dongNhat());
  return out;
}
