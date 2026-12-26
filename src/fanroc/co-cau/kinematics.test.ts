import test from 'node:test';
import assert from 'node:assert/strict';
import { solve, poseDeltas, apDelta } from './kinematics.ts';
import type { ModuleDef, Joint } from './types.ts';

const mk = (joints: Joint[], parts: string[], input = { joint: 'tay', nhan: 'x', min: 0, max: 2 * Math.PI }): ModuleDef => ({
  id: 'mx', so: 0, ten: 'x', nhom: 'co', viecTrenSan: '', input,
  parts: parts.map((id) => ({ id, ten: id, node: id, vatLieu: '', soLuong: 1, explode: [0, 0, 0] })),
  joints, order: [], readouts: [],
});
const tay: Joint = { id: 'tay', kind: 'revolute', a: 'khung', b: 'truc', origin: [0, 0, 0], axis: [0, 0, 1], limit: [0, 2 * Math.PI] };
const moc: Joint = { id: 'moc', kind: 'slider', a: 'khung', b: 'm', origin: [0, 0, 0], axis: [0, 0, 1], limit: [0, 0.05], drive: { from: 'tay', ratio: 0.01 } };
const S0 = { coc: {}, nhaCoc: true };
const gan = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('drive: input π ⇒ moc ≈ 0,0314', () => {
  const d = mk([tay, moc], ['khung', 'truc', 'm']);
  gan(solve(d, Math.PI, S0).values.moc, 0.0314159265358979);
});
test('input 10π kẹp còn 2π', () => {
  gan(solve(mk([tay, moc], ['khung', 'truc', 'm']), 10 * Math.PI, S0).values.tay, 2 * Math.PI);
});
test('limit của moc kẹp 0,05', () => {
  gan(solve(mk([tay, moc], ['khung', 'truc', 'm']), 2 * Math.PI, S0).values.moc, 0.05);
});
test('input âm ⇒ min', () => {
  gan(solve(mk([tay, moc], ['khung', 'truc', 'm']), -3, S0).values.tay, 0);
});
test('cóc ratchet 1 giữ giá trị khi giảm, nhả thì về 0', () => {
  const d = mk([{ ...tay, ratchet: 1 }, moc], ['khung', 'truc', 'm']);
  let r = solve(d, Math.PI, { coc: {}, nhaCoc: false });
  gan(r.values.tay, Math.PI);
  r = solve(d, 0, r.state);
  gan(r.values.tay, Math.PI);
  gan(r.values.moc, 0.0314159265358979); // lan truyền từ giá trị đã giữ
  r = solve(d, 0, { ...r.state, nhaCoc: true });
  gan(r.values.tay, 0);
});
test('cóc ratchet -1 giữ giá trị nhỏ nhất', () => {
  const d = mk([{ ...tay, ratchet: -1, limit: [-6, 6] }], ['khung', 'truc'], { joint: 'tay', nhan: 'x', min: -6, max: 6 });
  let r = solve(d, -2, { coc: {}, nhaCoc: false });
  r = solve(d, 1, r.state);
  gan(r.values.tay, -2);
});
test('vòng drive ném lỗi', () => {
  const a: Joint = { ...moc, id: 'a', drive: { from: 'b', ratio: 1 } };
  const b: Joint = { ...moc, id: 'b', drive: { from: 'a', ratio: 1 } };
  assert.throws(() => solve(mk([tay, a, b], ['khung', 'truc', 'm']), 1, S0), /vòng drive/);
});

const quanh: Joint = { id: 'q', kind: 'revolute', a: 'khung', b: 'c', origin: [1, 0, 0], axis: [0, 0, 1] };
const co = (id: string, a: string, b: string): Joint => ({ id, kind: 'fixed', a, b, origin: [0, 0, 0], axis: [1, 0, 0] });

test('poseDeltas: quay 90° quanh z qua [1,0,0] đưa [2,0,0] về [1,1,0]', () => {
  const d = mk([quanh], ['khung', 'c']);
  const r = poseDeltas(d, { q: Math.PI / 2 });
  const p = apDelta(r.c, [2, 0, 0]);
  gan(p[0], 1); gan(p[1], 1); gan(p[2], 0);
  assert.deepEqual(r.khung, { pos: [0, 0, 0], quat: [0, 0, 0, 1] });
});
test('poseDeltas: chi tiết cố định cháu đi theo', () => {
  const d = mk([quanh, co('f', 'c', 'g')], ['khung', 'c', 'g']);
  const p = apDelta(poseDeltas(d, { q: Math.PI / 2 }).g, [2, 0, 0]);
  gan(p[0], 1); gan(p[1], 1);
});
test('poseDeltas: slider dịch 0,01·axis', () => {
  const d = mk([{ id: 's', kind: 'slider', a: 'khung', b: 'c', origin: [0, 0, 0], axis: [0, 0, 1] }], ['khung', 'c']);
  const r = poseDeltas(d, { s: 0.01 });
  gan(r.c.pos[2], 0.01); gan(r.c.pos[0], 0);
});
test('poseDeltas: value == at ⇒ đồng nhất', () => {
  const d = mk([{ ...quanh, at: 0.5 }], ['khung', 'c']);
  const r = poseDeltas(d, { q: 0.5 });
  assert.deepEqual(r.c, { pos: [0, 0, 0], quat: [0, 0, 0, 1] });
});
test('poseDeltas: khớp con quay theo trục đã bị cha xoay', () => {
  // cha quay 90° quanh z qua gốc; con quay quanh trục x ban đầu (nay là y) qua gốc
  const cha: Joint = { id: 'p', kind: 'revolute', a: 'khung', b: 'c', origin: [0, 0, 0], axis: [0, 0, 1] };
  const con: Joint = { id: 'k', kind: 'revolute', a: 'c', b: 'd', origin: [0, 0, 0], axis: [1, 0, 0] };
  const r = poseDeltas(mk([cha, con], ['khung', 'c', 'd']), { p: Math.PI / 2, k: Math.PI / 2 });
  // điểm [0,0,1]: cha → [0,0,1]; con quay 90° quanh y (thế giới) → [1,0,0]
  const p = apDelta(r.d, [0, 0, 1]);
  gan(p[0], 1); gan(p[1], 0); gan(p[2], 0);
});
test('drive tương đối: b = at_b + ratio × (from − at_from)', () => {
  const t2: Joint = { ...tay, at: 1 };
  const m2: Joint = { ...moc, at: 0.04, drive: { from: 'tay', ratio: -0.01 } };
  const d = mk([t2, m2], ['khung', 'truc', 'm']);
  gan(solve(d, 1, S0).values.moc, 0.04); // ở tư thế GLB ⇒ đúng at của moc
  gan(solve(d, 3, S0).values.moc, 0.04 - 0.01 * 2);
  gan(solve(d, 6, S0).values.moc, 0); // −0,01 kẹp theo limit [0, 0.05]
});
