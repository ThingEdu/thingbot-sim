import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NhatKyMang, tenTep } from './nhat-ky.ts'

test('nhật ký mạng: mỗi giây một dòng, ghi lúc hình đứng, rời cửa sổ, đổi đường; tệp không có tên đội hay địa chỉ', () => {
  const k = new NhatKyMang('khach', 0)
  k.docMay({ cpu: 41.6, ram_mb: 5000, tong_mb: 8000 })
  for (let i = 1; i <= 300; i++) {
    const now = (i * 1000) / 60
    const an = i > 120 && i <= 180
    if (!an) k.veXong(now)
    if (i % 2 === 0 && !(i > 200 && i < 224)) k.nhanAnh(now)
    k.nhip(now, { t: i / 60, an, ping: 30, duong: i < 240 ? 'thang' : 'turn', bao: null, cho: i > 210 && i < 224, tre: 0.05 })
  }
  assert.equal(k.dong.length, 5)
  assert.equal(k.dong[0].fps, 60)
  assert.equal(k.dong[0].nhan, 30)
  assert.equal(k.dong[2].an, true)
  assert.ok(k.dong[3].nhanLau! > 380 && k.dong[3].veLau < 20, 'giờ ẩn không tính là vẽ chậm')
  const t = k.tomTat()
  assert.equal(t.soLanHinhDung, 1)
  assert.equal(t.giayRoiCuaSo, 1)
  assert.deepEqual(t.duong, ['thang', 'turn'])
  assert.equal(t.cpuTrungBinh, 42)
  assert.deepEqual(k.suKien.map((e) => e.viec), ['đường nối: thang', 'rời cửa sổ TiFa', 'quay lại cửa sổ TiFa', 'đường nối: turn'])
  const f = JSON.parse(new TextDecoder().decode(k.tep({ app: '0.9.11' })))
  assert.equal(f.may.app, '0.9.11')
  assert.equal(f.dong.length, 5)
  assert.equal(tenTep('chu', new Date(2027, 0, 2, 20, 4)), 'tifa-mang-chu-20270102-2004.json')
})
