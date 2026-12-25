import { test } from 'node:test'
import assert from 'node:assert/strict'
import { taoGiaiNoiBo, ghiKetQua, type KetQuaTran } from './noi-bo-giai.ts'
import { KHOA_HONG, KHOA_NOI_BO, TOI_DA_GIAI, hopLeGiai, taoIdGiai, taoKhoNoiBo, taoKhoGiuChuaGhi } from './noi-bo-luu.ts'

const fakeKV = () => {
  const m = new Map<string, string>()
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) } }
}
const tao = (id: string, now = 1000) =>
  taoGiaiNoiBo({ ten: 'Giải ' + id, cach: 'lan', kieu: '1v1', ai: { bat: true, muc: 'medium' }, nguoi: ['A', 'B', 'C', 'D'], tranMoiNguoi: 2, seed: 1, id, now })
// id trận lấy từ lịch thật (cùng seed ⇒ ổn định)
const [T1, T2] = tao('xxxxxxxxxx').lich.map((t) => t.id)
const kq = (d: number): Omit<KetQuaTran, 'lanThi'> => ({ ghe: [0, 1, 2, 3].map(() => ({ diem: d, phat: 0 })) as KetQuaTran['ghe'], diemTran: d, heSo: 100, vang: [], luc: 5 })

test('lưu rồi kho mới đọc lại ⇒ deepEqual', () => {
  const kv = fakeKV()
  const g = ghiKetQua(tao('aaaaaaaaaa'), T1, kq(7))
  assert.equal(taoKhoNoiBo(kv).luu(g), true)
  assert.deepEqual(taoKhoNoiBo(kv).ds(), [{ id: g.id, giai: g }])
})

test('một giải bị sửa hỏng ⇒ hong, giải khác nguyên; luu không làm mất mục hỏng', () => {
  const kv = fakeKV()
  const a = tao('aaaaaaaaaa', 1), b = tao('bbbbbbbbbb', 2)
  const k = taoKhoNoiBo(kv)
  k.luu(a); k.luu(b)
  const raw = JSON.parse(kv.m.get(KHOA_NOI_BO)!)
  raw.giai.aaaaaaaaaa = { x: 1 }
  kv.m.set(KHOA_NOI_BO, JSON.stringify(raw))
  assert.deepEqual(taoKhoNoiBo(kv).ds(), [{ id: 'bbbbbbbbbb', giai: b }, { id: 'aaaaaaaaaa', hong: true }])
  assert.equal(taoKhoNoiBo(kv).luu(b), true)
  assert.equal(taoKhoNoiBo(kv).ds().length, 2)
})

test('hopLeGiai bắt các kiểu hỏng', () => {
  const g = tao('aaaaaaaaaa')
  assert.equal(hopLeGiai(g), true)
  assert.equal(hopLeGiai(null), false)
  assert.equal(hopLeGiai({ x: 1 }), false)
  assert.equal(hopLeGiai({ ...g, v: 2 }), false)
  assert.equal(hopLeGiai({ ...g, nguoi: 'abc' }), false)
  assert.equal(hopLeGiai({ ...g, nguoi: [1, 2] }), false)
  assert.equal(hopLeGiai({ ...g, lich: null }), false)
  assert.equal(hopLeGiai({ ...g, lich: [{ id: 'x', luot: 1, ghe: [], daBu: [] }] }), false)
  assert.equal(hopLeGiai({ ...g, ketQua: [] }), false)
  assert.equal(hopLeGiai({ ...g, ketQua: { [T1]: { ghe: [] } } }), false)
  assert.equal(hopLeGiai({ ...g, ai: null }), false)
  assert.equal(hopLeGiai({ ...g, kieu: '3v3' }), false)
  assert.equal(hopLeGiai({ ...g, ketThuc: 'x' }), false)
  assert.equal(hopLeGiai({ ...g, daLuu: { phienBan: 'x' } }), false)
  assert.equal(hopLeGiai(ghiKetQua(g, T1, kq(3))), true)
})

test('setItem ném (đầy) ⇒ luu false, ds vẫn bản trước, giải trong bộ nhớ dùng tiếp', () => {
  const kv = fakeKV()
  const k = taoKhoNoiBo(kv)
  const g1 = ghiKetQua(tao('aaaaaaaaaa'), T1, kq(7))
  assert.equal(k.luu(g1), true)
  const day = { ...kv, setItem: () => { throw new Error('QuotaExceededError') } }
  const k2 = taoKhoNoiBo(day)
  const g2 = ghiKetQua(g1, T2, kq(9)) // vẫn ghi tiếp được trong bộ nhớ
  assert.equal(k2.luu(g2), false)
  assert.deepEqual(k2.ds(), [{ id: g1.id, giai: g1 }])
  assert.equal(k2.xoa(g1.id), false)
  assert.deepEqual(taoKhoNoiBo(kv).ds(), [{ id: g1.id, giai: g1 }])
})

test('đá lại rồi tắt trước khi Lưu ⇒ mở lại vẫn kết quả cũ, không nhân đôi', () => {
  const kv = fakeKV()
  const g1 = ghiKetQua(tao('aaaaaaaaaa'), T1, kq(7))
  taoKhoNoiBo(kv).luu(g1)
  ghiKetQua(g1, T1, kq(99)) // đá lại trong bộ nhớ, KHÔNG lưu
  const doc = taoKhoNoiBo(kv).ds()
  assert.equal(doc.length, 1)
  assert.deepEqual('giai' in doc[0] ? doc[0].giai.ketQua : null, g1.ketQua)
  assert.equal('giai' in doc[0] && doc[0].giai.ketQua[T1].lanThi, 1)
})

test('20 giải + giải thứ 21 ⇒ false, daDay; sửa giải đã có vẫn lưu được; xoa mở chỗ', () => {
  const kv = fakeKV()
  const k = taoKhoNoiBo(kv)
  const id = (i: number) => String(i).padStart(10, 'a')
  for (let i = 0; i < TOI_DA_GIAI; i++) assert.equal(k.luu(tao(id(i), i)), true)
  assert.equal(k.daDay(), true)
  assert.equal(k.luu(tao('zzzzzzzzzz')), false)
  assert.equal(k.ds().length, TOI_DA_GIAI)
  assert.equal(k.luu(ghiKetQua(tao(id(3), 3), T1, kq(1))), true)
  assert.equal(k.xoa(id(0)), true)
  assert.equal(k.daDay(), false)
  assert.equal(k.xoa('khongco0000'), false)
})

test('kv null / JSON hỏng cả khoá / getItem ném ⇒ không ném', () => {
  const k0 = taoKhoNoiBo(null)
  assert.deepEqual(k0.ds(), [])
  assert.equal(k0.luu(tao('aaaaaaaaaa')), false)
  assert.equal(k0.xoa('aaaaaaaaaa'), false)
  assert.equal(k0.daDay(), false)
  const kv = fakeKV()
  kv.m.set(KHOA_NOI_BO, '{không phải json')
  assert.deepEqual(taoKhoNoiBo(kv).ds(), [])
  assert.equal(taoKhoNoiBo(kv).luu(tao('aaaaaaaaaa')), true) // khoá hỏng toàn bộ: ghi đè
  assert.equal(taoKhoNoiBo(kv).ds().length, 1)
  const bad = { getItem: () => { throw new Error('chặn') }, setItem: () => {} }
  assert.deepEqual(taoKhoNoiBo(bad).ds(), [])
})

test('ds: mới nhất trước, hong cuối', () => {
  const kv = fakeKV()
  const k = taoKhoNoiBo(kv)
  k.luu(tao('aaaaaaaaaa', 1)); k.luu(tao('bbbbbbbbbb', 3)); k.luu(tao('cccccccccc', 2))
  const raw = JSON.parse(kv.m.get(KHOA_NOI_BO)!)
  raw.giai.bbbbbbbbbb = 5
  kv.m.set(KHOA_NOI_BO, JSON.stringify(raw))
  assert.deepEqual(taoKhoNoiBo(kv).ds().map((m) => m.id), ['cccccccccc', 'aaaaaaaaaa', 'bbbbbbbbbb'])
})

test('taoIdGiai khớp /^[a-z0-9]{10}$/', () => {
  assert.match(taoIdGiai(), /^[a-z0-9]{10}$/)
  assert.match(taoIdGiai(() => 0.999999), /^[a-z0-9]{10}$/)
  assert.match(taoIdGiai(() => 0), /^[a-z0-9]{10}$/)
})

test('khoá hỏng JSON / v≠1: sao lưu sang .hong trước khi ghi đè; không đè bản sao lưu cũ', () => {
  for (const rau of ['{không phải json', JSON.stringify({ v: 2, giai: { x: 1 } })]) {
    const kv = fakeKV()
    kv.m.set(KHOA_NOI_BO, rau)
    assert.deepEqual(taoKhoNoiBo(kv).ds(), [])
    assert.equal(taoKhoNoiBo(kv).luu(tao('aaaaaaaaaa')), true)
    assert.equal(kv.m.get(KHOA_HONG), rau)
    assert.equal(taoKhoNoiBo(kv).ds().length, 1)
  }
  const kv = fakeKV()
  kv.m.set(KHOA_NOI_BO, 'rác mới'); kv.m.set(KHOA_HONG, 'bản cũ')
  assert.equal(taoKhoNoiBo(kv).luu(tao('aaaaaaaaaa')), true)
  assert.equal(kv.m.get(KHOA_HONG), 'bản cũ')
})

test('sao lưu lỗi ⇒ luu false, không ghi đè khoá hỏng', () => {
  const kv = fakeKV()
  kv.m.set(KHOA_NOI_BO, '{rác')
  const k = taoKhoNoiBo({ getItem: kv.getItem, setItem: (key: string, v: string) => { if (key === KHOA_HONG) throw new Error('đầy'); kv.setItem(key, v) } })
  assert.equal(k.luu(tao('aaaaaaaaaa')), false)
  assert.equal(kv.m.get(KHOA_NOI_BO), '{rác')
})

test('xoa("constructor") / id nguyên mẫu ⇒ false; khoá ≠ id trong giải ⇒ hong', () => {
  const kv = fakeKV()
  const k = taoKhoNoiBo(kv)
  k.luu(tao('aaaaaaaaaa'))
  assert.equal(k.xoa('constructor'), false)
  assert.equal(k.xoa('toString'), false)
  assert.equal(k.ds().length, 1)
  const raw = JSON.parse(kv.m.get(KHOA_NOI_BO)!)
  raw.giai.bbbbbbbbbb = raw.giai.aaaaaaaaaa // khoá b nhưng giai.id = a
  kv.m.set(KHOA_NOI_BO, JSON.stringify(raw))
  assert.deepEqual(taoKhoNoiBo(kv).ds().map((m) => 'hong' in m ? m.id + '!' : m.id), ['aaaaaaaaaa', 'bbbbbbbbbb!'])
})

test('taoKhoGiuChuaGhi: ghi lỗi ⇒ bản trong bộ nhớ thắng bản cũ trên máy (ds, tim) cho tới lần ghi được', () => {
  const kv = fakeKV()
  let hong = false
  const kvHong = { getItem: kv.getItem, setItem: (k: string, v: string) => { if (hong) throw new Error('quota'); kv.setItem(k, v) } }
  const k = taoKhoGiuChuaGhi(taoKhoNoiBo(kvHong))
  const g0 = tao('aaaaaaaaaa')
  assert.equal(k.luu(g0), true)
  hong = true
  const g1 = ghiKetQua(g0, T1, kq(9))
  assert.equal(k.luu(g1), false)
  assert.equal(k.chuaGhi(g0.id), true)
  // «Về danh sách» rồi mở lại: vẫn là bản có kết quả trận T1
  assert.deepEqual(k.tim(g0.id), g1)
  assert.deepEqual(k.ds(), [{ id: g0.id, giai: g1 }])
  // Giải mới chưa ghi được cũng hiện trong danh sách (mới nhất trước)
  const b = tao('bbbbbbbbbb', 2000)
  assert.equal(k.luu(b), false)
  assert.deepEqual(k.ds().map((m) => m.id), ['bbbbbbbbbb', 'aaaaaaaaaa'])
  // Máy ghi lại được: lần thay đổi kế tiếp ghi xuống, hết cờ chưa ghi
  hong = false
  const g2 = ghiKetQua(g1, T2, kq(4))
  assert.equal(k.luu(g2), true)
  assert.equal(k.chuaGhi(g0.id), false)
  assert.deepEqual(taoKhoNoiBo(kv).ds().find((m) => m.id === g0.id), { id: g0.id, giai: g2 })
  // Xoá giải chỉ có trong bộ nhớ ⇒ biến khỏi danh sách
  k.xoa('bbbbbbbbbb')
  assert.deepEqual(k.ds().map((m) => m.id), ['aaaaaaaaaa'])
  assert.equal(k.tim('bbbbbbbbbb'), null)
})
