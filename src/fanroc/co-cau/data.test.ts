import test from 'node:test';
import assert from 'node:assert/strict';
import manifest from '../../../public/workshop/manifest.json' with { type: 'json' };
import jointsRaw from '../../../scripts/workshop/joints.json' with { type: 'json' };
import { MODULES, NHIEM_VU, ROBOTS7 } from './data.ts';
import { validateModule, validateNhiemVu } from './validate.ts';
import { solve } from './kinematics.ts';
import type { ModuleDef } from './types.ts';

const mf = manifest as unknown as { modules: Record<string, { parts: Record<string, unknown> }> };
const raw = jointsRaw as unknown as Record<string, { id: string; origin: number[]; axis: number[]; limit?: number[]; at?: number; follows?: string; ratio?: number }[]>;
const byId: Record<string, ModuleDef> = Object.fromEntries(MODULES.map((m) => [m.id, m]));
const NHOM: ModuleDef['nhom'][] = ['du', 'du', 'thu', 'thu', 'thu', 'tha', 'tha', 'tha', 'co', 'co'];
const deg = (d: number) => (d * Math.PI) / 180;

test('10 module m01…m10, số 1…10, đúng nhóm việc', () => {
  assert.deepEqual(MODULES.map((m) => m.id), ['m01', 'm02', 'm03', 'm04', 'm05', 'm06', 'm07', 'm08', 'm09', 'm10']);
  assert.deepEqual(MODULES.map((m) => m.so), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(MODULES.map((m) => m.nhom), NHOM);
});

test('mọi module hợp lệ với manifest thật', () => {
  for (const m of MODULES) assert.deepEqual(validateModule(m, mf.modules[m.id].parts), [], m.id);
});

test('mọi lưới trong GLB đều là một chi tiết', () => {
  for (const m of MODULES) {
    assert.deepEqual(m.parts.map((p) => p.node).sort(), Object.keys(mf.modules[m.id].parts).sort(), m.id);
  }
});

// Khác joints.json có chủ đích: m01 móc chạy theo tời (dây), m08 tay quay là đầu vào nên thanh răng theo tay quay.
const DRIVE_RIENG: Record<string, { from: string; ratio: number } | undefined> = {
  'm01.keo': { from: 'quay', ratio: -0.009 },
  'm08.nang': { from: 'quay', ratio: 1 / -71.42857142857143 },
  'm08.quay': undefined,
};

test('khớp chép nguyên từ joints.json; follows/ratio ⇒ drive (trừ m01 keo, m08 đảo)', () => {
  for (const m of MODULES) {
    const r = raw[m.id];
    assert.deepEqual(m.joints.map((j) => j.id), r.map((j) => j.id), m.id);
    for (const [i, j] of m.joints.entries()) {
      const s = r[i];
      const key = `${m.id}.${j.id}`;
      assert.deepEqual(j.origin, s.origin, `${key} origin`);
      assert.deepEqual(j.axis, s.axis, `${key} axis`);
      assert.deepEqual(j.limit, s.limit, `${key} limit`);
      assert.equal(j.at, s.at, `${key} at`);
      const mong = key in DRIVE_RIENG ? DRIVE_RIENG[key] : s.follows ? { from: s.follows, ratio: s.ratio } : undefined;
      assert.deepEqual(j.drive, mong, `${key} drive`);
    }
  }
});

test('đầu vào ở at ⇒ mọi khớp bị dẫn đúng at của nó (tư thế GLB)', () => {
  let n = 0;
  for (const m of MODULES) {
    const inp = m.joints.find((k) => k.id === m.input.joint)!;
    const { values } = solve(m, inp.at ?? 0, { coc: {}, nhaCoc: true });
    for (const j of m.joints) {
      if (!j.drive) continue;
      assert.ok(Math.abs(values[j.id] - (j.at ?? 0)) < 1e-9, `${m.id}.${j.id} = ${values[j.id]}, at ${j.at ?? 0}`);
      n++;
    }
  }
  assert.equal(n, 5);
});

test('m01: quay tời chiều cóc cho phép ⇒ móc đi 9 mm mỗi rad (cuốn dây), chạm giới hạn thì dừng', () => {
  const r1 = solve(byId.m01, 1, { coc: {}, nhaCoc: false }).values;
  assert.ok(Math.abs(r1.keo - (0.045 - 0.009)) < 1e-9);
  // một vòng = 2π·9 mm ≈ 56,5 mm > 45 mm còn lại ⇒ chạm giới hạn 0
  const r2 = solve(byId.m01, 2 * Math.PI, { coc: {}, nhaCoc: false }).values;
  assert.equal(r2.keo, 0);
  // cảnh «Đu xà» của bản 3D: 223° ⇒ móc ≈ 10 mm
  const r3 = solve(byId.m01, deg(223), { coc: {}, nhaCoc: false }).values;
  assert.ok(Math.abs(r3.keo - 0.010) < 0.0005, String(r3.keo));
});

test('tỉ số truyền đúng hình: m08 bánh răng 14 răng mô-đun 2 (r = 14 mm), m09 −1, m10 hình bình hành', () => {
  const j = (m: string, id: string) => byId[m].joints.find((k) => k.id === id)!;
  assert.ok(Math.abs(j('m08', 'nang').drive!.ratio - -0.014) < 1e-12);
  assert.equal(j('m09', 'mo_trai').drive!.ratio, -1);
  assert.equal(j('m10', 'truc_tren_quay').drive!.ratio, 1);
  assert.equal(j('m10', 'giu_thang').drive!.ratio, -1);
  // quay tay quay −80/14 rad ⇒ giỏ lên 80 mm
  const { values } = solve(byId.m08, -0.08 / 0.014, { coc: {}, nhaCoc: false });
  assert.ok(Math.abs(values.nang - 0.08) < 1e-9);
  assert.equal(byId.m08.input.joint, 'quay');
});

test('m06 thùng lật: khớp lat [0, 115°]', () => {
  const lat = byId.m06.joints.find((j) => j.id === 'lat')!;
  assert.ok(Math.abs(lat.limit![0] - 0) < 1e-6 && Math.abs(lat.limit![1] - deg(115)) < 1e-6);
  assert.equal(byId.m06.input.joint, 'lat');
  assert.ok(Math.abs(byId.m06.input.max - deg(115)) < 1e-6);
});

test('đầu vào: một khớp không bị dẫn, khoảng nằm trong giới hạn', () => {
  for (const m of MODULES) {
    const j = m.joints.find((k) => k.id === m.input.joint)!;
    assert.notEqual(j.kind, 'fixed', m.id);
    assert.equal(j.drive, undefined, m.id);
    assert.ok(m.input.min < m.input.max, m.id);
    if (j.limit) assert.ok(m.input.min >= j.limit[0] - 1e-9 && m.input.max <= j.limit[1] + 1e-9, m.id);
    assert.ok(m.input.nhan.length > 0, m.id);
  }
});

test('cóc chỉ ở tay quay tời m01 (+1), giữ khi quay ngược, nhả được', () => {
  const coCoc = MODULES.flatMap((m) => m.joints.filter((j) => j.ratchet).map((j) => `${m.id}.${j.id}:${j.ratchet}`));
  assert.deepEqual(coCoc, ['m01.quay:1']);
  let r = solve(byId.m01, 3, { coc: {}, nhaCoc: false });
  r = solve(byId.m01, 1, r.state);
  assert.equal(r.values.quay, 3);
  r = solve(byId.m01, 1, { ...r.state, nhaCoc: true });
  assert.equal(r.values.quay, 1);
});

test('m01, m02 ghi rõ cỡ học, chưa tới xà 657 mm', () => {
  for (const id of ['m01', 'm02']) assert.ok(byId[id].ghiChu?.includes('657 mm'), id);
});

test('tên, vật liệu, việc trên sân bằng tiếng Việt, không rỗng', () => {
  for (const m of MODULES) {
    assert.ok(m.ten && m.viecTrenSan, m.id);
    for (const p of m.parts) assert.ok(p.ten && p.vatLieu && p.soLuong >= 1 && p.explode.length === 3, `${m.id}.${p.id}`);
    for (const b of m.order) assert.ok(b.viSaoSai.length > 0, `${m.id} order`);
    assert.ok(m.readouts.length >= 1, m.id);
  }
});

test('10 nhiệm vụ, mỗi module đúng một, hợp lệ, có câu chọn', () => {
  assert.equal(NHIEM_VU.length, 10);
  assert.deepEqual(NHIEM_VU.map((n) => n.module).sort(), MODULES.map((m) => m.id));
  assert.equal(new Set(NHIEM_VU.map((n) => n.id)).size, 10);
  for (const n of NHIEM_VU) {
    assert.deepEqual(validateNhiemVu(n, byId), [], n.id);
    assert.ok(n.kiemTra.some((k) => k.kieu === 'chon'), n.id);
    assert.ok(n.buoc.length >= 3 && n.buoc.length <= 4, n.id);
    assert.ok(n.goiY.length >= 1, n.id);
    assert.ok(n.cauHoiLon.endsWith('?'), n.id);
  }
});

test('quayToi tới được trong khoảng đầu vào', () => {
  for (const n of NHIEM_VU) {
    const def = byId[n.module];
    const lo = solve(def, def.input.min, { coc: {}, nhaCoc: true }).values;
    const hi = solve(def, def.input.max, { coc: {}, nhaCoc: true }).values;
    for (const k of n.kiemTra) {
      if (k.kieu !== 'quayToi') continue;
      const [a, b] = [lo[k.joint], hi[k.joint]].sort((x, y) => x - y);
      assert.ok(k.giaTri >= a - 1e-9 && k.giaTri <= b + 1e-9, `${n.id}: ${k.joint}=${k.giaTri} ngoài [${a}, ${b}]`);
    }
  }
});

test('nhiệm vụ m06 quay tới 115°', () => {
  const n = NHIEM_VU.find((x) => x.module === 'm06')!;
  const q = n.kiemTra.find((k) => k.kieu === 'quayToi');
  assert.ok(q && q.kieu === 'quayToi' && q.joint === 'lat' && Math.abs(q.giaTri - deg(115)) < 1e-6);
});

test('10 robot mẫu đúng id, 3 bản Sample đứng đầu, video rỗng hoặc https', () => {
  assert.deepEqual(ROBOTS7.map((r) => r.id), ['sample', 'sampleLeo', 'sampleDaNang', 'pushbot', 'mau1', 'mau2', 'mau3', 'linhCuuHoa', 'nguoiTrongRung', 'leoNui']);
  for (const r of ROBOTS7) {
    assert.ok(r.video === '' || r.video.startsWith('https://'), r.id);
    assert.ok(r.ten && r.manhNhat && r.sucChua && r.nang && r.luuY, r.id);
    assert.ok(Array.isArray(r.modules), r.id);
  }
});

test('nv01: quay tới trước khi móc chạm giới hạn hành trình (không quá hành trình móc)', () => {
  const n = NHIEM_VU.find((x) => x.id === 'nv01')!;
  const q = n.kiemTra.find((k) => k.kieu === 'quayToi');
  assert.ok(q && q.kieu === 'quayToi' && q.joint === 'quay');
  const keo = byId.m01.joints.find((j) => j.id === 'keo')!;
  const truoc = solve(byId.m01, q.giaTri - 0.01, { coc: {}, nhaCoc: false }).values.keo;
  const toi = solve(byId.m01, q.giaTri, { coc: {}, nhaCoc: false }).values.keo;
  assert.ok(toi > keo.limit![0] && toi < truoc, `móc còn chạy ở ${q.giaTri} rad (keo = ${toi})`);
});
