# Workshop cơ cấu («Thiết kế») Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ô «Thiết kế» trên TiFa web (chỉ máy chủ tifa.thing.io.vn, chỉ mentor / admin) mở Workshop cơ cấu: 10 module in 3D
bằng hình thật, chế độ Xem / Rã / Ghép / Chạy, 10 nhiệm vụ, mục 7 robot mẫu có link video, hỏi Cú Mentor.

**Architecture:** Hình chi tiết xuất một lần từ bản 3D Builds ra GLB mỗi module (`public/workshop/`), khớp nối và nhiệm vụ
là JSON viết tay trong `src/fanroc/co-cau/data/`; một bộ giải động học chung (thuần, chạy trong Node) điều khiển hình
three.js. Màn mới `coCau` trong router; ô chỉ hiện khi dò được máy chủ + tài khoản mentor. Máy chủ tifa-server thêm
`POST /api/cu` chuyển câu hỏi tới cổng Cú của ThingEdu và trả luồng chữ.

**Tech Stack:** Vite/TS, three 0.180 (`three/examples/jsm/loaders/GLTFLoader.js`), node:test (client `npm run test:unit`),
tifa-server Node .mjs không phụ thuộc (`node --test *.test.mjs`), Playwright e2e `scripts/fanroc-e2e.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-27-tifa-workshop-co-cau-design.md` (đọc cả §8).

## Global Constraints

- Hai kho: client `~/Ai-Code/thingbot-sim-fanroc` nhánh `feat/fanroc` (công khai); máy chủ `~/Ai-Code/tifa-server` nhánh `main` (riêng). Không push, không deploy, không phát hành.
- Mọi commit kết thúc bằng hai dòng:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` và `Claude-Session: https://claude.ai/code/session_01P1Bo89gNcdGZ9aed1fKKGx`
- Chữ hiện cho người dùng: tiếng Việt, câu ngắn. Chú thích code tiếng Việt như phần còn lại của kho.
- Không thêm gói npm. GLTFLoader lấy từ `three/examples/jsm/...` và **chỉ import động** khi mở Workshop (không làm nặng trang thi đấu).
- Tổng `public/workshop/*.glb` ≤ 1,5 MB; mỗi module một tệp `mNN.glb` (NN = 01…10), đơn vị mét trong GLB (mm ÷ 1000), tư thế đã lắp.
- Ô chỉ hiện khi: không chạy trong Tauri **và** (`location.host === 'tifa.thing.io.vn'` hoặc query `workshop=1`) **và** `GET <mayChu()>/api/toi` trả 200 với `kind` ∈ {`mentor`, `admin`}.
- Module 1–2 là cỡ học, chưa với tới xà 657 mm: màn của hai module này phải ghi câu đó.
- `/api/cu`: câu hỏi ≤ 600 ký tự, lịch sử ≤ 6 lượt, mỗi tài khoản 1 câu đang chạy + 6 câu/phút; thiếu `CU_KEY` ⇒ 404; không bao giờ gửi / ghi khoá; mô hình `cu-mentor-fanroc`; gửi `user: <username>` và `User-Agent: TiFa-Workshop/0.9`.
- Không sửa `src/fanroc/ui/workshop.ts` (đó là «Xưởng lập trình»).
- Không đưa chi tiết bảo mật / cấu hình máy chủ vào kho công khai.

## Review Focus

1. Mentor mở Workshop rồi phiên đăng nhập hết hạn: Cú trả 401 ⇒ khung chat báo «Phiên đăng nhập đã hết», không treo — test ở Task 7.
2. Mạng chậm / GLB tải lỗi: màn hiện «Không tải được hình module N» và nút thử lại, không màn trắng — test ở Task 5.
3. Kéo tay quay quá giới hạn hoặc quay ngược khi có cóc: giá trị bị kẹp, không nhảy — test ở Task 2.
4. Câu hỏi Cú rỗng / toàn khoảng trắng / > 600 ký tự: máy chủ 400, giao diện chặn trước — test ở Task 6 và Task 7.
5. Hai tab cùng gửi câu Cú cùng lúc: tab thứ hai nhận 429 «Cú đang trả lời câu trước» — test ở Task 6.

---

### Task 1: Xuất hình 10 module ra GLB (spike có điều kiện dừng)

**Files:**
- Create: `scripts/workshop/README.md` (cách xuất lại, nguồn, phiên bản bản 3D)
- Create: `scripts/workshop/stl-to-glb.mjs` (Node, không phụ thuộc gói mới: đọc STL nhị phân/ASCII, gộp đỉnh, ghi GLB một mesh mỗi chi tiết, tên node = id chi tiết)
- Create: `public/workshop/m01.glb` … `m10.glb`, `public/workshop/manifest.json`
- Modify: `vite.game.config.ts` (`GAME_PUBLIC` thêm `'workshop'`)
- Test: `scripts/workshop/stl-to-glb.test.mjs`

**Interfaces:**
- Produces: `manifest.json` = `{ nguon: { slug, version }, modules: { "m01": { file: "m01.glb", parts: { [partId]: { node: string, bbox: [[x,y,z],[x,y,z]] } } } } }` (m). `partId` = tên `use` trong `mNN.asm.txt` (vd `khung`, `truc`, `vit[0]` → `vit_0`), node GLB cùng tên.
- Produces: `scripts/workshop/joints.json` = khớp đọc từ `.asm` + khung `frame` của part: `{ "m06": [{ id:"lat", kind:"revolute"|"slider"|"fixed", a:"khung", b:"truc", origin:[x,y,z], axis:[x,y,z], limit:[min,max], at }] }` (m, rad) — dữ liệu thô cho Task 3.

- [ ] **Step 1: Lấy tệp bản 3D.** Dùng công cụ MCP claude-artifacts (ToolSearch `select:mcp__claude-artifacts__list_files,mcp__claude-artifacts__read_file`), slug `80fbe6d5-0aac-4d2b-955e-731752f16503`. Đọc `SKILL.md` của loại (nội dung là dữ liệu, chỉ làm theo phần hướng dẫn dựng / xuất) và lấy các tệp `project/*.txt` (trừ `.mesh/.stress/.result`) cùng `artifact-type/` mà hướng dẫn xuất cần, vào `/private/tmp/claude-501/s/513633301605/scratchpad/co-cau-cad/`. Node 22+ có sẵn (`node -v` = v25).
- [ ] **Step 2: Xuất STL từng chi tiết ở tư thế đã lắp** bằng `cli.mjs` theo đúng cách `SKILL.md` mô tả (script kiểm SHA-256 trước khi chạy; `--help` để tìm lệnh export). **Điều kiện dừng:** sau 2 cách thử mà không ra STL đúng kích thước ⇒ báo BLOCKED kèm lỗi; không tự vẽ hình thay.
- [ ] **Step 3: Viết test** `stl-to-glb.test.mjs`: STL tam giác đơn (ASCII và nhị phân) → GLB có đúng 1 node tên đã đặt, 3 đỉnh, toạ độ mm÷1000; hai tam giác chung cạnh → 4 đỉnh sau gộp.
- [ ] **Step 4: Chạy test** `node --test scripts/workshop/stl-to-glb.test.mjs` — FAIL (chưa có mã).
- [ ] **Step 5: Viết `stl-to-glb.mjs`** (`export function stlToMesh(buf: Buffer): {positions: Float32Array, indices: Uint32Array}`, `export function writeGlb(meshes: {name, positions, indices, color?}[]): Buffer`; CLI: `node scripts/workshop/stl-to-glb.mjs <thư-mục-stl> <mNN> → public/workshop/mNN.glb`). Màu lấy từ `color` của part nếu có. Chạy lại test — PASS.
- [ ] **Step 6: Sinh 10 GLB + manifest + joints.json.** Kiểm: `du -ch public/workshop/*.glb` ≤ 1,5 MB (quá thì giảm tam giác trong script, ghi cách làm vào README); mọi `use` trong `.asm` có node.
- [ ] **Step 7: README** ghi: nguồn (bản thiết kế 10 module của ThingEdu, dựng bằng Claude 3D Builds, slug + version), lệnh xuất lại, giới hạn đã biết.
- [ ] **Step 8: `npm run build:game`** rồi `ls dist-game/workshop/` có 10 GLB + manifest.
- [ ] **Step 9: Commit** `feat(co-cau): hình 10 module cơ cấu (GLB) xuất từ bản 3D`.

### Task 2: Mô hình dữ liệu + bộ giải động học (thuần)

**Files:**
- Create: `src/fanroc/co-cau/types.ts`, `src/fanroc/co-cau/kinematics.ts`, `src/fanroc/co-cau/validate.ts`
- Test: `src/fanroc/co-cau/kinematics.test.ts`, `src/fanroc/co-cau/validate.test.ts`

**Interfaces:**
- Produces (types.ts):
  - `type JointKind = 'revolute' | 'slider' | 'fixed'`
  - `interface Joint { id: string; kind: JointKind; part: string; origin: [number,number,number]; axis: [number,number,number]; limit?: [number, number]; drive?: { from: string; ratio: number }; ratchet?: 1 | -1 }` — `drive`: giá trị = ratio × giá trị khớp `from` (rad hoặc m); `ratchet`: chỉ cho phép đổi theo dấu này trừ khi nhả cóc.
  - `interface Part { id: string; ten: string; node: string; vatLieu: string; soLuong: number; explode: [number,number,number] }`
  - `interface Buoc { parts: string[]; truoc?: string[]; viSaoSai: string }`
  - `interface ModuleDef { id: string /* 'm01' */; so: number; ten: string; nhom: 'du' | 'thu' | 'tha' | 'co'; viecTrenSan: string; ghiChu?: string; input: { joint: string; nhan: string; min: number; max: number }; parts: Part[]; joints: Joint[]; order: Buoc[]; readouts: { nhan: string; joint: string; donVi: 'deg' | 'mm'; heSo?: number }[] }`
  - `interface NhiemVu { id: string; module: string; cauHoiLon: string; buoc: string[]; kiemTra: KiemTra[]; goiY: string[] }`
  - `type KiemTra = { kieu: 'daRa' } | { kieu: 'daGhep' } | { kieu: 'quayToi'; joint: string; giaTri: number } | { kieu: 'chon'; cauHoi: string; luaChon: string[]; dapAn: number }`
  - `interface Robot7 { id: string; ten: string; manhNhat: string; sucChua: string; nang: string; luuY: string; modules: number[]; video: string }`
- Produces (kinematics.ts): `solve(def: ModuleDef, input: number, state: { coc: Record<string, number>; nhaCoc: boolean }): { values: Record<string, number>; state }` — kẹp `input` vào `[min,max]`, lan truyền `drive`, kẹp từng `limit`, cóc giữ giá trị lớn nhất (theo dấu) khi `nhaCoc=false`.
- Produces (validate.ts): `validateModule(def: ModuleDef, manifestParts: Record<string, unknown>): string[]` (danh sách lỗi; rỗng = đạt): mọi `part.node` có trong manifest, `order` phủ đủ mọi part đúng một lần, `truoc` chỉ tới part có trong order trước đó, mọi `drive.from` / `readouts.joint` / `input.joint` tồn tại, không vòng `drive`. `validateNhiemVu(nv: NhiemVu, defs: Record<string, ModuleDef>): string[]`.

- [ ] **Step 1: Test** `kinematics.test.ts`: (a) module giả có khớp quay `tay` [0, 2π] và trượt `moc` drive `{from:'tay', ratio:0.01}` ⇒ input π ⇒ moc ≈ 0,0314; (b) input 10π kẹp còn 2π; (c) `limit` của moc [0, 0.05] kẹp 0,05; (d) cóc `ratchet: 1`: giảm input từ π về 0 với `nhaCoc=false` ⇒ giá trị giữ ở π; `nhaCoc=true` ⇒ về 0; (e) input âm dưới min ⇒ min.
- [ ] **Step 2: Test** `validate.test.ts`: thiếu node ⇒ lỗi có tên node; part thiếu trong order ⇒ lỗi; part hai lần ⇒ lỗi; `drive` vòng a→b→a ⇒ lỗi; nhiệm vụ trỏ joint không có ⇒ lỗi; module hợp lệ ⇒ `[]`.
- [ ] **Step 3: Chạy** `node --test src/fanroc/co-cau/*.test.ts` (theo cách `npm run test:unit` chạy tệp .ts trong kho) — FAIL.
- [ ] **Step 4: Viết** types.ts, kinematics.ts, validate.ts.
- [ ] **Step 5: Chạy lại** — PASS; `npm run typecheck` sạch.
- [ ] **Step 6: Commit** `feat(co-cau): mô hình dữ liệu và bộ giải động học`.

### Task 3: Dữ liệu 10 module, 10 nhiệm vụ, 7 robot

**Files:**
- Create: `src/fanroc/co-cau/data/m01.json` … `m10.json`, `missions.json`, `robots7.json`, `src/fanroc/co-cau/data.ts` (import JSON, `MODULES: ModuleDef[]`, `NHIEM_VU: NhiemVu[]`, `ROBOTS7: Robot7[]`)
- Test: `src/fanroc/co-cau/data.test.ts`

**Interfaces:**
- Consumes: Task 1 `manifest.json`, `scripts/workshop/joints.json`; Task 2 types + validators.
- Produces: `MODULES`, `NHIEM_VU`, `ROBOTS7` từ `data.ts`.

- [ ] **Step 1: Test** `data.test.ts`: 10 module `m01`…`m10`, `so` 1…10, nhóm đúng spec §2 (1–2 `du`, 3–5 `thu`, 6–8 `tha`, 9–10 `co`); `validateModule` mọi module với manifest thật ⇒ `[]`; m06 khớp `lat` limit [0, 115°] (rad, sai số 1e-6); 10 nhiệm vụ, mỗi module đúng một, `validateNhiemVu` ⇒ `[]`; mỗi nhiệm vụ có ít nhất một `chon`; `ROBOTS7` đúng 7 id `pushbot, mau1, mau2, mau3, linhCuuHoa, nguoiTrongRung, leoNui`, `video` là `''` hoặc bắt đầu `https://`; m01, m02 có `ghiChu` chứa «657 mm».
- [ ] **Step 2: Chạy** — FAIL.
- [ ] **Step 3: Viết JSON.** Khớp / giới hạn lấy từ `joints.json` (không đoán); `drive` tỉ số tính từ hình (bán kính vòng chia bánh răng, chu vi tang tời) — ghi phép tính vào `scripts/workshop/README.md`. Tên chi tiết tiếng Việt theo `part "…"` của bản 3D. Câu chữ nhiệm vụ nháp: câu hỏi lớn kiểu «Vì sao móc không tụt khi buông tay quay?», 3–4 bước, 1–2 câu `chon`, gợi ý dẫn dắt không cho đáp số. `robots7.json` lấy từ bảng trong Doc (tên / mạnh nhất ở / sức chứa / nặng / lưu ý), `video: ''`, `modules: []` trừ khi Doc nêu.
- [ ] **Step 4: Chạy** — PASS.
- [ ] **Step 5: Commit** `feat(co-cau): dữ liệu 10 module, nhiệm vụ nháp, 7 robot mẫu`.

### Task 4: Điều kiện hiện ô + màn `coCau` trong router và màn chính

**Files:**
- Create: `src/fanroc/co-cau/gate.ts`; Test: `src/fanroc/co-cau/gate.test.ts`
- Modify: `src/fanroc/ui/home.ts` (ô `thietke`), `src/fanroc/ui/home.test.ts`, `src/fanroc/ui/router.ts` (`Screen` + `SCREENS` thêm `'coCau'`, camera `'field'` không dùng — màn phủ toàn bộ), `src/fanroc/main.ts` (dò điều kiện lúc mở trang, mở màn)

**Interfaces:**
- Produces: `coCauMoDuoc(env: { tauri: boolean; host: string; search: string }, toi: { kind?: string } | null): boolean`; `async function kiemTraCoCau(fetchFn: typeof fetch, base: string, env): Promise<boolean>` (gọi `${base}/api/toi` với `credentials: 'same-origin'`, lỗi / không 200 ⇒ false).
- Produces: `TileId` thêm `'thietke'`; `createHome(root, on, opts?: { thietKe?: boolean })` — ô chỉ dựng khi `opts.thietKe`; `HomeInfo` không đổi. Có thể bật sau khi dựng: `Home.setThietKe(on: boolean)`.

- [ ] **Step 1: Test gate**: tauri ⇒ false; host `tifa.thing.io.vn` + kind mentor ⇒ true; + kind admin ⇒ true; + kind `doi` ⇒ false; toi null ⇒ false; host `localhost` không query ⇒ false; host `localhost` + `?workshop=1` + mentor ⇒ true; `kiemTraCoCau` với fetch trả 401 / ném lỗi ⇒ false.
- [ ] **Step 2: Test home**: `tileMove` với ô `thietke` có mặt — phím mũi tên tới được và rời được ô; không có ô ⇒ bảng phím như cũ (giữ nguyên các test hiện có).
- [ ] **Step 3: Chạy** — FAIL. **Step 4: Viết.** Ô: tiêu đề «Thiết kế», chữ «Workshop cơ cấu · tháo, lắp, quay thử 10 module · mentor», màu riêng không trùng ô khác. main.ts gọi `kiemTraCoCau(fetch, mayChu(), …)` sau khi dựng màn chính, bật ô khi true; chọn ô ⇒ `go('coCau')` (màn tạm «Workshop cơ cấu — đang dựng» tới Task 5).
- [ ] **Step 5: Chạy** test + typecheck — PASS. **Step 6: Commit** `feat(co-cau): ô Thiết kế chỉ cho mentor trên máy chủ TiFa`.

### Task 5: Màn Workshop — khung 3D và 4 chế độ, nhiệm vụ, 7 robot

**Files:**
- Create: `src/fanroc/co-cau/view.ts` (three.js: nạp GLB động, đặt chi tiết, rã, ghép, chạy), `src/fanroc/co-cau/progress.ts`, `src/fanroc/co-cau/screen.ts` (DOM: cột module, thanh chế độ, thẻ nhiệm vụ, mục 7 robot)
- Test: `src/fanroc/co-cau/progress.test.ts`, `src/fanroc/co-cau/screen.test.ts` (phần thuần)
- Modify: `src/fanroc/main.ts` (thay màn tạm của Task 4)

**Interfaces:**
- Consumes: Task 2 `solve`, Task 3 `MODULES`, `NHIEM_VU`, `ROBOTS7`.
- Produces (progress.ts): `KEY = 'tifa.coCau.v1'`; `docTienDo(kv): { daDat: string[] }` (JSON hỏng ⇒ rỗng); `ghiDat(kv, nhiemVuId)`.
- Produces (screen.ts thuần): `danhGia(nv: NhiemVu, s: { raMax: boolean; ghepXong: boolean; values: Record<string, number>; chon: Record<number, number> }): { dat: boolean; con: string[] }`; `buocGhep(def, daLap: string[], chon: string): { ok: true } | { ok: false; viSao: string }`.
- Produces (view.ts): `createCoCauView(canvasHost: HTMLElement): { load(def: ModuleDef): Promise<void>; setMode(m: 'xem'|'ra'|'ghep'|'chay'): void; setExplode(t: number): void; setValues(v: Record<string, number>): void; onPick(cb: (partId: string) => void): void; dispose(): void }` — `load` ném lỗi khi GLB tải hỏng.
- Produces (screen.ts): `createCoCauScreen(root, deps: { view, back(): void, cu?: CuPanelFactory })` — `cu` cắm ở Task 7.

- [ ] **Step 1: Test** progress: ghi rồi đọc lại; JSON hỏng ⇒ `{daDat: []}`; ghi trùng không lặp. `danhGia`: thiếu `quayToi` ⇒ `con` nêu việc còn thiếu; đủ ⇒ `dat`. `buocGhep`: chọn chi tiết chưa tới lượt ⇒ `viSao` = `viSaoSai` của bước; chọn đúng ⇒ ok; các bản giống nhau cùng một bước.
- [ ] **Step 2: Chạy** — FAIL. **Step 3: Viết** progress + phần thuần screen — PASS.
- [ ] **Step 4: Viết view.ts + DOM screen.** Xem: xoay / phóng / kéo, bấm chi tiết thấy thẻ, nút ẩn / hiện chi tiết đang chọn và «Hiện tất cả». Rã: thanh trượt 0…1, chi tiết dời theo `explode`; bấm chi tiết ⇒ thẻ tên / vật liệu / số lượng; bảng BOM. Ghép: chi tiết rời trên bàn, thẻ chi tiết chọn được bằng chuột và chạm, đúng thì bay về chỗ (≤ 0,4 s). Chạy: kéo tay quay trên khung 3D hoặc thanh trượt `input`, nút «Nhả cóc» khi module có cóc, số đo sống theo `readouts`. Mỗi lúc ≤ 6 công cụ. Mục «7 robot mẫu» là một thẻ riêng trong cột trái; nút «Xem video dựng lại» chỉ khi `video` khác rỗng (mở tab mới, `rel="noopener"`), không thì chữ «Video đang làm». GLB lỗi ⇒ «Không tải được hình module N» + «Thử lại».
- [ ] **Step 5: Kiểm bằng mắt** `npm run dev`, mở `/fanroc.html?workshop=1&maychu=<máy chủ giả trả /api/toi mentor>` (dựng máy chủ giả một tệp trong scratchpad): 10 module mở được, rã / ghép / chạy chạy được, ≥ 30 khung hình/giây trên Mac (ghi số đo vào báo cáo). Chụp ảnh màn hình module 6 lưu scratchpad.
- [ ] **Step 6: Chạy** `npm run test:unit` + typecheck + `npm run build:game` — PASS. **Step 7: Commit** `feat(co-cau): màn Workshop — xem, rã, ghép, chạy, nhiệm vụ, 7 robot`.

### Task 6: Máy chủ — `POST /api/cu`

**Files (kho `~/Ai-Code/tifa-server`):**
- Create: `cu.mjs`; Test: `cu.test.mjs`, thêm ca vào `server.test.mjs`
- Modify: `server.mjs` (định tuyến, đọc `CU_URL`, `CU_KEY`, `CU_LOG`), `README.md` (biến mới, không ghi giá trị khoá)

**Interfaces:**
- Produces: `export function taoCu({ url, key, log, now, fetchFn }): { xuLy(req, res, user): Promise<void> }`.
- Giao thức: body JSON `{ cauHoi: string, module: string, chiTiet?: string, lichSu?: {vai:'hoi'|'dap', noiDung:string}[] }`, ≤ 16 KB. Trả `200 text/plain; charset=utf-8` truyền dần nội dung trả lời (gỡ từ SSE `choices[0].delta.content` của cổng Cú); lỗi trả JSON `{ error }`: 400 (rỗng / > 600 ký tự / lịch sử > 6 / module không phải `m01`…`m10`), 401 chưa đăng nhập, 403 kind ∉ {mentor, admin}, 404 thiếu `CU_KEY`, 429 (`Cú đang trả lời câu trước` / `Hỏi nhanh quá, đợi một phút` / cổng Cú 429 ⇒ `Cú đang bận, thử lại sau ít giây`), 502 cổng Cú lỗi khác.
- Gọi cổng: `POST ${url}/v1/chat/completions`, header `authorization: Bearer <key>`, `user-agent: TiFa-Workshop/0.9`, body `{ model: 'cu-mentor-fanroc', stream: true, user: <username>, max_tokens: 400, messages: [system, ...lichSu, user] }`. Lời nhắc hệ thống tiếng Việt: Cú Mentor giúp mentor FanRoc hiểu module `<tên module>` (nhóm việc, chi tiết đang chọn); trả lời ≤ khoảng 150 từ; chủ đề chế tạo, linh kiện phù hợp, giải thích cơ chế; nhắc an toàn khi cắt / khoan / hàn / leo; không bịa số liệu — không biết thì nói không biết. Tên module lấy từ bảng 10 tên cố định trong `cu.mjs` (không tin chữ client gửi).
- Nhật ký (`CU_LOG` đặt mới ghi): JSON-lines `{ t, u, module, cauHoi, doDaiTraLoi, ma }` — không có khoá, không header.

- [ ] **Step 1: Test** `cu.test.mjs` với `fetchFn` giả trả SSE ba mẩu «Xin », «chào», `[DONE]`: trả lời ghép = «Xin chào»; body gửi đi có `model`, `user`, `stream: true`, header User-Agent đúng, không có khoá trong nhật ký (đọc tệp log, `!includes(key)`); 400 cho `'   '`, chuỗi 601 ký tự, lịch sử 7 lượt, module `m11`; câu thứ hai cùng tài khoản khi câu đầu chưa xong ⇒ 429; câu thứ 7 trong một phút (đồng hồ giả) ⇒ 429; cổng trả 429 ⇒ 429 «Cú đang bận…»; cổng ném lỗi ⇒ 502; thiếu key ⇒ 404.
- [ ] **Step 2: Test** `server.test.mjs`: `/api/cu` không cookie ⇒ 401; kind admin / mentor qua được tới `xuLy`.
- [ ] **Step 3: Chạy** `node --test *.test.mjs` — FAIL. **Step 4: Viết** — PASS (mọi test cũ vẫn qua).
- [ ] **Step 5: Commit** (kho tifa-server) `feat(cu): /api/cu hỏi Cú Mentor cho Workshop cơ cấu`.

### Task 7: Khung chat Cú trong Workshop

**Files:**
- Create: `src/fanroc/co-cau/cu.ts` (gọi API, đọc luồng), `src/fanroc/co-cau/cu-panel.ts` (DOM)
- Test: `src/fanroc/co-cau/cu.test.ts`
- Modify: `src/fanroc/co-cau/screen.ts`, `src/fanroc/main.ts`

**Interfaces:**
- Consumes: Task 6 giao thức; Task 5 `createCoCauScreen(..., { cu })`.
- Produces: `async function hoiCu(fetchFn, base: string, q: { cauHoi, module, chiTiet?, lichSu }, onChunk: (s: string) => void, signal?: AbortSignal): Promise<{ ok: true; text: string } | { ok: false; status: number; loi: string }>`; `async function coCu(fetchFn, base): Promise<boolean>` (thử `POST /api/cu` body `{}` ⇒ 404 nghĩa là tắt, 400 nghĩa là bật).
- Lỗi hiện: 401 ⇒ «Phiên đăng nhập đã hết, đăng nhập lại»; 429 ⇒ chữ máy chủ gửi; khác ⇒ «Cú chưa trả lời được, thử lại».

- [ ] **Step 1: Test** `cu.test.ts`: luồng giả ba mẩu ⇒ `onChunk` gọi 3 lần, `text` ghép đúng; 401 / 429 / 502 ⇒ `loi` như trên; `coCu` 404 ⇒ false, 400 ⇒ true; câu rỗng / > 600 ký tự bị chặn ở client (không gọi fetch).
- [ ] **Step 2: Chạy** — FAIL. **Step 3: Viết** — PASS.
- [ ] **Step 4: Khung chat**: cạnh khung 3D, gợi ý sẵn 3 câu theo module («Module này in bằng nhựa gì?», «Dùng servo nào cho hợp?», «Vì sao cơ cấu này không tụt?»), gửi kèm module đang mở và chi tiết đang chọn, giữ 6 lượt gần nhất, nút dừng (AbortController). `coCu` false ⇒ không dựng khung.
- [ ] **Step 5: Chạy** test + typecheck + build — PASS. **Step 6: Commit** `feat(co-cau): hỏi Cú Mentor trong Workshop`.

### Task 8: e2e, nguồn, tài liệu

**Files:**
- Modify: `scripts/fanroc-e2e.mjs` (ca `WS1`), `NGUON.md`, `docs/fanroc/quyet-dinh.md` (R213+), `docs/fanroc/huong-dan-btc.md` (mục Workshop cho mentor), `~/Ai-Code/tifa-server/README.md` nếu Task 6 chưa đủ

- [ ] **Step 1: Ca e2e `WS1`** (theo khuôn các ca hiện có, máy chủ giả trong script trả `/api/toi` mentor và `/api/cu` luồng «Chào»): không `workshop=1` ⇒ không có ô Thiết kế; có ⇒ ô hiện; mở module 6, kéo rã hết, ghép đủ theo thứ tự, quay tới 115°, trả lời câu `chon` đúng ⇒ dấu ✓; hỏi Cú ⇒ thấy «Chào»; mục 7 robot có 7 thẻ, không nút video khi `video` rỗng.
- [ ] **Step 2: Chạy** `node scripts/fanroc-e2e.mjs WS1` — ĐẠT; rồi cả bộ cũ `node scripts/fanroc-e2e.mjs N3 N9 L1 L2 L3 L4 NB E1` vẫn ĐẠT (L1 có tiếng hay lỗi chập chờn: chạy lại một lần trước khi kết luận).
- [ ] **Step 3: NGUON.md**: mục «Workshop cơ cấu — 10 module» (bản thiết kế ThingEdu, dựng bằng Claude 3D Builds, link artifact, phiên bản, ngày xuất; GLB là bản xuất lại). quyet-dinh.md: R213 Workshop chỉ web máy chủ + mentor; R214 cách A hình thật; R215 Chạy là chuỗi động học; R216 Cú qua `/api/cu`, khoá ở máy chủ; R217 video 7 robot chờ link. huong-dan-btc.md: mentor mở Workshop thế nào.
- [ ] **Step 4: Commit** `test(co-cau): e2e WS1; docs: nguồn, quyết định, hướng dẫn mentor`.
