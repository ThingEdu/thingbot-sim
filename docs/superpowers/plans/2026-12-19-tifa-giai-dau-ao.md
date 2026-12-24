# Giải đấu ảo nhiều cụm sân — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ban tổ chức tạo giải nhiều bảng (cụm sân) trên tifa.thing.io.vn; máy Host của mỗi bảng (TiFa) xếp lịch, cho thi LAN, trọng tài xác nhận rồi đẩy kết quả lên; ai cũng xem lịch, kết quả, xếp hạng trực tiếp.

**Architecture:** Máy chủ là `scripts/tifa-web/server.mjs` (Node ≥ 22, không gói ngoài) thêm mô hình giải thuần (`giai.mjs`), kho tệp JSON (`kho.mjs`), API + SSE. Trang xem `giai.html` là một đầu vào Vite mới, tính xếp hạng ở trình duyệt bằng `rankCore` dùng chung với game. Máy Host là một màn mới trong TiFa gọi API bằng Bearer token, có hàng chờ gửi lại; trận vẫn là thi LAN hai máy đang có.

**Tech Stack:** Node 22 (`node:http`, `node:test`), TypeScript + Vite (game), Tauri 2 (CSP), Playwright (e2e, mượn từ `../thingblock-editor-sim`).

**Spec:** `docs/superpowers/specs/2026-12-19-tifa-giai-dau-ao-online-design.md` (phần A, mục 4.1, 4.2, 6).

## Global Constraints

- Máy chủ: Node ≥ 22, **không thêm gói npm** vào `scripts/tifa-web/` (202 chạy `~/node/bin/node`).
- Đăng nhập: tài khoản Thing Notebook qua cổng sẵn có; chỉ loại `mentor` và `admin` (`ALLOWED_KINDS`); một tài khoản một máy (máy sau thắng) giữ nguyên.
- **Chỉ tài khoản Host của bảng** được đẩy lịch và kết quả của bảng đó (admin cũng KHÔNG được sửa điểm).
- **Chỉ kết quả trọng tài đã xác nhận** mới được gửi. Gửi lại cùng trận = thi lại: kết quả mới thay cũ, `lanThi` tăng, giữ lịch sử.
- Không đổi luật chơi / cách chấm: điểm đội lấy từ `m.result()` + `penaltyPoints` như `finishTourMatch` (`src/fanroc/main.ts:1287`); xếp hạng bằng `rankCore` (`src/fanroc/tournament.ts`).
- Lịch: `makeSchedule` (`src/fanroc/btc/schedule.ts`) với `fields: 1`; mỗi đội **3–10 trận**. Quy mô (anh Tuấn chốt 19/12): **mỗi bảng 8–30 đội**, **một giải = một khu vực ≤ 100 đội** (chuẩn 50–100; dưới 50 chỉ nhắc ở khung tạo giải, không chặn).
- Chữ hiển thị tiếng Việt; tên sân do Ban tổ chức đặt (vd "Sân Tạ Quang Bửu").
- Địa chỉ máy chủ trong app: `https://tifa.thing.io.vn`; CSP Tauri `connect-src` phải có địa chỉ này.
- **Xem giải cũng phải đăng nhập Thing Notebook** (anh Tuấn chốt 19/12): không có đường công khai nào; `/giai/*`, `/assets/*`, mọi `/api/giai*` đi sau cổng như trang game. Người xem vẫn không thấy email Host/mentor/người tạo (`congKhai` = bản cho người xem).
- **Chống quá tải SSE:** một phiên một kết nối (kết nối mới đóng kết nối cũ cùng `sid`), tối đa 500 kết nối toàn máy chủ (quá ⇒ 503, trang hỏi lại sau 30 s).
- **Máy trạm** (máy đội) = TiFa desktop, chỉ nối LAN vào máy Host, không đăng nhập; **chỉ máy Host** đăng nhập (Bearer) và nói chuyện với máy chủ.

## Review Focus

1. **Mất mạng ở máy Host giữa giải** — kết quả đã xác nhận không được mất; gửi lại khi có mạng, không gửi trùng thành "thi lại" giả (gửi lại cùng `maGui` thì máy chủ coi là một lần) → test ở Task 1 (`maGui` trùng không tăng `lanThi`) và Task 5 (hàng chờ).
2. **Host đẩy kết quả cho trận không thuộc bảng mình / đội lạ / số điểm vô lý** (âm, NaN, hệ số ngoài 100–300) → 4xx, không ghi → test Task 1.
3. **Hai cửa sổ xem cùng lúc + Host ghi liên tục** — trang xem phải nhận cập nhật (SSE) và không vỡ khi kết nối SSE rớt (tự nối lại) → test Task 3 (SSE nhận sự kiện sau ghi).
4. **Đổi lịch sau khi đã có kết quả** (thêm đội muộn) — trận đã có kết quả không được đổi/xoá → test Task 1.
5. **Lộ email Host cho người xem** → test Task 3 (`GET /api/giai/:id` của mentor thường không chứa '@').
6. **Quá tải trang xem** (nhiều tab, nhiều máy) → test Task 3 (cùng phiên mở 2 SSE ⇒ cái đầu bị đóng; vượt trần ⇒ 503).

---

## File Structure

| Tệp | Trách nhiệm |
|-----|-------------|
| `scripts/tifa-web/giai.mjs` (mới) | Mô hình giải thuần: tạo, đặt lịch, ghi kết quả, bản công khai, lỗi có mã HTTP |
| `scripts/tifa-web/kho.mjs` (mới) | Đọc/ghi giải ra tệp JSON nguyên tử + sao lưu + nhật ký |
| `scripts/tifa-web/server.mjs` (sửa) | Bearer token, CORS app, API giải (sau đăng nhập), SSE có trần, phục vụ `/giai/:id` |
| `src/fanroc/rng.ts` (mới) | `mulberry32` tách khỏi `world.ts` để trang xem không kéo Rapier |
| `src/fanroc/giai/types.ts` (mới) | Kiểu TS của giải (khớp `giai.mjs`) |
| `src/fanroc/giai/xep-hang.ts` (mới) | Kết quả bảng → `Played[]` → `rankCore` |
| `src/fanroc/giai/page.ts`, `giai.html` (mới) | Trang xem trực tiếp + khung tạo giải cho admin |
| `src/fanroc/giai/api.ts` (mới) | Gọi API từ TiFa (đăng nhập Bearer, lấy giải, đặt lịch, gửi kết quả) |
| `src/fanroc/giai/hang-cho.ts` (mới) | Hàng chờ kết quả đã xác nhận, lưu `Store`, gửi lại |
| `src/fanroc/ui/giai-host.ts` (mới) | Màn "Giải đấu ảo — máy Host" |
| `src/fanroc/main.ts`, `src/fanroc/ui/router.ts`, `src/fanroc/ui/tournament.ts` (sửa) | Nối màn mới, ngữ cảnh trận giải ảo ở cuối trận LAN, nút vào |
| `vite.game.config.ts`, `src-tauri/tauri.conf.json` (sửa) | Đầu vào `giai.html`; CSP |
| `scripts/tifa-web/e2e-giai.mjs` (mới) | Thử đầu cuối với Notebook giả |

---

### Task 1: Mô hình giải thuần (`giai.mjs`)

**Files:**
- Create: `scripts/tifa-web/giai.mjs`
- Test: `scripts/tifa-web/giai.test.mjs`

**Interfaces:**
- Produces:
  - `class LoiGiai extends Error { constructor(http: number, message: string) }`
  - `taoGiai(input: { ten: string; vung: string; ngay?: string; bang: { ten: string; host: string; doi: { ten: string; truong?: string; tinh?: string }[] }[] }, tao: string, now: number): Giai` — id giải 10 ký tự ngẫu nhiên `[a-z0-9]`, bảng `b1..`, đội `d1..` (đếm chung cả giải), `host` chữ thường, `trangThai: 'chuan-bi'`.
  - `datLich(g: Giai, bangId: string, user: { username: string }, tranDau: { id: string; luot: number; do: [string, string]; xanh: [string, string] }[], now: number): Giai`
  - `ghiKetQua(g: Giai, bangId: string, tranId: string, user: { username: string }, kq: { maGui: string; doi: Record<string, { diem: number; phat: number }>; diemTran: number; heSo: number; ghiChu?: string }, now: number): Giai`
  - `congKhai(g: Giai): object` — bỏ `host`, `tao`, `lichSu[].boi`; thêm `bang[].coHost: boolean`.
  - Kiểu `Giai` = `{ id, ten, vung, ngay, trangThai, tao, taoLuc, bang: Bang[] }`, `Bang` = `{ id, ten, host, doi: Doi[], tranDau: Tran[], ketQua: Record<tranId, KetQua>, capNhat }`, `KetQua` = `{ maGui, doi, diemTran, heSo, ghiChu, boi, luc, lanThi, lichSu: Omit<KetQua,'lichSu'>[] }`.
  - Mọi hàm thuần: trả bản sao mới, không sửa đầu vào.

- [ ] **Step 1: Viết test thất bại** — các test (tên + khẳng định chính):
  - `taoGiai: 2 bảng, đội đánh số chung, host chữ thường` — `g.bang[1].doi[0].id === 'd9'` khi bảng 1 có 8 đội; `host` `'Ban@X.vn'` → `'ban@x.vn'`; tên giải rỗng → `LoiGiai` http 400; bảng không có host → 400; bảng 7 đội hoặc 31 đội → 400; giải tổng 101 đội → 400; 30 đội/bảng, tổng 100 → được.
  - `datLich: chỉ host của bảng` — user khác → `LoiGiai` 403; host → lưu `tranDau`.
  - `datLich: đội phải thuộc bảng, 4 đội khác nhau` — đội `d99` → 400; trùng đội trong trận → 400.
  - `datLich: không đổi/xoá trận đã có kết quả` — có kết quả `t1`, lịch mới thiếu `t1` hoặc đổi đội của `t1` → 409.
  - `ghiKetQua: đúng 4 đội của trận, số hợp lệ` — thiếu đội → 400; `diem: -1`, `NaN`, `heSo: 99` hoặc `301`, `diemTran > 5000` → 400; tranId lạ → 404; người không phải host (kể cả admin) → 403.
  - `ghiKetQua: thi lại tăng lanThi, giữ lịch sử` — gửi 2 lần với `maGui` khác → `lanThi === 2`, `lichSu.length === 1`, kết quả hiện hành = lần 2.
  - `ghiKetQua: gửi lại cùng maGui không phải thi lại` — gửi 2 lần cùng `maGui` → `lanThi === 1`.
  - `congKhai: không lộ tài khoản` — `JSON.stringify(congKhai(g))` không chứa `'@'` khi host/tao là email; `coHost === true`.
  - `thuần: không sửa đầu vào` — `structuredClone(g)` trước = `g` sau mỗi hàm.

- [ ] **Step 2: Chạy, thấy thất bại**
  Run: `node --test scripts/tifa-web/giai.test.mjs` — Expected: FAIL (module không có).

- [ ] **Step 3: Viết `giai.mjs`** theo Interfaces. Giới hạn: tên ≤ 120 ký tự, ≤ 12 bảng, **8–30 đội/bảng**, **≤ 100 đội/giải**, ≤ 400 trận/bảng; `trangThai` chuyển `'dang-thi'` ở kết quả đầu tiên.

- [ ] **Step 4: Chạy, thấy qua** — `node --test scripts/tifa-web/giai.test.mjs` — Expected: PASS hết.

- [ ] **Step 5: Phá thử** — cho `ghiKetQua` bỏ kiểm tra host ⇒ test 403 phải đỏ; trả lại.

- [ ] **Step 6: Commit** — `git add scripts/tifa-web/giai.*; git commit -m "tifa-web: mô hình giải đấu ảo (bảng, lịch, kết quả trọng tài xác nhận, thi lại)"`

### Task 2: Kho tệp (`kho.mjs`)

**Files:**
- Create: `scripts/tifa-web/kho.mjs`
- Test: `scripts/tifa-web/kho.test.mjs`

**Interfaces:**
- Produces: `makeKho(dir: string): { doc(id: string): Promise<Giai | null>; ghi(g: Giai, nhatKy: { boi: string; viec: string; tranId?: string; lanThi?: number }): Promise<void>; danhSach(): Promise<{ id, ten, vung, ngay, trangThai }[]> }`
  - Tệp `dir/<id>.json`; ghi qua `<id>.json.tmp` + `rename`; trước khi ghi, bản cũ chép vào `dir/bak/<id>-<luc>.json`, giữ 20 bản mới nhất mỗi giải; nhật ký nối dòng `dir/nhat-ky.jsonl` `{ t, id, ...nhatKy }`.
  - Ghi tuần tự theo từng `id` (chuỗi Promise) để hai yêu cầu cùng lúc không đè nhau.
  - `id` chỉ nhận `^[a-z0-9]{10}$` (chặn đường dẫn lạ).

- [ ] **Step 1: Test thất bại** — `ghi rồi doc ra y hệt`; `id lạ "../x" → doc trả null, ghi ném lỗi`; `ghi 25 lần ⇒ bak còn 20 tệp của giải đó`; `nhật ký có đủ dòng`; `hai ghi song song cùng id ⇒ tệp cuối là JSON hợp lệ của lần ghi sau`; `danhSach không có trường host`.
- [ ] **Step 2:** `node --test scripts/tifa-web/kho.test.mjs` — FAIL.
- [ ] **Step 3:** Viết `kho.mjs`.
- [ ] **Step 4:** chạy lại — PASS.
- [ ] **Step 5: Commit** — `tifa-web: kho tệp giải đấu (ghi nguyên tử, sao lưu 20 bản, nhật ký)`

### Task 3: API giải + Bearer + SSE có trần (`server.mjs`)

**Files:**
- Modify: `scripts/tifa-web/server.mjs`
- Test: `scripts/tifa-web/server.test.mjs` (thêm), `scripts/tifa-web/api-giai.test.mjs` (mới)

**Interfaces:**
- Consumes: Task 1 (`taoGiai`, `datLich`, `ghiKetQua`, `congKhai`, `LoiGiai`), Task 2 (`makeKho`).
- Produces (HTTP, JSON `application/json; charset=utf-8`):
  - `POST /api/dang-nhap` → thân thêm `token` (cùng giá trị cookie).
  - Xác thực: cookie `tifa_s` **hoặc** `Authorization: Bearer <token>`; cùng `check()` (một tài khoản một máy giữ nguyên).
  - CORS chỉ cho `Origin` ∈ {`tauri://localhost`, `http://tauri.localhost`, `https://tauri.localhost`}: trả `access-control-allow-origin` đúng origin, `allow-headers: authorization, content-type`, `allow-methods: GET, POST, PUT, OPTIONS`; `OPTIONS` → 204.
  - **Tất cả cần đăng nhập** (cookie hoặc Bearer): `GET /api/giai` (danh sách), `GET /api/giai/:id` (`congKhai`), `GET /api/giai/:id/su-kien` (SSE: gửi `event: doi` `data: {"capNhat":<luc>}` mỗi lần ghi giải đó; `: ping` 25 s/lần; một kết nối mỗi `sid`, trần `SSE_MAX` mặc định 500 ⇒ 503 `{ error, thuLaiSau: 30 }`), `GET /giai/:id` → nội dung `ROOT/giai.html` (chưa đăng nhập ⇒ 302 `/dang-nhap?tiep=/giai/<id>` như trang game).
  - `GET /api/giai/:id/cua-toi` → `{ giai: congKhai(g), bangHost: string[] }` (id các bảng mà user là host). `POST /api/giai` (**admin**) → tạo, trả `{ id }`. `PUT /api/giai/:id/bang/:bangId/lich` (thân `{ tranDau }`). `PUT /api/giai/:id/bang/:bangId/ket-qua/:tranId` (thân `KetQua` đầu vào của Task 1).
  - Lỗi: `LoiGiai` → mã http của nó + `{ error }`; thân > 256 KB → 413.
  - `makeGate` nhận thêm `giaiDir` (biến môi trường `GIAI_DIR`; rỗng = tắt API giải, trả 404).

- [ ] **Step 1: Test thất bại** (`api-giai.test.mjs`, Notebook giả như `server.test.mjs` thêm tài khoản `host1@lang.vn` mentor, `boss@lang.vn` admin):
  - `admin tạo giải; mentor tạo → 403; chưa đăng nhập → 401`.
  - `host đặt lịch + gửi kết quả bằng Bearer (không cookie)`; `host bảng khác → 403`.
  - `chưa đăng nhập: GET /api/giai, /api/giai/:id, /su-kien → 401; /giai/:id → 302 /dang-nhap?tiep=%2Fgiai%2F<id>`.
  - `mentor thường GET /api/giai/:id → 200, không chứa "@"`.
  - `SSE: cùng phiên mở kết nối thứ 2 ⇒ kết nối 1 bị đóng; SSE_MAX=2, phiên thứ 3 ⇒ 503`.
  - `CORS: OPTIONS từ tauri://localhost → 204 kèm allow-origin; origin lạ → không có allow-origin`.
  - `SSE: mở /su-kien, host gửi kết quả ⇒ nhận "event: doi" trong 2 s`.
  - `Bearer cũ bị đẩy ra khi tài khoản đăng nhập máy khác → 401`.
- [ ] **Step 2:** `node --test "scripts/tifa-web/*.test.mjs"` — các test mới FAIL.
- [ ] **Step 3:** Sửa `server.mjs`: tách hàm `auth(req)` (cookie hoặc Bearer); bộ định tuyến `/api/giai…`; `Map<id, Set<res>>` cho SSE, phát sau mỗi `kho.ghi`; đọc biến `GIAI_DIR`.
- [ ] **Step 4:** `node --test "scripts/tifa-web/*.test.mjs"` — PASS tất cả (cũ + mới).
- [ ] **Step 5: Phá thử** — bỏ `congKhai` ở `GET /api/giai/:id` ⇒ test "không chứa @" đỏ; bỏ kiểm tra đăng nhập ở `/api/giai/:id` ⇒ test 401 đỏ; trả lại.
- [ ] **Step 6: Commit** — `tifa-web: API giải đấu ảo (Host đẩy lịch/kết quả bằng Bearer), xem sau đăng nhập + SSE có trần`

### Task 4: Trang xem trực tiếp + tạo giải cho admin (`giai.html`)

**Files:**
- Create: `src/fanroc/rng.ts`, `src/fanroc/giai/types.ts`, `src/fanroc/giai/xep-hang.ts`, `src/fanroc/giai/xep-hang.test.ts`, `src/fanroc/giai/page.ts`, `giai.html`
- Modify: `src/fanroc/world.ts` (`export { mulberry32 } from './rng.ts'`, bỏ định nghĩa cũ), `src/fanroc/tournament.ts` + `src/fanroc/btc/schedule.ts` (import `mulberry32` từ `./rng.ts` / `../rng.ts`), `vite.game.config.ts` (thêm `giai: resolve(__dirname, 'giai.html')`)

**Interfaces:**
- Consumes: API Task 3 (trang chạy sau cổng, cookie gửi kèm); `rankCore`, `Played`, `Standing` (`src/fanroc/tournament.ts`).
- Produces:
  - `types.ts`: `GiaiCongKhai`, `BangCongKhai`, `TranDau`, `KetQuaDau` khớp `congKhai()` của Task 1.
  - `xep-hang.ts`: `playedCuaBang(b: BangCongKhai): (Played | null)[]` (theo thứ tự `tranDau`, null = chưa có kết quả); `xepHangBang(b: BangCongKhai, seed = 1): Standing[]` = `rankCore(seed, b.doi.map(d => d.id), playedCuaBang(b), còn trận chưa có kết quả)`.

- [ ] **Step 1: Test thất bại** (`xep-hang.test.ts`): `bảng 8 đội 2 trận có kết quả ⇒ provisional true, đội thắng đứng đầu`; `đủ kết quả ⇒ provisional false, khớp rankCore gọi tay`; `kết quả của đội lạ bị bỏ qua`.
- [ ] **Step 2:** `node --test src/fanroc/giai/xep-hang.test.ts` — FAIL.
- [ ] **Step 3:** Viết `rng.ts`, sửa import, `types.ts`, `xep-hang.ts`.
- [ ] **Step 4:** `npm run test:unit` — PASS toàn bộ (≥ 738 cũ + mới, 0 fail).
- [ ] **Step 5:** Viết `giai.html` + `page.ts`:
  - `/giai/` (không id): danh sách giải.
  - `/giai/<id>`: tên giải, vùng, ngày; tab mỗi bảng (tên sân); trong bảng: Xếp hạng (Hạng · Đội · Trường · Tổng · Hệ số · Cao nhất · Phạt; "tạm tính" khi provisional), Lịch theo lượt (Đỏ 2 đội vs Xanh 2 đội, điểm từng đội, "thi lại lần n" khi `lanThi > 1`, "chưa thi"); tự làm mới khi SSE báo, nối lại SSE sau 3 s nếu rớt; dòng "cập nhật hh:mm:ss".
  - Khung **Tạo giải** chỉ hiện khi `GET /api/toi` trả `kind: 'admin'`: tên, vùng, ngày; thêm bảng: tên sân, tài khoản Host, ô nhập đội mỗi dòng `Tên đội; Trường; Tỉnh` ; đếm đội từng bảng (đỏ khi ngoài 8–30) và tổng giải (đỏ khi > 100, nhắc vàng khi < 50) → `POST /api/giai` → chuyển tới `/giai/<id>`.
  - Logo: dải `brandStrip` (ThingEdu · Maker Việt) + FPT Schools.
- [ ] **Step 6:** `npm run build:game` — có `dist-game/giai.html`; `npx tsc --noEmit -p .` sạch.
- [ ] **Step 7: Commit** — `fanroc: trang xem giải đấu ảo trực tiếp + tạo giải cho admin`

### Task 5: Gọi API + hàng chờ trong TiFa

**Files:**
- Create: `src/fanroc/giai/api.ts`, `src/fanroc/giai/hang-cho.ts`, `src/fanroc/giai/hang-cho.test.ts`
- Modify: `src-tauri/tauri.conf.json` (CSP `connect-src` thêm `https://tifa.thing.io.vn`)

**Interfaces:**
- Produces:
  - `export const MAY_CHU = 'https://tifa.thing.io.vn'` (bản web cùng nguồn: dùng `location.origin` khi `location.host === 'tifa.thing.io.vn'` hoặc có `?maychu=`).
  - `class GiaiApi { constructor(base: string, token: string | null, f = fetch); dangNhap(u: string, p: string): Promise<{ token: string; kind: string; username: string }>; danhSach(); cuaToi(id: string): Promise<{ giai: GiaiCongKhai; bangHost: string[] }>; datLich(id, bangId, tranDau): Promise<void>; guiKetQua(id, bangId, tranId, kq): Promise<void> }` — lỗi HTTP ném `Error(thân.error)` kèm `.status`.
  - `type ChoGui = { giaiId, bangId, tranId, kq: { maGui, doi, diemTran, heSo, ghiChu? }, luc }`
  - `class HangCho { constructor(store: Store, key = 'fanroc.giai.hangCho'); them(x: ChoGui): void; ds(): ChoGui[]; async day(api: GiaiApi): Promise<{ daGui: number; loi: string | null }> }` — gửi lần lượt; thành công hoặc lỗi 4xx (trừ 401, 408, 429) thì bỏ khỏi hàng; lỗi mạng/5xx/401 dừng, giữ nguyên.
- [ ] **Step 1: Test thất bại** (`hang-cho.test.ts`, `Store` giả + `api` giả): `thêm 2, mạng lỗi ⇒ còn 2, loi khác null`; `mạng lại ⇒ daGui 2, hàng rỗng`; `400 ⇒ bỏ mục đó, đi tiếp`; `401 ⇒ dừng, giữ`; `lưu qua Store (đọc lại bằng HangCho mới thấy đủ)`; `them cùng tranId hai lần ⇒ giữ cả hai theo thứ tự (thi lại)`.
- [ ] **Step 2:** chạy — FAIL. **Step 3:** viết. **Step 4:** `npm run test:unit` — PASS.
- [ ] **Step 5: Commit** — `fanroc: gọi API giải đấu + hàng chờ gửi lại kết quả đã xác nhận`

### Task 6: Màn "Giải đấu ảo — máy Host" + xác nhận cuối trận LAN

**Files:**
- Create: `src/fanroc/ui/giai-host.ts`
- Modify: `src/fanroc/ui/router.ts` (thêm `Screen` `'giaiHost'`), `src/fanroc/ui/tournament.ts` (nút "Giải đấu ảo (máy Host)" cạnh "Tổ chức giải thật"), `src/fanroc/main.ts`

**Interfaces:**
- Consumes: Task 5 (`GiaiApi`, `HangCho`, `MAY_CHU`), `makeSchedule`, `played`/`seatIds` (`src/fanroc/ui/tournament.ts`), `penaltyPoints`.
- Produces:
  - `createGiaiHost(overlay: HTMLElement, cb: { thi(tran: TranDau, ten: [string, string, string, string]): void; ve(): void }): { show(s: GiaiHostView): void; hide(): void }` với `GiaiHostView = { buoc: 'dang-nhap' | 'chon' | 'bang'; loi: string | null; giai?: GiaiCongKhai; bangId?: string; choGui: number }`.
  - Trong `main.ts`: biến `giaiTran: { giaiId, bangId, tran: TranDau } | null` đặt khi bấm "Thi trận này"; bỏ khi rời `lanmatch` không qua xác nhận.
- [ ] **Step 1:** Màn: (a) đăng nhập Thing Notebook (token lưu `Store` `fanroc.giai.token`, nhập lại khi 401); (b) chọn giải → chỉ bảng có trong `bangHost`; (c) bảng: chưa có lịch ⇒ nút "Xếp lịch" (`makeSchedule({ teamIds, perTeam, fields: 1, seed })`, `perTeam` mặc định 4, chọn 3–10) → `datLich`; có lịch ⇒ danh sách theo lượt với trạng thái `chưa thi` / `đã xác nhận (lần n)` / `chờ gửi`; nút "Thi trận này" → `cb.thi`; dòng "chưa đồng bộ n trận · Gửi lại".
- [ ] **Step 2:** `cb.thi` trong `main.ts`: đặt `giaiTran`, mở phòng LAN như `lanCreate`; tên 2 ghế máy Host = 2 đội Đỏ của trận; màn chờ hiện "Trận <id> · Đỏ: A, B · Xanh: C, D — máy Xanh vào phòng".
- [ ] **Step 3:** Cuối trận LAN ở máy Host khi `giaiTran` có: thay `board.result` (`main.ts:1657`) bằng bảng **Trọng tài xác nhận**: điểm từng đội (theo `seatIds` của trận: Đỏ1, Đỏ2, Xanh1, Xanh2), phạt, điểm trận, hệ số; ô ghi chú; hai nút **Xác nhận & đẩy lên** (tạo `kq` với `maGui = crypto.randomUUID()`, `HangCho.them` + `day`, quay về màn bảng) và **Thi lại trận này** (`lanAgain()`, giữ `giaiTran`).
- [ ] **Step 4:** `npx tsc --noEmit -p .` sạch; `npm run test:unit` PASS; `npm run e2e:fanroc` không lùi (≥ 56/56, ghi lại bài chập chờn đã biết N8/E12/L1 nếu có).
- [ ] **Step 5: Commit** — `fanroc: màn máy Host giải đấu ảo — xếp lịch, thi LAN, trọng tài xác nhận / thi lại, đẩy kết quả`

### Task 7: Thử đầu cuối + đưa lên 202

**Files:**
- Create: `scripts/tifa-web/e2e-giai.mjs`

- [ ] **Step 1:** Kịch bản: dựng Notebook giả (cổng ngẫu nhiên, tài khoản `boss@lang.vn` admin, `host1@lang.vn` mentor), `server.mjs` (`ROOT=dist-game`, `GIAI_DIR` tạm, `NOTEBOOK_URL` = giả), hub `fanroc-lan-hub` (như `scripts/fanroc-e2e.mjs:2133`); Playwright: admin tạo giải 1 bảng 8 đội Host `host1` → trang Host (bản web, `?lanhub=`) đăng nhập, xếp lịch, thi trận 1 với trang khách `?lanhub=` (tua giờ bằng `__fanroc.lan.setTime`), **Thi lại** một lần, rồi **Xác nhận** → trang `/giai/<id>` (đăng nhập tài khoản mentor đội `doi1@lang.vn`, máy thứ ba) thấy điểm trận 1 "thi lại lần 2" trong 3 s, không có '@'.
- [ ] **Step 2:** `npm run build:game && node scripts/tifa-web/e2e-giai.mjs` — Expected: in `e2e-giai: ĐẠT`.
- [ ] **Step 3:** Đưa lên 202: rsync `dist-game/` → `~/tifa-web/<bản>/`, `ln -sfn`; chép `server.mjs giai.mjs kho.mjs`; thêm `GIAI_DIR=/home/ubuntu/tifa-web/giai` vào `gate.env`; `systemctl --user restart tifa-web`; `curl https://tifa.thing.io.vn/api/giai` chưa đăng nhập → 401 (đăng nhập thử bằng tài khoản admin thật → `[]` 200); `/giai/` → 302; `/` 302.
- [ ] **Step 4: Commit + push** — `tifa-web: thử đầu cuối giải đấu ảo`; `git push origin feat/fanroc`.
