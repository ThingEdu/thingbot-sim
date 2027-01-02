// Màn Workshop cơ cấu: cột module (4 nhóm việc + «robot mẫu»), khung 3D, thanh chế độ Xem / Rã / Ghép / Chạy,
// thẻ nhiệm vụ. Phần đầu tệp là các hàm thuần (kiểm thử bằng node), phần DOM ở `createCoCauScreen`.
// Tệp này được nạp động khi mở màn (ui/co-cau.ts), không nằm trong gói trang thi đấu.
import { MODULES, NHIEM_VU, ROBOTS7, TRANG_THAI_ROBOT7 } from './data.ts';
import { solve } from './kinematics.ts';
import { docTienDo, ghiDat, type KV } from './progress.ts';
import type { ModuleDef, NhiemVu, TrangThaiCoc } from './types.ts';
import type { CheDo, CoCauView } from './view.ts';

// ---------------- Phần thuần ----------------

/** Sai số khi so góc «đã quay tới» (≈ 0,6°): thanh trượt khó dừng đúng giới hạn. */
const SAI_SO = 0.01;
const doTuRad = (r: number) => Math.round((r * 180) / Math.PI);

/** Đã quay tới `giaTri` chưa: giá trị dương ⇒ ≥, âm ⇒ ≤ (quay về phía âm), kèm sai số nhỏ. */
export function daQuayToi(giaTri: number, v: number | undefined): boolean {
  if (v === undefined) return false;
  return giaTri >= 0 ? v >= giaTri - SAI_SO : v <= giaTri + SAI_SO;
}

export interface TrangThaiNhiemVu {
  raMax: boolean;
  ghepXong: boolean;
  values: Record<string, number>;
  /** câu trả lời: khoá = chỉ số mục `chon` trong `nv.kiemTra`, giá trị = chỉ số lựa chọn */
  chon: Record<number, number>;
}

/** Nhiệm vụ đạt chưa; `con` = các việc còn thiếu (theo thứ tự `kiemTra`). */
export function danhGia(nv: NhiemVu, s: TrangThaiNhiemVu): { dat: boolean; con: string[] } {
  const con: string[] = [];
  nv.kiemTra.forEach((k, i) => {
    if (k.kieu === 'daRa') {
      if (!s.raMax) con.push('Kéo thanh Rã hết cỡ (chế độ Rã).');
    } else if (k.kieu === 'daGhep') {
      if (!s.ghepXong) con.push('Ghép lại đủ mọi chi tiết (chế độ Ghép).');
    } else if (k.kieu === 'quayToi') {
      if (!daQuayToi(k.giaTri, s.values[k.joint])) con.push(`Quay tới ${doTuRad(k.giaTri)}° (chế độ Chạy).`);
    } else if (s.chon[i] !== k.dapAn) con.push(`Trả lời đúng câu: «${k.cauHoi}»`);
  });
  return { dat: con.length === 0, con };
}

/** Ghép: chọn `chon` khi đã lắp `daLap` có đúng lượt không. Bước chưa ghi `truoc` ⇒ cần đủ mọi bước trước nó. */
export function buocGhep(def: ModuleDef, daLap: string[], chon: string): { ok: true } | { ok: false; viSao: string } {
  const i = def.order.findIndex((b) => b.parts.includes(chon));
  if (i < 0) return { ok: false, viSao: 'Chi tiết này không có trong module.' };
  if (daLap.includes(chon)) return { ok: false, viSao: 'Chi tiết này đã lắp rồi.' };
  const b = def.order[i];
  const can = b.truoc ?? def.order.slice(0, i).flatMap((x) => x.parts);
  return can.every((p) => daLap.includes(p)) ? { ok: true } : { ok: false, viSao: b.viSaoSai };
}

/** Số đo sống: độ (làm tròn) hoặc mm (1 số lẻ). */
export function soDo(r: ModuleDef['readouts'][number], values: Record<string, number>): string {
  const v = (values[r.joint] ?? 0) * (r.heSo ?? 1);
  return r.donVi === 'deg' ? `${Math.round((v * 180) / Math.PI)}°` : `${(v * 1000).toFixed(1).replace('.', ',')} mm`;
}

/** Thẻ Ghép: mỗi bước gộp các bản giống nhau (cùng tên) thành một thẻ; xếp theo tên để không lộ thứ tự lắp. */
export function theGhep(def: ModuleDef, daLap: string[]): { ten: string; ids: string[] }[] {
  const out: { ten: string; ids: string[] }[] = [];
  for (const b of def.order) {
    const theoTen = new Map<string, string[]>();
    for (const id of b.parts) {
      if (daLap.includes(id)) continue;
      const ten = def.parts.find((p) => p.id === id)?.ten ?? id;
      (theoTen.get(ten) ?? theoTen.set(ten, []).get(ten)!).push(id);
    }
    for (const [ten, ids] of theoTen) out.push({ ten, ids });
  }
  return out.sort((a, b) => a.ten.localeCompare(b.ten, 'vi'));
}

/** Bảng chi tiết (BOM): gộp theo tên + vật liệu. */
export function bangChiTiet(def: ModuleDef): { ten: string; vatLieu: string; soLuong: number }[] {
  const m = new Map<string, { ten: string; vatLieu: string; soLuong: number }>();
  for (const p of def.parts) {
    const k = `${p.ten}|${p.vatLieu}`;
    const r = m.get(k);
    if (r) r.soLuong += p.soLuong;
    else m.set(k, { ten: p.ten, vatLieu: p.vatLieu, soLuong: p.soLuong });
  }
  return [...m.values()];
}

// ---------------- Phần DOM ----------------

/**
 * Khung hỏi Cú Mentor (Task 7). Dựng một lần trong `host` khi mở màn; `ctx()` đọc module / chi tiết đang chọn tại lúc
 * hỏi (nên không dựng lại khi đổi module). Có thể trả về hàm dọn dẹp: màn gọi nó khi giải phóng (rời màn).
 */
export type CuPanelFactory = (host: HTMLElement, ctx: () => { module: string; chiTiet?: string }) => (() => void) | void;

export interface CoCauScreenDeps {
  /** tạo khung 3D trong phần tử cho trước (createCoCauView) */
  view: (canvasHost: HTMLElement) => CoCauView;
  back(): void;
  cu?: CuPanelFactory;
  /** nơi lưu tiến độ (mặc định localStorage) */
  kv?: KV;
}

const NHOM: [ModuleDef['nhom'], string][] = [['du', 'Đu xà'], ['thu', 'Thu bóng'], ['tha', 'Thả bóng'], ['co', 'Cờ']];
const CHE_DO: [CheDo, string][] = [['xem', 'Xem'], ['ra', 'Rã'], ['ghep', 'Ghép'], ['chay', 'Chạy']];

const CSS = `
.cc { height: 100%; box-sizing: border-box; display: grid; grid-template-columns: 230px minmax(0, 1fr) 300px; grid-template-rows: auto minmax(0, 1fr); gap: 10px 14px; padding: 12px 16px 14px; }
.cc-top { grid-column: 1 / -1; display: flex; align-items: center; gap: 12px; }
.cc-top h2 { margin: 0; font-size: 20px; font-weight: 900; }
.cc-col { min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 10px; }
.cc-grp h3 { margin: 6px 0 4px; font-size: 12px; text-transform: uppercase; letter-spacing: .6px; color: #ffcf5a; }
.cc-mod { display: flex; width: 100%; gap: 6px; align-items: center; text-align: left; font: 600 13.5px var(--font); color: #eef2fa; background: #0006; border: 1px solid #fff2; border-radius: 8px; padding: 7px 9px; margin-bottom: 4px; cursor: pointer; }
.cc-mod[aria-current="true"] { background: #c2367a; border-color: #fff8; }
.cc-mod .ok { margin-left: auto; color: #6ee7a0; font-weight: 900; }
.cc-r7 summary { cursor: pointer; font-weight: 800; padding: 6px 0; }
.cc-robot { background: #0006; border: 1px solid #fff2; border-radius: 10px; padding: 9px 10px; margin-top: 8px; font-size: 12.5px; line-height: 1.45; }
.cc-robot h4 { margin: 0 0 2px; font-size: 14px; }
.cc-robot .tt { color: #ffcf5a; font-size: 11.5px; }
.cc-robot a, .cc-robot .cho { display: inline-block; margin-top: 6px; font-weight: 800; }
.cc-robot a { color: #9fd1ff; }
.cc-robot .cho { color: #aab3c7; }
.cc-mid { min-height: 0; display: flex; flex-direction: column; gap: 8px; }
.cc-head h3 { margin: 0; font-size: 18px; }
.cc-head p { margin: 2px 0 0; font-size: 13px; color: #c2cbea; }
.cc-note { background: #ffcf5a22; border-left: 4px solid #ffcf5a; padding: 6px 10px; border-radius: 6px; font-size: 13px; }
.cc-3d { position: relative; flex: 1; min-height: 260px; border-radius: 12px; overflow: hidden; background: radial-gradient(circle at 50% 35%, #2a3a78, #101838); }
.cc-3d canvas { display: block; width: 100% !important; height: 100% !important; }
.cc-msg { position: absolute; inset: 0; display: grid; place-content: center; gap: 10px; text-align: center; font-weight: 700; background: #0008; }
.cc-card { position: absolute; left: 10px; top: 10px; max-width: 260px; background: #0b1440ee; border: 1px solid #fff4; border-radius: 10px; padding: 9px 11px; font-size: 13px; line-height: 1.5; }
.cc-card b { font-size: 14px; }
.cc-modes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.cc-modes button { font: 800 14px var(--font); color: #eef2fa; background: #0007; border: 1px solid #fff3; border-radius: 8px; padding: 8px 0; cursor: pointer; }
.cc-modes button[aria-pressed="true"] { background: #ff7a1a; border-color: #fff8; }
.cc-box { background: #0006; border: 1px solid #fff2; border-radius: 10px; padding: 10px; display: flex; flex-direction: column; gap: 8px; font-size: 13px; }
.cc-box h4 { margin: 0; font-size: 14px; }
.cc-box input[type="range"] { width: 100%; }
.cc-row { display: flex; flex-wrap: wrap; gap: 6px; }
.cc-btn { font: 700 13px var(--font); color: #eef2fa; background: #ffffff1a; border: 1px solid #fff3; border-radius: 8px; padding: 7px 10px; cursor: pointer; touch-action: manipulation; }
.cc-btn:hover { background: #fff3; }
.cc-btn[disabled] { opacity: .45; cursor: default; }
.cc-pc { min-height: 40px; }
.cc-bom { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.cc-bom td, .cc-bom th { border-bottom: 1px solid #fff2; padding: 3px 4px; text-align: left; }
.cc-sai { color: #ffb3b3; } .cc-dung { color: #6ee7a0; }
.cc-read { display: flex; justify-content: space-between; font-size: 14px; } .cc-read b { font-size: 16px; color: #ffcf5a; }
.cc-nv ol { margin: 0; padding-left: 18px; }
.cc-nv fieldset { border: 1px solid #fff2; border-radius: 8px; margin: 0; padding: 6px 8px; }
.cc-nv legend { font-weight: 700; padding: 0 4px; }
.cc-nv label { display: block; padding: 2px 0; cursor: pointer; }
.cc-nv .big { font-weight: 800; font-size: 14px; color: #ffcf5a; }
.cc-nv ul { margin: 0; padding-left: 18px; color: #ffd0a0; }
.cc-cu { min-height: 120px; }
@media (max-width: 900px) { .cc { grid-template-columns: 1fr; grid-template-rows: auto; overflow: auto; } .cc-col { overflow: visible; } .cc-3d { min-height: 320px; } }
`;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const nut = (text: string, onClick: () => void, cls = 'cc-btn'): HTMLButtonElement => {
  const b = el('button', cls, text);
  b.type = 'button';
  b.onclick = onClick;
  return b;
};

export function createCoCauScreen(root: HTMLElement, deps: CoCauScreenDeps): { dispose(): void } {
  if (!document.getElementById('cc-css')) {
    const s = el('style');
    s.id = 'cc-css';
    s.textContent = CSS;
    document.head.append(s);
  }
  const kv: KV = deps.kv ?? (() => {
    try {
      return localStorage;
    } catch {
      const m = new Map<string, string>();
      return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as KV;
    }
  })();
  const wrap = el('div', 'cc');
  const top = el('div', 'cc-top');
  const back = nut('← Về màn chính', deps.back, 'hm-link');
  back.dataset.act = 'home';
  top.append(back, el('h2', undefined, 'Workshop cơ cấu'));
  const left = el('nav', 'cc-col');
  left.setAttribute('aria-label', 'Danh sách module');
  const mid = el('div', 'cc-mid');
  const right = el('div', 'cc-col');
  wrap.append(top, left, mid, right);
  root.replaceChildren(wrap);

  const head = el('div', 'cc-head');
  const note = el('div', 'cc-note');
  const host3d = el('div', 'cc-3d');
  host3d.setAttribute('role', 'img');
  const msg = el('div', 'cc-msg');
  const card = el('div', 'cc-card');
  card.hidden = true;
  mid.append(head, note, host3d);

  const modes = el('div', 'cc-modes');
  modes.setAttribute('role', 'group');
  modes.setAttribute('aria-label', 'Chế độ');
  const tools = el('div', 'cc-box');
  tools.dataset.tools = '';
  const nvBox = el('div', 'cc-box cc-nv');
  right.append(modes, tools, nvBox);

  const view = deps.view(host3d);
  host3d.append(msg, card);

  // ---- trạng thái (theo module đang mở; đổi module ⇒ làm lại) ----
  let def: ModuleDef = MODULES[0];
  let mode: CheDo = 'xem';
  let explodeT = 0;
  let raMax = false;
  let daLap: string[] = [];
  let ghepTin: { ok: boolean; text: string } | null = null;
  let coc: TrangThaiCoc = { coc: {}, nhaCoc: false };
  let input = 0;
  let values: Record<string, number> = {};
  let quayDat = new Set<number>();
  let chon: Record<number, number> = {};
  let goiYHien = 0;
  let hidden: string[] = [];
  let selected: string | null = null;
  let loaded = false;
  let loadToken = 0;

  const nv = (): NhiemVu | undefined => NHIEM_VU.find((n) => n.module === def.id);
  const coCoc = () => def.joints.some((j) => j.ratchet);

  const giai = () => {
    const r = solve(def, input, coc);
    values = r.values;
    coc = r.state;
    input = values[def.input.joint] ?? input;
    view.setValues(values);
    const n = nv();
    n?.kiemTra.forEach((k, i) => {
      if (k.kieu === 'quayToi' && daQuayToi(k.giaTri, values[k.joint])) quayDat.add(i);
    });
  };

  // ---- cột trái ----
  const renderList = () => {
    const dat = new Set(docTienDo(kv).daDat);
    left.replaceChildren();
    for (const [nhom, ten] of NHOM) {
      const g = el('div', 'cc-grp');
      g.append(el('h3', undefined, ten));
      for (const m of MODULES.filter((x) => x.nhom === nhom)) {
        const b = nut('', () => void moModule(m.id), 'cc-mod');
        b.dataset.module = m.id;
        b.setAttribute('aria-current', String(m.id === def.id));
        b.append(el('span', undefined, `${m.so}. ${m.ten}`));
        const n = NHIEM_VU.find((x) => x.module === m.id);
        if (n && dat.has(n.id)) {
          const ok = el('span', 'ok', '✓');
          ok.title = 'Đã đạt nhiệm vụ';
          b.append(ok);
        }
        g.append(b);
      }
      left.append(g);
    }
    const r7 = el('details', 'cc-r7');
    r7.append(el('summary', undefined, `${ROBOTS7.length} robot mẫu`));
    for (const r of ROBOTS7) {
      const c = el('article', 'cc-robot');
      c.dataset.robot = r.id;
      c.append(el('h4', undefined, r.ten), el('div', 'tt', TRANG_THAI_ROBOT7));
      const dong = (nhan: string, v: string) => {
        const p = el('div');
        p.append(el('b', undefined, `${nhan}: `), document.createTextNode(v));
        c.append(p);
      };
      dong('Mạnh nhất', r.manhNhat);
      dong('Sức chứa', r.sucChua);
      dong('Nặng', r.nang);
      if (r.dongCo) dong('Động cơ', r.dongCo);
      dong('Lưu ý', r.luuY);
      if (r.modules.length) dong('Dùng module', r.modules.join(', '));
      if (r.video) {
        const a = el('a', undefined, 'Xem video dựng lại');
        a.href = r.video;
        a.target = '_blank';
        a.rel = 'noopener';
        c.append(a);
      } else c.append(el('span', 'cho', 'Video đang làm'));
      r7.append(c);
    }
    left.append(r7);
  };

  // ---- giữa ----
  const renderHead = () => {
    head.replaceChildren(el('h3', undefined, `Module ${def.so} · ${def.ten}`), el('p', undefined, def.viecTrenSan));
    note.textContent = def.ghiChu ?? '';
    note.hidden = !def.ghiChu;
  };
  const showCard = (id: string | null) => {
    const p = def.parts.find((x) => x.id === id);
    card.hidden = !p;
    if (!p) return;
    card.replaceChildren(el('b', undefined, p.ten), el('div', undefined, `Vật liệu: ${p.vatLieu}`), el('div', undefined, `Số lượng: ${p.soLuong}`));
  };
  const chonChiTiet = (id: string | null) => {
    selected = id;
    view.setSelected(id);
    showCard(id);
    if (mode === 'xem') renderTools();
  };

  // ---- phải: chế độ + công cụ (mỗi lúc ≤ 6 công cụ) ----
  const renderModes = () => {
    modes.replaceChildren();
    for (const [m, ten] of CHE_DO) {
      const b = nut(ten, () => datCheDo(m));
      b.dataset.mode = m;
      b.setAttribute('aria-pressed', String(m === mode));
      modes.append(b);
    }
  };
  const renderTools = () => {
    tools.replaceChildren();
    tools.dataset.tools = mode;
    // Đang tải / tải hỏng: không có công cụ nào (không để công cụ của module trước chạm vào nhiệm vụ module mới).
    if (!loaded) {
      tools.dataset.tools = 'cho';
      tools.append(el('div', undefined, 'Công cụ hiện khi hình module tải xong.'));
      return;
    }
    const gocNhin = nut('Góc nhìn ban đầu', () => view.resetCamera());
    if (mode === 'xem') {
      tools.append(el('h4', undefined, 'Xem'), el('div', undefined, 'Kéo để xoay, cuộn / chụm hai ngón để phóng, chuột phải hoặc hai ngón để kéo. Bấm một chi tiết để xem tên.'));
      const an = nut('Ẩn chi tiết này', () => {
        if (selected && !hidden.includes(selected)) hidden = [...hidden, selected];
        view.setHidden(hidden);
        chonChiTiet(null);
      });
      an.disabled = !selected;
      an.dataset.act = 'an';
      const hien = nut(`Hiện tất cả${hidden.length ? ` (${hidden.length})` : ''}`, () => {
        hidden = [];
        view.setHidden(hidden);
        renderTools();
      });
      hien.disabled = !hidden.length;
      hien.dataset.act = 'hien';
      const row = el('div', 'cc-row');
      row.append(an, hien, gocNhin);
      tools.append(row);
    } else if (mode === 'ra') {
      const s = el('input');
      s.type = 'range';
      s.min = '0';
      s.max = '1';
      s.step = '0.01';
      s.value = String(explodeT);
      s.setAttribute('aria-label', 'Rã: tách rời các chi tiết');
      s.dataset.act = 'ra';
      s.oninput = () => {
        explodeT = Number(s.value);
        view.setExplode(explodeT);
        if (explodeT >= 0.999 && !raMax) {
          raMax = true;
          renderNhiemVu();
        }
      };
      const bom = el('table', 'cc-bom');
      const th = el('tr');
      th.append(el('th', undefined, 'Chi tiết'), el('th', undefined, 'SL'), el('th', undefined, 'Vật liệu'));
      bom.append(th);
      for (const r of bangChiTiet(def)) {
        const tr = el('tr');
        tr.append(el('td', undefined, r.ten), el('td', undefined, String(r.soLuong)), el('td', undefined, r.vatLieu));
        bom.append(tr);
      }
      const row = el('div', 'cc-row');
      row.append(gocNhin);
      tools.append(el('h4', undefined, 'Rã: kéo để tách rời'), s, row, el('h4', undefined, 'Bảng chi tiết'), bom);
    } else if (mode === 'ghep') {
      tools.append(el('h4', undefined, 'Ghép: chọn chi tiết lắp tiếp theo'));
      const cards = theGhep(def, daLap);
      const pc = el('div', 'cc-row cc-pc');
      for (const c of cards) {
        const b = nut(c.ids.length > 1 ? `${c.ten} ×${c.ids.length}` : c.ten, () => thuGhep(c.ids[0]));
        b.dataset.part = c.ids[0];
        pc.append(b);
      }
      tools.append(pc);
      if (ghepTin) tools.append(el('div', ghepTin.ok ? 'cc-dung' : 'cc-sai', ghepTin.text));
      if (!cards.length) tools.append(el('div', 'cc-dung', 'Ghép xong cả module!'));
      const row = el('div', 'cc-row');
      const lai = nut('Làm lại', () => {
        daLap = [];
        ghepTin = null;
        view.setGhep(daLap);
        renderTools();
      });
      lai.dataset.act = 'lamLai';
      row.append(lai, gocNhin);
      tools.append(row);
    } else {
      const s = el('input');
      s.type = 'range';
      s.min = String(def.input.min);
      s.max = String(def.input.max);
      s.step = String((def.input.max - def.input.min) / 720);
      s.value = String(input);
      s.setAttribute('aria-label', def.input.nhan);
      s.dataset.act = 'input';
      const doc = el('div');
      const docSo = () => {
        doc.replaceChildren();
        for (const r of def.readouts) {
          const d = el('div', 'cc-read');
          d.append(el('span', undefined, r.nhan), el('b', undefined, soDo(r, values)));
          doc.append(d);
        }
      };
      s.oninput = () => {
        const truoc = quayDat.size;
        input = Number(s.value);
        giai();
        if (Math.abs(Number(s.value) - input) > 1e-9) s.value = String(input); // cóc giữ, thanh trượt không lùi
        docSo();
        if (quayDat.size !== truoc) renderNhiemVu();
      };
      docSo();
      tools.append(el('h4', undefined, def.input.nhan), s, doc);
      const row = el('div', 'cc-row');
      if (coCoc()) {
        const c = nut(coc.nhaCoc ? 'Gài cóc lại' : 'Nhả cóc', () => {
          coc = { ...coc, nhaCoc: !coc.nhaCoc };
          giai();
          renderTools();
        });
        c.dataset.act = 'coc';
        c.setAttribute('aria-pressed', String(coc.nhaCoc));
        row.append(c);
      }
      row.append(gocNhin);
      tools.append(row);
      if (coCoc()) tools.append(el('div', undefined, coc.nhaCoc ? 'Cóc đang nhả: quay ngược được.' : 'Cóc đang gài: chỉ quay được một chiều.'));
    }
  };

  const thuGhep = (id: string) => {
    const r = buocGhep(def, daLap, id);
    if (!r.ok) {
      ghepTin = { ok: false, text: r.viSao };
    } else {
      // các bản giống nhau cùng bước, cùng tên: lắp một lần
      const b = def.order.find((x) => x.parts.includes(id))!;
      const ten = def.parts.find((p) => p.id === id)?.ten;
      const cung = b.parts.filter((p) => !daLap.includes(p) && def.parts.find((q) => q.id === p)?.ten === ten);
      daLap = [...daLap, ...cung];
      ghepTin = { ok: true, text: `Đúng rồi: ${ten}${cung.length > 1 ? ` ×${cung.length}` : ''}.` };
      view.setGhep(daLap);
      if (daLap.length === def.parts.length) renderNhiemVu();
    }
    renderTools();
  };

  const datCheDo = (m: CheDo) => {
    mode = m;
    view.setMode(m);
    if (m === 'ghep') ghepTin = null;
    if (m !== 'xem' && m !== 'ra' && m !== 'chay') chonChiTiet(null);
    renderModes();
    renderTools();
  };

  // ---- thẻ nhiệm vụ ----
  const renderNhiemVu = () => {
    const n = nv();
    nvBox.replaceChildren();
    if (!n) {
      nvBox.hidden = true;
      return;
    }
    nvBox.hidden = false;
    const vals: Record<string, number> = { ...values };
    n.kiemTra.forEach((k, i) => {
      if (k.kieu === 'quayToi' && quayDat.has(i)) vals[k.joint] = k.giaTri;
    });
    const kq = danhGia(n, { raMax, ghepXong: daLap.length === def.parts.length, values: vals, chon });
    if (kq.dat && !docTienDo(kv).daDat.includes(n.id)) {
      ghiDat(kv, n.id);
      renderList();
    }
    nvBox.dataset.dat = String(kq.dat);
    const ol = el('ol');
    for (const b of n.buoc) ol.append(el('li', undefined, b));
    nvBox.append(el('h4', undefined, 'Nhiệm vụ'), el('div', 'big', n.cauHoiLon), ol);
    n.kiemTra.forEach((k, i) => {
      if (k.kieu !== 'chon') return;
      const fs = el('fieldset');
      fs.append(el('legend', undefined, k.cauHoi));
      k.luaChon.forEach((lc, j) => {
        const lb = el('label');
        const r = el('input');
        r.type = 'radio';
        r.name = `cc-${n.id}-${i}`;
        r.checked = chon[i] === j;
        r.onchange = () => {
          chon = { ...chon, [i]: j };
          renderNhiemVu();
        };
        lb.append(r, document.createTextNode(` ${lc}`));
        fs.append(lb);
      });
      if (chon[i] !== undefined) fs.append(el('div', chon[i] === k.dapAn ? 'cc-dung' : 'cc-sai', chon[i] === k.dapAn ? 'Đúng.' : 'Chưa đúng, em nghĩ thêm nhé.'));
      nvBox.append(fs);
    });
    for (const g of n.goiY.slice(0, goiYHien)) nvBox.append(el('div', 'cc-note', `Gợi ý: ${g}`));
    if (goiYHien < n.goiY.length) {
      const g = nut(`Xem gợi ý (${goiYHien + 1}/${n.goiY.length})`, () => {
        goiYHien++;
        renderNhiemVu();
      });
      g.dataset.act = 'goiY';
      nvBox.append(g);
    }
    if (kq.dat) nvBox.append(el('div', 'cc-dung big', '✓ Đạt nhiệm vụ!'));
    else {
      const ul = el('ul');
      for (const c of kq.con) ul.append(el('li', undefined, c));
      nvBox.append(el('div', undefined, 'Còn:'), ul);
    }
  };

  // ---- mở module ----
  const moModule = async (id: string) => {
    const next = MODULES.find((m) => m.id === id);
    if (!next) return;
    const mine = ++loadToken;
    def = next;
    explodeT = 0;
    raMax = false;
    daLap = [];
    ghepTin = null;
    coc = { coc: {}, nhaCoc: false };
    const j = def.joints.find((x) => x.id === def.input.joint);
    input = Math.min(def.input.max, Math.max(def.input.min, j?.at ?? 0));
    quayDat = new Set();
    chon = {};
    goiYHien = 0;
    hidden = [];
    selected = null;
    loaded = false;
    renderTools();
    card.hidden = true;
    renderList();
    renderHead();
    renderNhiemVu();
    msg.hidden = false;
    msg.replaceChildren(el('div', undefined, `Đang tải hình module ${def.so}…`));
    try {
      await view.load(def);
      if (mine !== loadToken) return;
      loaded = true;
      msg.hidden = true;
      giai();
      view.setExplode(explodeT);
      view.setGhep(daLap);
      view.setHidden(hidden);
      view.setMode(mode);
      renderTools();
    } catch (e) {
      if (mine !== loadToken) return;
      console.warn('Workshop cơ cấu:', e);
      const lai = nut('Thử lại', () => void moModule(def.id));
      lai.dataset.act = 'thuLai';
      msg.replaceChildren(el('div', undefined, `Không tải được hình module ${def.so}`), lai);
    }
  };

  // Khung hỏi Cú Mentor (Task 7) — không có `cu` thì không có khung chat. Dựng một lần, dọn khi rời màn.
  let cuDon: (() => void) | null = null;
  if (deps.cu) {
    const cuHost = el('div', 'cc-box cc-cu');
    right.append(cuHost);
    cuDon = deps.cu(cuHost, () => {
      const ten = def.parts.find((p) => p.id === selected)?.ten;
      return { module: def.id, ...(ten ? { chiTiet: ten } : {}) };
    }) ?? null;
  }

  view.onPick((id) => {
    if (!loaded) return;
    if (mode === 'ghep') {
      if (!daLap.includes(id)) thuGhep(id);
      return;
    }
    chonChiTiet(selected === id ? null : id);
  });

  renderModes();
  renderTools();
  void moModule(def.id);

  return {
    dispose() {
      loadToken++;
      cuDon?.();
      cuDon = null;
      view.dispose();
      root.replaceChildren();
    },
  };
}
