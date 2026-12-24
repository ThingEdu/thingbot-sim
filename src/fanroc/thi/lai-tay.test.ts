import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LuotLai, luotTotNhat } from './lai-tay.ts'
import { PhienThi } from './phien.ts'
import type { LaiTayThi } from './types.ts'
import type { RunRecord } from '../missions/types.ts'

const P0 = { x: 0, z: 0, yaw: 0 }
const rec = (o: { g?: number; climb?: 'none' | 'water'; end?: { x: number; z: number; yaw: number } } = {}): RunRecord => ({
  start: P0, end: o.end ?? P0, trail: { distance: 0, turned: 0, time: 0 }, touchedMountain: false, events: [], program: null,
  tally: { fire: { o: 0, g: o.g ?? 9 }, mtn: [], decorO: 0, flags: [], climbs: { red: [o.climb ?? 'none'], blue: [] } } as never,
})
const de = (): LaiTayThi => ({
  coSo: 'don-khu-chua-chay', start: P0, balls: true, phutLuot: 3, soLuot: 3,
  viec: [
    { id: 'lua', ten: 'Dọn lửa', goals: [{ type: 'fireClear', max: 2 }], cuoiLuot: false, canViecKhac: false, diem: 30 },
    { id: 'thang', ten: 'Leo thang', goals: [{ type: 'climb', min: 'water' }], cuoiLuot: true, canViecKhac: false, diem: 40 },
    { id: 've', ten: 'Về xuất phát', goals: [{ type: 'return', tol: 0.3 }], cuoiLuot: true, canViecKhac: true, diem: 10 },
  ],
})
const kvGia = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } }

test('việc tính lần đầu và giữ: fireClear đạt ở 40 s rồi bóng lăn lại ⇒ vẫn xong, giây 40', () => {
  const l = new LuotLai(de(), 0, 0, 1e9)
  l.buoc(39, () => rec({ g: 5 }), {})
  assert.deepEqual(l.xong, [])
  l.buoc(40, () => rec({ g: 2 }), {})
  l.buoc(60, () => rec({ g: 7 }), {})
  assert.deepEqual(l.xong, [{ id: 'lua', giay: 40 }])
  const g = l.ket(100, rec({ g: 7 }))
  assert.deepEqual(g.viec.find((v) => v.id === 'lua'), { id: 'lua', giay: 40 })
})

test('kiểm tối đa 4 lần/giây và chỉ việc chưa xong, không cuoiLuot', () => {
  const l = new LuotLai(de(), 0, 0, 1e9); let n = 0
  for (let i = 0; i < 60; i++) l.buoc(i / 60, () => (n++, rec()), {})
  assert.ok(n <= 4, `gọi ${n}`)
})

test('leo thang và về xuất phát chỉ chấm lúc ket(); về xuất phát một mình ⇒ không tính', () => {
  const l = new LuotLai(de(), 1, 50, 1e9)
  l.buoc(10, () => rec({ climb: 'water' }), {})
  assert.deepEqual(l.xong, [])
  const g = l.ket(120, rec())
  assert.deepEqual(g.viec, [])
  assert.equal(l.diem, 0)
  assert.equal(g.k, 1); assert.equal(g.batDauGiay, 50); assert.match(g.maLuot, /^[a-z0-9]{8,30}$/)
  const l2 = new LuotLai(de(), 0, 0, 1e9)
  const g2 = l2.ket(120, rec({ climb: 'water' }))
  assert.deepEqual(g2.viec, [{ id: 'thang', giay: 120 }, { id: 've', giay: 120 }])
  assert.equal(l2.diem, 50)
})

test('việc cuối lượt có giây = hết lượt, ≥ giây mọi việc khác; kẹp trong gioiHan', () => {
  const l = new LuotLai(de(), 0, 0, 1e9)
  l.buoc(30, () => rec({ g: 0 }), {})
  const g = l.ket(999, rec({ climb: 'water' }))
  assert.equal(g.viec.find((v) => v.id === 'thang')!.giay, 180)
  for (const v of g.viec) assert.ok(v.giay >= 0 && v.giay <= 180)
})

test('còn 100 s tới ketThuc ⇒ gioiHan 100, het ở t=100', () => {
  const l = new LuotLai(de(), 0, 0, 100)
  assert.equal(l.gioiHan, 100)
  l.buoc(99, () => rec(), {}); assert.equal(l.het, false)
  l.buoc(100, () => rec(), {}); assert.equal(l.het, true)
  assert.equal(new LuotLai(de(), 0, 0, 1000).gioiHan, 180)
})

test('luotTotNhat: 70 vs 70 ⇒ lượt có việc cuối sớm hơn; điểm cao hơn thắng', () => {
  assert.equal(luotTotNhat([{ diem: 70, viec: [{ giay: 100 }, { giay: 150 }] }, { diem: 70, viec: [{ giay: 90 }, { giay: 120 }] }]), 1)
  assert.equal(luotTotNhat([{ diem: 80, viec: [{ giay: 170 }] }, { diem: 70, viec: [{ giay: 10 }] }]), 0)
  assert.equal(luotTotNhat([]), -1)
})

test('PhienThi: bắt đầu lượt rồi tạo lại (app mở lại) ⇒ dangDo() còn, daDung đã tăng; lượt 4 ⇒ ném', () => {
  const kv = kvGia()
  const p = new PhienThi(kv, 'luot1', 'doi1', 3)
  assert.equal(p.batDauLai(12), 1)
  p.luuTienDo([{ id: 'lua', giay: 40 }])
  const p2 = new PhienThi(kv, 'luot1', 'doi1', 3)
  assert.deepEqual(p2.dangDo(), { k: 1, batDauGiay: 12, xong: [{ id: 'lua', giay: 40 }] })
  assert.equal(p2.daDung, 1)
  assert.equal(new PhienThi(kv, 'luot1', 'doi2', 3).dangDo(), null)
  p2.ketLai(); assert.equal(p2.dangDo(), null)
  assert.equal(p2.batDauLai(300), 2); p2.ketLai()
  assert.equal(p2.batDauLai(600), 3); p2.ketLai()
  assert.throws(() => p2.batDauLai(900), /Đã dùng hết lượt lái/)
  assert.equal(new PhienThi(kv, 'luot1', 'doi1', 3).daDung, 3)
})

test('PhienThi: kv null và kv hỏng không ném', () => {
  const p = new PhienThi(null, 'a', 'b', 3); assert.equal(p.batDauLai(0), 1)
  const kv = { getItem: () => '{hỏng', setItem: () => { throw new Error('x') } }
  assert.equal(new PhienThi(kv, 'a', 'b', 3).batDauLai(0), 1)
})

test('bản ghi phím chỉ lưu khi đổi; 1 MB: lượt 180 s đổi phím mỗi bước vẫn < 1 MB', () => {
  const l = new LuotLai(de(), 0, 0, 1e9)
  l.buoc(0, () => rec(), { a: 1 }); l.buoc(0.02, () => rec(), { a: 1 }); l.buoc(0.04, () => rec(), { a: 0 })
  assert.equal(l.ket(1, rec()).banGhi.phim.length, 2)
  const l2 = new LuotLai(de(), 0, 0, 1e9)
  for (let i = 0; i < 180 * 60; i++) {
    l2.buoc(i / 60, () => rec(), { 'axis0': Math.sin(i) , 'axis1': Math.cos(i), 'axis2': Math.sin(i * 2), 'axis3': Math.cos(i * 3), 'btn0': i % 2 })
    if (i % 60 === 0) l2.chup(i / 60, { x: i / 100, z: -i / 100, yaw: 1.2345678 }, 3)
  }
  const g = l2.ket(180, rec())
  assert.equal(g.banGhi.phim.length, 10800)
  assert.ok(JSON.stringify(g.banGhi).length < 1024 * 1024, String(JSON.stringify(g.banGhi).length))
  assert.equal(g.banGhi.anh.length, 180)
  assert.ok(Math.abs(g.banGhi.dt - 1 / 60) < 1e-9)
})

test('k: lượt đầu gửi k=1, lượt cuối k=soLuot (batDauLai 1-based, LuotLai gửi nguyên)', () => {
  const p = new PhienThi(kvGia(), 'l', 'd', 3)
  const ks: number[] = []
  for (let i = 0; i < 3; i++) { const k = p.batDauLai(i); ks.push(new LuotLai(de(), k, i, 1e9).ket(10, rec()).k); p.ketLai() }
  assert.deepEqual(ks, [1, 2, 3])
})

test('ket() bất biến: gọi hai lần ⇒ cùng đối tượng, cùng maLuot', () => {
  const l = new LuotLai(de(), 1, 0, 1e9)
  const a = l.ket(100, rec({ climb: 'water' })); const b = l.ket(150, rec())
  assert.deepEqual(a, b); assert.equal(a.maLuot, b.maLuot)
})

test('1 MB: 16 nút + 4 trục đổi mỗi bước 180 s ⇒ gói < 1 MB, vẫn có phim và anh', () => {
  const l = new LuotLai(de(), 1, 0, 1e9)
  for (let i = 0; i < 180 * 60; i++) {
    const ps: Record<string, number> = { a0: Math.sin(i * 1.3), a1: Math.cos(i * 0.7), a2: Math.sin(i * 2.1), a3: Math.cos(i * 3.3) }
    for (let b = 0; b < 16; b++) ps['b' + b] = (i + b) % 2
    l.buoc(i / 60, () => rec(), ps)
    if (i % 60 === 0) l.chup(i / 60, { x: 1, z: 2, yaw: 0.5 }, 1)
  }
  const g = l.ket(180, rec())
  assert.ok(JSON.stringify(g).length < 1024 * 1024)
  assert.ok(g.banGhi.phim.length > 0 && g.banGhi.anh.length > 0)
})

test('buoc với t > gioiHan: het, giây việc kẹp ở gioiHan', () => {
  const l = new LuotLai(de(), 1, 0, 100)
  l.buoc(130, () => rec({ g: 0 }), {})
  assert.equal(l.het, true)
  assert.deepEqual(l.xong, [{ id: 'lua', giay: 100 }])
  assert.equal(l.ket(500, rec()).viec.every((v) => v.giay <= 100), true)
})

test('PhienThi: dangLai sai dạng trong KV ⇒ null', () => {
  const kv = kvGia(); kv.setItem('fanroc.v1.thi.phien.l.d', JSON.stringify({ luotId: 'l', doiId: 'd', daDung: 1, dangLai: { k: 'x' } }))
  const p = new PhienThi(kv, 'l', 'd', 3); assert.equal(p.dangDo(), null); assert.equal(p.daDung, 1)
})

test('PhienThi.dongBo: lấy max(máy, máy chủ), không giảm, kẹp ở soLuot, lưu bền; k tiếp theo nối số máy chủ', () => {
  const kv = kvGia()
  const p = new PhienThi(kv, 'l', 'd', 3)
  p.dongBo(2); assert.equal(p.daDung, 2)
  p.dongBo(1); assert.equal(p.daDung, 2)
  p.dongBo(9); assert.equal(p.daDung, 3)
  p.dongBo(Number.NaN); assert.equal(p.daDung, 3)
  assert.equal(new PhienThi(kv, 'l', 'd', 3).daDung, 3)
  const q = new PhienThi(kvGia(), 'l', 'd', 3)
  q.dongBo(1); assert.equal(q.batDauLai(0), 2)
})

test('Cộng giờ giữa lượt lái: gioiHan tăng theo ketThuc mới, không quá phutLuot*60; lượt đã kết thì không đổi', () => {
  const l = new LuotLai(de(), 1, 2370, 30) // bắt đầu khi giờ thi còn 30 s
  assert.equal(l.gioiHan, 30)
  l.buoc(29, () => rec(), {})
  assert.equal(l.het, false)
  l.capNhatKetThuc(30 + 60) // BTC cộng 1 phút
  assert.equal(l.gioiHan, 90)
  l.buoc(31, () => rec(), {})
  assert.equal(l.het, false, 'qua mốc cũ vẫn lái tiếp')
  l.capNhatKetThuc(30 + 5 * 60) // cộng thêm nữa: kẹp 3 phút
  assert.equal(l.gioiHan, 180)
  l.capNhatKetThuc(10) // không co lại
  assert.equal(l.gioiHan, 180)
  const g = l.ket(100, rec())
  l.capNhatKetThuc(1000)
  assert.equal(l.gioiHan, 180)
  assert.equal(l.ket(200, rec()), g)
})
