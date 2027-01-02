import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dongDoi, ghepDoi } from './sua.ts'

const cu = [
  { id: 'd1', ten: 'Rồng Lửa', truong: 'A', tinh: 'HN' },
  { id: 'd2', ten: 'Sao Mai', truong: 'A', tinh: 'HN' },
  { id: 'd3', ten: 'Cánh Diều', truong: 'A', tinh: 'HN' },
]
const n = (ten: string, truong = 'A') => ({ ten, truong, tinh: 'HN' })

test('ghepDoi: đổi thứ tự giữ đúng mã theo tên', () => {
  assert.deepEqual(ghepDoi(cu, [n('Cánh Diều'), n('Rồng Lửa'), n('Sao Mai')]).map((d) => d.id), ['d3', 'd1', 'd2'])
})

test('ghepDoi: đổi tên lấy mã cũ chưa dùng; sửa trường giữ mã; thêm dòng là đội mới; bớt dòng là bỏ đội', () => {
  const r = ghepDoi(cu, [n('Rồng Lửa', 'B'), n('Sao Mai Mới'), n('Cánh Diều'), n('Hải Âu')])
  assert.deepEqual(r.map((d) => d.id), ['d1', 'd2', 'd3', undefined])
  assert.equal(r[0].truong, 'B')
  assert.deepEqual(ghepDoi(cu, [n('Sao Mai')]).map((d) => d.id), ['d2'])
})

test('ghepDoi: trùng tên hai đội cũ vẫn mỗi dòng một mã', () => {
  const hai = [{ id: 'd1', ten: 'X', truong: '', tinh: '' }, { id: 'd2', ten: 'X', truong: '', tinh: '' }]
  assert.deepEqual(ghepDoi(hai, [n('X'), n('X')]).map((d) => d.id), ['d1', 'd2'])
})

test('dongDoi: một dòng mỗi đội, bỏ ô trống ở cuối', () => {
  assert.equal(dongDoi([n('Rồng Lửa'), { ten: 'Sao Mai', truong: '', tinh: '' }]), 'Rồng Lửa; A; HN\nSao Mai')
  assert.equal(dongDoi([{ ten: 'X', truong: 'A', tinh: '', mentor: 'm@x.vn' }]), 'X; A; ; m@x.vn')
  assert.equal(dongDoi([{ ten: 'X', truong: '', tinh: 'HN' }]), 'X; ; HN', 'trường trống không đẩy tỉnh sang cột trường')
})
