import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DongHo } from './gio.ts'

test('đồng hồ máy chậm 5 phút: bayGio ≈ giờ máy chủ (sai ≤ nửa vòng đi-về)', () => {
  const d = new DongHo()
  d.dat(1_000_300_000, 1_000_000_000, 1_000_000_200)
  assert.ok(Math.abs(d.bayGio(1_000_000_200) - 1_000_300_100) <= 100)
})

test('giữ mẫu có vòng đi-về nhỏ nhất trong 8 mẫu gần nhất', () => {
  const d = new DongHo()
  d.dat(1000, 0, 2) // lệch 999, rtt 2
  d.dat(2500, 0, 1000) // lệch 2000, rtt 1000 (tệ hơn, không coi là nhảy giờ)
  assert.equal(d.bayGio(0), 999)
  for (let i = 0; i < 8; i++) d.dat(2000, 0, 500) // đẩy mẫu tốt ra khỏi 8 mẫu gần nhất
  assert.equal(d.bayGio(0), 1750)
})

test('chưa có mẫu: bayGio = giờ máy', () => {
  assert.equal(new DongHo().bayGio(123), 123)
})

test('đồng hồ máy nhảy (lệch mới khác ước lượng > 2 s): bỏ mẫu cũ, dùng ngay mẫu mới', () => {
  const d = new DongHo()
  d.dat(1000, 0, 2) // lệch 999, rtt 2 (mẫu tốt)
  d.dat(61_000, 0, 500) // máy lùi 1 phút: lệch 60 750, rtt 500 — vẫn phải theo mẫu mới
  assert.equal(d.bayGio(0), 60_750)
  d.dat(61_000, 0, 1000) // lệch 60 500 (≤ 2 s so với ước lượng) ⇒ giữ mẫu rtt nhỏ hơn
  assert.equal(d.bayGio(0), 60_750)
})
