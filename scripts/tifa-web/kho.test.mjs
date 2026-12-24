// Kiểm thử kho tệp giải đấu — chạy: node --test scripts/tifa-web/kho.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeKho } from './kho.mjs'

const thuMuc = () => mkdtemp(join(tmpdir(), 'kho-giai-'))
const giai = (id, ten = 'G', them = {}) => ({
  id, ten, vung: 'HN', ngay: '', trangThai: 'chuan-bi', tao: 'boss', taoLuc: 1,
  bang: [{ id: 'b1', ten: 'Sân A', host: 'host1@lang.vn', doi: [], tranDau: [], ketQua: {}, capNhat: 1 }], ...them,
})

test('ghi rồi doc ra y hệt', async () => {
  const kho = makeKho(await thuMuc())
  const g = giai('abcdefghij')
  await kho.ghi(g, { boi: 'boss', viec: 'tao' })
  assert.deepEqual(await kho.doc('abcdefghij'), g)
  assert.equal(await kho.doc('zzzzzzzzzz'), null)
})

test('id lạ: doc trả null, ghi ném lỗi', async () => {
  const kho = makeKho(await thuMuc())
  assert.equal(await kho.doc('../x'), null)
  assert.equal(await kho.doc('ABCDEFGHIJ'), null)
  await assert.rejects(kho.ghi(giai('../etc/pas'), { boi: 'x', viec: 'tao' }))
})

test('ghi 25 lần ⇒ bak còn 20 tệp của giải đó', async () => {
  const dir = await thuMuc()
  const kho = makeKho(dir)
  await kho.ghi(giai('bbbbbbbbbb'), { boi: 'x', viec: 'tao' })
  for (let i = 0; i < 25; i++) await kho.ghi(giai('aaaaaaaaaa', `G${i}`), { boi: 'x', viec: 'sua' })
  const bak = await readdir(join(dir, 'bak'))
  assert.equal(bak.filter((f) => f.startsWith('aaaaaaaaaa-')).length, 20)
  assert.equal((await kho.doc('aaaaaaaaaa')).ten, 'G24')
})

test('nhật ký có đủ dòng', async () => {
  const dir = await thuMuc()
  const kho = makeKho(dir)
  await kho.ghi(giai('aaaaaaaaaa'), { boi: 'boss', viec: 'tao' })
  await kho.ghi(giai('aaaaaaaaaa'), { boi: 'host1@lang.vn', viec: 'ket-qua', tranId: 't1', lanThi: 2 })
  const dong = (await readFile(join(dir, 'nhat-ky.jsonl'), 'utf8')).trim().split('\n').map((l) => JSON.parse(l))
  assert.equal(dong.length, 2)
  assert.equal(dong[1].id, 'aaaaaaaaaa')
  assert.equal(dong[1].tranId, 't1')
  assert.equal(dong[1].lanThi, 2)
  assert.equal(typeof dong[1].t, 'number')
})

test('hai ghi song song cùng id ⇒ tệp cuối là JSON hợp lệ của lần ghi sau', async () => {
  const dir = await thuMuc()
  const kho = makeKho(dir)
  await Promise.all([
    kho.ghi(giai('aaaaaaaaaa', 'truoc'), { boi: 'x', viec: 'sua' }),
    kho.ghi(giai('aaaaaaaaaa', 'sau'), { boi: 'x', viec: 'sua' }),
  ])
  const g = JSON.parse(await readFile(join(dir, 'aaaaaaaaaa.json'), 'utf8'))
  assert.equal(g.ten, 'sau')
})

test('danhSach không có trường host', async () => {
  const kho = makeKho(await thuMuc())
  await kho.ghi(giai('aaaaaaaaaa', 'Giải A'), { boi: 'x', viec: 'tao' })
  await kho.ghi(giai('bbbbbbbbbb', 'Giải B'), { boi: 'x', viec: 'tao' })
  const ds = await kho.danhSach()
  assert.deepEqual(ds.map((g) => g.ten).sort(), ['Giải A', 'Giải B'])
  assert.ok(!JSON.stringify(ds).includes('@'))
  assert.deepEqual(Object.keys(ds[0]).sort(), ['id', 'ngay', 'ten', 'trangThai', 'vung'])
})
