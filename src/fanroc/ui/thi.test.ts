import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dongHoText, maNgauNhien, nutLai, viewThi, type TrangThaiThi } from './thi.ts'
import type { DeDaDung, LuotCongKhai } from '../thi/types.ts'

const DOI = { id: 'd1', ten: 'Rồng Lửa', truong: 'THCS A', tinh: 'Hà Nội' }
const luot = (x: Partial<LuotCongKhai> = {}): LuotCongKhai => ({ id: 'l1', ten: 'Khu vực Bắc', vung: 'Bắc', dauThu: false, trangThai: 'cho', doi: [DOI], bang: [], ...x })
const DE: DeDaDung = {
  ten: 'Đội Cứu Hỏa', phut: 30,
  lapTrinh: [
    { id: 'nv1', n: 1, coSo: 'toi-dich', ghiDe: { title: 'Tới đích' }, diem: [10, 20, 40] },
    { id: 'nv2', n: 2, coSo: 'quay-dau', ghiDe: {}, diem: [5, 10, 15] },
  ],
  laiTay: { coSo: 'don-khu-chua-chay', start: { x: 0, z: 0, yaw: 0 }, balls: true, phutLuot: 3, soLuot: 3, viec: [] },
}
const st = (x: Partial<TrangThaiThi> = {}): TrangThaiThi => ({
  buoc: 'phong', loi: null, busy: false, ds: [], doiCuaToi: {}, luot: luot(), doiId: 'd1', de: null,
  the: 'lap-trinh', totMay: [], laiDaDung: 0, cho: 0, ...x,
})

test('phòng chờ: lượt chưa bắt đầu, chưa có đề; conLai tới giờ hẹn theo giờ máy chủ', () => {
  const v = viewThi(st({ luot: luot({ gioHen: 100_000 }) }), 40_000)
  assert.deepEqual(v, { buoc: 'cho', luot: luot({ gioHen: 100_000 }), doiTen: 'Rồng Lửa', conLai: 60_000, loi: null })
})
test('phòng chờ không đặt giờ ⇒ conLai null; quá giờ hẹn mà chưa bấm Bắt đầu ⇒ 0', () => {
  assert.equal((viewThi(st(), 5) as { conLai: number | null }).conLai, null)
  assert.equal((viewThi(st({ luot: luot({ gioHen: 10 }) }), 50) as { conLai: number | null }).conLai, 0)
})
test('lượt chưa bắt đầu nhưng máy đã có đề (đấu thử công khai) ⇒ vẫn phòng chờ', () => {
  assert.equal(viewThi(st({ de: DE }), 0).buoc, 'cho')
})
test('lượt đang thi mà chưa tải được đề ⇒ vẫn phòng chờ (đang tải đề)', () => {
  const v = viewThi(st({ luot: luot({ trangThai: 'dangThi', batDau: 0, ketThuc: 600_000 }) }), 1000)
  assert.equal(v.buoc, 'cho')
  assert.equal((v as { luot: LuotCongKhai }).luot.trangThai, 'dangThi')
})
test('đang thi có đề ⇒ màn thi; conLai = ketThuc − giờ máy chủ; thẻ, lượt lái, hàng chờ đi theo trạng thái', () => {
  const l = luot({ trangThai: 'dangThi', batDau: 0, ketThuc: 600_000 })
  const v = viewThi(st({ luot: l, de: DE, the: 'lai-tay', laiDaDung: 1, cho: 2 }), 100_000)
  assert.equal(v.buoc, 'thi')
  const t = v as Extract<typeof v, { buoc: 'thi' }>
  assert.equal(t.conLai, 500_000); assert.equal(t.the, 'lai-tay'); assert.equal(t.laiDaDung, 1); assert.equal(t.cho, 2); assert.equal(t.de, DE)
})
test('điểm tốt nhất mỗi nhiệm vụ: lấy lớn hơn giữa bảng máy chủ và lần chạy ở máy chưa kịp gửi', () => {
  const l = luot({
    trangThai: 'dangThi', batDau: 0, ketThuc: 600_000,
    bang: [{ doiId: 'd1', ten: 'Rồng Lửa', truong: '', tinh: '', nv: [{ diem: 20, sao: 2, giay: 9 }, null], lai: null, tong: 20, luc: 9, trangThai: 'lap-trinh' }],
  })
  const v = viewThi(st({ luot: l, de: DE, totMay: [10, 15] }), 1) as { tot: (number | null)[] }
  assert.deepEqual(v.tot, [20, 15])
  const v0 = viewThi(st({ luot: luot({ trangThai: 'dangThi', batDau: 0, ketThuc: 9e9 }), de: DE }), 1) as { tot: (number | null)[] }
  assert.deepEqual(v0.tot, [null, null])
})
test('hết giờ theo giờ máy chủ (dù nhịp chưa báo) ⇒ màn hết giờ, còn số mục chưa gửi', () => {
  const l = luot({ trangThai: 'dangThi', batDau: 0, ketThuc: 600_000 })
  assert.deepEqual(viewThi(st({ luot: l, de: DE, cho: 3 }), 600_000), { buoc: 'het', luot: l, cho: 3, loi: null })
  assert.equal(viewThi(st({ luot: luot({ trangThai: 'het', batDau: 0, ketThuc: 600_000 }), de: DE }), 1).buoc, 'het')
  assert.equal(viewThi(st({ luot: luot({ trangThai: 'congBo', batDau: 0, ketThuc: 600_000 }), de: null }), 1).buoc, 'het')
})
test('đăng nhập / chọn đội / máy khác giữ đội đi thẳng ra view', () => {
  assert.deepEqual(viewThi(st({ buoc: 'dang-nhap', loi: 'Sai mật khẩu', busy: true }), 0), { buoc: 'dang-nhap', loi: 'Sai mật khẩu', busy: true })
  const ds = [luot()]
  assert.deepEqual(viewThi(st({ buoc: 'chon', ds, doiCuaToi: { l1: ['d1'] } }), 0), { buoc: 'chon', luot: ds, doiCuaToi: { l1: ['d1'] }, loi: null })
  assert.deepEqual(viewThi(st({ buoc: 'may-khac' }), 0), { buoc: 'may-khac', ten: 'Rồng Lửa' })
})
test('nút lái: đã dùng hết soLuot ⇒ tắt; còn lượt ⇒ "Bắt đầu lượt k" (k đánh số từ 1)', () => {
  const l = luot({ trangThai: 'dangThi', batDau: 0, ketThuc: 600_000 })
  const v = (n: number) => viewThi(st({ luot: l, de: DE, laiDaDung: n }), 1) as Extract<ReturnType<typeof viewThi>, { buoc: 'thi' }>
  assert.deepEqual(nutLai(v(0)), { tat: false, k: 1, nhan: 'Bắt đầu lượt lái 1/3' })
  assert.deepEqual(nutLai(v(2)), { tat: false, k: 3, nhan: 'Bắt đầu lượt lái 3/3' })
  assert.deepEqual(nutLai(v(3)), { tat: true, k: 3, nhan: 'Đã dùng hết 3 lượt lái' })
})
test('nút lái tắt khi còn chưa tới 1 giây thi', () => {
  const l = luot({ trangThai: 'dangThi', batDau: 0, ketThuc: 600_000 })
  const v = viewThi(st({ luot: l, de: DE }), 599_500) as Extract<ReturnType<typeof viewThi>, { buoc: 'thi' }>
  assert.equal(nutLai(v).tat, true)
})
test('dongHoText: mm:ss, có giờ thì h:mm:ss; âm ⇒ 0:00', () => {
  assert.equal(dongHoText(0), '0:00'); assert.equal(dongHoText(61_000), '1:01'); assert.equal(dongHoText(3_725_000), '1:02:05'); assert.equal(dongHoText(-5), '0:00')
  assert.equal(dongHoText(999), '0:01') // làm tròn lên: còn 0,9 s vẫn là còn giờ
})
test('maNgauNhien khớp mã máy chủ nhận /^[a-z0-9]{8,30}$/ và khác nhau', () => {
  const a = maNgauNhien(), b = maNgauNhien()
  assert.match(a, /^[a-z0-9]{8,30}$/); assert.notEqual(a, b)
})
