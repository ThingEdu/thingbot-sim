import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chayTrenHost, gheChay, ketQuaTheoLich, kiemSoBan, nhanGhe, tenGheThat, tenPhongNoiBo, viTriGhe } from './noi-bo.ts'
import { taoGiaiNoiBo, type GiaiNoiBo } from '../giai/noi-bo-giai.ts'
import type { TranNoiBo } from '../giai/noi-bo.ts'

const tao = (o: Partial<Parameters<typeof taoGiaiNoiBo>[0]> = {}): GiaiNoiBo =>
  taoGiaiNoiBo({ ten: 'G', cach: 'lan', kieu: '2v2', ai: { bat: true, muc: 'hard' }, nguoi: ['An', 'Bình', 'Cúc', 'Dũng', 'Em'], tranMoiNguoi: 1, seed: 1, id: 'abcdefghij', now: 1, ...o })
const tran = (ghe: TranNoiBo['ghe'], daBu: number[] = []): TranNoiBo => ({ id: 't1-1', luot: 1, ghe, daBu })
const N = (nguoi: number) => ({ nguoi })
const T2V2 = tran([N(0), N(1), N(2), N(3)])

test('nhanGhe: người, robot máy theo mức, ghế trống, đá bù', () => {
  const g = tao()
  const t = tran([N(0), { ai: true }, { trong: true }, N(1)], [1])
  assert.equal(nhanGhe(g, t, 0), 'An')
  assert.equal(nhanGhe(g, t, 1), '🤖 Robot máy · Khó')
  assert.equal(nhanGhe(g, t, 2), '—')
  assert.equal(nhanGhe(g, t, 3), 'Bình (đá bù)')
})

test('kiemSoBan: 2v2 cần 2 bạn ở mỗi máy', () => {
  const g = tao()
  assert.equal(kiemSoBan(g, T2V2, [0, 1, 2, 3], 2, 2), null)
  assert.equal(kiemSoBan(g, T2V2, [0, 1, 2, 3], 2, 1), 'Trận này máy trạm cần 2 bạn — vào ⚙ › Hai bạn chơi')
  assert.equal(kiemSoBan(g, T2V2, [0, 1, 2, 3], 1, 2), 'Trận này máy Host cần 2 bạn — vào ⚙ › Hai bạn chơi')
})

test('kiemSoBan: vắng 1 bạn Xanh ⇒ máy trạm cần 1; chưa có máy trạm ⇒ null', () => {
  const g = tao()
  assert.equal(kiemSoBan(g, T2V2, [0, 1, 2], 2, 2), 'Trận này máy trạm cần 1 bạn — vào ⚙ › tắt Hai bạn chơi')
  assert.equal(kiemSoBan(g, T2V2, [0, 1, 2], 2, 1), null)
  assert.equal(kiemSoBan(g, T2V2, [0, 1, 2, 3], 2, null), null)
  assert.equal(kiemSoBan(g, tran([N(0), N(1), { ai: true }, { ai: true }]), [0, 1], 2, 1), 'Trận này máy Host cần 1 bạn — vào ⚙ › tắt Hai bạn chơi')
})

test('kiemSoBan: không còn bạn Xanh ⇒ không đòi máy trạm', () => {
  const g = tao()
  const t = tran([N(0), { ai: true }, { ai: true }, { ai: true }])
  assert.equal(kiemSoBan(g, t, [0], 1, 2), null)
  assert.equal(kiemSoBan(g, t, [0], 1, 1), null)
})

test('chayTrenHost', () => {
  const g = tao()
  assert.equal(chayTrenHost(g, tran([N(0), { ai: true }, { ai: true }, { ai: true }]), [0]), true) // 2v2 r=1
  assert.equal(chayTrenHost(g, T2V2, [0, 1, 2]), false)
  assert.equal(chayTrenHost(g, T2V2, [0, 2]), true) // cả hai bạn Xanh vắng
  const g1 = tao({ kieu: '1v1' })
  const t1 = tran([N(0), N(1), { ai: true }, { ai: true }])
  assert.equal(chayTrenHost(g1, t1, [0]), true) // bạn Xanh vắng
  assert.equal(chayTrenHost(g1, t1, [0, 1]), false)
  assert.equal(chayTrenHost(tao({ cach: 'mot-may', kieu: '1v1' }), t1, [0]), false)
  assert.equal(chayTrenHost(tao({ cach: 'mot-may', kieu: '1v1' }), t1, [0, 1]), false)
})

// ---- Ghế thật ⇄ ghế lịch (dồn bạn có mặt lên ô đầu ở LAN) và kết quả theo lịch ----
/** Kết quả giả theo ghế thật: ghế thật i được 100 + 10·i điểm, phạt i. */
const THAT = [0, 1, 2, 3].map((i) => ({ diem: 100 + 10 * i, phat: i }))
const AI = { ai: true } as const
/** Ghế lịch k nhận đúng ghế thật v.indexOf(k); bạn vắng 0 / 0. */
function kiemKetQua(t: TranNoiBo, coMat: number[], tren: 'mot-may' | 'lan') {
  const v = viTriGhe(t, coMat, tren)
  const kq = ketQuaTheoLich(t, coMat, tren, THAT, 200, 120, 5)
  for (let k = 0; k < 4; k++) {
    const x = t.ghe[k]
    const vang = 'nguoi' in x && !coMat.includes(x.nguoi)
    assert.deepEqual(kq.ghe[k], vang ? { diem: 0, phat: 0 } : THAT[v.indexOf(k)], `ghế lịch ${k}`)
  }
  assert.deepEqual(kq.vang, t.ghe.flatMap((x) => ('nguoi' in x && !coMat.includes(x.nguoi) ? [x.nguoi] : [])))
  assert.equal(kq.diemTran, 200)
  assert.equal(kq.heSo, 120)
  return { v, kq }
}

test('LAN 2v2: Đỏ0 vắng, Đỏ1 có mặt ⇒ Đỏ1 lên ghế thật 0 (bạn 0 của Host); ghế lịch 2 nhận điểm ghế thật 0, bạn vắng 0', () => {
  const t = tran([N(0), N(1), N(2), N(3)])
  const coMat = [1, 2, 3]
  const { v, kq } = kiemKetQua(t, coMat, 'lan')
  assert.deepEqual(v, [2, 1, 0, 3])
  assert.deepEqual(gheChay(t, coMat, 'lan'), [{ kind: 'nguoi', p: 0 }, { kind: 'nguoi', p: 0 }, { kind: 'trong' }, { kind: 'nguoi', p: 1 }])
  assert.deepEqual(kq.ghe[2], { diem: 100, phat: 0 })
  assert.deepEqual(kq.ghe[0], { diem: 0, phat: 0 })
  assert.equal(tenGheThat(tao(), t, coMat, 0, 'lan'), 'Cúc')
  assert.equal(tenGheThat(tao(), t, coMat, 2, 'lan'), 'An (vắng)')
})

test('LAN 2v2: Xanh0 robot máy, Xanh1 có mặt ⇒ Xanh1 lên ghế thật 1 (bạn 0 của máy trạm), robot máy sang ghế thật 3', () => {
  const t = tran([N(0), AI, N(2), N(3)])
  const coMat = [0, 2, 3]
  const { v, kq } = kiemKetQua(t, coMat, 'lan')
  assert.deepEqual(v, [0, 3, 2, 1])
  assert.deepEqual(gheChay(t, coMat, 'lan'), [{ kind: 'nguoi', p: 0 }, { kind: 'nguoi', p: 0 }, { kind: 'nguoi', p: 1 }, { kind: 'ai' }])
  assert.deepEqual(kq.ghe[3], { diem: 110, phat: 1 })
  assert.deepEqual(kq.ghe[1], { diem: 130, phat: 3 })
})

test('LAN 2v2: cả hai liên minh đổi chỗ (Đỏ0, Xanh0 vắng)', () => {
  const t = tran([N(0), N(1), N(2), N(3)])
  const coMat = [2, 3]
  const { v, kq } = kiemKetQua(t, coMat, 'lan')
  assert.deepEqual(v, [2, 3, 0, 1])
  assert.deepEqual(kq.ghe, [{ diem: 0, phat: 0 }, { diem: 0, phat: 0 }, { diem: 100, phat: 0 }, { diem: 110, phat: 1 }])
  assert.deepEqual(kq.vang, [0, 1])
})

test('Một máy 1v1: Đỏ0 vắng ⇒ ghế như lịch, bạn có mặt (Xanh0) là bạn 0 của máy, ghế Đỏ0 trống, điểm theo đúng ghế', () => {
  const t = tran([N(0), N(1), AI, AI])
  const coMat = [1]
  const { v, kq } = kiemKetQua(t, coMat, 'mot-may')
  assert.deepEqual(v, [0, 1, 2, 3])
  assert.deepEqual(gheChay(t, coMat, 'mot-may'), [{ kind: 'trong' }, { kind: 'nguoi', p: 0 }, { kind: 'ai' }, { kind: 'ai' }])
  assert.deepEqual(kq.ghe[1], { diem: 110, phat: 1 })
  assert.deepEqual(kq.ghe[0], { diem: 0, phat: 0 })
})

test('LAN mà bên Xanh không còn ai (chạy trên Host, tren mot-may): ghế như lịch, hai bạn Đỏ là bạn 0 / 1 của Host', () => {
  const g = tao()
  const t = tran([N(0), N(1), N(2), AI])
  const coMat = [0, 2]
  assert.equal(chayTrenHost(g, t, coMat), true)
  const { v, kq } = kiemKetQua(t, coMat, 'mot-may')
  assert.deepEqual(v, [0, 1, 2, 3])
  assert.deepEqual(gheChay(t, coMat, 'mot-may'), [{ kind: 'nguoi', p: 0 }, { kind: 'trong' }, { kind: 'nguoi', p: 1 }, { kind: 'ai' }])
  assert.deepEqual(kq.ghe[2], { diem: 120, phat: 2 })
  assert.deepEqual(kq.vang, [1])
})

test('tenPhongNoiBo: tên ngắn giữ nguyên; tên 60 ký tự rút gọn «…» để cả chuỗi ≤ 40 ký tự (đèn hiệu LAN cắt ở 40) và còn « · Trận n»', () => {
  assert.equal(tenPhongNoiBo('Giải lớp 7A', 3), 'Giải lớp 7A · Trận 3')
  const dai = [...'Giải giao hữu cuối năm học của câu lạc bộ robot trường Tiểu học Đông Hà'].slice(0, 60).join('')
  assert.equal([...dai].length, 60)
  for (const n of [1, 12, 120]) {
    const s = tenPhongNoiBo(dai, n)
    assert.ok([...s].length <= 40, `${s} dài ${[...s].length}`)
    assert.ok(s.endsWith(`… · Trận ${n}`), s)
    assert.ok(dai.startsWith(s.slice(0, s.indexOf('…'))), s)
  }
  assert.equal([...tenPhongNoiBo(dai, 12)].length, 40)
  // Vừa khít 40 ⇒ không rút gọn
  const vua = 'x'.repeat(40 - ' · Trận 5'.length)
  assert.equal(tenPhongNoiBo(vua, 5), `${vua} · Trận 5`)
  // Dấu tổ hợp (NFD) không bị cắt rời khỏi chữ: đếm theo dạng NFC
  const nfd = 'Ệ'.normalize('NFD').repeat(35)
  const r = tenPhongNoiBo(nfd, 2)
  assert.ok([...r].length <= 40)
  assert.ok(r.startsWith('Ệ'), r)
})
