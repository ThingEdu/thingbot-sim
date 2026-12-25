import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chepChu } from './chep.ts'

test('chepChu: không có clipboard ⇒ chạy dự phòng ngay', () => {
  let n = 0
  chepChu('x', () => n++, undefined)
  assert.equal(n, 1)
})

test('chepChu: clipboard từ chối ⇒ dự phòng; clipboard được ⇒ không dự phòng', async () => {
  let n = 0
  const da: string[] = []
  chepChu('a', () => n++, { writeText: async (s) => { da.push(s) } })
  chepChu('b', () => n++, { writeText: () => Promise.reject(new Error('không cho')) })
  await new Promise((ok) => setTimeout(ok, 0))
  assert.deepEqual(da, ['a'])
  assert.equal(n, 1)
})
