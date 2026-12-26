# TiFA — Kiến trúc giải nhiều máy qua LAN + máy chủ TIFA.thing.io.vn

Ngày 18/12/2026. Viết cho Claude Code CLI làm theo (máy Mac của anh Tuấn). Bản đề xuất cho người đọc:
https://claude.ai/artifact/8uXvx6pedLSRFhZpRrrxDD

## 0. Cách dùng tài liệu này

- Nhánh gốc: `feat/fanroc`. Mỗi **giai đoạn** ở mục 8 là một nhánh + một PR vào `feat/fanroc`, không gộp.
- Trước khi sửa, đọc: `docs/fanroc/quyet-dinh.md` (R170–R197), `docs/superpowers/specs/2026-11-18-fanroc-lan-design.md`,
  `docs/superpowers/specs/2026-11-18-fanroc-btc-trong-tai-design.md`, rồi các tệp ở mục 3.
- Mỗi quyết định kỹ thuật mới ghi thành một dòng R198, R199, … trong `docs/fanroc/quyet-dinh.md` (cùng định dạng bảng).
- Giữ phong cách sẵn có: chú thích tiếng Việt, logic thuần tách khỏi DOM để chạy test bằng `node --test`, Rust có test.
- Không phá chế độ **Thi qua mạng LAN 2 máy** hiện có (luyện tập ở lớp) và chế độ **Ban tổ chức** cho robot thật.
- Chỗ ghi **(giả định)** là em chọn khi anh chưa chốt; làm theo giả định, ghi vào R…, đừng dừng lại hỏi.
- Mục 9 là việc phải **kiểm tra trên máy 202** trước giai đoạn 3. Không đụng vào dịch vụ khác đang chạy trên 202.

## 1. Quyết định đã chốt

| Ngày | Ai | Quyết định |
| --- | --- | --- |
| 18/12 | anh Tuấn | Phần mềm (trận đấu, vật lý, chấm điểm) chạy tại **máy biên** ở điểm thi. **Tài khoản và điểm** gom về máy chủ tập trung. |
| 18/12 | anh Tuấn | Máy chủ tập trung đặt trên **máy 202** (máy chủ Cú AI tại Làng Maker, đang chạy cả URSim Tre Việt `treviet.thing.io.vn`), tên miền **TIFA.thing.io.vn**. |
| 16–17/12 | anh Tuấn | Đăng nhập duy nhất bằng **Thing Notebook** (Rogo), làm giống URSim Tre Việt (`server/cuMentor.ts` của tuanln/UrSim-rev). 1 kit = 1 mentor = 1 đội; tài khoản mentor hạn 3 tháng mỗi mùa. Thi offline dùng **mã đội + PIN**. |

Giả định (anh chưa chốt, xem câu hỏi trong bản đề xuất):

- **(giả định)** Cách A: mỗi sân một **máy sân** của BTC chạy trận, không chơi. Máy đội chỉ gửi lệnh lái, nhận ảnh chụp.
- **(giả định)** Thể thức 2v2 như FanRoc thật, **mỗi đội một máy**; vẫn cho 1–2 bạn trên một máy như R173.
- **(giả định)** Kết quả từ máy sân **tự vào bảng** ở trạng thái «tạm»; BTC bấm Chốt (một nút chốt cả lượt được). Sửa điểm có nhật ký như R181.
- **(giả định)** Cỡ mục tiêu: 60 đội, 4 sân song song, 5 trận / đội, lượt 7 phút ⇒ 75 trận, 19 lượt, ~2 giờ 15.

## 2. Tổng thể: ba tầng

```
                    ┌──────────────────────────────────────┐
                    │ TIFA.thing.io.vn  (máy 202, Internet) │  tài khoản, đội, giải, điểm, xếp hạng chung
                    └──────────────────┬───────────────────┘
                     HTTPS, chỉ khi có │ Internet (tải gói giải xuống, đẩy kết quả lên; có hàng đợi)
                    ┌──────────────────┴───────────────────┐
                    │ Máy BTC — sảnh giải (app TiFA)        │  btc.rs cổng 47292: lịch, gọi trận, xếp hạng tại chỗ
                    └──┬─────────┬─────────┬─────────┬─────┘
              WS LAN   │         │         │         │   gọi trận / nhận kết quả
                 ┌─────┴──┐ ┌────┴───┐ ┌───┴────┐ ┌──┴─────┐
                 │Máy sân1│ │Máy sân2│ │Máy sân3│ │Máy sân4│  app TiFA chế độ «máy sân»: vật lý, đồng hồ, chấm
                 └─────┬──┘ └────┬───┘ └───┬────┘ └──┬─────┘  + màn chiếu sân
              WS LAN   │ lệnh lái ↑ ảnh chụp ↓        │
                 4 máy đội   4 máy đội   4 máy đội   4 máy đội   (44 đội khác chờ trong sảnh)
```

Nguyên tắc:

1. **Trận chỉ chạy ở một chỗ**: máy sân (như R170: máy chủ là trọng tài duy nhất, không chạy vật lý song song).
2. **Máy BTC là nguồn sự thật tại điểm thi**; TIFA.thing.io.vn là nguồn sự thật **sau** giải và cho tài khoản.
3. **Mất Internet không dừng giải.** Mất LAN của một máy đội thì robot đứng yên, tự nối lại (REJOIN_MS như hiện có).
4. Máy chủ trung tâm **chỉ nhận điểm từ máy BTC đã được cấp khoá**, không bao giờ từ máy đội.

## 3. Mã đang có (nhánh `feat/fanroc`)

| Tệp | Đang làm | Sẽ đổi |
| --- | --- | --- |
| `src/fanroc/net/room.ts` | `HostRoom` (Đỏ, chạy trận) / `GuestRoom` (Xanh). Giao thức `PROTO = 1`: hello, welcome, lobby, ready, start, loaded, go, in, ping/pong, end, bye | Thêm phòng N khách (mục 4.1) |
| `src/fanroc/net/snapshot.ts` | Ảnh chụp sân nhị phân (JSON + Float32), máy khách vẽ phiên «gương» | Dùng lại nguyên |
| `src/fanroc/net/transport.ts`, `backend.ts` | Trang chỉ nối `ws://127.0.0.1`, lệnh Tauri `lan_*` | Thêm lệnh cho máy sân / vào giải |
| `src-tauri/src/lan.rs` | Hub WS cổng 47290 (2 khe host/guest), đèn hiệu UDP 47291, ống nối TCP | Hub N khe (mục 4.1) |
| `src/fanroc/ui/lan.ts` | Màn Tạo phòng / Vào phòng, ghế `[Đỏ0, Xanh0, Đỏ1, Xanh1]` (`lanSeats`, `localSeat`) | Màn «Vào giải», màn máy sân |
| `src-tauri/src/btc.rs` | Máy chủ BTC: HTTP + WS `0.0.0.0:47292`, chuyển thư BTC ↔ khách `cN`, lưu `hien-tai.json` + 20 sao lưu | Thêm vai `team`, `field` |
| `src/fanroc/btc/*` | `event.ts` (đội, vòng, trận, `reduce`), `schedule.ts` (sinh lịch 2v2), `rank.ts`, `host.ts` (điều hành, ghế trọng tài), `proto.ts`, `screen.ts`, `excel.ts`/`xlsx.ts` | Nguồn kết quả «máy sân», gọi trận, đồng bộ trung tâm |
| PR #2 (`claude/project-thread-61e06r`, chưa gộp) | `src-tauri/src/notebook.rs` lệnh `notebook_login`, `src/fanroc/net/notebook.ts`, ⚙ Cài đặt | Chuyển sang gọi TIFA.thing.io.vn (mục 5.3) |
| `src-tauri/tauri.conf.json` | CSP `connect-src` chỉ `'self' ipc: … ws://127.0.0.1:* ws://localhost:*` | Không mở thêm: gọi HTTPS từ Rust (mục 5.3) |

## 4. Tầng biên (app TiFA)

### 4.1 Phòng N máy — `PROTO = 2`

Mục tiêu: một trận có **một máy chạy** (máy sân, hoặc máy chủ chơi như hiện nay) và **tối đa 4 máy khách**, mỗi máy giữ 1–2 ghế.

- `lan.rs`: `Slots { host, guest }` ⇒ `Slots { host, guests: BTreeMap<u64, Tx> }`, tối đa `MAX_GUESTS = 4`.
  Thư khách ⇒ host bọc `{"from":<id>,"m":…}`; host ⇒ khách `{"to":<id>|"*","m":…}` (giống quy ước `btc.rs`).
  `peer {on}` thêm `id`. Khách thứ 5 nhận `reject full`. Thư nhị phân (ảnh chụp) host ⇒ `*` gửi một lần cho mọi khách đã `loaded`.
- `room.ts`: tách lõi chung, thêm `MatchHostRoom` (N khách) và để `HostRoom` hai máy chạy trên đó với 1 khách.
  - `hello` thêm `seats: number[]` (ghế xin) và `ticket?: string` (vé trận do BTC cấp, mục 4.3).
  - `lobby` gửi danh sách khách + ghế + sẵn sàng của từng máy.
  - `in` thêm `seat` cho mỗi `PortValues`. Máy chủ chỉ nhận cổng cho ghế của máy đó.
  - Máy chủ đếm `SILENCE_MS`, `REJOIN_MS` **theo từng khách**; khách rớt ⇒ ghế của nó trung tính, khách khác không ảnh hưởng.
- `PROTO = 2`. Máy `PROTO = 1` vào phòng 2 nhận `reject proto` (đã có `rejectText`).
- Băng thông: ảnh chụp ≤ 60 lần/s × vài KB (R170) × 4 khách × 4 sân. Thêm hằng `SNAP_HZ` (mặc định 30 cho phòng ≥ 3 khách); đo ở giai đoạn 4 rồi chỉnh.
- Test: `room.test.ts` thêm ca 4 khách, một khách rớt rồi nối lại, khách xin ghế đã có người. `cargo test lan` thêm ca 4 khách + khách thứ 5 bị từ chối.

### 4.2 Chế độ máy sân

- Màn mới (từ màn Ban tổ chức hoặc ⚙): «Làm máy sân số N» ⇒ app nối máy BTC (mục 4.3), mở hub 47290, không có người chơi tại chỗ.
- Mọi ghế là khách; ghế không có khách khi bắt đầu ⇒ **ghế trống** (robot đứng yên) theo luật V4 mục E, không phải robot máy.
- Màn hình máy sân là **màn chiếu**: sân 3D toàn màn + bảng điểm + tên 4 đội + đồng hồ (dùng lại cảnh và HUD hiện có).
- Hết trận: gửi `result` về BTC (mục 4.3) gồm `ScoreBreakdown`, điểm mỗi đội, phạt, seed, phiên bản app.
- **Xem lại trận**: lưu nhật ký `{seed, robots, mỗi khung: cổng 4 ghế}` vào thư mục dữ liệu app (`tran/<matchId>.json.gz`).
  Trước khi dựa vào nó, viết test: phát lại nhật ký trên **cùng máy** cho đúng `ScoreBreakdown`. Nếu không khớp, lưu ảnh chụp thưa (5 lần/s) thay vì cổng, và ghi R….

### 4.3 Sảnh giải trên máy BTC

Mở rộng `btc.rs` + `src/fanroc/btc/` chứ không làm máy chủ mới. Thêm vai vào `ClientMsg` (`btc/proto.ts`):

```ts
| { t: 'join'; role: 'team'; team: string /* mã đội */; pin: string; device: string; app: string; proto: number }
| { t: 'join'; role: 'field'; field: number; code: string /* mã sân 4 số như trọng tài */; device: string; app: string }
| { t: 'result'; device: string; matchId: string; seed: number; breakdown: ScoreBreakdown; teams: { seat: number; team: string; points: number }[]; app: string }
```

BTC ⇒ khách (`BtcView`):

```ts
| { t: 'team'; status: 'waiting' | 'called' | 'playing'; next: { matchId: string; field: number; time: string } | null; rank: number | null }
| { t: 'call'; matchId: string; field: number; addr: string /* ip:47290 của máy sân */; seats: number[]; ticket: string }
| { t: 'field'; match: { id: string; seats: (string | null)[] /* mã đội theo ghế, null = trống */; tickets: string[] } | null }
| { t: 'deny'; reason: 'code' | 'taken' | 'waiting' | 'pin' | 'proto' | 'unknownTeam' }
```

- **Vé trận** (`ticket`): chuỗi ngẫu nhiên 128 bit mỗi ghế mỗi trận, BTC gửi cho máy đội và máy sân. Máy sân chỉ nhận `hello` có vé đúng ghế.
- **Tìm máy BTC**: đèn hiệu UDP như `lan.rs` (cổng mới `47293`, gói `{"tifa":"btc","name":…,"proto":2}`), cộng ô nhập IP và mã QR trên màn chiếu.
- **PIN**: BTC giữ `scrypt(pin)` của mỗi đội (tải từ trung tâm hoặc tạo khi nhập Excel), so offline. Sai 5 lần ⇒ khoá 60 s (giống `MAX_WRONG`/`LOCK_MS`).
- **Phiên bản**: `app` và `proto` khác máy BTC ⇒ `deny proto`, màn đội báo cần cập nhật.
- `event.ts`: vòng có `kind: 'real' | 'sim'`. Vòng `sim` lấy kết quả từ action mới `{ t: 'result.field', matchId, … }` thay cho bản kiểm kê trọng tài; xếp hạng dùng `rank.ts` như cũ. Chốt / sửa dùng action sẵn có.
- `host.ts`: nút «Gọi lượt kế» ⇒ với mỗi sân rảnh, lấy trận kế trong lịch, phát `field` cho máy sân và `call` cho 4 đội. Đội không vào sau `CALL_WAIT_MS` (mặc định 90 s) ⇒ BTC chọn «Chạy với ghế trống» hoặc «Hoãn».
- Màn chiếu sảnh (`screen.ts`): thêm trang `sanh` gồm lượt đang chạy, lượt kế, bảng xếp hạng, số đội đã vào / tổng.
- Test: `btc/host.test.ts` thêm gọi lượt 4 sân, đội sai PIN, vé sai, kết quả trùng (cùng `matchId` gửi 2 lần ⇒ một kết quả).

### 4.4 Máy đội

- Màn chính thêm ô «Vào giải» ⇒ danh sách máy BTC nghe được / nhập IP ⇒ mã đội + PIN ⇒ màn chờ (đội mình, trận kế, sân, thứ hạng).
- Nhận `call` ⇒ tự nối máy sân bằng `lan_connect(addr)`, gửi `hello` có vé, vào phòng chờ sân: chọn robot, Sẵn sàng.
- Hết trận ⇒ về màn chờ của sảnh.
- Trong chế độ giải: khoá Xưởng / đổi robot tự chế nếu BTC đặt luật «chỉ robot mẫu» (cờ `rules.stockOnly` trong vòng).

## 5. Tầng trung tâm: TIFA.thing.io.vn trên máy 202

### 5.1 Cách triển khai (theo đúng URSim Tre Việt trên cùng máy)

URSim dùng: Node.js 22 + TypeScript, build bằng esbuild ra `dist-server/index.mjs`, chạy bằng systemd, Caddy làm HTTPS,
dữ liệu JSON ghi file (tệp tạm + rename). TIFA làm y hệt để người quản trị 202 chỉ phải học một kiểu:

- Mã nằm trong repo này: thư mục **`server/tifa/`** (tsconfig riêng, `npm run build:server` ⇒ `dist-server/tifa.mjs`).
- `deploy/tifa/tifa.service`: `User=tifa`, `WorkingDirectory=/opt/tifa`, `HOST=127.0.0.1`, `PORT=8790` **(giả định, kiểm tra cổng trống — mục 9)**,
  `DATA_DIR=/var/lib/tifa`, `EnvironmentFile=-/etc/tifa.env`, các dòng bảo vệ như `ursim.service` (`ProtectSystem=strict`, `ReadWritePaths=/var/lib/tifa`).
- `deploy/tifa/Caddyfile.snippet`: khối `tifa.thing.io.vn { encode zstd gzip; reverse_proxy 127.0.0.1:8790 }` để **thêm** vào Caddyfile đang có, không thay.
- `deploy/tifa/README.md`: các bước cài một lần + `update.sh`.
- Lưu trữ: JSON theo khoá (bắt chước `server/Kv.ts` của URSim: `FileKv`), sao lưu mỗi ngày vào `/var/lib/tifa/backup/` giữ 14 bản.
  Nếu số kết quả vượt ~50 000 dòng mới cần chuyển SQLite; chưa làm bây giờ.
- Biến môi trường (`/etc/tifa.env`): `NOTEBOOK_URL=https://notebook.thing.ai.vn`, `TOKEN_SECRET` (32 byte ngẫu nhiên), `ADMINS` (danh sách username Notebook là quản trị ThingEdu).

### 5.2 Dữ liệu

```
School { id, name, province }
Mentor { username (Notebook), schoolId, validUntil /* 3 tháng mỗi mùa */ }
Team   { id, code /* in trên thẻ, vd FR-0123 */, name, schoolId, mentor, pinHash /* scrypt */, kitSerial? }
Event  { id, name, date, place, kind: 'sim' | 'real' | 'missions', teamIds[], status: 'draft'|'open'|'running'|'done' }
BtcKey { eventId, keyHash, label, createdAt, revoked }      // khoá cấp cho máy BTC của một giải
Result { eventId, matchId, version, round, red[], blue[], points{}, breakdown, closedAt, btcLabel } // khoá (eventId, matchId)
```

### 5.3 API (JSON, HTTPS)

| Phương thức + đường dẫn | Ai gọi | Làm gì |
| --- | --- | --- |
| `POST /api/auth/login` `{username, password, mode}` | app, web | Chuyển một lần tới Notebook `POST /api/auth/login` rồi `/api/auth/me` (chép cách `server/cuMentor.ts` của UrSim-rev), không lưu mật khẩu, trả token HMAC riêng 14 ngày `{kind, username}` |
| `GET /api/me` | app, web | Tài khoản + đội của mentor |
| `POST /api/teams` / `PATCH /api/teams/:id` | mentor | Tạo / sửa đội (1 mentor = 1 đội), sinh `code` + PIN (PIN chỉ hiện một lần để in thẻ) |
| `POST /api/events`, `PATCH /api/events/:id` | admin | Tạo giải, thêm đội |
| `POST /api/events/:id/btc-keys` | admin | Cấp khoá máy BTC (hiện một lần, dán vào app BTC) |
| `GET /api/events/:id/package` | máy BTC (khoá) | Gói giải: đội (mã, tên, trường, `pinHash`), luật vòng. Máy BTC lưu để chạy offline |
| `POST /api/events/:id/results` `[Result…]` | máy BTC (khoá) | Đẩy kết quả theo lô; **idempotent** theo `(matchId, version)`; version thấp hơn bị bỏ qua |
| `GET /api/events/:id/standings` | công khai | Bảng xếp hạng giải |
| `GET /api/teams/:id/history` | mentor của đội | Các trận, điểm |

Phía app:

- Mọi lời gọi HTTPS đi qua **lệnh Rust** (như `notebook_login` ở PR #2), không mở CSP của WebView ra Internet.
  Gộp PR #2 trước rồi đổi `notebook.rs` sang gọi `https://tifa.thing.io.vn/api/auth/login` thay vì gọi thẳng Notebook.
- Máy BTC có **hàng đợi gửi** `outbox.json` trong thư mục dữ liệu app: mỗi lần chốt / sửa kết quả thêm một mục; một việc nền thử gửi
  mỗi 30 s (lùi dần tới 5 phút) khi có mạng; màn BTC hiện «Đã đồng bộ 72/75».
- Excel vẫn giữ làm đường dự phòng khi không tải được gói giải.

### 5.4 Trang web trên TIFA.thing.io.vn (tối thiểu)

- `/` đăng nhập Notebook; mentor thấy đội mình, in thẻ dự thi (mã đội + PIN + QR), lịch sử trận.
- `/giai/:id` bảng xếp hạng công khai.
- `/quan-tri` (ADMINS): tạo giải, thêm đội vào giải, cấp khoá BTC.
- HTML tĩnh nhỏ do chính máy chủ phát, không cần framework.

## 6. An toàn

- Máy đội không có đường nào ghi điểm: chỉ máy sân (vé trận + mã sân) gửi kết quả cho BTC; chỉ BTC (khoá) gửi lên trung tâm.
- Khoá BTC, token, PIN chỉ lưu dạng băm trên máy chủ; khoá BTC trên máy BTC lưu trong thư mục dữ liệu app.
- Giới hạn tốc độ: đăng nhập 10 lần / phút / IP, đẩy kết quả 60 lô / phút / khoá.
- Không thu thông tin cá nhân học sinh ngoài username Notebook (giống R… của chế độ BTC: không số điện thoại).
- Máy 202 đang chạy Cú AI và URSim: dịch vụ TIFA chạy bằng user riêng `tifa`, chỉ ghi `/var/lib/tifa`.

## 7. Phiên bản và tương thích

- Tăng phiên bản app lên **0.10.0** khi giai đoạn 1 gộp (giao thức LAN đổi).
- Gói giải có trường `schema: 1`. Máy chủ từ chối kết quả của app có `proto` cũ hơn mức tối thiểu của giải.

## 8. Giai đoạn và tiêu chí nghiệm thu

| # | Nhánh gợi ý | Việc | Xong khi |
| --- | --- | --- | --- |
| 1 | `feat/fanroc-phong-4-may` | Mục 4.1 + 4.2 (máy sân chạy tay, chưa nối BTC): hub N khe, `PROTO 2`, màn máy sân, nhật ký trận | 5 cửa sổ trình duyệt dev (1 máy sân + 4 đội qua `fanroc-lan-hub`) chơi hết một trận; test unit + `cargo test` xanh; chế độ 2 máy cũ vẫn chạy (e2e L1–L4) |
| 2 | `feat/fanroc-sanh-giai` | Mục 4.3 + 4.4: vai team / field trong `btc.rs`, gọi lượt, vé trận, PIN, vòng `sim`, màn sảnh | e2e mới: BTC + 2 máy sân + 8 đội giả chạy hết 1 vòng 4 trận, bảng xếp hạng đúng; mất một đội giữa trận không treo sân |
| 3 | `feat/tifa-server` | Mục 5: `server/tifa/`, `deploy/tifa/`, API, trang web, đổi PR #2 sang đi qua TIFA | Chạy được tại chỗ bằng `npm run dev:server`; test API (đăng nhập giả lập Notebook, kết quả idempotent); **cài lên 202 chỉ khi mục 9 đã kiểm xong và anh Tuấn đồng ý** |
| 4 | — | Diễn tập 1 trường ~12 đội, 2 sân, Wi-Fi thật; thử cắt Internet giữa giải | Ghi số đo: độ trễ, băng thông, số lần rớt; chỉnh `SNAP_HZ`; ghi R… |
| 5 | `feat/fanroc-giai-hoan-thien` | Xem lại trận, màn khán giả, gộp với chế độ thi nhiệm vụ vòng cơ sở | Theo bản thiết kế vòng cơ sở (https://claude.ai/artifact/GEVvbJpksByeiddG8sSaDa) |

## 9. Việc phải kiểm tra trước (chưa biết)

Chạy trên Mac của anh, từng bước, dừng và báo nếu một bước không như giả định:

1. **Ai quản trị máy 202** và anh có quyền SSH không (`ssh <user>@<ip-202>`). Chưa có ⇒ dừng giai đoạn 3 ở bước «chạy tại chỗ».
2. **DNS**: `dig +short tifa.thing.io.vn` phải ra IP công khai của 202 (so với `dig +short treviet.thing.io.vn`). Chưa trỏ ⇒ thêm bản ghi A ở nơi quản lý tên miền `thing.io.vn`.
3. Trên 202 (chỉ đọc): `node -v` (cần 22.x), `caddy version`, `systemctl status caddy ursim`, `ss -ltnp` (xem cổng 8790 trống; nếu không, chọn cổng khác và ghi R…).
4. Xem `/etc/caddy/Caddyfile` để **thêm** khối tifa, không sửa khối của dịch vụ khác; `caddy validate` trước khi `systemctl reload caddy`.
5. Hỏi người giữ Thing Notebook: `notebook.thing.ai.vn/api/auth/login` có cho máy chủ thứ hai (TIFA) gọi không, có cần khoá riêng như `NOTEBOOK_LOG_KEY` của Tre Việt không.

## 10. Không làm trong đợt này

- Thi online qua Internet giữa các trường (mọi trận vẫn ở LAN).
- Chat lớp, bạn bè, chơi nhanh kiểu URSim.
- Chạy vật lý trên máy chủ 202.
