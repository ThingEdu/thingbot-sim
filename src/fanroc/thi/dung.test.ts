import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MISSIONS } from '../missions/data.ts'
import { dungNhiemVu, dungLaiTay, diemLan } from './dung.ts'

test('dựng nhiệm vụ lập trình: lấy robot/hộp công cụ/chương trình đầu của cơ sở, đè phần đề', () => {
  const m = dungNhiemVu({ id: 'x-1', n: 1, coSo: 'hinh-vuong', diem: [20, 30, 40], ghiDe: { title: 'Tới giữa sân', goals: [{ type: 'reach', rect: { x0: -0.1, x1: 0.1, z0: -0.1, z1: 0.1 } }], maxTime: 30 } })
  const base = MISSIONS.find((x) => x.id === 'hinh-vuong')!
  assert.equal(m.id, 'x-1'); assert.equal(m.title, 'Tới giữa sân'); assert.equal(m.kind, 'program')
  assert.deepEqual(m.toolbox, base.toolbox); assert.deepEqual(m.robot, base.robot); assert.equal(m.maxTime, 30)
})
test('cơ sở không có ⇒ ném lỗi tiếng Việt', () => assert.throws(() => dungNhiemVu({ id: 'x', n: 1, coSo: 'khong-co', diem: [1, 2, 3], ghiDe: {} }), /Không có nhiệm vụ cơ sở/))
test('dựng lái tay: kind drive, robot + TELEOP của cơ sở, maxTime = phutLuot*60, không điều kiện ⭐ (chấm theo việc)', () => {
  const m = dungLaiTay({ coSo: 'cam-co', start: { x: 0, z: 0, yaw: 0 }, balls: true, phutLuot: 3, soLuot: 3, viec: [] })
  const base = MISSIONS.find((x) => x.id === 'cam-co')!
  assert.equal(m.kind, 'drive'); assert.deepEqual(m.robot, base.robot); assert.deepEqual(m.starter, base.starter); assert.equal(m.maxTime, 180); assert.deepEqual(m.goals, [])
})
test('diemLan: 0 sao ⇒ 0; 2 sao ⇒ phần tử thứ 2', () => { assert.equal(diemLan([20, 30, 40], 0), 0); assert.equal(diemLan([20, 30, 40], 2), 30) })
test('dựng lái tay: mục tiêu + hướng dẫn theo việc của đề, không giữ chữ của nhiệm vụ cơ sở (ngưỡng / núi khác đề)', () => {
  const viec = [{ id: 'cam-co', ten: 'Cắm cờ Núi C', goals: [], cuoiLuot: false, canViecKhac: false, diem: 30 }, { id: 've-xuat-phat', ten: 'Về khu xuất phát', goals: [], cuoiLuot: true, canViecKhac: true, diem: 10 }]
  const m = dungLaiTay({ coSo: 'cam-co', start: { x: 0, z: 0, yaw: 0 }, balls: true, phutLuot: 3, soLuot: 3, viec })
  const base = MISSIONS.find((x) => x.id === 'cam-co')!
  assert.notEqual(m.goal, base.goal)
  assert.match(m.goal, /Cắm cờ Núi C/)
  assert.doesNotMatch(`${m.goal} ${m.guide.join(' ')}`, /Núi A/)
  assert.ok(m.guide.includes('Cắm cờ Núi C · 30 điểm'))
  assert.ok(m.guide.includes('Về khu xuất phát · 10 điểm (chấm lúc hết lượt)'))
})
