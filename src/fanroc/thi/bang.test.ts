import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { CHO_CONG_BO_MS, choCongBo, doiChuaXong, dongHang } from './bang.ts'
import type { DongBang, LuotCongKhai } from './types.ts'

const dong = (doiId: string, x: Partial<DongBang> = {}): DongBang => ({
  doiId, ten: `Đội ${doiId}`, truong: 'THCS A', tinh: 'Hà Nội', nv: [null, null], lai: null, tong: 0, luc: 0, trangThai: 'chua-vao', ...x,
})
const luot = (bang: DongBang[], soLuot = 3): LuotCongKhai => ({
  id: 'l1', ten: 'Vòng 1', vung: 'HN', dauThu: false, trangThai: 'dangThi', doi: [], bang,
  de: { ten: 'Đề', lapTrinh: [], laiTay: { viec: [], soLuot, phutLuot: 3 } },
})

describe('dongHang', () => {
  it('hai đội bằng tổng: đội xong sớm (luc nhỏ) xếp trên', () => {
    const r = dongHang(luot([dong('a', { tong: 50, luc: 300 }), dong('b', { tong: 50, luc: 120 }), dong('c', { tong: 70, luc: 900 })]), 0)
    assert.deepEqual(r.map((x) => x.ten), ['Đội c', 'Đội b', 'Đội a'])
    assert.deepEqual(r.map((x) => x.hang), [1, 2, 3])
  })
  it('bằng cả tổng và luc: cùng hạng, hạng kế tiếp nhảy cóc', () => {
    const r = dongHang(luot([dong('a', { tong: 50, luc: 100 }), dong('b', { tong: 50, luc: 100 }), dong('c', { tong: 10, luc: 5 })]), 0)
    assert.deepEqual(r.map((x) => x.hang), [1, 1, 3])
  })
  it('ô nhiệm vụ: điểm + sao, ô trống là –', () => {
    const [x] = dongHang(luot([dong('a', { nv: [{ diem: 40, sao: 3, giay: 10 }, null, { diem: 20, sao: 1, giay: 30 }], tong: 60 })]), 0)
    assert.deepEqual(x!.o, ['40⭐⭐⭐', '–', '20⭐'])
  })
  it('lái tay: điểm (đã dùng/số lượt); chưa có thì –', () => {
    const r = dongHang(luot([dong('a', { lai: { diem: 85, giay: 40, daDung: 2 }, tong: 85 }), dong('b')]), 0)
    assert.equal(r[0]!.lai, '85 (2/3)')
    assert.equal(r[1]!.lai, '–')
  })
  it('trạng thái chữ tiếng Việt, lái kèm lượt k', () => {
    const t = (trangThai: DongBang['trangThai'], k?: number) => dongHang(luot([dong('a', { trangThai, ...(k ? { k } : {}) })]), 0)[0]!.trangThai
    assert.equal(t('chua-vao'), 'chưa vào')
    assert.equal(t('cho'), 'đang chờ')
    assert.equal(t('lap-trinh'), 'đang lập trình')
    assert.equal(t('dang-chay'), 'đang chạy')
    assert.equal(t('dang-lai', 2), 'đang lái (lượt 2)')
    assert.equal(t('xong'), 'xong')
  })
  it('mất kết nối hiện phút:giây tính từ lúc trang thấy mất, ghi ≥', () => {
    const l = luot([dong('a', { trangThai: 'mat-ket-noi' })])
    assert.equal(dongHang(l, 200_000, { a: 75_000 })[0]!.trangThai, 'mất kết nối (≥ 2:05)')
    assert.equal(dongHang(l, 80_000, { a: 75_000 })[0]!.trangThai, 'mất kết nối (≥ 0:05)')
    assert.equal(dongHang(l, 80_000)[0]!.trangThai, 'mất kết nối')
  })
  it('không đổi mảng gốc', () => {
    const b = [dong('a', { tong: 1 }), dong('b', { tong: 9 })]
    dongHang(luot(b), 0)
    assert.deepEqual(b.map((x) => x.doiId), ['a', 'b'])
  })
})

describe('Công bố (BTC)', () => {
  const het = (ketThuc: number, trangThai: LuotCongKhai['trangThai'] = 'dangThi'): LuotCongKhai => ({ ...luot([]), trangThai, batDau: ketThuc - 600_000, ketThuc })
  it('choCongBo: chưa hết giờ ⇒ null; hết giờ +10 s ⇒ còn 50 s; +60 s ⇒ 0; đã công bố ⇒ null', () => {
    assert.equal(choCongBo(het(1_000_000), 999_999), null)
    assert.equal(choCongBo(het(1_000_000), 1_010_000), 50_000)
    assert.equal(choCongBo(het(1_000_000, 'het'), 1_010_000), 50_000)
    assert.equal(choCongBo(het(1_000_000, 'het'), 990_000), 60_000, "máy chủ báo het, đồng hồ trang trễ ⇒ đếm từ ketThuc")
    assert.equal(choCongBo(het(1_000_000), 1_060_000), 0)
    assert.equal(choCongBo(het(1_000_000, 'congBo'), 2_000_000), null)
    assert.equal(choCongBo(luot([]), 2_000_000), null)
    assert.equal(CHO_CONG_BO_MS, 60_000)
  })
  it('doiChuaXong: liệt kê đội mất kết nối / chưa ở trạng thái xong, kèm trạng thái', () => {
    const l = luot([
      dong('a', { trangThai: 'xong' }),
      dong('b', { trangThai: 'mat-ket-noi' }),
      dong('c', { trangThai: 'dang-lai', k: 2 }),
      dong('d', { trangThai: 'chua-vao' }),
    ])
    assert.deepEqual(doiChuaXong(l, 0), ['Đội b (mất kết nối)', 'Đội c (đang lái (lượt 2))', 'Đội d (chưa vào)'])
    assert.deepEqual(doiChuaXong(luot([dong('a', { trangThai: 'xong' })]), 0), [])
  })
})
