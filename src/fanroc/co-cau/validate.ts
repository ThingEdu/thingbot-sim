import type { ModuleDef, NhiemVu } from './types.ts';

/** Danh sách lỗi của module (rỗng = đạt). */
export function validateModule(def: ModuleDef, manifestParts: Record<string, unknown>): string[] {
  const err: string[] = [];
  const partIds = new Set(def.parts.map((p) => p.id));
  for (const p of def.parts) {
    if (!(p.node in manifestParts)) err.push(`part "${p.id}": node "${p.node}" không có trong manifest`);
  }

  // order phủ đủ mọi part đúng một lần; truoc chỉ tới part đã có ở bước trước
  const daCo = new Set<string>();
  for (const [i, b] of def.order.entries()) {
    for (const id of b.parts) {
      if (!partIds.has(id)) err.push(`order[${i}]: part "${id}" không tồn tại`);
      else if (daCo.has(id)) err.push(`order[${i}]: part "${id}" xuất hiện hai lần`);
    }
    for (const t of b.truoc ?? []) {
      if (!daCo.has(t)) err.push(`order[${i}]: truoc "${t}" chưa có ở các bước trước`);
    }
    for (const id of b.parts) daCo.add(id);
  }
  for (const id of partIds) if (!daCo.has(id)) err.push(`part "${id}" thiếu trong order`);

  // khớp
  const jointIds = new Set(def.joints.map((j) => j.id));
  for (const j of def.joints) {
    if (!partIds.has(j.a)) err.push(`khớp "${j.id}": a "${j.a}" không phải part`);
    if (!partIds.has(j.b)) err.push(`khớp "${j.id}": b "${j.b}" không phải part`);
    if (j.drive && !jointIds.has(j.drive.from)) err.push(`khớp "${j.id}": drive.from "${j.drive.from}" không tồn tại`);
  }
  if (!jointIds.has(def.input.joint)) err.push(`input.joint "${def.input.joint}" không tồn tại`);
  for (const r of def.readouts) {
    if (!jointIds.has(r.joint)) err.push(`readout "${r.nhan}": joint "${r.joint}" không tồn tại`);
  }

  // vòng drive
  const byId = new Map(def.joints.map((j) => [j.id, j]));
  for (const j of def.joints) {
    const thang = new Set<string>([j.id]);
    let cur = j.drive?.from;
    while (cur !== undefined) {
      if (thang.has(cur)) { err.push(`vòng drive tại khớp "${j.id}"`); break; }
      thang.add(cur);
      cur = byId.get(cur)?.drive?.from;
    }
  }

  // cây: mỗi part là b của tối đa một khớp, không vòng
  const cha = new Map<string, string>();
  for (const j of def.joints) {
    if (cha.has(j.b)) err.push(`part "${j.b}" là b của nhiều hơn một khớp`);
    else cha.set(j.b, j.a);
  }
  for (const start of cha.keys()) {
    const seen = new Set<string>([start]);
    let cur = cha.get(start);
    while (cur !== undefined) {
      if (seen.has(cur)) { err.push(`vòng khớp tại part "${start}"`); break; }
      seen.add(cur);
      cur = cha.get(cur);
    }
  }
  return [...new Set(err)];
}

/** Lỗi của nhiệm vụ (rỗng = đạt). */
export function validateNhiemVu(nv: NhiemVu, defs: Record<string, ModuleDef>): string[] {
  const err: string[] = [];
  const def = defs[nv.module];
  if (!def) return [`nhiệm vụ "${nv.id}": module "${nv.module}" không tồn tại`];
  const jointIds = new Set(def.joints.map((j) => j.id));
  for (const k of nv.kiemTra) {
    if (k.kieu === 'quayToi' && !jointIds.has(k.joint)) {
      err.push(`nhiệm vụ "${nv.id}": joint "${k.joint}" không có trong ${nv.module}`);
    }
    if (k.kieu === 'chon' && (k.dapAn < 0 || k.dapAn >= k.luaChon.length)) {
      err.push(`nhiệm vụ "${nv.id}": dapAn ngoài lựa chọn`);
    }
  }
  return err;
}
