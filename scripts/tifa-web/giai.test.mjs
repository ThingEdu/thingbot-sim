// Kiểm thử mô hình giải đấu ảo (giai.mjs) — chạy: node --test scripts/tifa-web/giai.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { LoiGiai, taoGiai, datLich, ghiKetQua, congKhai } from './giai.mjs'

const NOW = 1_766_000_000_000
const doiN = (n, tien = 'Đội') => Array.from({ length: n }, (_, i) => ({ ten: `${tien} ${i + 1}`, truong: 'THCS A', tinh: 'Hà Nội' }))
const HOST = { username: 'host1@lang.vn' }

function giaiMau() {
  return taoGiai({
    ten: 'FanRoc Hà Nội', vung: 'Hà Nội', ngay: '2027-01-10',
    bang: [
      { ten: 'Sân Tạ Quang Bửu', host: 'Host1@Lang.vn', doi: doiN(8) },
      { ten: 'Sân Nguyễn Trãi', host: 'host2@lang.vn', doi: doiN(8, 'Nhóm') },
    ],
  }, 'boss', NOW)
}
const lich1 = [
  { id: 't1', luot: 1, do: ['d1', 'd2'], xanh: ['d3', 'd4'] },
  { id: 't2', luot: 1, do: ['d5', 'd6'], xanh: ['d7', 'd8'] },
]
const kq = (maGui, diem = 100) => ({
  maGui, diemTran: diem, heSo: 120,
  doi: { d1: { diem, phat: 0 }, d2: { diem, phat: 0 }, d3: { diem: 50, phat: 10 }, d4: { diem: 50, phat: 10 } },
})
function coLich() { return datLich(giaiMau(), 'b1', HOST, lich1, NOW + 1) }
function loi(fn, http) {
  assert.throws(fn, (e) => e instanceof LoiGiai && e.http === http, `phải ném LoiGiai ${http}`)
}

test('taoGiai: 2 bảng, đội đánh số chung, host chữ thường', () => {
  const g = giaiMau()
  assert.match(g.id, /^[a-z0-9]{10}$/)
  assert.equal(g.trangThai, 'chuan-bi')
  assert.equal(g.tao, 'boss')
  assert.deepEqual(g.bang.map((b) => b.id), ['b1', 'b2'])
  assert.equal(g.bang[1].doi[0].id, 'd9')
  assert.equal(g.bang[0].host, 'host1@lang.vn')
  assert.deepEqual(g.bang[0].tranDau, [])
  assert.deepEqual(g.bang[0].ketQua, {})
  loi(() => taoGiai({ ten: '  ', vung: 'HN', bang: [{ ten: 'S', host: 'h', doi: doiN(8) }] }, 'boss', NOW), 400)
  loi(() => taoGiai({ ten: 'G', vung: 'HN', bang: [{ ten: 'S', host: '', doi: doiN(8) }] }, 'boss', NOW), 400)
  loi(() => taoGiai({ ten: 'G', vung: 'HN', bang: [] }, 'boss', NOW), 400)
})

test('taoGiai: bảng 8–30 đội, giải tối đa 100 đội', () => {
  const bang = (n) => ({ ten: 'S', host: 'h', doi: doiN(n) })
  loi(() => taoGiai({ ten: 'G', vung: 'HN', bang: [bang(7)] }, 'boss', NOW), 400)
  loi(() => taoGiai({ ten: 'G', vung: 'HN', bang: [bang(31)] }, 'boss', NOW), 400)
  loi(() => taoGiai({ ten: 'G', vung: 'HN', bang: [bang(30), bang(30), bang(30), bang(11)] }, 'boss', NOW), 400)
  const g = taoGiai({ ten: 'G', vung: 'HN', bang: [bang(30), bang(30), bang(30), bang(10)] }, 'boss', NOW)
  assert.equal(g.bang.reduce((n, b) => n + b.doi.length, 0), 100)
  assert.equal(taoGiai({ ten: 'G', vung: 'HN', bang: [bang(8)] }, 'boss', NOW).bang[0].doi.length, 8)
})

test('datLich: chỉ host của bảng', () => {
  loi(() => datLich(giaiMau(), 'b1', { username: 'host2@lang.vn' }, lich1, NOW), 403)
  loi(() => datLich(giaiMau(), 'b1', { username: 'boss' }, lich1, NOW), 403)
  loi(() => datLich(giaiMau(), 'b9', HOST, lich1, NOW), 404)
  const g = datLich(giaiMau(), 'b1', { username: 'HOST1@lang.vn' }, lich1, NOW + 5)
  assert.deepEqual(g.bang[0].tranDau, lich1)
  assert.equal(g.bang[0].capNhat, NOW + 5)
})

test('datLich: đội phải thuộc bảng, 4 đội khác nhau', () => {
  loi(() => datLich(giaiMau(), 'b1', HOST, [{ id: 't1', luot: 1, do: ['d1', 'd99'], xanh: ['d3', 'd4'] }], NOW), 400)
  loi(() => datLich(giaiMau(), 'b1', HOST, [{ id: 't1', luot: 1, do: ['d1', 'd9'], xanh: ['d3', 'd4'] }], NOW), 400) // d9 thuộc bảng 2
  loi(() => datLich(giaiMau(), 'b1', HOST, [{ id: 't1', luot: 1, do: ['d1', 'd2'], xanh: ['d1', 'd4'] }], NOW), 400)
  loi(() => datLich(giaiMau(), 'b1', HOST, [lich1[0], { ...lich1[1], id: 't1' }], NOW), 400) // trùng id trận
  loi(() => datLich(giaiMau(), 'b1', HOST, [{ ...lich1[0], luot: 0 }], NOW), 400)
  loi(() => datLich(giaiMau(), 'b1', HOST, 'x', NOW), 400)
})

test('datLich: không đổi/xoá trận đã có kết quả', () => {
  const g = ghiKetQua(coLich(), 'b1', 't1', HOST, kq('a'), NOW + 2)
  loi(() => datLich(g, 'b1', HOST, [lich1[1]], NOW + 3), 409)
  loi(() => datLich(g, 'b1', HOST, [{ ...lich1[0], xanh: ['d3', 'd5'] }, lich1[1]], NOW + 3), 409)
  // giữ nguyên t1, đổi t2 (chưa thi), thêm t3: được
  const g2 = datLich(g, 'b1', HOST, [lich1[0], { ...lich1[1], xanh: ['d7', 'd3'] }, { id: 't3', luot: 2, do: ['d1', 'd8'], xanh: ['d2', 'd7'] }], NOW + 3)
  assert.equal(g2.bang[0].tranDau.length, 3)
})

test('ghiKetQua: đúng 4 đội của trận, số hợp lệ', () => {
  const g = coLich()
  const bo = (sua) => ({ ...kq('a'), ...sua })
  loi(() => ghiKetQua(g, 'b1', 't1', HOST, bo({ doi: { d1: { diem: 1, phat: 0 }, d2: { diem: 1, phat: 0 }, d3: { diem: 1, phat: 0 } } }), NOW), 400)
  loi(() => ghiKetQua(g, 'b1', 't1', HOST, bo({ doi: { ...kq('a').doi, d5: { diem: 1, phat: 0 } } }), NOW), 400)
  loi(() => ghiKetQua(g, 'b1', 't1', HOST, bo({ doi: { ...kq('a').doi, d1: { diem: -1, phat: 0 } } }), NOW), 400)
  loi(() => ghiKetQua(g, 'b1', 't1', HOST, bo({ doi: { ...kq('a').doi, d1: { diem: NaN, phat: 0 } } }), NOW), 400)
  loi(() => ghiKetQua(g, 'b1', 't1', HOST, bo({ heSo: 99 }), NOW), 400)
  loi(() => ghiKetQua(g, 'b1', 't1', HOST, bo({ heSo: 301 }), NOW), 400)
  loi(() => ghiKetQua(g, 'b1', 't1', HOST, bo({ diemTran: 5001 }), NOW), 400)
  loi(() => ghiKetQua(g, 'b1', 't1', HOST, bo({ maGui: '' }), NOW), 400)
  loi(() => ghiKetQua(g, 'b1', 't9', HOST, kq('a'), NOW), 404)
  loi(() => ghiKetQua(g, 'b1', 't1', { username: 'boss' }, kq('a'), NOW), 403)
  loi(() => ghiKetQua(g, 'b1', 't1', { username: 'host2@lang.vn' }, kq('a'), NOW), 403)
  loi(() => ghiKetQua(g, 'b1', 't1', HOST, bo({ diemTran: -5001 }), NOW), 400)
  assert.equal(ghiKetQua(g, 'b1', 't1', HOST, bo({ diemTran: -3 }), NOW).bang[0].ketQua.t1.diemTran, -3) // điểm trận âm được
  const g2 = ghiKetQua(g, 'b1', 't1', HOST, kq('a'), NOW + 9)
  const r = g2.bang[0].ketQua.t1
  assert.equal(r.lanThi, 1)
  assert.equal(r.boi, 'host1@lang.vn')
  assert.equal(r.luc, NOW + 9)
  assert.equal(r.heSo, 120)
  assert.equal(g2.trangThai, 'dang-thi')
})

test('ghiKetQua: thi lại tăng lanThi, giữ lịch sử', () => {
  let g = ghiKetQua(coLich(), 'b1', 't1', HOST, kq('a', 100), NOW + 2)
  g = ghiKetQua(g, 'b1', 't1', HOST, { ...kq('b', 140), ghiChu: 'máy Xanh treo' }, NOW + 3)
  const r = g.bang[0].ketQua.t1
  assert.equal(r.lanThi, 2)
  assert.equal(r.lichSu.length, 1)
  assert.equal(r.lichSu[0].doi.d1.diem, 100)
  assert.equal(r.lichSu[0].lichSu, undefined)
  assert.equal(r.doi.d1.diem, 140)
  assert.equal(r.ghiChu, 'máy Xanh treo')
})

test('ghiKetQua: gửi lại cùng maGui không phải thi lại', () => {
  let g = ghiKetQua(coLich(), 'b1', 't1', HOST, kq('a'), NOW + 2)
  g = ghiKetQua(g, 'b1', 't1', HOST, kq('a'), NOW + 3)
  assert.equal(g.bang[0].ketQua.t1.lanThi, 1)
  assert.equal(g.bang[0].ketQua.t1.luc, NOW + 2)
})

test('congKhai: không lộ tài khoản', () => {
  let g = taoGiai({ ten: 'G', vung: 'HN', bang: [{ ten: 'S', host: 'host1@lang.vn', doi: doiN(8) }] }, 'boss@lang.vn', NOW)
  g = datLich(g, 'b1', HOST, lich1, NOW)
  g = ghiKetQua(g, 'b1', 't1', HOST, kq('a'), NOW)
  g = ghiKetQua(g, 'b1', 't1', HOST, kq('b'), NOW)
  const c = congKhai(g)
  assert.ok(!JSON.stringify(c).includes('@'), JSON.stringify(c))
  assert.equal(c.bang[0].coHost, true)
  assert.equal(c.bang[0].ketQua.t1.lanThi, 2)
  assert.equal(g.bang[0].host, 'host1@lang.vn') // không sửa bản gốc
})

test('thuần: không sửa đầu vào', () => {
  const g0 = giaiMau()
  const truoc = structuredClone(g0)
  const g1 = datLich(g0, 'b1', HOST, lich1, NOW)
  assert.deepEqual(g0, truoc)
  const truoc1 = structuredClone(g1)
  const g2 = ghiKetQua(g1, 'b1', 't1', HOST, kq('a'), NOW)
  assert.deepEqual(g1, truoc1)
  const truoc2 = structuredClone(g2)
  ghiKetQua(g2, 'b1', 't1', HOST, kq('b'), NOW)
  congKhai(g2)
  assert.deepEqual(g2, truoc2)
})
