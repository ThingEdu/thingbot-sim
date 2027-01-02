import test from 'node:test'
import assert from 'node:assert/strict'
import { boDau, nhatKhuVuc, so, theoKhuVuc, type DoiXepHang } from './loc.ts'

const d = (ten: string, khuVuc: string, hang: number | null): DoiXepHang => ({ ten, khuVuc, hang, truong: '', diem: 1, so: 3, tot: [] })
const DS = [d('A', 'Huế', 1), d('B', 'Vinh', 2), d('C', 'Vinh', 2), d('D', 'Huế', 4), d('E', 'Vinh', 5), d('F', 'Cần Thơ', null)]

test('theoKhuVuc: hạng đánh lại trong khu vực, đồng hạng giữ nguyên, chưa đủ trận vẫn chưa có hạng', () => {
  assert.deepEqual(theoKhuVuc(DS, 'Vinh').map((x) => [x.ten, x.hang]), [['B', 1], ['C', 1], ['E', 3]])
  assert.deepEqual(theoKhuVuc(DS, 'Huế').map((x) => [x.ten, x.hang]), [['A', 1], ['D', 2]])
  assert.deepEqual(theoKhuVuc(DS, 'Cần Thơ').map((x) => x.hang), [null])
  assert.equal(theoKhuVuc(DS, null).length, 6)
})
test('nhatKhuVuc: theo thứ tự danh sách, kể đội đồng hạng, bỏ khu vực chưa có đội đủ trận', () => {
  assert.deepEqual(nhatKhuVuc(DS, ['Vinh', 'Cần Thơ', 'Huế']).map((x) => [x.khuVuc, x.doi.map((y) => y.ten)]), [['Vinh', ['B', 'C']], ['Huế', ['A']]])
})
test('boDau, so', () => {
  assert.equal(boDau(' Rồng Đỏ '), 'rong do')
  assert.equal(so(97.5), '97,5')
})
