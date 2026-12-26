import test from 'node:test';
import assert from 'node:assert/strict';
import { KEY, docTienDo, ghiDat, type KV } from './progress.ts';

const kho = (init: Record<string, string> = {}): KV & { m: Record<string, string> } => {
  const m = { ...init };
  return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; } };
};

test('khoá lưu là tifa.coCau.v1', () => {
  assert.equal(KEY, 'tifa.coCau.v1');
});

test('chưa có gì ⇒ daDat rỗng', () => {
  assert.deepEqual(docTienDo(kho()), { daDat: [] });
});

test('ghi rồi đọc lại', () => {
  const kv = kho();
  ghiDat(kv, 'nv06');
  ghiDat(kv, 'nv01');
  assert.deepEqual(docTienDo(kv), { daDat: ['nv06', 'nv01'] });
  assert.ok(KEY in kv.m);
});

test('JSON hỏng / sai dạng ⇒ rỗng', () => {
  assert.deepEqual(docTienDo(kho({ [KEY]: '{hỏng' })), { daDat: [] });
  assert.deepEqual(docTienDo(kho({ [KEY]: '{"daDat": "nv01"}' })), { daDat: [] });
  assert.deepEqual(docTienDo(kho({ [KEY]: 'null' })), { daDat: [] });
  assert.deepEqual(docTienDo(kho({ [KEY]: '{"daDat": ["nv01", 3]}' })), { daDat: ['nv01'] });
});

test('ghi trùng không lặp; ghi đè lên JSON hỏng', () => {
  const kv = kho({ [KEY]: '{hỏng' });
  ghiDat(kv, 'nv02');
  ghiDat(kv, 'nv02');
  assert.deepEqual(docTienDo(kv), { daDat: ['nv02'] });
});

test('kho lỗi (chế độ riêng tư) không ném', () => {
  const hong: KV = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
  assert.deepEqual(docTienDo(hong), { daDat: [] });
  assert.doesNotThrow(() => ghiDat(hong, 'nv01'));
});
