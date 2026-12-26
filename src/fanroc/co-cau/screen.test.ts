import test from 'node:test';
import assert from 'node:assert/strict';
import { MODULES, NHIEM_VU } from './data.ts';
import { buocGhep, danhGia, daQuayToi } from './screen.ts';
import type { NhiemVu } from './types.ts';

const m06 = MODULES.find((m) => m.id === 'm06')!;
const nv06 = NHIEM_VU.find((n) => n.id === 'nv06')!;
const CHON_DUNG = { 3: 0, 4: 2 };
const TOI = { lat: 2.007128639793479 };

test('danhGia: đủ mọi điều kiện ⇒ dat, con rỗng', () => {
  const r = danhGia(nv06, { raMax: true, ghepXong: true, values: TOI, chon: CHON_DUNG });
  assert.deepEqual(r, { dat: true, con: [] });
});

test('danhGia: thiếu quayToi ⇒ con nêu việc quay còn thiếu (kèm góc)', () => {
  const r = danhGia(nv06, { raMax: true, ghepXong: true, values: { lat: 1 }, chon: CHON_DUNG });
  assert.equal(r.dat, false);
  assert.equal(r.con.length, 1);
  assert.match(r.con[0], /115°/);
});

test('danhGia: liệt kê đủ việc còn thiếu theo thứ tự', () => {
  const r = danhGia(nv06, { raMax: false, ghepXong: false, values: {}, chon: { 3: 1 } });
  assert.equal(r.dat, false);
  assert.equal(r.con.length, 5);
  assert.match(r.con[0], /Rã/);
  assert.match(r.con[1], /Ghép/);
  assert.match(r.con[3], /bao nhiêu vòng/);
});

test('danhGia: quayToi giá trị âm (m07) cần quay đủ về phía âm', () => {
  const nv: NhiemVu = { id: 'x', module: 'm07', cauHoiLon: '', buoc: [], goiY: [], kiemTra: [{ kieu: 'quayToi', joint: 'quay', giaTri: -2 }] };
  const s = { raMax: true, ghepXong: true, chon: {} };
  assert.equal(danhGia(nv, { ...s, values: { quay: -1 } }).dat, false);
  assert.equal(danhGia(nv, { ...s, values: { quay: 2 } }).dat, false);
  assert.equal(danhGia(nv, { ...s, values: { quay: -2.1 } }).dat, true);
  assert.equal(daQuayToi(-2, -1.999), true, 'sai số nhỏ vẫn tính là tới');
});

test('buocGhep: chi tiết đầu tiên (giá) ⇒ ok', () => {
  assert.deepEqual(buocGhep(m06, [], 'khung'), { ok: true });
});

test('buocGhep: chọn chi tiết chưa tới lượt ⇒ viSaoSai của bước chứa nó', () => {
  const r = buocGhep(m06, ['khung'], 'tay');
  const buocTay = m06.order.find((b) => b.parts.includes('tay'))!;
  assert.deepEqual(r, { ok: false, viSao: buocTay.viSaoSai });
});

test('buocGhep: các bản giống nhau cùng một bước, chọn bản nào cũng được', () => {
  const truoc = ['khung', 'thung', 'truc', 'tay', 'chan'];
  assert.deepEqual(buocGhep(m06, truoc, 'vit_1'), { ok: true });
  assert.deepEqual(buocGhep(m06, [...truoc, 'vit_1'], 'vit_0'), { ok: true });
  // thiếu núm chặn ⇒ vít chưa tới lượt
  assert.equal(buocGhep(m06, ['khung', 'thung', 'truc', 'tay'], 'vit_0').ok, false);
});

test('buocGhep: chi tiết đã lắp / không có ⇒ không ok', () => {
  assert.equal(buocGhep(m06, ['khung'], 'khung').ok, false);
  assert.equal(buocGhep(m06, [], 'khong_co').ok, false);
});

test('buocGhep: ghép hết module theo order thì mọi bước đều ok', () => {
  for (const m of MODULES) {
    const da: string[] = [];
    for (const b of m.order) for (const p of b.parts) {
      assert.deepEqual(buocGhep(m, da, p), { ok: true }, `${m.id} ${p}`);
      da.push(p);
    }
  }
});

test('soDo: độ làm tròn, mm một số lẻ', async () => {
  const { soDo } = await import('./screen.ts');
  assert.equal(soDo({ nhan: 'g', joint: 'lat', donVi: 'deg' }, TOI), '115°');
  assert.equal(soDo({ nhan: 'n', joint: 'nang', donVi: 'mm' }, { nang: 0.0425 }), '42,5 mm');
  assert.equal(soDo({ nhan: 'n', joint: 'x', donVi: 'deg' }, {}), '0°');
});

test('theGhep: bản giống nhau gộp một thẻ, đã lắp thì ẩn; bangChiTiet gộp số lượng', async () => {
  const { theGhep, bangChiTiet } = await import('./screen.ts');
  const the = theGhep(m06, []);
  const vit = the.find((c) => c.ten === 'Vít M3 × 10')!;
  assert.deepEqual(vit.ids.sort(), ['vit_0', 'vit_1']);
  assert.equal(the.length, 7);
  assert.equal(theGhep(m06, ['khung']).some((c) => c.ids.includes('khung')), false);
  const bom = bangChiTiet(m06);
  assert.equal(bom.find((r) => r.ten === 'Vít M3 × 10')!.soLuong, 2);
  assert.equal(bom.reduce((s, r) => s + r.soLuong, 0), m06.parts.reduce((s, p) => s + p.soLuong, 0));
});
