import test from 'node:test';
import assert from 'node:assert/strict';
import { hoiCu, coCu, catLichSu, loiTheoMa, MAX_CAU_HOI } from './cu.ts';

const enc = new TextEncoder();
const luong = (mau: string[], loiGiua = false): ReadableStream<Uint8Array> => {
  let i = 0;
  return new ReadableStream({
    pull(c) {
      if (i < mau.length) c.enqueue(enc.encode(mau[i++]));
      else if (loiGiua) c.error(new Error('đứt'));
      else c.close();
    },
  });
};
interface Goi { url: string; init: RequestInit }
const gia = (res: () => Response | Promise<Response>) => {
  const goi: Goi[] = [];
  const f = (async (url: string, init: RequestInit) => { goi.push({ url, init }); return res(); }) as unknown as typeof fetch;
  return { f, goi };
};
const q = { cauHoi: ' Dùng servo nào? ', module: 'm06', lichSu: [] as { vai: 'hoi' | 'dap'; noiDung: string }[] };

test('luồng ba mẩu ⇒ onChunk 3 lần, text ghép đúng; yêu cầu đúng dạng', async () => {
  const { f, goi } = gia(() => new Response(luong(['Xin ', 'chào ', 'bạn']), { status: 200 }));
  const got: string[] = [];
  const r = await hoiCu(f, 'http://s', { ...q, chiTiet: 'Trục' }, (s) => got.push(s));
  assert.deepEqual(got, ['Xin ', 'chào ', 'bạn']);
  assert.deepEqual(r, { ok: true, text: 'Xin chào bạn', ngat: false });
  assert.equal(goi[0].url, 'http://s/api/cu');
  assert.equal(goi[0].init.method, 'POST');
  assert.equal(goi[0].init.credentials, 'same-origin');
  assert.equal((goi[0].init.headers as Record<string, string>)['content-type'], 'application/json');
  assert.deepEqual(JSON.parse(goi[0].init.body as string), { module: 'm06', cauHoi: 'Dùng servo nào?', chiTiet: 'Trục', lichSu: [] });
});

test('không chọn chi tiết ⇒ body không có chiTiet', async () => {
  const { f, goi } = gia(() => new Response(luong(['a'])));
  await hoiCu(f, 'http://s', q, () => {});
  assert.ok(!('chiTiet' in JSON.parse(goi[0].init.body as string)));
});

test('câu rỗng / chỉ khoảng trắng / > 600 ký tự bị chặn, không gọi fetch', async () => {
  const { f, goi } = gia(() => new Response('x'));
  for (const c of ['', '   ', 'a'.repeat(MAX_CAU_HOI + 1)]) {
    const r = await hoiCu(f, 'http://s', { ...q, cauHoi: c }, () => {});
    assert.equal(r.ok, false);
  }
  assert.equal(goi.length, 0);
  assert.equal((await hoiCu(f, 'http://s', { ...q, cauHoi: 'a'.repeat(600) }, () => {})).ok, true);
});

test('catLichSu: giữ 6 lượt cuối, noiDung ≤ 2000', () => {
  const ls = Array.from({ length: 9 }, (_, i) => ({ vai: (i % 2 ? 'dap' : 'hoi') as 'hoi' | 'dap', noiDung: `n${i}` }));
  const r = catLichSu(ls);
  assert.equal(r.length, 6);
  assert.equal(r[0].noiDung, 'n3');
  assert.equal(catLichSu([{ vai: 'dap', noiDung: 'x'.repeat(2500) }])[0].noiDung.length, 2000);
});

test('401 ⇒ yêu cầu đăng nhập lại; 502 ⇒ chữ chung; không trộn chữ máy chủ vào 401', async () => {
  let r = await hoiCu(gia(() => new Response('{"error":"zzz"}', { status: 401 })).f, 'http://s', q, () => {});
  assert.deepEqual(r, { ok: false, status: 401, loi: 'Phiên đăng nhập đã hết, đăng nhập lại' });
  r = await hoiCu(gia(() => new Response('lỗi', { status: 502 })).f, 'http://s', q, () => {});
  assert.deepEqual(r, { ok: false, status: 502, loi: 'Cú chưa trả lời được, thử lại' });
});

test('429 / 400 ⇒ chữ máy chủ gửi; thiếu thì chữ mặc định', async () => {
  let r = await hoiCu(gia(() => new Response('{"error":"Cú đang trả lời câu trước"}', { status: 429 })).f, 'http://s', q, () => {});
  assert.deepEqual(r, { ok: false, status: 429, loi: 'Cú đang trả lời câu trước' });
  r = await hoiCu(gia(() => new Response('', { status: 429 })).f, 'http://s', q, () => {});
  assert.equal((r as { loi: string }).loi, 'Cú đang bận, thử lại sau ít giây');
  r = await hoiCu(gia(() => new Response('{"error":"Câu hỏi quá dài"}', { status: 400 })).f, 'http://s', q, () => {});
  assert.equal((r as { loi: string }).loi, 'Câu hỏi quá dài');
});

test('loiTheoMa: 404 / 403 / 413', () => {
  assert.equal(loiTheoMa(404), 'Cú chưa bật trên máy chủ này');
  assert.match(loiTheoMa(403), /quyền/);
  assert.match(loiTheoMa(413), /dài/);
});

test('lỗi mạng ⇒ ok:false status 0', async () => {
  const f = (async () => { throw new TypeError('fail'); }) as unknown as typeof fetch;
  const r = await hoiCu(f, 'http://s', q, () => {});
  assert.deepEqual(r, { ok: false, status: 0, loi: 'Cú chưa trả lời được, thử lại' });
});

test('đứt giữa luồng ⇒ giữ phần đã nhận, ngat = true', async () => {
  const { f } = gia(() => new Response(luong(['Một ', 'hai'], true)));
  const got: string[] = [];
  const r = await hoiCu(f, 'http://s', q, (s) => got.push(s));
  assert.deepEqual(r, { ok: true, text: 'Một hai', ngat: true });
});

test('bấm dừng (abort) giữa luồng ⇒ giữ phần đã nhận, ngat = true', async () => {
  const ac = new AbortController();
  const { f } = gia(() => new Response(luong(['a', 'b', 'c'])));
  const r = await hoiCu(f, 'http://s', q, (s) => { if (s === 'a') ac.abort(); }, ac.signal);
  assert.equal(r.ok, true);
  assert.equal((r as { ngat: boolean }).ngat, true);
  assert.equal((r as { text: string }).text, 'a');
});

test('coCu: 404 ⇒ false, 400 ⇒ true, khác / lỗi mạng ⇒ false; body {}', async () => {
  const a = gia(() => new Response('', { status: 404 }));
  assert.equal(await coCu(a.f, 'http://s'), false);
  assert.equal(a.goi[0].init.body, '{}');
  assert.equal(a.goi[0].init.credentials, 'same-origin');
  assert.equal(await coCu(gia(() => new Response('{"error":"x"}', { status: 400 })).f, 'http://s'), true);
  assert.equal(await coCu(gia(() => new Response('', { status: 401 })).f, 'http://s'), false);
  assert.equal(await coCu((async () => { throw new Error('x'); }) as unknown as typeof fetch, 'http://s'), false);
});
