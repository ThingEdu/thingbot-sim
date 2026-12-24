import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HangChoThi, type ChoThi } from './hang-cho.ts'
import { LoiApi } from '../giai/api.ts'

const kvGia = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } }
const lan = (maLan: string, doiId = 'd'): ChoThi => ({ luotId: 'l', doiId, loai: 'lan', x: { maLan, nv: 0, sao: 1, giay: 5, program: null } })
const lai = (maLuot: string): ChoThi => ({ luotId: 'l', doiId: 'd', loai: 'lai', x: { maLuot, k: 0, batDauGiay: 0, viec: [], banGhi: {} as never } })
const apiGia = (hanh: (ma: string) => { trung: boolean } | void) => {
  const da: string[] = []
  return {
    da,
    guiLan: async (_l: string, _d: string, x: { maLan: string }) => { const r = hanh(x.maLan); da.push(x.maLan); return { trung: r ? r.trung : false } },
    guiLai: async (_l: string, _d: string, x: { maLuot: string }) => { const r = hanh(x.maLuot); da.push(x.maLuot); return { trung: r ? r.trung : false, diem: 1 } },
  }
}
const ngay = (s: number, why?: string) => { const e = new LoiApi('lỗi ' + s, s); if (why) e.why = why; return e }

test('hàng chờ: 409 may-khac ⇒ giữ mục, mayKhac (đội đang mở)', async () => {
  const h = new HangChoThi(kvGia())
  h.them(lan('aaaaaaaa'))
  h.them(lan('bbbbbbbb'))
  const r = await h.day(apiGia(() => { throw ngay(409, 'may-khac') }), { luotId: 'l', doiId: 'd' })
  assert.equal(r.mayKhac, true)
  assert.equal(r.daGui, 0)
  assert.equal(h.ds().length, 2)
})

test('hàng chờ: 409 không why may-khac (lượt đã dùng, đã công bố) ⇒ bỏ mục, báo lỗi, mục sau vẫn gửi', async () => {
  const h = new HangChoThi(kvGia())
  h.them(lan('aaaaaaaa'))
  h.them(lan('bbbbbbbb'))
  const r = await h.day(apiGia((m) => { if (m === 'aaaaaaaa') throw ngay(409, 'khac') }))
  assert.equal(r.mayKhac, false)
  assert.equal(r.daGui, 1)
  assert.match(r.loi ?? '', /lỗi 409/)
  assert.equal(h.ds().length, 0)
  const h2 = new HangChoThi(kvGia())
  h2.them(lan('cccccccc'))
  const r2 = await h2.day(apiGia(() => { throw ngay(409) }))
  assert.equal(h2.ds().length, 0)
  assert.match(r2.loi ?? '', /lỗi 409/)
})

test('hàng chờ: lỗi mục đã bỏ vẫn còn khi mục sau bị giữ (gộp lỗi)', async () => {
  const h = new HangChoThi(kvGia())
  h.them(lan('aaaaaaaa'))
  h.them(lan('bbbbbbbb'))
  const r = await h.day(apiGia((m) => { throw ngay(m === 'aaaaaaaa' ? 400 : 503) }))
  assert.match(r.loi ?? '', /lỗi 400.*lỗi 503/)
  assert.equal(h.ds().length, 1)
})

test('hàng chờ: them trả false khi không ghi được bộ nhớ máy', () => {
  assert.equal(new HangChoThi(kvGia()).them(lan('aaaaaaaa')), true)
  const hong = { getItem: () => null, setItem: () => { throw new Error('đầy') } }
  assert.equal(new HangChoThi(hong).them(lan('aaaaaaaa')), false)
  assert.equal(new HangChoThi(null).them(lan('aaaaaaaa')), false)
})

test('hàng chờ: trùng ⇒ bỏ; 400 ⇒ bỏ và báo; mạng hỏng ⇒ giữ cả hai mục theo thứ tự', async () => {
  const h = new HangChoThi(kvGia())
  h.them(lan('aaaaaaaa'))
  h.them(lai('bbbbbbbb'))
  h.them(lan('cccccccc'))
  h.them(lai('dddddddd'))
  const r = await h.day(apiGia((m) => {
    if (m === 'aaaaaaaa') return { trung: true }
    if (m === 'bbbbbbbb') throw ngay(400)
    if (m === 'cccccccc') throw ngay(0)
  }))
  assert.equal(r.daGui, 1)
  assert.match(r.loi ?? '', /lỗi 0/)
  assert.equal(r.mayKhac, false)
  assert.deepEqual(h.ds().map((x) => 'maLan' in x.x ? x.x.maLan : x.x.maLuot), ['cccccccc', 'dddddddd'])
})

test('400/403/404/413/426 bỏ và ghi lỗi; 401/408/429/5xx giữ', async () => {
  for (const s of [400, 403, 404, 413, 426]) {
    const h = new HangChoThi(kvGia())
    h.them(lan('aaaaaaaa'))
    const r = await h.day(apiGia(() => { throw ngay(s) }))
    assert.equal(h.ds().length, 0, String(s))
    assert.match(r.loi ?? '', new RegExp('lỗi ' + s))
  }
  for (const s of [401, 408, 429, 500, 503]) {
    const h = new HangChoThi(kvGia())
    h.them(lan('aaaaaaaa'))
    await h.day(apiGia(() => { throw ngay(s) }))
    assert.equal(h.ds().length, 1, String(s))
  }
})

test('gửi hết, bền qua khởi động lại', async () => {
  const kv = kvGia()
  new HangChoThi(kv).them(lai('eeeeeeee'))
  const h = new HangChoThi(kv)
  const api = apiGia(() => {})
  assert.deepEqual(await h.day(api), { daGui: 1, loi: null, mayKhac: false })
  assert.deepEqual(api.da, ['eeeeeeee'])
  assert.equal(new HangChoThi(kv).ds().length, 0)
})

test('hai đội: mục đội A bị 403 / 409 may-khac / 503 ⇒ mục đội B sau đó vẫn gửi (không chặn đầu hàng)', async () => {
  for (const [s, why, conA] of [[403, undefined, 0], [409, 'may-khac', 1], [503, undefined, 1]] as const) {
    const h = new HangChoThi(kvGia())
    h.them(lan('aaaaaaaa', 'A'))
    h.them(lan('bbbbbbbb', 'B'))
    const api = apiGia((m) => { if (m === 'aaaaaaaa') throw ngay(s, why) })
    const r = await h.day(api, { luotId: 'l', doiId: 'B' })
    assert.deepEqual(api.da, ['bbbbbbbb'], String(s))
    assert.equal(r.daGui, 1)
    assert.equal(h.ds().length, conA, String(s))
    assert.equal(r.mayKhac, false, 'may-khac của đội A không báo khi đang mở đội B')
    assert.match(r.loi ?? '', new RegExp('lỗi ' + s))
  }
})

test('may-khac chỉ báo khi đúng đội đang mở; không mở đội nào ⇒ không báo', async () => {
  const h = new HangChoThi(kvGia())
  h.them(lan('aaaaaaaa', 'A'))
  const f = apiGia(() => { throw ngay(409, 'may-khac') })
  assert.equal((await h.day(f)).mayKhac, false)
  assert.equal((await h.day(f, { luotId: 'khac', doiId: 'A' })).mayKhac, false)
  assert.equal((await h.day(f, { luotId: 'l', doiId: 'A' })).mayKhac, true)
})

test('429 do trần 2.000 lần chạy (why toi-da) ⇒ bỏ mục lần chạy, báo lỗi; 429 thường ⇒ giữ', async () => {
  const h = new HangChoThi(kvGia())
  h.them(lan('aaaaaaaa'))
  const r = await h.day(apiGia(() => { throw ngay(429, 'toi-da') }))
  assert.equal(h.ds().length, 0)
  assert.match(r.loi ?? '', /lỗi 429/)
})

test('mất mạng (0) / 401 ⇒ dừng lần đẩy (không gọi hết hàng), giữ mọi mục', async () => {
  for (const s of [0, 401]) {
    const h = new HangChoThi(kvGia())
    h.them(lan('aaaaaaaa'))
    h.them(lan('bbbbbbbb'))
    let goi = 0
    await h.day(apiGia(() => { goi++; throw ngay(s) }))
    assert.equal(goi, 1, String(s))
    assert.equal(h.ds().length, 2)
  }
})

test('bộ nhớ máy đầy (setItem ném): them trả false nhưng kết quả vẫn gửi được từ bộ nhớ trong; không lặp vô hạn', async () => {
  const hong = { getItem: () => null, setItem: () => { throw new Error('đầy') } }
  const h = new HangChoThi(hong)
  assert.equal(h.them(lan('aaaaaaaa')), false)
  assert.equal(h.them(lai('bbbbbbbb')), false)
  assert.equal(h.conChuaLuu(), true)
  const api = apiGia(() => {})
  const r = await h.day(api)
  assert.deepEqual(api.da, ['aaaaaaaa', 'bbbbbbbb'])
  assert.equal(r.daGui, 2)
  assert.equal(h.ds().length, 0)
  assert.equal(h.conChuaLuu(), false, 'đã gửi hết ⇒ hết cảnh báo')
})

test('bản ghi lái lưu khoá riêng: không ghi được bản ghi (quá lớn) thì việc/điểm vẫn lưu bền, gửi với bản ghi trong bộ nhớ', async () => {
  const m = new Map<string, string>()
  const kv = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { if (v.length > 200) throw new Error('đầy'); m.set(k, v) }, removeItem: (k: string) => void m.delete(k) }
  const to: ChoThi = { luotId: 'l', doiId: 'd', loai: 'lai', x: { maLuot: 'cccccccc', k: 1, batDauGiay: 3, viec: [{ id: 'lua', giay: 9 }], banGhi: { dt: 0.01, phim: [[1, { a: 'x'.repeat(300) as never }]], anh: [] } } }
  const h = new HangChoThi(kv)
  assert.equal(h.them(to), true, 'việc/điểm lưu được')
  // khởi động lại: mục còn, việc còn, bản ghi rỗng
  const h2 = new HangChoThi(kv)
  const [x] = h2.ds()
  assert.equal(x.loai, 'lai')
  assert.deepEqual(x.loai === 'lai' && x.x.viec, [{ id: 'lua', giay: 9 }])
  assert.deepEqual(x.loai === 'lai' && x.x.banGhi.phim, [])
  // cùng phiên: gửi với bản ghi đầy đủ trong bộ nhớ
  const gui: unknown[] = []
  await h.day({ guiLan: async () => ({ trung: false }), guiLai: async (_l, _d, y) => (gui.push(y), { trung: false, diem: 1 }) })
  assert.equal((gui[0] as { banGhi: { phim: unknown[] } }).banGhi.phim.length, 1)
})

test('bản ghi lái lưu khoá riêng, đọc lại khi khởi động; gửi xong thì xoá khoá', async () => {
  const m = new Map<string, string>()
  const kv = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
  const to: ChoThi = { luotId: 'l', doiId: 'd', loai: 'lai', x: { maLuot: 'dddddddd', k: 1, batDauGiay: 3, viec: [], banGhi: { dt: 0.01, phim: [[1, { a: 1 }]], anh: [] } } }
  new HangChoThi(kv).them(to)
  assert.ok(!(m.get('fanroc.thi.hangCho') ?? '').includes('"a":1'), 'bản ghi không nằm trong khoá hàng chờ')
  const h = new HangChoThi(kv)
  const [x] = h.ds()
  assert.deepEqual(x.loai === 'lai' && x.x.banGhi.phim, [[1, { a: 1 }]])
  await h.day(apiGia(() => {}))
  assert.deepEqual([...m.keys()].filter((k) => k !== 'fanroc.thi.hangCho'), [])
})
