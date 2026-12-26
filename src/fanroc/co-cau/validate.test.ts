import test from 'node:test';
import assert from 'node:assert/strict';
import { validateModule, validateNhiemVu } from './validate.ts';
import type { ModuleDef, NhiemVu } from './types.ts';

const base = (): ModuleDef => ({
  id: 'm01', so: 1, ten: 'T', nhom: 'co', viecTrenSan: '',
  input: { joint: 'tay', nhan: 'quay', min: 0, max: 6 },
  parts: ['khung', 'truc', 'moc'].map((id) => ({ id, ten: id, node: 'n_' + id, vatLieu: 'pla', soLuong: 1, explode: [0, 0, 0] })),
  joints: [
    { id: 'tay', kind: 'revolute', a: 'khung', b: 'truc', origin: [0, 0, 0], axis: [1, 0, 0] },
    { id: 'keo', kind: 'slider', a: 'khung', b: 'moc', origin: [0, 0, 0], axis: [0, 0, 1], drive: { from: 'tay', ratio: 0.01 } },
  ],
  order: [{ parts: ['khung'], viSaoSai: 'x' }, { parts: ['truc', 'moc'], truoc: ['khung'], viSaoSai: 'y' }],
  readouts: [{ nhan: 'góc', joint: 'tay', donVi: 'deg' }],
});
const manifest = { n_khung: {}, n_truc: {}, n_moc: {} };

test('module hợp lệ ⇒ []', () => assert.deepEqual(validateModule(base(), manifest), []));
test('thiếu node ⇒ lỗi có tên node', () => {
  const e = validateModule(base(), { n_khung: {}, n_truc: {} });
  assert.ok(e.some((s) => s.includes('n_moc')));
});
test('part thiếu trong order', () => {
  const d = base(); d.order[1].parts = ['truc'];
  assert.ok(validateModule(d, manifest).some((s) => s.includes('"moc"') && s.includes('thiếu')));
});
test('part hai lần trong order', () => {
  const d = base(); d.order[1].parts = ['truc', 'moc', 'khung'];
  assert.ok(validateModule(d, manifest).some((s) => s.includes('hai lần')));
});
test('truoc trỏ part chưa có', () => {
  const d = base(); d.order[0].truoc = ['moc'];
  assert.ok(validateModule(d, manifest).some((s) => s.includes('truoc')));
});
test('drive vòng a→b→a', () => {
  const d = base();
  d.joints[0].drive = { from: 'keo', ratio: 1 };
  assert.ok(validateModule(d, manifest).some((s) => s.includes('vòng drive')));
});
test('drive.from / readout / input không tồn tại', () => {
  const d = base();
  d.joints[1].drive = { from: 'ma', ratio: 1 };
  d.readouts[0].joint = 'mb';
  d.input.joint = 'mc';
  const e = validateModule(d, manifest).join('|');
  assert.ok(e.includes('ma') && e.includes('mb') && e.includes('mc'));
});
test('khớp a/b không phải part', () => {
  const d = base(); d.joints[1].b = 'ghost';
  assert.ok(validateModule(d, manifest).some((s) => s.includes('ghost')));
});
test('part là b của hai khớp ⇒ không phải cây', () => {
  const d = base(); d.joints[1].b = 'truc';
  assert.ok(validateModule(d, manifest).some((s) => s.includes('nhiều hơn một khớp')));
});
test('vòng khớp cha-con', () => {
  const d = base();
  d.joints = [
    { id: 'tay', kind: 'revolute', a: 'moc', b: 'truc', origin: [0, 0, 0], axis: [1, 0, 0] },
    { id: 'keo', kind: 'fixed', a: 'truc', b: 'moc', origin: [0, 0, 0], axis: [1, 0, 0] },
  ];
  assert.ok(validateModule(d, manifest).some((s) => s.includes('vòng khớp')));
});

const nv = (j: string): NhiemVu => ({ id: 'nv1', module: 'm01', cauHoiLon: '?', buoc: [], kiemTra: [{ kieu: 'quayToi', joint: j, giaTri: 1 }], goiY: [] });
test('nhiệm vụ trỏ joint không có ⇒ lỗi', () => {
  assert.ok(validateNhiemVu(nv('zzz'), { m01: base() }).some((s) => s.includes('zzz')));
});
test('nhiệm vụ hợp lệ ⇒ []', () => assert.deepEqual(validateNhiemVu(nv('tay'), { m01: base() }), []));
test('nhiệm vụ module không tồn tại', () => assert.equal(validateNhiemVu(nv('tay'), {}).length, 1));
