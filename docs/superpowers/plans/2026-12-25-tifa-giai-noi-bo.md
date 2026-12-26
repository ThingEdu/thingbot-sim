# Giải nội bộ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Một nhóm tự tổ chức giải nhỏ 2–30 bạn trên một máy hoặc hai máy cùng LAN, không cần mạng hay tài khoản, và có thể gửi cả giải lên tifa.thing.io.vn để ghi nhận thành tích.

**Architecture:** Logic thuần mới trong `src/fanroc/giai/noi-bo*.ts` (xếp lịch, trạng thái giải, xếp hạng bằng `rankCore`, lưu `localStorage`), một màn DOM `src/fanroc/ui/noi-bo.ts`, nối vào `main.ts` bằng đúng đường trận một máy (`newGame`) và phòng LAN (`lanCreate`) đang có. Máy chủ (kho riêng `~/Ai-Code/tifa-server`) thêm mô-đun `noi-bo.mjs` + đường `/api/noi-bo` dùng `makeKho`; trang web `/giai/` (mã ở `src/fanroc/giai/page.ts` của kho app) thêm tab xem.

**Tech Stack:** TypeScript (Vite, chạy test bằng `node --test` trên tệp `.ts`), Tauri 2 (không đổi Rust), Node `.mjs` không phụ thuộc gói ngoài ở máy chủ.

**Spec:** `docs/superpowers/specs/2026-12-25-tifa-giai-noi-bo-design.md` (anh Tuấn duyệt 25/12/2026).

## Global Constraints

- Hai kho: app `~/Ai-Code/thingbot-sim-fanroc` nhánh `feat/fanroc`; máy chủ `~/Ai-Code/tifa-server` nhánh `main`. **Không push, deploy, phát hành.**
- Không đổi giao thức LAN (`PROTO` giữ nguyên), không đổi Rust, không sửa phần đăng nhập chung `server.mjs` (`startSession`, `soMayMentor`).
- Không đổi hành vi Giải đấu ảo, Thi nhiệm vụ, giải một máy hiện có (`tournament.ts`), LAN thường.
- Thứ tự ghế: `[Đỏ0, Xanh0, Đỏ1, Xanh1]`.
- Giới hạn tạo giải: tên giải 1–60 ký tự; tên người 1–30 ký tự; 2–30 người; số trận mỗi bạn 1–6 (mặc định 3); robot máy mặc định bật, mức `'medium'` (Vừa).
- Một máy chỉ có kiểu `1v1`; `2v2` chỉ với LAN.
- Ước lượng thời gian: 6 phút mỗi trận.
- Lưu máy: khoá `localStorage` `tifa.noiBo.v1`, tối đa 20 giải.
- Máy chủ: ≤ 30 người, ≤ 400 trận, thân ≤ 256 KB (`API_BODY_MAX` sẵn có), ≤ 100 giải mỗi tài khoản; id giải khớp `/^[a-z0-9]{10}$/` (luật `ID` của `kho.mjs`; spec ghi UUID, đổi để dùng `makeKho` — ghi R198).
- Chữ hiện cho người dùng: tiếng Việt, ngắn. Chú thích mã tiếng Việt như phần còn lại của kho.
- Mỗi quyết định mới ghi một dòng R198, R199… trong `docs/fanroc/quyet-dinh.md` (cùng định dạng bảng).
- Commit kết thúc bằng hai dòng:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01P1Bo89gNcdGZ9aed1fKKGx`
- Lệnh kiểm: app `npm run test:unit`, `npm run typecheck`, `npm run build:game`; máy chủ `node --test *.test.mjs`.

## Review Focus

1. Tên người có dấu, khác hoa thường hoặc thừa khoảng trắng («Minh», « minh ») ⇒ coi là trùng, giữ bản đầu đã cắt khoảng trắng. Test ở Task 2.
2. Đá lại trận đã có kết quả rồi tắt app trước khi Lưu ⇒ mở lại vẫn là kết quả cũ, không mất, không nhân đôi. Test ở Task 3.
3. Bấm «Lưu thành tích» hai lần liền (mạng chậm) ⇒ máy chủ chỉ có một giải, `phienBan` không lùi. Test ở Task 4.
4. LAN: máy trạm đặt 1 bạn mà trận 2v2 cần 2 bạn ở Xanh ⇒ không cho bắt đầu, có lời nhắc. Test ở Task 6 (hàm thuần `kiemSoBan`).
5. `localStorage` đầy / ghi lỗi giữa giải ⇒ báo đỏ, giải trong bộ nhớ vẫn dùng tiếp được. Test ở Task 3.

---

### Task 1: Bộ xếp lịch `lichNoiBo`

**Files:**
- Create: `src/fanroc/giai/noi-bo.ts`
- Test: `src/fanroc/giai/noi-bo.test.ts`

**Interfaces:**
- Consumes: `mulberry32` từ `src/fanroc/rng.ts`.
- Produces:
  ```ts
  export type KieuGiai = '1v1' | '2v2'
  export type GheNoiBo = { nguoi: number } | { ai: true } | { trong: true }
  export type TranNoiBo = { id: string; luot: number; ghe: [GheNoiBo, GheNoiBo, GheNoiBo, GheNoiBo]; daBu: number[] }
  export function lichNoiBo(o: { soNguoi: number; kieu: KieuGiai; ai: boolean; tranMoiNguoi: number; seed: number }): TranNoiBo[]
  export const nguoiCua: (t: TranNoiBo) => number[]   // chỉ số người ở 4 ghế, theo thứ tự ghế
  ```
  `id` = `t<luot>-<k>` (k từ 1 trong lượt). `luot` từ 1.

- [ ] **Step 1: Viết test thất bại** — `noi-bo.test.ts`, quét `soNguoi` 2…30 × `kieu` 1v1/2v2 × `ai` true/false × `tranMoiNguoi` 1…6 × 3 seed:
  - mỗi người xuất hiện ở đúng `tranMoiNguoi` trận mà người đó **không** nằm trong `daBu` của trận;
  - số lần đá bù của hai người bất kỳ chênh ≤ 1;
  - không trận nào có cùng một người ở hai ghế; `daBu` ⊆ người của trận;
  - `{ ai: true }` chỉ có khi `ai === true`; `{ trong: true }` chỉ có khi `ai === false`;
  - 1v1: mỗi trận đúng 2 người, ở ghế 0 và 1 (Đỏ0, Xanh0); ghế 2, 3 là robot máy/ghế trống;
  - 2v2 `ai=true`: không có `daBu`; số «trận lệch» (trận có ghế robot máy) của hai người chênh ≤ 1;
  - 2v2, `soNguoi` 2 hoặc 3, `ai=false` ⇒ ghế thiếu là `{ trong: true }`, không đá bù;
  - `lichNoiBo(o)` gọi hai lần cùng `o` ⇒ `deepEqual`;
  - ca cụ thể: `{soNguoi:5,kieu:'1v1',ai:true,tranMoiNguoi:3,seed:7}` ⇒ 9 trận, đúng 3 trận có `daBu.length === 1`;
  - ca cụ thể: `{soNguoi:5,kieu:'2v2',ai:false,tranMoiNguoi:2,seed:7}` ⇒ mỗi lượt 2 trận, trận thứ hai có 3 người đá bù.
- [ ] **Step 2: Chạy** `node --test src/fanroc/giai/noi-bo.test.ts` — FAIL (chưa có mô-đun).
- [ ] **Step 3: Viết `lichNoiBo`.** Mỗi lượt: thử 64 cách trộn (seed con `seed*1000+luot*64+k`), chấm điểm, giữ cách điểm thấp nhất. Điểm phạt theo thứ tự ưu tiên (trọng số giảm dần): đá bù vượt luật công bằng (bị loại), trận lệch vượt luật (bị loại), số cặp người đã từng cùng sân, lệch Đỏ/Xanh. Luật nhóm cuối 2v2 thiếu r người theo spec 6.3 (r=3: Đỏ 2 bạn, Xanh 1 bạn + AI; r=2: mỗi bên 1 bạn + 1 AI; r=1: bạn ở Đỏ0, ba ghế AI). Đá bù: chọn người ít lần đá bù nhất, rồi ít trận nhất, không đang ở trận đó.
- [ ] **Step 4: Chạy lại** — PASS.
- [ ] **Step 5: Commit** `feat(noi-bo): xếp lịch giải nội bộ 1v1/2v2, đá bù công bằng`.

### Task 2: Trạng thái giải và xếp hạng

**Files:**
- Create: `src/fanroc/giai/noi-bo-giai.ts`
- Test: `src/fanroc/giai/noi-bo-giai.test.ts`

**Interfaces:**
- Consumes: Task 1; `rankCore`, `Played`, `Standing` từ `src/fanroc/tournament.ts`; `Skill` từ `src/fanroc/agent.ts`.
- Produces:
  ```ts
  export type CachChoi = 'mot-may' | 'lan'
  export type KetQuaGhe = { diem: number; phat: number }
  export type KetQuaTran = { ghe: [KetQuaGhe, KetQuaGhe, KetQuaGhe, KetQuaGhe]; diemTran: number; heSo: number; vang: number[]; lanThi: number; luc: number; ghiChu?: string }
  export interface GiaiNoiBo { v: 1; id: string; ten: string; cach: CachChoi; kieu: KieuGiai; ai: { bat: boolean; muc: Skill }; nguoi: string[]; tranMoiNguoi: number; seed: number; lich: TranNoiBo[]; ketQua: Record<string, KetQuaTran>; ketThuc: number | null; taoLuc: number; phienBan: number; daLuu: { phienBan: number; luc: number } | null }
  export function docTenNguoi(raw: string): { ten: string[]; loi: string | null }      // cắt, bỏ rỗng, bỏ trùng (NFC + toLowerCase), kiểm 2–30, ≤30 ký tự
  export function taoGiaiNoiBo(o: { ten: string; cach: CachChoi; kieu: KieuGiai; ai: { bat: boolean; muc: Skill }; nguoi: string[]; tranMoiNguoi: number; seed: number; id: string; now: number }): GiaiNoiBo  // ném Error tiếng Việt khi sai giới hạn
  export function xemTruoc(soNguoi: number, kieu: KieuGiai, tranMoiNguoi: number): string   // «12 bạn · 2v2 · 3 trận mỗi bạn ⇒ 9 trận, khoảng 54 phút»
  export function ghiKetQua(g: GiaiNoiBo, tranId: string, kq: Omit<KetQuaTran, 'lanThi'>): GiaiNoiBo   // thay kết quả cũ, lanThi = cũ + 1, phienBan + 1; ném khi đã kết thúc
  export function ghiVangCa(g: GiaiNoiBo, tranId: string, now: number): GiaiNoiBo          // cả trận vắng: mọi ghế 0, vang = mọi người
  export function ketThucGiai(g: GiaiNoiBo, now: number): GiaiNoiBo                       // trận chưa thi ⇒ ghiVangCa; ketThuc = now; phienBan + 1
  export function tranKe(g: GiaiNoiBo): string | null                                     // trận chưa thi đầu tiên theo lịch
  export type DongXepHang = { nguoi: number; ten: string; hang: number; tong: number; tran: number; vang: number; caoNhat: number; boc: boolean }
  export function xepHangNoiBo(g: GiaiNoiBo): DongXepHang[]
  export const chuaLuu: (g: GiaiNoiBo) => boolean   // daLuu === null || daLuu.phienBan < phienBan
  ```
- [ ] **Step 1: Viết test thất bại**:
  - `docTenNguoi(' Minh\nminh\n\nAn ')` ⇒ `ten: ['Minh','An']`, `loi: null`; một tên ⇒ `loi` khác null; 31 tên ⇒ `loi` khác null; tên 31 ký tự ⇒ `loi` khác null; `'Đức\nđức'` ⇒ một tên.
  - `taoGiaiNoiBo` với `cach:'mot-may', kieu:'2v2'` ném lỗi; tên giải rỗng hoặc 61 ký tự ném lỗi; `tranMoiNguoi` 0 hoặc 7 ném lỗi.
  - `xemTruoc(12,'2v2',3) === '12 bạn · 2v2 · 3 trận mỗi bạn ⇒ 9 trận, khoảng 54 phút'`; `xemTruoc(5,'1v1',3)` ⇒ `'5 bạn · 1v1 · 3 trận mỗi bạn ⇒ 9 trận, khoảng 54 phút'` (đếm cả trận đá bù).
  - `ghiKetQua` hai lần cùng trận ⇒ `lanThi === 2`, chỉ kết quả sau còn, `phienBan` tăng 2.
  - Xếp hạng: người trong `daBu` không được tính trận đó; người trong `vang` được tính 0 điểm trận đó (vào `tran`, tăng `vang`); robot máy không có dòng; giải 4 người 1v1 xong hết ⇒ mọi `tran === tranMoiNguoi`.
  - `ketThucGiai` khi còn 2 trận chưa thi ⇒ hai trận có `vang` đủ người, mọi dòng xếp hạng `tran === tranMoiNguoi`.
  - Ca cụ thể xếp hạng: 2 người 1v1 `ai:true`, 1 trận/bạn, trận điểm ghế `[{diem:40,phat:0},{diem:30,phat:10},…]` ⇒ hạng 1 là người ghế 0 (`tong 40`), hạng 2 người ghế 1 (`tong 30`).
- [ ] **Step 2: Chạy** `node --test src/fanroc/giai/noi-bo-giai.test.ts` — FAIL.
- [ ] **Step 3: Viết.** `xepHangNoiBo` dựng mỗi trận đã có kết quả một `Played` với `teams` gồm id người (chuỗi `String(i)`) được tính: người vắng ⇒ `{score:0, penalty:0}` và đóng góp hệ số 0; gọi `rankCore(g.seed, ids, played, g.ketThuc === null)`. Hệ số 0 cho người vắng: tách các người vắng của một trận thành một `Played` riêng `multPct: 0`.
- [ ] **Step 4: Chạy lại** — PASS.
- [ ] **Step 5: Commit** `feat(noi-bo): trạng thái giải, điểm danh, kết thúc, xếp hạng luật mục E`.

### Task 3: Lưu giải trên máy

**Files:**
- Create: `src/fanroc/giai/noi-bo-luu.ts`
- Test: `src/fanroc/giai/noi-bo-luu.test.ts`

**Interfaces:**
- Consumes: Task 2 (`GiaiNoiBo`).
- Produces:
  ```ts
  export const KHOA_NOI_BO = 'tifa.noiBo.v1'
  export const TOI_DA_GIAI = 20
  export type MucLuu = { id: string; giai: GiaiNoiBo } | { id: string; hong: true }
  export function taoKhoNoiBo(kv: Pick<Storage, 'getItem' | 'setItem'> | null): { ds(): MucLuu[]; luu(g: GiaiNoiBo): boolean; xoa(id: string): boolean; daDay(): boolean }
  export function taoIdGiai(rand?: () => number): string   // 10 ký tự [a-z0-9]
  export function hopLeGiai(v: unknown): v is GiaiNoiBo
  ```
  Dữ liệu trong khoá: `{ v: 1, giai: Record<id, unknown> }`; một giải không qua `hopLeGiai` ⇒ `{ id, hong: true }`, giải khác vẫn đọc được. `luu` trả `false` khi `setItem` ném (đầy bộ nhớ) — không ném ra ngoài. `luu` giải mới khi đã có 20 ⇒ trả `false`, không ghi (màn kiểm `daDay()` trước).
- [ ] **Step 1: Viết test thất bại** dùng `Map` giả `Storage`: lưu rồi tạo kho mới đọc lại ⇒ `deepEqual`; một giải bị sửa thành `{x:1}` ⇒ mục đó `hong`, giải còn lại nguyên; `setItem` ném ⇒ `luu` trả `false`, `ds()` vẫn trả bản trước; 20 giải + giải thứ 21 ⇒ `luu` `false`, `daDay()` `true`; `ghiKetQua` hai lần (Task 2) rồi chỉ lưu lần đầu ⇒ đọc lại thấy kết quả lần đầu; `taoIdGiai()` khớp `/^[a-z0-9]{10}$/`.
- [ ] **Step 2: Chạy** — FAIL. **Step 3: Viết.** **Step 4: Chạy** — PASS.
- [ ] **Step 5: Commit** `feat(noi-bo): lưu giải nội bộ trên máy (localStorage, chịu dữ liệu hỏng)`.

### Task 4: Máy chủ `/api/noi-bo` (kho `~/Ai-Code/tifa-server`)

**Files:**
- Create: `noi-bo.mjs`, `noi-bo.test.mjs`, `api-noi-bo.test.mjs`
- Modify: `server.mjs` (đọc `NOI_BO_DIR` ở `makeGate` như `giaiDir`; đường `/api/noi-bo` cạnh `/api/giai` ~dòng 791; chú thích đầu tệp liệt kê biến môi trường)

**Interfaces:**
- Consumes: `makeKho(dir)` (`kho.mjs`: `doc(id)`, `ghi(g, nhatKy)`, danh sách tệp như `giai.mjs` dùng); `auth(req)`, `json`, `readBody(req, API_BODY_MAX)` sẵn có trong `server.mjs`.
- Produces (HTTP, JSON, cần đăng nhập mentor/admin như `/api/giai`; `NOI_BO_DIR` rỗng ⇒ 404):
  - `PUT /api/noi-bo/:id` thân = `GiaiNoiBo` của app (Task 2) + `ungDung: string` + `xepHang: DongXepHang[]` ⇒ `200 { phienBan, luc }`. Lần đầu: tạo, `chuSoHuu = user.username`. Đã có: chủ khác (kể cả admin) ⇒ 403; `phienBan` mới < đang có ⇒ `200` trả bản đang có, không ghi; bằng ⇒ `200`, không ghi; lớn hơn ⇒ ghi đè.
  - `GET /api/noi-bo` ⇒ tóm tắt `{ id, ten, kieu, cach, soNguoi, soTran, daThi, ketThuc, luuLuc, chuSoHuu }[]` của mình (admin: tất cả).
  - `GET /api/noi-bo/:id` ⇒ bản đầy đủ (chủ hoặc admin), khác ⇒ 403, không có ⇒ 404.
  - `DELETE /api/noi-bo/:id` (chủ) ⇒ ẩn (`an: true`, vẫn giữ tệp), các GET bỏ qua giải ẩn.
  - `noi-bo.mjs`: `export function kiemGiaiNoiBo(b)` ném `LoiNoiBo(400, …)` khi sai hình dạng/giới hạn (Global Constraints); `export function ghiDe(cu, moi, user, now)` ⇒ `{ ghi: boolean, ban }` theo luật trên; `export class LoiNoiBo extends Error { code }`.
- [ ] **Step 1: Viết test thất bại** — `noi-bo.test.mjs` cho `kiemGiaiNoiBo` (31 người, 401 trận, tên giải 61 ký tự, id sai luật ⇒ 400) và `ghiDe` (chủ khác 403; bản cũ hơn không ghi; bằng không ghi; mới hơn ghi). `api-noi-bo.test.mjs` theo khung `api-giai.test.mjs` (Notebook giả): mentor PUT rồi GET thấy; PUT hai lần cùng `phienBan` ⇒ một tệp, `nhat-ky.jsonl` một dòng ghi; mentor khác PUT cùng id ⇒ 403; chưa đăng nhập ⇒ 401; tài khoản học sinh (Notebook trả `kind:'student'`) không đăng nhập được; mentor có 100 giải PUT giải mới ⇒ 400; DELETE rồi GET danh sách không còn.
- [ ] **Step 2: Chạy** `node --test noi-bo.test.mjs api-noi-bo.test.mjs` — FAIL.
- [ ] **Step 3: Viết** `noi-bo.mjs` và đường trong `server.mjs`. Ghi tuần tự theo id bằng chuỗi Promise như `suaGiai` (không cần SSE). Đếm giải của một tài khoản bằng cách đọc danh sách tệp lúc PUT tạo mới.
- [ ] **Step 4: Chạy** toàn bộ `node --test *.test.mjs` — PASS (122 test cũ vẫn xanh).
- [ ] **Step 5: Commit** (kho tifa-server) `feat(noi-bo): nhận cả giải nội bộ, ghi đè theo phienBan`.

### Task 5: Lời gọi API phía app

**Files:**
- Modify: `src/fanroc/giai/api.ts` (thêm vào `GiaiApi`)
- Test: `src/fanroc/giai/noi-bo-api.test.ts`

**Interfaces:**
- Consumes: Task 2 (`GiaiNoiBo`, `xepHangNoiBo`), Task 4 (HTTP).
- Produces trên `GiaiApi`:
  ```ts
  luuNoiBo(g: GiaiNoiBo, ungDung: string): Promise<{ phienBan: number; luc: number }>   // PUT, thân = g + ungDung + xepHang: xepHangNoiBo(g)
  dsNoiBo(): Promise<NoiBoTomTat[]>
  xemNoiBo(id: string): Promise<GiaiNoiBo & { xepHang: DongXepHang[]; chuSoHuu: string }>
  ```
  `NoiBoTomTat` khai báo trong `api.ts` đúng trường của Task 4.
- [ ] **Step 1: Test** bằng `fetch` giả: `luuNoiBo` gửi `PUT` tới `/api/noi-bo/<id>` có `authorization: Bearer <token>`, thân có `xepHang` và `ungDung`; máy chủ trả 401 ⇒ ném `LoiApi` có `code 401`; lỗi mạng ⇒ `LoiApi` `code 0`.
- [ ] **Step 2–4:** FAIL ⇒ viết ⇒ PASS.
- [ ] **Step 5: Commit** `feat(noi-bo): GiaiApi luuNoiBo / dsNoiBo / xemNoiBo`.

### Task 6: Màn Giải nội bộ

**Files:**
- Create: `src/fanroc/ui/noi-bo.ts`, `src/fanroc/ui/noi-bo.test.ts`
- Modify: CSS theo chỗ các màn khác đang để kiểu (cùng tệp/khối với `ui/giai-host.ts`)

**Interfaces:**
- Consumes: Tasks 1–3, 5.
- Produces:
  ```ts
  export type NoiBoView = 'ds' | 'tao' | 'giai' | 'diem-danh' | 'ket-qua'
  export function nhanGhe(g: GiaiNoiBo, t: TranNoiBo, k: number): string    // tên, '🤖 Robot máy · Vừa', '—'; thêm ' (đá bù)'
  export function kiemSoBan(g: GiaiNoiBo, t: TranNoiBo, coMat: number[], host: 1 | 2, tram: 1 | 2 | null): string | null  // lời nhắc đỏ hoặc null
  export function chayTrenHost(g: GiaiNoiBo, t: TranNoiBo, coMat: number[]): boolean   // LAN mà Xanh không còn ai có mặt
  export type NoiBoActions = {
    taoGiai(g: GiaiNoiBo): void; moGiai(id: string): void; xoaGiai(id: string): void; ve(): void
    thi(tranId: string, coMat: number[]): void          // sau điểm danh
    luuKetQua(): void; daLai(): void
    ketThuc(): void; luuThanhTich(): void; xemWeb(): void
  }
  export function createNoiBoScreen(root: HTMLElement, act: NoiBoActions): {
    show(v: NoiBoView, s: { ds?: MucLuu[]; giai?: GiaiNoiBo; tranId?: string; ketQua?: { kq: KetQuaTran; rotMang?: string }; trangThaiLuu?: string; loi?: string }): void
    hide(): void
  }
  ```
  - `kiemSoBan` câu chữ: `'Trận này máy trạm cần 2 bạn — vào ⚙ › Hai bạn chơi'` / `'Trận này máy trạm cần 1 bạn — vào ⚙ › tắt Hai bạn chơi'`, tương tự `'máy Host'`; `tram === null` (chưa có máy trạm) ⇒ null.
  - Khung tạo: các ô theo spec 6.1 (mặc định bật robot máy · Vừa, 3 trận); cách chơi Một máy ⇒ ô 2v2 mờ kèm `'2v2 cần hai máy LAN'`; dòng `xemTruoc` cập nhật khi gõ; nút Tạo giải mờ khi `docTenNguoi(...).loi`.
  - Màn giải theo spec 6.4: trạng thái lưu `'Chưa lưu'` / `'Đã lưu lúc HH:MM'` / `'Có trận mới chưa lưu'`; Kết thúc giải bấm hai lần, còn n trận chưa thi thì lần đầu hiện `'Còn n trận chưa thi: các bạn trong những trận đó nhận 0 điểm trận ấy'`; Xoá giải yêu cầu gõ lại tên. Bảng cột Hạng · Tên · Tổng · Trận · Vắng · Cao nhất, `'tạm tính'` khi chưa kết thúc; bục ba hạng đầu khi đã kết thúc.
  - Điểm danh: danh sách người của trận, mặc định tích «có mặt»; bỏ hết ⇒ nút đổi thành `'Ghi vắng cả trận'`.
  - Kết quả: điểm trận, hệ số nhân (`multText` của `ui/tournament.ts`), mỗi người: điểm, phạt; dòng `rotMang` nếu có; nút Lưu kết quả (mặc định, phím Enter) / Đá lại.
- [ ] **Step 1: Test thuần** `nhanGhe` (robot máy mức Khó ⇒ `'🤖 Robot máy · Khó'`; người đá bù ⇒ `'An (đá bù)'`), `kiemSoBan` (2v2 Xanh cần 2, `tram 1` ⇒ câu đúng chữ ở trên; vắng 1 bạn Xanh ⇒ cần 1), `chayTrenHost` (2v2 r=1 ⇒ true; 1v1 bạn Xanh vắng ⇒ true; đủ người ⇒ false; `cach:'mot-may'` ⇒ false).
- [ ] **Step 2–4:** FAIL ⇒ viết ⇒ PASS; `npm run typecheck` sạch.
- [ ] **Step 5: Commit** `feat(noi-bo): màn giải nội bộ (danh sách, tạo, lịch, điểm danh, kết quả)`.

### Task 7: Nối vào trận một máy, phòng LAN và ô màn chính

**Files:**
- Modify: `src/fanroc/main.ts`, `src/fanroc/ui/home.ts` (+ `home.test.ts`), `src/fanroc/ui/router.ts` (thêm `Screen` `'noiBo'`, `'nbmatch'`), `src/fanroc/ui/lan.ts` (nút «Giải nội bộ»)
- Modify: `scripts/fanroc-e2e.mjs` (dòng ~938 và ~959: danh sách ô và đường mũi tên của màn chính)

**Interfaces:**
- Consumes: Tasks 1–3, 5, 6; trong `main.ts`: `newGame`, `GameSession.create({mode:'match', seed, seats})`, `lanCreate`, `net.host(name)`, `lanSeats`, `giaiXacNhan` (làm mẫu), `penaltyPoints`, `editors.link(p)`, `idle[i]` (ghế trống), `showTour('keytest')` (Thử phím), `lanInfo`.
- Produces: không có giao diện mới cho task khác; hành vi:
  - `TileId` thêm `'noibo'` (nhãn `'Giải nội bộ'`), đặt sau `'thi'` trong `TILES`, mũi tên: `thi ⇒ ArrowRight ⇒ noibo`, `noibo ⇒ ArrowLeft ⇒ thi`. Cập nhật test `home.test.ts` và e2e.
  - Biến `nbTran: { giaiId: string; tranId: string; coMat: number[]; tren: 'mot-may' | 'host' | 'lan'; rotMang: string | null } | null` giống `giaiTran`.
  - Trận một máy hoặc chạy trên Host: `newGame` khi `screen === 'nbmatch'` dựng 4 ghế theo `ghe` của trận: người có mặt ⇒ `{ kind: 'program', link: editors.link(p) }` (p = 0 cho người đầu tiên, 1 cho người thứ hai trên máy), `ai` ⇒ `{ kind:'agent', skill: g.ai.muc }`, `trong` hoặc vắng ⇒ `{ kind:'program', link: idle[i] }`; tên ghế = `nhanGhe`; seed sân = `(g.seed * 31 + chỉ số trận * 7919) % 2147483647`. Trận đầu tiên có 2 bạn trên máy của giải ⇒ Thử phím trước.
  - LAN: `lanCreate` nhận tên phòng tuỳ chọn; giải nội bộ gọi với `` `${g.ten} · Trận ${n}` `` (n = vị trí trận trong lịch, từ 1). Khi trận LAN của giải bắt đầu, ở máy Host đè `s.teams` bằng tên theo lịch và đè ghế `ai`/`trong`/vắng như trên (cùng chỗ `if (host && giaiTran)` ~dòng 290). Phòng chờ hiện lời `kiemSoBan(...)` và chặn bắt đầu khi khác null.
  - Máy trạm rớt quá `REJOIN_MS` giữa trận ⇒ ghi `rotMang = 'máy trạm rớt mạng lúc m:ss'` (thời gian trận).
  - Hết trận (cả ba đường) ⇒ màn `ket-qua`; Lưu kết quả ⇒ `ghiKetQua` với `ghe` lấy như `giaiXacNhan` (`r.teams[k].score`, `penaltyPoints(m.pens[k], r.score.total)`), `vang` = người của trận không có mặt, rồi `kho.luu`; `luu` trả `false` ⇒ báo đỏ `'Không lưu được giải — tắt app sẽ mất trận này'`, giải trong bộ nhớ vẫn dùng tiếp. Đá lại ⇒ như `lanAgain` / chạy lại trận một máy. Thoát giữa trận ⇒ không ghi gì.
  - «Lưu thành tích»: chưa có token ⇒ khung đăng nhập dùng chung với Giải đấu ảo; `api.luuNoiBo(g, phiên bản app)` ⇒ đặt `g.daLuu = { phienBan: g.phienBan, luc }` và lưu máy; lỗi ⇒ hiện `LoiApi.message`, giải không đổi. «Xem trên web» mở `${mayChu()}/giai/#noi-bo/${id}` qua cách mở link ngoài sẵn có (`ui/external.ts`).
- [ ] **Step 1:** Sửa `home.test.ts` cho ô mới — chạy, FAIL.
- [ ] **Step 2:** Viết phần `home.ts`, `router.ts`, `lan.ts`, `main.ts` như trên.
- [ ] **Step 3:** `npm run test:unit` và `npm run typecheck` — PASS.
- [ ] **Step 4: e2e mới trong `scripts/fanroc-e2e.mjs`** (khối «Giải nội bộ», theo khung LAN ~dòng 2135):
  - NB1: tạo giải Một máy 4 bạn 1v1 robot máy bật 1 trận/bạn qua giao diện; với mỗi trận dùng `__fanroc` để kết thúc trận nhanh như các phép thử giải đấu; Lưu kết quả; kiểm bảng có 4 dòng, Kết thúc giải hiện bục.
  - NB2: hai trang + hub; giải LAN 5 bạn 2v2 robot máy tắt 1 trận/bạn; máy trạm đặt 2 bạn; thi hết; kiểm có trận đá bù và tên phòng máy trạm thấy là `'<giải> · Trận 1'`.
  - NB3: Lưu thành tích khi máy chủ giả trả lỗi mạng ⇒ hiện lỗi, giải còn nguyên sau tải lại trang.
  Chạy `npm run e2e:fanroc` — các phép thử mới và cũ xanh.
- [ ] **Step 5: Commit** `feat(noi-bo): nối giải nội bộ vào trận một máy, phòng LAN và màn chính`.

### Task 8: Tab «Giải nội bộ» trên web `/giai/`

**Files:**
- Modify: `src/fanroc/giai/page.ts`
- Test: thêm hàm thuần vào `src/fanroc/giai/noi-bo-giai.test.ts` nếu tách hàm dựng dòng (vd `dongLichWeb`)

**Interfaces:**
- Consumes: Task 5 (`dsNoiBo`, `xemNoiBo`), Task 6 (`nhanGhe`).
- Produces: tab thứ hai trên trang `/giai/` cạnh danh sách Giải đấu ảo; mở thẳng bằng `#noi-bo/<id>`. Danh sách giải của mình (admin: mọi giải, có cột chủ giải); bấm vào ⇒ lịch, kết quả, bảng xếp hạng do app gửi (`xepHang`), dòng `'Giải do nhóm tự tổ chức, điểm do máy của nhóm ghi.'`. Chỉ đọc. Không đổi phần Giải đấu ảo của trang.
- [ ] **Step 1–4:** test hàm thuần (nếu có) FAIL ⇒ viết ⇒ PASS; `npm run build:game` thành công và `dist-game/giai.html` còn mở được bằng `npm run preview` (xem bằng mắt hai tab).
- [ ] **Step 5: Commit** `feat(noi-bo): tab giải nội bộ trên trang web /giai/`.

### Task 9: Tài liệu, quyết định, phiên bản

**Files:**
- Modify: `docs/fanroc/quyet-dinh.md` (R198 trở đi: id 10 ký tự; luật sự cố/điểm danh 25/12; trận r=1 chạy trên Host; chỉ Host hiện tên theo lịch; `phienBan` tăng mỗi lần đổi; một máy cho mỗi mentor giữ nguyên; tên phòng chỉ cho Giải nội bộ)
- Modify: hướng dẫn mentor/học sinh trong `docs/fanroc/` (mục Giải nội bộ: tạo giải, điểm danh, sự cố, Lưu thành tích)
- Modify: `src-tauri/tauri.conf.json` `"version": "0.9.10"` (và `Cargo.toml` nếu cùng số)
- Modify: `~/Ai-Code/tifa-server/README.md` (biến `NOI_BO_DIR`)
- [ ] **Step 1:** Viết tài liệu. **Step 2:** `npm run test:unit`, `npm run typecheck`, `npm run build:game`, bên máy chủ `node --test *.test.mjs` — PASS. **Step 3: Commit** mỗi kho một commit `docs(noi-bo): …`.
