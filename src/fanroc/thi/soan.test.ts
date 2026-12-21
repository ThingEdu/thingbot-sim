import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { DIEM_LAP_TRINH, DIEM_LAI, goiYDe, deTuForm } from './soan.ts'

describe('goiYDe', () => {
  it('không việc nào gây lưu ý ⇒ rỗng', () => { assert.deepEqual(goiYDe(['don-lua']), []) })
  it('leo thang lái + về xuất phát: một lượt chỉ tính một trong hai', () => {
    assert.ok(goiYDe(['leo-thang-lai', 've-xuat-phat']).join(' ').includes('chỉ ghi điểm một trong hai'))
  })
  it('về xuất phát một mình: chỉ tính khi xong việc khác', () => {
    assert.ok(goiYDe(['ve-xuat-phat']).join(' ').includes('chỉ tính điểm khi đội đã xong một việc khác'))
  })
  it('cắm cờ đi chung dọn lửa / leo thang: khác robot', () => {
    assert.ok(goiYDe(['cam-co', 'don-lua']).join(' ').includes('một robot'))
  })
})

describe('deTuForm', () => {
  it('điểm gợi ý theo brief', () => {
    assert.deepEqual(DIEM_LAP_TRINH['toi-dich'], [20, 30, 40])
    assert.deepEqual(DIEM_LAP_TRINH['quay-dau'], [10, 15, 20])
    assert.deepEqual(DIEM_LAP_TRINH['leo-thang'], [30, 45, 60])
    assert.deepEqual(DIEM_LAI, { 'don-lua': 30, 'cam-co': 40, 'leo-thang-lai': 40, 've-xuat-phat': 10 })
  })
  it('dựng đúng thân gửi máy chủ, giữ thứ tự mẫu lái tay chuẩn', () => {
    const de = deTuForm({ ten: ' Đề 1 ', phut: 60, lapTrinh: [{ mau: 'toi-dich', diem: [20, 30, 40] }], viec: [{ mau: 've-xuat-phat', diem: 10 }, { mau: 'don-lua', diem: 30 }], phutLuot: 3, soLuot: 3 })
    assert.deepEqual(de, {
      ten: 'Đề 1', phut: 60, lapTrinh: [{ mau: 'toi-dich', diem: [20, 30, 40] }],
      laiTay: { viec: [{ mau: 'don-lua', diem: 30 }, { mau: 've-xuat-phat', diem: 10 }], phutLuot: 3, soLuot: 3 },
    })
  })
})
