# TiFa 0.9.9 — Thi nhiệm vụ online: kế hoạch làm

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Các đội ở nhiều trường thi cùng lúc trên TiFa một lượt thi có đề bí mật, gồm phần lập trình (chạy bao nhiêu lần
cũng được) và phần lái tay (3 lượt × 3 phút), có bảng xếp hạng trực tiếp trên web.

**Architecture:** Máy chủ tifa-server (PRIVATE, Node không thư viện) thêm mô-đun thuần `thi.mjs` (lượt thi, nhận kết quả,
xếp hạng), `thi-mau.mjs` (mẫu nhiệm vụ + kho phương án, dựng đề thành dữ liệu `Mission`) và lời giải mẫu chỉ dùng để kiểm.
TiFa desktop (công khai) thêm `src/fanroc/thi/` (kiểu dữ liệu, gọi API, hàng chờ, đồng hồ theo giờ máy chủ, theo dõi lượt
lái, phiên thi) và màn **Thi nhiệm vụ** chạy trên bộ máy màn Nhiệm vụ có sẵn. Trang web `thi.html` là bảng xếp hạng, khung
BTC và khung soạn đề.

**Tech Stack:** Client: TypeScript, Vite, three.js, Rapier, scratch-blocks, Tauri 2, `node --test` (Node bỏ kiểu `.ts`).
Server: Node ESM `.mjs` không thư viện, `node --test "*.test.mjs"`.

**Spec:** `docs/superpowers/specs/2026-12-21-tifa-thi-nhiem-vu-online-design.md` (anh Tuấn duyệt 21/12/2026, cả 11 điểm
"em chọn").

**Kho:** client = `~/Ai-Code/thingbot-sim-fanroc` (nhánh `feat/fanroc`); server = `~/Ai-Code/tifa-server` (nhánh `main`).
Mỗi task ghi rõ kho nào. Lệnh kiểm thử: client `npm run test:unit` và `npm run typecheck`; server `node --test "*.test.mjs"`.

## Global Constraints

- Đề, kho phương án, lời giải mẫu **chỉ** ở tifa-server. Kho client không có tệp nào chứa tọa độ đích, góc, núi, ngưỡng
  bóng của đề thi thật. Client chỉ có `DE_DAU_THU`? Không: đề đấu thử cũng ở server (server trả công khai).
- Không API nào trả nội dung đề thật (`lapTrinh`, `laiTay`, `maSan`, tên nhiệm vụ) trước khi lượt thi ở `dangThi`; người soạn
  (`SOAN_DE`) là ngoại lệ duy nhất, qua API soạn đề.
- Phần lập trình dùng mẫu `toi-dich`, `quay-dau`, `leo-thang`. Phần lái tay dùng `don-lua`, `cam-co`, `leo-thang-lai`,
  `ve-xuat-phat`. Robot lái tay: `cam-co` ⇒ Xe Cắm Cờ (cơ sở nhiệm vụ `cam-co`); còn lại ⇒ Mẫu Maker (cơ sở `don-khu-chua-chay`).
- Lái tay: `soLuot = 3`, `phutLuot = 3` cho lượt thật; đấu thử `soLuot = 1`, `phutLuot = 1`, 2 nhiệm vụ lập trình, `phut = 10`.
- Giới hạn: 200 đội một lượt thi; 2 000 lần chạy một đội; chương trình ≤ 256 KB; bản ghi lái ≤ 1 MB một lượt.
- Mentor: số máy cùng lúc = số đội của tài khoản trong các lượt thi thật chưa `congBo`, kẹp vào [1, 5]. Admin giữ
  `ADMIN_MAY_MAX = 5` như cũ.
- Nhịp máy trạm 5 s; quá 20 s không nhịp ⇒ "mất kết nối".
- `THI_PROTO = 1` (client gửi khi nhận đội); server từ chối `proto < 1` bằng 426 "Cần TiFa 0.9.9 trở lên…".
- Mọi chữ hiện cho người dùng là tiếng Việt có dấu. Không hiện email người nào trên bảng.
- Commit kết thúc bằng hai dòng:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` và
  `Claude-Session: https://claude.ai/code/session_01P1Bo89gNcdGZ9aed1fKKGx`.
- Không push, không triển khai 202, không phát hành khi anh Tuấn chưa duyệt riêng (Task 14 dừng ở "sẵn sàng").
- Dẫn nguồn: không thêm mã/tài nguyên bên ngoài; nếu thêm thì ghi NGUON.md / THIRD_PARTY_LICENSES.txt.

## Review Focus

1. **Kết quả đến muộn** (máy mất mạng, gửi lại sau `ketThuc`): nhận nếu `giay` ≤ thời lượng và chưa `congBo`; `giay` vượt
   thời lượng hay `giay` "ở tương lai" so với giờ máy chủ nhận (quá 5 s) thì từ chối. Test ở Task 4.
2. **Hai máy một đội**: máy bị giành gửi kết quả ⇒ 409 `may-khac`; client giữ mục trong hàng chờ (không bỏ) và hiện "Đội đang
   thi ở máy khác". Test ở Task 4 (server) và Task 8 (hàng chờ).
3. **Lộ đề trước giờ**: bản công khai, bản mentor, bản xem không đăng nhập, SSE đều không có tên nhiệm vụ / `maSan` khi `cho`.
   Test ở Task 4 và Task 6.
4. **Lượt lái dở dang**: app tắt giữa lượt ⇒ mở lại thì lượt đó tính là đã dùng và gửi phần đã xong; lượt 4 bị từ chối cả ở
   client lẫn server; bấm lượt khi còn < 3 phút ⇒ lượt bị cắt ở `ketThuc`. Test ở Task 9 và Task 4.
5. **Đồng hồ máy trạm lệch** (vd. chậm 5 phút): đồng hồ thi và `giay` gửi lên vẫn đúng theo giờ máy chủ. Test ở Task 8.

---

## File Structure

**tifa-server**
- `thi-mau.mjs` — mẫu nhiệm vụ, kho phương án đã kiểm, `dungDe(de, maSan)`, `DE_DAU_THU`. Thuần.
- `thi-loi-giai.mjs` — lời giải mẫu theo phương án (chương trình khối / chuỗi lệnh cổng). Chỉ kiểm thử đọc.
- `kiem-de.test.mjs` — chạy mọi lời giải trên sân thật qua bản checkout client bên cạnh.
- `thi.mjs` — luật lượt thi thuần: soạn đề, tạo lượt, bắt đầu, cộng giờ, nhận đội, ghi lần chạy / lượt lái, nhịp, xếp hạng,
  bản công khai. Kiểm thử `thi.test.mjs`.
- `kho.mjs` — thêm `ghiTep(ten, du lieu)` cho bản ghi lái (tệp riêng).
- `server.mjs` — đường `/api/thi/…`, `/api/thi-xem/…`, `/thi`, `/thi/xem/…`, quy tắc số máy mentor. Kiểm thử `api-thi.test.mjs`.

**thingbot-sim-fanroc**
- `src/fanroc/thi/types.ts` — kiểu dùng chung với server, `THI_PROTO`.
- `src/fanroc/thi/dung.ts` — `NhiemVuThi` / `LaiTayThi` ⇒ `Mission`.
- `src/fanroc/missions/field-harness.ts` — tách từ `grade.test.ts`: nạp headless, chạy chương trình / lệnh cổng trên sân.
- `src/fanroc/thi/api.ts`, `thi/hang-cho.ts`, `thi/gio.ts` — gọi API, hàng chờ bền, đồng hồ theo giờ máy chủ.
- `src/fanroc/thi/lai-tay.ts` — theo dõi một lượt lái (việc, giây, cắt giờ, bản ghi thao tác, ảnh chụp mỗi giây).
- `src/fanroc/thi/phien.ts` — trạng thái một phiên thi ở máy trạm (thuần): lượt đã dùng, lượt dở, kết quả tốt nhất.
- `src/fanroc/ui/thi.ts` — màn Thi nhiệm vụ (đăng nhập, chọn lượt / đội, phòng chờ, thẻ Lập trình / Lái tay).
- `src/fanroc/editor.ts` — thêm `lock(i, state | null)`.
- `src/fanroc/main.ts`, `ui/router.ts`, `ui/home.ts` — nối màn `thi`.
- `thi.html`, `src/fanroc/thi/trang.ts`, `src/fanroc/thi/bang.ts` — trang web bảng / BTC / soạn đề.
- `scripts/e2e-thi.mjs` — chạy thử đầu cuối với tifa-server cục bộ.

---

### Task 1: Kiểu dữ liệu chung + dựng `Mission` (client)

**Files:**
- Create: `src/fanroc/thi/types.ts`, `src/fanroc/thi/dung.ts`
- Test: `src/fanroc/thi/dung.test.ts`

**Interfaces:**
- Produces (types.ts):
  ```ts
  export const THI_PROTO = 1
  export type Diem3 = [number, number, number]
  export type GhiDe = Partial<Pick<Mission, 'title' | 'goal' | 'guide' | 'start' | 'goals' | 'stars' | 'hints' | 'maxTime' | 'balls' | 'path'>>
  export interface NhiemVuThi { id: string; n: number; coSo: string; ghiDe: GhiDe; diem: Diem3 }
  export interface ViecLai { id: string; ten: string; goals: Goal[]; cuoiLuot: boolean; canViecKhac: boolean; diem: number }
  export interface LaiTayThi { coSo: 'don-khu-chua-chay' | 'cam-co'; start: Pose; balls: boolean; phutLuot: number; soLuot: number; viec: ViecLai[] }
  export interface DeDaDung { ten: string; phut: number; lapTrinh: NhiemVuThi[]; laiTay: LaiTayThi }
  export type TrangThaiLuot = 'cho' | 'dangThi' | 'het' | 'congBo'
  export type TrangThaiDoi = 'chua-vao' | 'cho' | 'lap-trinh' | 'dang-chay' | 'dang-lai' | 'xong' | 'mat-ket-noi'
  export interface DongBang { doiId: string; ten: string; truong: string; tinh: string; nv: ({ diem: number; sao: number; giay: number } | null)[]; lai: { diem: number; giay: number; daDung: number } | null; tong: number; luc: number; trangThai: TrangThaiDoi; lai_k?: number }
  export interface LuotCongKhai { id: string; ten: string; vung: string; dauThu: boolean; trangThai: TrangThaiLuot; gioHen?: number; batDau?: number; ketThuc?: number; doi: { id: string; ten: string; truong: string; tinh: string }[]; de?: { ten: string; lapTrinh: { n: number; title: string; diem: Diem3 }[]; laiTay: { viec: { ten: string; diem: number }[]; soLuot: number; phutLuot: number } }; bang: DongBang[] }
  export interface LanChayGui { maLan: string; nv: number; sao: 0 | 1 | 2 | 3; giay: number; program: object | null }
  export interface BanGhiLai { dt: number; phim: [buoc: number, ps2: Record<string, number>][]; anh: { s: number; pose: Pose; xanhTrongKhu?: number }[] }
  export interface LuotLaiGui { maLuot: string; k: number; batDauGiay: number; viec: { id: string; giay: number }[]; banGhi: BanGhiLai }
  export interface VaoThi { luot: LuotCongKhai; doiId: string; de: DeDaDung | null; gioMayChu: number }
  ```
- Produces (dung.ts): `dungNhiemVu(nv: NhiemVuThi): Mission`, `dungLaiTay(l: LaiTayThi): Mission`, `diemLan(d: Diem3, sao: number): number`.

- [ ] **Step 1: Viết test hỏng** — `dung.test.ts`:
  ```ts
  test('dựng nhiệm vụ lập trình: lấy robot/hộp công cụ/chương trình đầu của cơ sở, đè phần đề', () => {
    const m = dungNhiemVu({ id: 'x-1', n: 1, coSo: 'hinh-vuong', diem: [20, 30, 40], ghiDe: { title: 'Tới giữa sân', goals: [{ type: 'reach', rect: { x0: -0.1, x1: 0.1, z0: -0.1, z1: 0.1 } }], maxTime: 30 } })
    const base = MISSIONS.find((x) => x.id === 'hinh-vuong')!
    assert.equal(m.id, 'x-1'); assert.equal(m.title, 'Tới giữa sân'); assert.equal(m.kind, 'program')
    assert.deepEqual(m.toolbox, base.toolbox); assert.deepEqual(m.robot, base.robot); assert.equal(m.maxTime, 30)
  })
  test('cơ sở không có ⇒ ném lỗi tiếng Việt', () => assert.throws(() => dungNhiemVu({ id: 'x', n: 1, coSo: 'khong-co', diem: [1, 2, 3], ghiDe: {} }), /Không có nhiệm vụ cơ sở/))
  test('dựng lái tay: kind drive, robot + TELEOP của cơ sở, maxTime = phutLuot*60, không điều kiện ⭐ (chấm theo việc)', () => {
    const m = dungLaiTay({ coSo: 'cam-co', start: { x: 0, z: 0, yaw: 0 }, balls: true, phutLuot: 3, soLuot: 3, viec: [] })
    const base = MISSIONS.find((x) => x.id === 'cam-co')!
    assert.equal(m.kind, 'drive'); assert.deepEqual(m.robot, base.robot); assert.deepEqual(m.starter, base.starter); assert.equal(m.maxTime, 180); assert.deepEqual(m.goals, [])
  })
  test('diemLan: 0 sao ⇒ 0; 2 sao ⇒ phần tử thứ 2', () => { assert.equal(diemLan([20, 30, 40], 0), 0); assert.equal(diemLan([20, 30, 40], 2), 30) })
  ```
- [ ] **Step 2:** `node --test src/fanroc/thi/dung.test.ts` ⇒ FAIL (không có mô-đun).
- [ ] **Step 3:** Viết `types.ts`, `dung.ts`. `dungNhiemVu` = `{ ...base, kind: 'program', path: undefined, ...nv.ghiDe, id: nv.id, n: nv.n }`;
  `dungLaiTay` = `{ ...base, kind: 'drive', goals: [], stars: { two: [], three: [] }, hints: [], start, balls, maxTime: phutLuot * 60, id: 'lai-tay', title: 'Lái tay' }`.
- [ ] **Step 4:** test PASS; `npm run typecheck` sạch.
- [ ] **Step 5:** Commit `feat(thi): kiểu dữ liệu thi nhiệm vụ và dựng Mission từ đề`.

### Task 2: Tách bộ chạy trên sân dùng chung (client)

**Files:**
- Create: `src/fanroc/missions/field-harness.ts`
- Modify: `src/fanroc/missions/grade.test.ts` (dùng harness, bỏ bản sao `runOnField` và khối `before` build esbuild)
- Test: `src/fanroc/missions/field-harness.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type Headless = { useDom(w: object): void; generate(s: object): { sim: string; arduino: string; error?: string }; blockTypes(s: object): string[]; Session: new (code: string, o?: { now?: () => number }) => SessionLike }
  export function loadHeadless(): Promise<Headless>   // build esbuild 1 lần / tiến trình, useDom(JSDOM)
  export function runOnField(H: Headless, m: Mission, state: object): Promise<RunRecord & { gradedAt: number; why: 'rest' | 'maxTime' }>
  export type LenhCong = { s: number; ports: Partial<PortValues> }   // giữ `ports` từ giây `s` tới lệnh sau
  export function driveOnField(m: Mission, lenh: LenhCong[], kiem: (rec: RunRecord, t: number) => void): Promise<void>
  ```
  `driveOnField`: `GameSession.create({ mode: 'mission', seed: MISSION_SEED, seats: [robot của m], balls: m.balls, start: m.start })`, chạy
  `match.step(PHYSICS_DT, [ports])` tới `m.maxTime`, **không** `setPose` sau lúc đầu; mỗi bước gọi `kiem(bản ghi lúc đó, t)`
  (bản ghi dựng như `MissionRun.snapshot`, `tally` tối đa 4 lần/giây).
- Đường dẫn THINGBLOCK và alias esbuild chép nguyên từ `grade.test.ts:36-70`.

- [ ] **Step 1: Test hỏng** — `field-harness.test.ts`:
  ```ts
  test('runOnField: lời giải nhiệm vụ 2 (straight 0.9) ⇒ ≥ 2 sao', async () => { const H = await loadHeadless(); const m = MISSIONS.find((x) => x.n === 2)!; assert.ok(grade(m, await runOnField(H, m, straight())).stars >= 2) })
  test('driveOnField: hai bánh 60 trong 2 s ⇒ robot đi được > 0,4 m, không dịch chuyển tức thời', async () => {
    const m = MISSIONS.find((x) => x.id === 'lam-quen')!; let last: RunRecord | null = null
    await driveOnField({ ...m, maxTime: 3 }, [{ s: 0, ports: { M1: 60, M2: 60 } }, { s: 2, ports: { M1: 0, M2: 0 } }], (r) => { last = r })
    assert.ok(last!.trail.distance > 0.4)
  })
  ```
- [ ] **Step 2:** FAIL (không có mô-đun).
- [ ] **Step 3:** Viết `field-harness.ts`; sửa `grade.test.ts` import từ harness.
- [ ] **Step 4:** `npm run test:unit` PASS toàn bộ (số test của `grade.test.ts` không đổi); `npm run typecheck` sạch.
- [ ] **Step 5:** Commit `refactor(missions): tách bộ chạy trên sân dùng chung cho kiểm đề thi`.

### Task 3: Mẫu nhiệm vụ, kho phương án, lời giải và kiểm đề (server)

**Files (tifa-server):**
- Create: `thi-mau.mjs`, `thi-mau.test.mjs`, `thi-loi-giai.mjs`, `kiem-de.test.mjs`
- Modify: `README.md` (mục Kiểm đề)

**Interfaces:**
- Consumes: kiểu `NhiemVuThi`, `LaiTayThi`, `DeDaDung` (Task 1); `loadHeadless`, `runOnField`, `driveOnField` (Task 2); `dungNhiemVu`, `dungLaiTay` (Task 1).
- Produces (`thi-mau.mjs`):
  ```js
  export const MAU_LAP_TRINH = ['toi-dich', 'quay-dau', 'leo-thang']
  export const MAU_LAI_TAY = ['don-lua', 'cam-co', 'leo-thang-lai', 've-xuat-phat']
  export const PHUONG_AN = { 'toi-dich': [...], 'quay-dau': [...], 'leo-thang': [...], 'don-lua': [...], 'cam-co': [...], 'leo-thang-lai': [...], 've-xuat-phat': [{}] }
  export function kiemDe(de)   // ném LoiThi(400, '...') nếu sai: mẫu không thuộc phần, lẫn robot (cam-co với don-lua/leo-thang-lai), thiếu điểm, phut ∉ [5, 120]
  export function dungDe(de, maSan) /* → DeDaDung */
  export function phuongAnCua(de, maSan) /* → { lapTrinh: number[], laiTay: number[] } chỉ số phương án đã chọn, để ghi nhật ký */
  export const DE_DAU_THU   // đề công khai: phut 10, dauThu true, lapTrinh [toi-dich, quay-dau], laiTay { viec: [don-lua], phutLuot 1, soLuot 1 }
  export class LoiThi extends Error { constructor(http, msg) }
  ```
  Đề lưu: `{ id, ten, phut, dauThu, lapTrinh: { mau, diem: [a,b,c] }[], laiTay: { viec: { mau, diem }[], phutLuot, soLuot } }`.
  Chọn phương án: `mulberry32(maSan)` (như spike / `giai.mjs ngauNhien`), mỗi mục `PHUONG_AN[mau][floor(r()*len)]`.
- Phương án khởi đầu (rút từ spike; mỗi phương án phải có lời giải):
  - `toi-dich`: 6 đích ở spike `DICH`, xuất phát cố định ô Robot 1 đỏ; ⭐ ô 0,2 m + không chạm núi, ⭐⭐ ô 0,1 m, ⭐⭐⭐ `time ≤ 8`.
  - `quay-dau`: góc `[90, -90, 135, 180]` tại ô Robot 1; ⭐ sai ≤ 15° + `return 0.1`, ⭐⭐ sai ≤ 5°, ⭐⭐⭐ `uses control_repeat`.
  - `leo-thang` (lập trình): một phương án = nhiệm vụ 11 nguyên vẹn (đề không bí mật phần sân; vẫn tính điểm).
  - `don-lua` (lái tay): ngưỡng `max` ∈ `[28, 26, 24]` bóng xanh còn trong Khu Chữa Cháy.
  - `cam-co` (lái tay): núi `0..3`.
  - `leo-thang-lai`: mức `'ground'` hoặc `'water'`; `cuoiLuot: true`.
  - `ve-xuat-phat`: `reach` ô 0,3 m quanh `start`; `cuoiLuot: true`, `canViecKhac: true`.
  - `start` phần lái tay: ô Robot 1 đỏ (`START_POSES.red[0]`), vì `climb` chỉ chấm thang đỏ.
- Produces (`thi-loi-giai.mjs`): `LOI_GIAI = { 'toi-dich': object[] /* chương trình khối theo chỉ số phương án */, 'quay-dau': object[], 'leo-thang': object[], 'don-lua': LenhCong[][], 'cam-co': LenhCong[][], 'leo-thang-lai': LenhCong[][] }`.
- `kiem-de.test.mjs`: `const SIM = process.env.THINGBOT_SIM ?? '../thingbot-sim-fanroc'`; không có thư mục ⇒ `t.skip('thiếu bản checkout thingbot-sim')`.
  Nhập `${SIM}/src/fanroc/missions/field-harness.ts`, `${SIM}/src/fanroc/thi/dung.ts`, `.../missions/grade.ts`.

- [ ] **Step 1: Test hỏng** — `thi-mau.test.mjs`:
  ```js
  test('dungDe tất định: cùng maSan ⇒ cùng đề; khác maSan ⇒ có lúc khác', () => { const a = dungDe(DE, 7), b = dungDe(DE, 7); assert.deepEqual(a, b); assert.ok([1,2,3,4,5,6,8,9].some((s) => JSON.stringify(dungDe(DE, s)) !== JSON.stringify(a))) })
  test('mọi phương án đều nằm trong kho: đích của toi-dich là một trong PHUONG_AN', () => { for (let s = 0; s < 50; s++) for (const nv of dungDe(DE, s).lapTrinh.filter((x) => x.coSo === 'hinh-vuong' && x.ghiDe.goals[0].type === 'reach')) assert.ok(PHUONG_AN['toi-dich'].some((p) => near(p, nv))) })
  test('kiemDe: cam-co trong phần lập trình ⇒ 400', () => assert.throws(() => kiemDe({ ...DE, lapTrinh: [{ mau: 'cam-co', diem: [1, 2, 3] }] }), (e) => e.http === 400))
  test('kiemDe: cam-co lẫn don-lua trong lái tay (khác robot) ⇒ 400 "một robot"', () => assert.throws(() => kiemDe({ ...DE, laiTay: { ...DE.laiTay, viec: [{ mau: 'cam-co', diem: 30 }, { mau: 'don-lua', diem: 30 }] } }), /một robot/))
  test('lái tay: start ở phía đỏ; leo-thang-lai và ve-xuat-phat là cuoiLuot; ve-xuat-phat canViecKhac', () => { /* kiểm từng cờ */ })
  test('DE_DAU_THU qua được kiemDe; 2 nhiệm vụ lập trình, 1 lượt 1 phút', () => { kiemDe(DE_DAU_THU); assert.equal(DE_DAU_THU.lapTrinh.length, 2); assert.deepEqual([DE_DAU_THU.laiTay.soLuot, DE_DAU_THU.laiTay.phutLuot], [1, 1]) })
  ```
  `kiem-de.test.mjs` (một test cho mỗi mẫu × mỗi phương án, tên chứa mẫu + chỉ số):
  ```js
  // lập trình: grade(dungNhiemVu(nv), await runOnField(H, m, LOI_GIAI[mau][i])).stars === 3
  // lái tay: driveOnField(dungLaiTay(...), LOI_GIAI[mau][i], (rec) => { if (grade({ ...m, goals: viec.goals }, rec).done) xong = true }) ⇒ xong === true, trong ≤ 180 s
  test('mỗi mẫu có lời giải cho đúng số phương án', () => { for (const k of Object.keys(LOI_GIAI)) assert.equal(LOI_GIAI[k].length, PHUONG_AN[k].length) })
  ```
- [ ] **Step 2:** `node --test thi-mau.test.mjs kiem-de.test.mjs` ⇒ FAIL.
- [ ] **Step 3:** Viết `thi-mau.mjs`, rồi lời giải. Lập trình: dựng bằng các hàm kiểu `solutions.ts` (`motor`, `wait`, `repeat`; số giây theo `secondsFor`, `turnSeconds`) và tinh chỉnh bằng chạy thật. Lái tay: chuỗi lệnh cổng (bánh M1/M2, servo móc/kẹp cờ theo `programs.ts` dòng 10–13), không dịch chuyển robot.
  Phương án nào không làm được lời giải đạt ⭐⭐⭐ / xong việc trong 180 s thì **bỏ khỏi `PHUONG_AN`** và ghi lý do ở chú thích đầu tệp.
- [ ] **Step 4:** `node --test "*.test.mjs"` PASS (không còn test skip khi có checkout bên cạnh).
- [ ] **Step 5:** Commit (tifa-server) `feat(thi): mẫu nhiệm vụ, kho phương án, lời giải mẫu đã kiểm trên sân`.

### Task 4: Luật lượt thi thuần (server)

**Files (tifa-server):** Create `thi.mjs`, `thi.test.mjs`.

**Interfaces:**
- Consumes: `kiemDe`, `dungDe`, `phuongAnCua`, `DE_DAU_THU`, `LoiThi` (Task 3).
- Produces:
  ```js
  export const GIOI_HAN_THI = { doi: 200, lanChay: 2000, chuongTrinh: 256 * 1024, banGhiLai: 1024 * 1024, lechGiay: 5 }
  export function taoDe(input, user, soanDe /* Set<string> */, now) /* → de có id 10 ký tự */
  export function taoLuot(input /* {ten, vung, deId, gioHen?, doi: 'Tên; Trường; Tỉnh; mentor' dòng} */, user, now) /* → [luotThat, luotDauThu]; luotThat.dauThuId */
  export function batDau(l, de, user, now, maSan) /* cho → dangThi; ghi maSan, batDau, ketThuc = batDau + phut*60000, deDaDung */
  export function congGio(l, user, phut, now)  /* 1..30 phút, chỉ dangThi/het-chưa-congBo */
  export function congBo(l, user, now)
  export function trangThaiLuc(l, now) /* 'dangThi' mà now ≥ ketThuc ⇒ 'het' */
  export function nhanDoi(l, doiId, user, may, ep, proto, now) /* 403 không phải mentor đội; 426 proto < 1; 409 {why:'may-khac'} khi máy khác giữ và !ep */
  export function ghiLanChay(l, doiId, user, may, lan /* LanChayGui */, now)  /* → { moi, trung: boolean } */
  export function ghiLuotLai(l, doiId, user, may, luot /* LuotLaiGui không kèm banGhi */, now) /* → { moi, trung, diem } */
  export function xepHang(l, nhip /* Map<doiId,{t, trangThai, k?}> */, now) /* → DongBang[] */
  export function congKhai(l, nhip, now, { btc = false } = {}) /* → LuotCongKhai (+ may, coMat khi btc) */
  export function vaoThi(l, doiId, user, now) /* → VaoThi: de chỉ khi trangThaiLuc ∈ dangThi|het */
  export function soMayMentor(dsLuot, username) /* số đội trong lượt thật chưa congBo, kẹp [1,5] */
  ```
- Luật bắt buộc (mỗi dòng là một test trong `thi.test.mjs`):
  1. `taoDe` khi `user.username ∉ soanDe` ⇒ 403.
  2. `taoLuot` 201 đội ⇒ 400; dòng thiếu mentor ⇒ 400 nêu số dòng; tạo kèm lượt đấu thử dùng `DE_DAU_THU`, cùng đội.
  3. `congKhai` khi `cho`: không có khóa `de`, không có `maSan`; `JSON.stringify` không chứa tên nhiệm vụ nào của đề thật.
  4. `batDau` hai lần ⇒ 409; `ketThuc - batDau === phut*60000`.
  5. `ghiLanChay` khi `cho` ⇒ 409; khi `congBo` ⇒ 409; `giay > (ketThuc-batDau)/1000` ⇒ 400; `batDau + giay*1000 > now + 5000` ⇒ 400 ("giờ không hợp lệ").
  6. Kết quả đến muộn: `now > ketThuc`, `giay` hợp lệ, chưa `congBo` ⇒ nhận.
  7. Cùng `maLan` gửi 2 lần ⇒ `trung: true`, số lần không tăng.
  8. Lần thứ 2001 ⇒ 429; chương trình JSON > 256 KB ⇒ 413.
  9. Máy không giữ đội ⇒ 409 `may-khac`; sau `nhanDoi(..., ep=true)` từ máy B, máy A gửi ⇒ 409.
  10. `ghiLuotLai`: `k` ngoài 1..soLuot ⇒ 400; `k` đã có với `maLuot` khác ⇒ 409; việc lạ / trùng ⇒ 400; `ve-xuat-phat` một mình ⇒ không tính điểm việc đó; điểm do server tính từ đề.
  11. `xepHang`: mỗi nhiệm vụ lấy điểm cao nhất (bằng ⇒ giây sớm hơn); lái tay lấy lượt cao nhất (bằng ⇒ giây việc cuối sớm hơn); `tong` bằng ⇒ `luc` sớm hơn xếp trên; `luc` = giây muộn nhất trong các kết quả tốt nhất đang dùng.
  12. Trạng thái: không nhịp ⇒ `chua-vao`; nhịp cách > 20 s ⇒ `mat-ket-noi`; nhịp `dang-lai` mang `k`.
  13. `soMayMentor`: 0 đội ⇒ 1; 3 đội ⇒ 3; 7 đội ⇒ 5; đội trong lượt `congBo` hoặc lượt đấu thử không đếm.
- [ ] **Step 1:** Viết 13 test trên (dùng đề mẫu `{lapTrinh: toi-dich, quay-dau; laiTay: don-lua 30, ve-xuat-phat 10}`), chạy ⇒ FAIL.
- [ ] **Step 2:** Viết `thi.mjs` (theo nếp `giai.mjs`: trả bản mới, không sửa tại chỗ; `maXem` 16 ký tự a-z2-7 ngẫu nhiên khi tạo lượt; lần chạy lưu `{maLan, nv, sao, diem, giay, nhan: now}` trong `l.ketQua[doiId].lan`, chương trình lưu tách `l.chuongTrinh[maLan]`? — không: chương trình đi vào tệp riêng ở Task 5, `thi.mjs` chỉ trả `{ moi, trung, tep?: { ten, duLieu } }`).
- [ ] **Step 3:** `node --test thi.test.mjs` PASS.
- [ ] **Step 4:** Commit (tifa-server) `feat(thi): luật lượt thi thuần (đề, bắt đầu, nhận kết quả, xếp hạng)`.

### Task 5: Lưu trữ tệp phụ (server)

**Files (tifa-server):** Modify `kho.mjs`, `kho.test.mjs`.

**Interfaces:**
- Produces: `makeKho(dir)` thêm `ghiTep(nhom: string, ten: string, duLieu: string): Promise<void>` (ghi nguyên tử vào
  `dir/tep/<nhom>/<ten>.json`, `nhom` và `ten` khớp `/^[a-z0-9-]{4,40}$/`, sai ⇒ reject) và `docTep(nhom, ten)`.
- Kho đề: `makeKho(join(THI_DIR, 'de'))`; kho lượt thi: `makeKho(THI_DIR)`; chương trình: `ghiTep(luotId, 'ct-' + maLan)`; bản ghi lái: `ghiTep(luotId, 'lai-' + maLuot)`.

- [ ] **Step 1:** Test: ghi rồi đọc lại đúng; tên `../x` ⇒ reject; ghi 2 lần cùng tên ⇒ bản sau thắng, không còn `.tmp`.
- [ ] **Step 2:** FAIL ⇒ viết ⇒ PASS (`node --test kho.test.mjs`).
- [ ] **Step 3:** Commit (tifa-server) `feat(kho): tệp phụ cho chương trình và bản ghi lái của thi nhiệm vụ`.

### Task 6: API thi + số máy mentor (server)

**Files (tifa-server):** Modify `server.mjs`; Create `api-thi.test.mjs` (nếp `api-giai.test.mjs`: Notebook giả, `start()` dựng gate với `thiDir`, `soanDe`).

**Interfaces:**
- `makeGate({ ..., thiDir = '', soanDe = '' /* chuỗi tài khoản cách dấu phẩy, từ env SOAN_DE */ })`.
- `startSession`: mentor giữ tối đa `soMayMentor(dsLuotTrongBoNho, username)` máy (máy lâu nhất thoát), admin như cũ.
  Danh sách lượt giữ trong bộ nhớ (nạp lúc khởi động từ kho, cập nhật mỗi lần ghi).
- Đường (cần đăng nhập, Bearer hoặc cookie; trả JSON; lỗi `LoiThi` ⇒ `{ error }` với mã http của nó):

  | Phương thức + đường | Ai | Làm gì |
  |---|---|---|
  | `GET /api/thi/de` | admin | danh sách đề `{id, ten, phut, dauThu}` (không nội dung) |
  | `POST /api/thi/de` · `GET/PUT /api/thi/de/<id>` | admin ∈ SOAN_DE | soạn / xem / sửa đề |
  | `GET /api/thi/de/<id>/xem-truoc?maSan=n` | admin ∈ SOAN_DE | `dungDe` để xem trước |
  | `GET /api/thi` | mentor/admin | lượt thi: admin thấy hết; mentor chỉ lượt có đội mình, kèm `doiCuaToi` |
  | `POST /api/thi` | admin | `taoLuot` ⇒ `{ id, dauThuId, maXem }` |
  | `GET /api/thi/<id>` | admin | `congKhai(..., { btc: true })` + `maXem` |
  | `POST /api/thi/<id>/bat-dau` · `/cong-gio` `{phut}` · `/cong-bo` | admin | |
  | `POST /api/thi/<id>/doi/<doiId>/nhan` `{ep, proto}` | mentor của đội | `nhanDoi` ⇒ `vaoThi` |
  | `GET /api/thi/<id>/doi/<doiId>` | mentor của đội | `vaoThi` (đề chỉ khi đã bắt đầu) + `gioMayChu` |
  | `POST /api/thi/<id>/doi/<doiId>/lan` | mentor, máy giữ đội | `ghiLanChay` + `ghiTep` chương trình |
  | `POST /api/thi/<id>/doi/<doiId>/lai` | mentor, máy giữ đội | `ghiLuotLai` + `ghiTep` bản ghi (> 1 MB ⇒ 413) |
  | `POST /api/thi/<id>/doi/<doiId>/nhip` `{trangThai, k?}` | mentor, máy giữ đội | nhịp (bộ nhớ, không ghi đĩa) ⇒ `{ gioMayChu, trangThai }` |
  | `GET /api/thi/<id>/su-kien` | mentor/admin | SSE `event: doi` (gộp tối đa 1 lần/giây/lượt), `event: bat-dau` |

- Đường không cần đăng nhập: `GET /api/thi-xem/<maXem>` (bản công khai, không `may`/`coMat`), `GET /api/thi-xem/<maXem>/su-kien`
  (SSE, chung trần `sseMax`, mỗi kết nối một khóa riêng); trang `/thi/xem/<maXem>` ⇒ `thi.html` không chuyển về đăng nhập.
  Trang `/thi`, `/thi/...` khác ⇒ `thi.html`, cần đăng nhập như `/giai`.
- Thân yêu cầu `/lan`, `/lai` dùng giới hạn riêng 1,5 MB (thay `API_BODY_MAX` cho hai đường này).

- [ ] **Step 1: Test hỏng** (`api-thi.test.mjs`), mỗi dòng một test:
  1. Mentor không có đội đăng nhập máy B ⇒ máy A nhận 401 `khac-may` (như cũ).
  2. Mentor có 2 đội trong lượt thật chưa công bố: đăng nhập A, B ⇒ cả hai còn hiệu lực; thêm C ⇒ A thoát.
  3. Admin không trong `SOAN_DE` POST `/api/thi/de` ⇒ 403; trong danh sách ⇒ 201.
  4. Trước `bat-dau`: `GET /api/thi/<id>/doi/<doiId>` không có `de`; `GET /api/thi-xem/<maXem>` không chứa tên nhiệm vụ; sau `bat-dau` có.
  5. Luồng đủ: tạo đề → tạo lượt → mentor `nhan` (proto 1) → `bat-dau` → `/lan` (sao 3) → `/lai` → `GET /api/thi-xem/<maXem>` có `tong` đúng.
  6. `nhan` với `proto: 0` ⇒ 426, câu có "0.9.9".
  7. SSE xem không đăng nhập nhận `event: doi` sau một `/lan`.
  8. `/lai` thân 1,2 MB ⇒ 413; `/lan` lặp `maLan` ⇒ 200 `{ trung: true }`.
- [ ] **Step 2:** FAIL ⇒ sửa `server.mjs` ⇒ `node --test "*.test.mjs"` PASS toàn bộ (kể cả test giải cũ).
- [ ] **Step 3:** README: biến `THI_DIR`, `SOAN_DE`; cập nhật danh sách tệp triển khai `~/tifa-web/{server,giai,kho,online,thi,thi-mau}.mjs` (không chép `thi-loi-giai.mjs`, `*.test.mjs`).
- [ ] **Step 4:** Commit (tifa-server) `feat(thi): API thi nhiệm vụ, xem bảng không đăng nhập, số máy mentor theo số đội`.

### Task 7: Gọi API, hàng chờ, đồng hồ (client)

**Files:** Create `src/fanroc/thi/api.ts`, `thi/hang-cho.ts`, `thi/gio.ts` + `*.test.ts` cho cả ba.

**Interfaces:**
- Consumes: kiểu Task 1; `LoiApi`, `mayChu`, `maMay` từ `giai/api.ts`.
- Produces:
  ```ts
  export class ThiApi { constructor(base: string, token: string | null, f?: typeof fetch)
    dangNhap(u: string, p: string, may: string): Promise<{ token: string; kind: string; username: string }>
    ds(): Promise<{ luot: LuotCongKhai[]; doiCuaToi: Record<string, string[]> }>
    vao(id: string, doiId: string): Promise<VaoThi>
    nhan(id: string, doiId: string, ep: boolean): Promise<VaoThi>     // gửi proto: THI_PROTO
    guiLan(id: string, doiId: string, x: LanChayGui): Promise<{ trung: boolean }>
    guiLai(id: string, doiId: string, x: LuotLaiGui): Promise<{ trung: boolean; diem: number }>
    nhip(id: string, doiId: string, trangThai: TrangThaiDoi, k?: number): Promise<{ gioMayChu: number; trangThai: TrangThaiLuot }> }
  export type ChoThi = { luotId: string; doiId: string; loai: 'lan'; x: LanChayGui } | { luotId: string; doiId: string; loai: 'lai'; x: LuotLaiGui }
  export class HangChoThi { constructor(kv: KV | null, key = 'fanroc.thi.hangCho'); ds(): ChoThi[]; them(x: ChoThi): void
    day(api: Pick<ThiApi, 'guiLan' | 'guiLai'>): Promise<{ daGui: number; loi: string | null; mayKhac: boolean }> }
  export class DongHo { dat(gioMayChu: number, guiLuc: number, nhanLuc: number): void; bayGio(may = Date.now()): number /* giờ máy chủ ước tính */ }
  ```
- Quy tắc `day`: thành công hoặc `trung` ⇒ bỏ mục; 409 `may-khac` ⇒ dừng, **giữ** mục, `mayKhac: true`; 400/413/426 ⇒ bỏ mục, ghi vào `loi`; 401/408/429/5xx/mạng ⇒ dừng, giữ.
- `DongHo.dat`: lệch = `gioMayChu - (guiLuc + nhanLuc) / 2`; giữ mẫu có `nhanLuc - guiLuc` nhỏ nhất trong 8 mẫu gần nhất.

- [ ] **Step 1: Test hỏng:**
  ```ts
  test('đồng hồ máy chậm 5 phút: bayGio ≈ giờ máy chủ (sai ≤ nửa vòng đi-về)', () => { const d = new DongHo(); d.dat(1_000_300_000, 1_000_000_000, 1_000_000_200); assert.ok(Math.abs(d.bayGio(1_000_000_200) - 1_000_300_100) <= 100) })
  test('hàng chờ: 409 may-khac ⇒ dừng, giữ mục, mayKhac', async () => { /* api giả ném LoiApi('...', 409) có why */ })
  test('hàng chờ: trùng ⇒ bỏ; 400 ⇒ bỏ và báo; mạng hỏng ⇒ giữ cả hai mục theo thứ tự', async () => {})
  test('ThiApi.nhan gửi proto 1 và Bearer', async () => {})
  ```
  (`LoiApi` thêm trường tùy chọn `why?: string` đọc từ thân lỗi; test cũ của `giai/` không đổi.)
- [ ] **Step 2:** FAIL ⇒ viết ⇒ `npm run test:unit` PASS, `npm run typecheck` sạch.
- [ ] **Step 3:** Commit `feat(thi): gọi API thi, hàng chờ kết quả bền, đồng hồ theo giờ máy chủ`.

### Task 8: Theo dõi lượt lái + phiên thi (client)

**Files:** Create `src/fanroc/thi/lai-tay.ts`, `thi/phien.ts` + test.

**Interfaces:**
- Consumes: `grade` (missions/grade.ts), `RunRecord`, kiểu Task 1, `DongHo` (Task 7).
- Produces:
  ```ts
  export class LuotLai {
    constructor(l: LaiTayThi, k: number, batDauGiay: number, conLaiGiay: number /* tới ketThuc */)
    readonly gioiHan: number                       // min(phutLuot*60, conLaiGiay)
    buoc(t: number, rec: () => RunRecord, ps2: Record<string, number>): void   // t = giây trong lượt; kiểm việc !cuoiLuot
    chup(t: number, pose: Pose, xanhTrongKhu?: number): void                  // gọi mỗi giây
    ket(t: number, rec: RunRecord): LuotLaiGui                                // chấm việc cuoiLuot, áp canViecKhac
    readonly xong: { id: string; giay: number }[]; get diem(): number; get het(): boolean  // t ≥ gioiHan
  }
  export function luotTotNhat(ds: { diem: number; viec: { giay: number }[] }[]): number  // chỉ số; bằng điểm ⇒ việc cuối sớm hơn
  export interface PhienLuu { luotId: string; doiId: string; daDung: number; dangLai: { k: number; batDauGiay: number; xong: { id: string; giay: number }[] } | null }
  export class PhienThi { constructor(kv: KV | null, luotId: string, doiId: string)
    batDauLai(batDauGiay: number): number          // trả k; ném Error('Đã dùng hết lượt lái') nếu daDung ≥ soLuot
    luuTienDo(xong): void; ketLai(): void; dangDo(): PhienLuu['dangLai'] }
  ```
- Một việc xong khi `grade({ ...MISSION_RONG, goals: viec.goals, stars: { two: [], three: [] } }, rec).done`; việc không `cuoiLuot`
  kiểm tối đa 4 lần/giây; `phim` chỉ ghi bước có `ps2` khác bước trước.

- [ ] **Step 1: Test hỏng:**
  ```ts
  test('việc tính lần đầu và giữ: fireClear đạt ở 40 s rồi bóng lăn lại ⇒ vẫn xong, giây 40', () => {})
  test('leo thang và về xuất phát chỉ chấm lúc ket(); về xuất phát một mình ⇒ không tính', () => {})
  test('còn 100 s tới ketThuc ⇒ gioiHan 100, het ở t=100', () => {})
  test('luotTotNhat: 70 vs 70 ⇒ lượt có việc cuối sớm hơn', () => {})
  test('PhienThi: bắt đầu lượt rồi tạo lại PhienThi (app mở lại) ⇒ dangDo() còn, daDung đã tăng; lượt 4 ⇒ ném', () => {})
  test('bản ghi phím chỉ lưu khi đổi; 1 MB: lượt 180 s đổi phím mỗi bước vẫn < 1 MB', () => {})
  ```
- [ ] **Step 2:** FAIL ⇒ viết ⇒ PASS.
- [ ] **Step 3:** Commit `feat(thi): theo dõi lượt lái Skill Challenge và lưu phiên thi ở máy trạm`.

### Task 9: Khóa vùng khối cho lượt lái (client)

**Files:** Modify `src/fanroc/editor.ts`; Test `src/fanroc/editor-lock.test.ts` nếu chạy được trong Node, nếu không thì kiểm ở e2e (Task 13, bước "sửa khối khi lái ⇒ không đổi").

**Interfaces:**
- Produces: `Editors.lock(i: number, state: object | null): void` — `state` ≠ null: nạp `state`, mọi khối `setMovable(false)`,
  `setDeletable(false)`, `setEditable(false)`, ẩn hộp công cụ của thẻ, khối mới tạo ra bị xóa ngay; `null`: mở lại như cũ.
  `Editors.locked(i): boolean`.
- main.ts trước mỗi ▶ của lượt lái nạp lại `state` (đề phòng sửa lách).

- [ ] **Step 1:** Viết `lock` / `locked`.
- [ ] **Step 2:** `npm run typecheck` sạch, `npm run test:unit` PASS.
- [ ] **Step 3:** Commit `feat(editor): khóa vùng khối (TeleOp cố định khi lái tay trong thi)`.

### Task 10: Màn Thi nhiệm vụ ở máy trạm (client)

**Files:**
- Create: `src/fanroc/ui/thi.ts`, `src/fanroc/ui/thi.test.ts` (phần thuần: dựng view từ trạng thái)
- Modify: `src/fanroc/ui/router.ts` (thêm `'thi'` vào `Screen`, `SCREENS`, `chrome('thi')` như `giaiHost`), `src/fanroc/ui/home.ts`
  (mục "Thi nhiệm vụ" cạnh "Giải đấu ảo"), `src/fanroc/main.ts`.

**Interfaces:**
- Consumes: Task 1, 7, 8, 9; `MissionRun`, `createMissionHud`, `go('mission')`.
- Produces:
  ```ts
  export type ThiView =
    | { buoc: 'dang-nhap'; loi: string | null; busy: boolean }
    | { buoc: 'chon'; luot: LuotCongKhai[]; doiCuaToi: Record<string, string[]>; loi: string | null }
    | { buoc: 'may-khac'; ten: string }                                    // có nút "Nhận đội về máy này" (bấm 2 lần)
    | { buoc: 'cho'; luot: LuotCongKhai; doiTen: string; conLai: number | null }
    | { buoc: 'thi'; luot: LuotCongKhai; de: DeDaDung; conLai: number; the: 'lap-trinh' | 'lai-tay'; tot: (number | null)[]; laiDaDung: number; cho: number }
    | { buoc: 'het'; luot: LuotCongKhai; cho: number }
  export function viewThi(...): ThiView   // thuần, có test
  export function createThi(overlay: HTMLElement, a: ThiActions): { show(v: ThiView): void; hide(): void }
  ```
- Nối main.ts (giữ ở một khối `// ---------- Thi nhiệm vụ ----------`):
  - Biến `thi: { api, luotId, doiId, de, dongHo, phien, hang } | null`. Khi khác null, màn `mission` lấy nhiệm vụ từ
    `dungNhiemVu(de.lapTrinh[i])`, danh sách bên cạnh là các nhiệm vụ của đề (không phải `MISSIONS`), không lưu tiến độ học
    (`saveMissionVerified` không gọi).
  - ▶ khi `dongHo.bayGio() ≥ ketThuc` ⇒ không chạy, báo "Hết giờ thi". Lần bấm trước `ketThuc` chạy trọn.
  - `finishMission` khi `thi` ⇒ `hang.them({ loai: 'lan', x: { maLan: uuid, nv: i, sao, giay: (lúc ▶ theo dongHo − batDau)/1000, program } })`, `hang.day(api)`.
  - Lượt lái: thẻ Lái tay ⇒ xác nhận "Bắt đầu lượt k? Không huỷ được." ⇒ `phien.batDauLai` ⇒ `mission = dungLaiTay(de.laiTay)`,
    `editors.lock(0, starter)`, chạy; mỗi bước `luotLai.buoc`, mỗi giây `chup` + `phien.luuTienDo`; `het` hoặc nút "Xong lượt" ⇒
    `ket` ⇒ hàng chờ `loai: 'lai'` ⇒ `editors.lock(0, null)`.
  - Mở lại app có `phien.dangDo()` ⇒ gửi lượt đó với việc đã lưu (không chạy lại), báo "Lượt k đã kết thúc vì ứng dụng bị tắt".
  - Nhịp 5 s: `api.nhip(trangThai)`, cập nhật `dongHo`, nếu `trangThai` lượt đổi sang `dangThi` mà chưa có đề ⇒ `api.vao` lấy đề;
    sau mỗi nhịp `hang.day(api)`; `mayKhac` ⇒ view `may-khac`.
  - Hết giờ ⇒ view `het` (khóa ▶, còn hiện số mục chưa gửi).
- [ ] **Step 1: Test hỏng** (`ui/thi.test.ts`, thuần): `viewThi` cho `cho` không có đề; `dangThi` mà `de` null ⇒ vẫn `cho` ("đang tải đề");
  `conLai` = `ketThuc − dongHo.bayGio()`; `laiDaDung = soLuot` ⇒ nút lái tắt.
- [ ] **Step 2:** FAIL ⇒ viết `ui/thi.ts`, nối main.ts ⇒ PASS; `npm run typecheck` sạch; `npm run build:game` thành công.
- [ ] **Step 3:** Commit `feat(thi): màn Thi nhiệm vụ ở máy trạm (phòng chờ, lập trình, lái tay, hết giờ)`.

### Task 11: Trang web bảng xếp hạng, BTC, soạn đề (client)

**Files:**
- Create: `thi.html`, `src/fanroc/thi/trang.ts`, `src/fanroc/thi/bang.ts`, `src/fanroc/thi/bang.test.ts`
- Modify: `vite.game.config.ts` (`rollupOptions.input.thi = resolve(__dirname, 'thi.html')`)

**Interfaces:**
- Produces (`bang.ts`, thuần): `dongHang(l: LuotCongKhai, nowMayChu: number): { hang: number; ten: string; o: string[]; lai: string; tong: number; trangThai: string }[]`
  (ô nhiệm vụ dạng `40⭐⭐⭐` hoặc `–`; lái `85 (2/3)`; trạng thái chữ: "chưa vào", "đang chờ", "đang lập trình", "đang chạy",
  "đang lái (lượt k)", "xong", "mất kết nối m:ss").
- `trang.ts` theo đường: `/thi/xem/<maXem>` ⇒ chỉ bảng (API `thi-xem`, SSE); `/thi` (admin) ⇒ danh sách lượt, tạo lượt (dán đội như
  giải đấu ảo), mở một lượt: bảng + cột có mặt/máy + nút Bắt đầu / Cộng giờ / Công bố + ô đường dẫn xem công khai để chép;
  khung **Soạn đề** chỉ hiện khi `GET /api/thi/de` có `soanDe: true`: tên, phút, chọn mẫu + điểm từng phần, xem trước mã sân.
  Điểm gợi ý mặc định: tới đích 20/30/40, quay 10/15/20, leo thang 30/45/60; lái tay dọn lửa 30, cắm cờ 40, leo thang 40, về xuất phát 10.
- [ ] **Step 1: Test hỏng** (`bang.test.ts`): hai đội bằng tổng ⇒ hạng theo `luc`; ô trống là `–`; trạng thái mất kết nối hiện phút:giây.
- [ ] **Step 2:** FAIL ⇒ viết ⇒ PASS; `npm run build:game` có `dist-game/thi.html`.
- [ ] **Step 3:** Commit `feat(thi): trang web bảng xếp hạng trực tiếp, khung BTC và soạn đề`.

### Task 12: Chạy thử đầu cuối (client + server)

**Files:** Create `scripts/e2e-thi.mjs` (nếp `scripts/e2e-nhieu-host.mjs`: dựng `../tifa-server` cục bộ, Notebook giả, `dist-game`, trình duyệt Playwright/CDP như e2e cũ).

- [ ] **Step 1:** Kịch bản: admin soạn đề (2 lập trình + lái tay dọn lửa) → tạo lượt 2 đội (một mentor giữ 2 đội) → mentor mở 2 máy
  (2 trang, 2 `tifa.maMay`) → cả hai vào phòng chờ, kiểm không có tên nhiệm vụ trong DOM/mạng → đấu thử: Bắt đầu, chạy lời giải nhiệm vụ 1
  (nạp chương trình vào vùng khối), thấy điểm trên trang xem công khai → lượt thật: Bắt đầu, máy 1 tắt mạng (chặn yêu cầu) chạy một
  lần, bật lại ⇒ kết quả lên bảng; máy 2 lái 1 lượt (phím giả) bấm "Xong lượt"; thử sửa khối khi lái ⇒ không đổi; Cộng giờ 1 phút ⇒
  đồng hồ hai máy cùng tăng → hết giờ ⇒ ▶ bị khóa → Công bố.
  Ảnh chụp mỗi bước vào `$TMPDIR/e2e-thi-*.png`.
- [ ] **Step 2:** `node scripts/e2e-thi.mjs` qua hết; sửa lỗi lộ ra (mỗi lỗi một commit có test đơn vị nếu được).
- [ ] **Step 3:** Commit `test(thi): chạy thử đầu cuối thi nhiệm vụ online`.

### Task 13: Tài liệu + phiên bản 0.9.9 (chưa phát hành)

**Files:** Modify `src-tauri/tauri.conf.json` (+ `src-tauri/Cargo.toml` nếu có số phiên bản) ⇒ `0.9.9`; `docs/fanroc/huong-dan-hoc-sinh.md`
(mục thi nhiệm vụ); tifa-server `README.md`. Hướng dẫn Word: thêm mục "Thi nhiệm vụ online" (BTC, người soạn đề, mentor, học sinh)
vào bộ sinh tài liệu ở scratchpad `docxgen/` thành `HuongDan-GiaiDauAo-TiFa-0.9.9.docx`, chèn ảnh từ e2e.

- [ ] **Step 1:** Sửa số phiên bản, tài liệu; `npm run test:unit`, `npm run typecheck`, `node --test "*.test.mjs"` (server) đều PASS.
- [ ] **Step 2:** Commit hai kho `release-prep: TiFa 0.9.9 (thi nhiệm vụ online)`.
- [ ] **Step 3:** **Dừng.** Báo anh Tuấn: kết quả kiểm thử, ảnh e2e, tài liệu; xin duyệt riêng cho push hai kho, triển khai 202
  (`THI_DIR`, `SOAN_DE` trong `gate.env`), phát hành `fanroc-v0.9.9`, và buổi chạy thử thật ≥ 3 máy ở 2 mạng (spec §8).
