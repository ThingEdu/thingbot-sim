import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HangChoThi, type ChoThi } from './hang-cho.ts'
import { LoiApi } from '../giai/api.ts'

const kvGia = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } }
const lan = (maLan: string): ChoThi => ({ luotId: 'l', doiId: 'd', loai: 'lan', x: { maLan, nv: 0, sao: 1, giay: 5, program: null } })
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

test('hàng chờ: 409 may-khac ⇒ dừng, giữ mục, mayKhac', async () => {
  const h = new HangChoThi(kvGia())
  h.them(lan('aaaaaaaa'))
  h.them(lan('bbbbbbbb'))
  const r = await h.day(apiGia(() => { throw ngay(409, 'may-khac') }))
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

test('hàng chờ: lỗi mục đã bỏ vẫn còn khi mục sau dừng hàng (gộp lỗi)', async () => {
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

test('400/413/426 bỏ và ghi lỗi; 401/408/429/5xx dừng giữ', async () => {
  for (const s of [400, 413, 426]) {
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
