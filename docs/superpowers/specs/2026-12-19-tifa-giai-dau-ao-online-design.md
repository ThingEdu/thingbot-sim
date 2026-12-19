# TiFa trên mạng: Giải đấu ảo nhiều cụm sân + Đấu Online tự do (+ ghi chú Thi thật)

Ngày 19/12/2026 · anh Tuấn duyệt hướng trong trò chuyện · trạng thái: **kiến trúc đã chốt, đang làm phần ẢO**.

## 1. Vì sao

FanRoc 2026–2027 có nhiều đội ở nhiều trường, nhiều tỉnh. Ban tổ chức FPT Schools từng vùng cần dựng giải và ngày thi thử ở từng khu vực. TiFa đã có:
- thi hai máy qua LAN (`src/fanroc/net/*`, hub Rust `src-tauri/src/lan.rs`);
- giải mô phỏng một máy (`src/fanroc/tournament.ts`, luật mục E);
- công cụ Ban tổ chức cho giải thật (`src/fanroc/btc/*`, điện thoại trọng tài, màn chiếu, Excel);
- bản web sau cổng đăng nhập Thing Notebook: `tifa.thing.io.vn` (`scripts/tifa-web/server.mjs`, chỉ tài khoản mentor đội / admin, một tài khoản một máy).

Còn thiếu: kết quả các cụm sân gom về một chỗ, xem trực tiếp từ xa, và đấu online giữa các đội không cần chung mạng LAN.

## 2. Ba thứ, làm theo thứ tự

| # | Phần | Trạng thái |
|---|------|-----------|
| A | **Giải đấu ẢO nhiều cụm sân** — thi bằng bản TiFa cài máy qua LAN, kết quả được trọng tài xác nhận rồi đẩy lên máy chủ, trang xem trực tiếp | **làm trước** |
| B | **Đấu Online tự do** — các đội không thuộc giải chơi với nhau qua tifa.thing.io.vn | làm sau A |
| C | **Thi THẬT** — robot thật, TiFa chỉ đếm giờ + nhập điểm, live theo bảng | **chỉ ghi kiến trúc (mục 7)**, làm sau |

## 3. Lời anh Tuấn (đã chốt)

- Giải đấu ảo: thi đấu dùng **bản local** (TiFa cài máy), **kết quả đẩy lên server**.
- Giải chia **cụm sân ảo** đặt tên nhà khoa học: Sân Tạ Quang Bửu, Sân Lương Định Của, Sân Nguyễn Trãi, Sân Trần Đại Nghĩa… Mỗi cụm sân có **một máy Host** (LAN) chạy nhánh đấu của **một bảng**, thi **theo lượt**; máy local của các đội vào máy Host; **máy Host cập nhật thông tin lên mạng**.
- **Trọng tài xác nhận kết quả rồi mới đẩy lên.** Máy tính gặp sự cố ⇒ **thi đấu lại** trận đó.
- **Chỉ tài khoản Host của từng bảng** mới được cập nhật điểm bảng đó.
- Ngoài giải vẫn có **chế độ thi đấu online độc lập** giữa các team.
- Giải chính thức làm cùng **BTC FPT Schools từng vùng** (setup giải + ngày thi thử từng khu vực).
- Thi thật: chỉ **đếm thời gian và cập nhật điểm** để **live trên hệ thống theo từng bảng đấu**.
- Tài khoản: Thing Notebook, **tài khoản mentor = một đội**, một tài khoản chỉ dùng **một máy cùng lúc** (đã làm, commit 37d38b4).
- (19/12, sửa lần 2) **Xem giải cũng phải đăng nhập Thing Notebook** — không có trang công khai, miễn là không làm quá tải trang web.
- (19/12) **Máy Host là máy liên lạc với máy chủ TiFa**; **máy trạm** của các đội cài **TiFa bản desktop** và chỉ nối LAN vào máy Host.
- (19/12) **TiFa desktop không cần đăng nhập.** Đăng nhập Thing Notebook chỉ để **vào giải đấu** (máy Host) hoặc **đấu online**; không đăng nhập thì vẫn tự đấu với AI hoặc với bạn trong mạng LAN.
- (19/12) Một **khu vực** đồng nhất **50–100 đội**; mỗi **bảng 8–30 đội** là tối đa.
- (19/12, lần 3) **Hai bản TiFa:** **TiFa Desktop** (kho công khai ThingEdu/thingbot-sim, không cần đăng nhập) và **TiFa Server** (tifa.thing.io.vn, tài khoản Thing Notebook). Mã máy chủ (`scripts/tifa-web`) chuyển sang kho **riêng tư ThingEdu/tifa-server** (tách lịch sử bằng git subtree split); thay đổi máy chủ từ nay làm ở kho đó.
- (19/12, lần 3) Màn chính TiFa Desktop có ô **Giải đấu ảo · Thi online** (trước đó nút máy Host nằm sâu trong màn Giải đấu nên không thấy).

## 4. Kiến trúc

```
                 tifa.thing.io.vn (máy 202, Node, sau tunnel Cloudflare)
        ┌──────────────────────────────────────────────────────────────┐
        │ cổng đăng nhập (đã có)  ·  API giải đấu  ·  trang xem trực tiếp │
        │ kho JSON: ~/tifa-web/giai/<id>.json (+ sao lưu mỗi lần ghi)       │
        │ (phần B) trạm chuyển WebSocket nhiều phòng /ws-online             │
        └───────▲─────────────────────▲─────────────────────▲─────────────┘
                │ HTTPS, token Host   │                     │ HTTPS (xem)
   ┌────────────┴──────┐   ┌──────────┴────────┐    trình duyệt bất kỳ
   │ Cụm Sân Tạ Quang Bửu│   │ Cụm Sân Nguyễn Trãi│    /giai/<id>  (bảng, lịch,
   │ máy Host (TiFa cài) │   │ máy Host           │     kết quả, xếp hạng)
   │  ├ LAN hub 47290    │   │  …                 │
   │  ├ máy đội Đỏ ──────┤   └────────────────────┘
   │  └ máy đội Xanh ────┘
   └─────────────────────┘
```

### 4.1 Máy chủ (mở rộng `scripts/tifa-web/server.mjs`)

Dữ liệu một giải (`Giai`):
- một giải = một khu vực: tổng **≤ 100 đội** (khu vực chuẩn 50–100; dưới 50 chỉ nhắc, không chặn, để còn ngày thi thử);
- `id`, `ten`, `vung` (vd "Hà Nội"), `trangThai` (`chuan-bi` | `dang-thi` | `xong`), `tao` (admin), `ngay`;
- `bang[]` (mỗi bảng **8–30 đội**): `{ id, ten: "Sân Tạ Quang Bửu", host: <tài khoản Thing Notebook>, doi: Doi[], tranDau: Tran[], ketQua: Record<tranId, KetQua>, capNhat }`;
- `Doi`: `{ id, ten, truong, tinh, mentor?: <tài khoản> }`;
- `Tran`: `{ id, luot, do: [doiId, doiId], xanh: [doiId, doiId] }` — 2v2 như luật FanRoc;
- `KetQua`: `{ diem: {do, xanh} theo từng đội (điểm, phạt, hệ số nhân %), xacNhanBoi: <trọng tài/Host>, luc, lanThi: n, ghiChu }`.

API (JSON, đăng nhập bằng cookie cổng hoặc `Authorization: Bearer <token>` cho app cài máy):
- `POST /api/dang-nhap` (đã có) — thêm trả `token` trong thân để app Tauri dùng Bearer.
- `GET  /api/giai` — danh sách giải (**phải đăng nhập**, mentor/admin).
- `GET  /api/giai/:id` — toàn bộ giải (phải đăng nhập; vẫn không trả email Host/mentor cho người xem).
- `POST /api/giai` — **admin** tạo/sửa giải, bảng, đội, Host (bản đầu: dán JSON hoặc tải Excel danh sách đội đã có định dạng `btc/excel.ts`).
- `PUT  /api/giai/:id/bang/:bangId/lich` — **chỉ Host của bảng**: đẩy lịch (lần đầu hoặc khi thêm đội muộn; không đổi trận đã có kết quả).
- `PUT  /api/giai/:id/bang/:bangId/ket-qua/:tranId` — **chỉ Host của bảng**: kết quả ĐÃ trọng tài xác nhận. Gửi lại cùng trận = **thi lại** (giữ lịch sử `lanThi`, kết quả mới thay kết quả cũ).
- `GET  /api/giai/:id/su-kien` — Server-Sent Events: báo có thay đổi để trang xem tự làm mới (live). Phải đăng nhập; **chống quá tải**: một phiên một kết nối, tối đa 500 kết nối cả máy chủ (quá thì 503, trang tự hỏi lại sau 30 s); tin chỉ báo "có đổi", trang tự tải lại giải.
- Trang `/giai/:id` (sau cổng đăng nhập như trang game) — lịch, kết quả, **bảng xếp hạng từng bảng** theo luật mục E (`rankCore` của `src/fanroc/tournament.ts`, dùng chung mã), tự cập nhật.

Quyền: admin = tài khoản Thing Notebook loại admin; Host = tài khoản ghi trong `bang.host`; mentor đội chỉ xem. Học sinh và người chưa đăng nhập không xem được. Lưu ý: luật một tài khoản một máy tính cả app Host (Bearer) — Host mở trang xem trên máy khác bằng cùng tài khoản sẽ đẩy app Host ra; Host xem ngay trên màn app. Ghi tệp nguyên tử + sao lưu, mọi lần ghi lưu nhật ký (ai, lúc nào, trận nào, lần thi thứ mấy).

CORS: chỉ cho nguồn của app Tauri (`tauri://localhost`, `http://tauri.localhost`) gọi API bằng Bearer.

### 4.2 Máy Host của cụm sân (TiFa cài máy)

Màn mới **"Giải đấu ảo — máy Host"** (lối vào: màn Giải đấu, cạnh "Tổ chức giải thật"):
1. Đăng nhập Thing Notebook (tài khoản Host) → chọn giải → chọn bảng (chỉ hiện bảng mình làm Host).
2. Chưa có lịch: sinh lịch bằng `btc/schedule.ts makeSchedule` (1 sân, `perTeam` lượt; bảng 8–30 đội nằm trong giới hạn 8–120 của hàm) → đẩy lên.
3. Mỗi trận theo lượt: mở phòng LAN, hai máy đội vào (Đỏ, Xanh); trận chạy trên máy Host như thi LAN hiện có.
4. Hết trận: màn **Trọng tài xác nhận** hiện điểm từng đội + hệ số nhân + lỗi; hai nút: **Xác nhận & đẩy lên** / **Thi lại trận này** (máy sự cố). Chỉ khi xác nhận mới gửi `PUT …/ket-qua`.
5. Mất mạng: kết quả đã xác nhận xếp hàng chờ trong máy (localStorage) và tự gửi lại; màn hiện "chưa đồng bộ n trận".

**Máy trạm:** TiFa bản desktop, chỉ nối LAN vào máy Host, **không cần đăng nhập** (không nói chuyện với máy chủ). Chỉ máy Host đăng nhập và đẩy kết quả.

**Quyết định của em (anh sửa nếu khác ý):**
- **Đợt đầu dùng đúng thi LAN hai máy đang có:** máy Host là liên minh Đỏ (2 đội, 2 tay cầm), máy khách là liên minh Xanh (2 đội, 2 tay cầm) — chạy được ngay, không đụng giao thức. Mở rộng **4 máy đội riêng + máy Host chỉ chiếu sân** (hub nhận 4 khách, mỗi khách một ghế) là đợt sau nếu cụm sân cần.
- Trọng tài xác nhận **ngay trên máy Host** (người ngồi máy Host là trọng tài của cụm), chưa cần điện thoại.
- Cách tính điểm/xếp hạng dùng nguyên `src/fanroc/score*` + `rankCore` (luật V4 đang có), máy chủ tính lại xếp hạng từ kết quả thô (không tin số xếp hạng do máy gửi).

### 4.3 Đấu Online tự do (phần B — sau A)

Học UrSim (`UrSim-rev/server/Lobby.ts`, `src/net/OnlineSession.ts`): máy chủ chỉ giữ phòng và chuyển tin, **trận chạy trên máy chủ phòng** (giống LAN TiFa: Đỏ chạy vật lý, Xanh gửi cổng điều khiển).
- Trạm chuyển WebSocket `/ws-online` trong `server.mjs`: nhiều phòng, mã phòng 6 ký tự, danh sách phòng mở, luật y hub Rust (2 chỗ, chuyển nguyên khung, `peer`/`reject`, chủ đi thì đóng khách). Đăng nhập bằng cookie cổng (một tài khoản một máy).
- `net/backend.ts` thêm nhánh web: `wss://tifa.thing.io.vn/ws-online?phong=…`; `room.ts`, `snapshot.ts`, `transport.ts` giữ nguyên.
- Mục "Đấu Online" ở màn chính (bản web và bản cài): tạo phòng / vào phòng theo danh sách hoặc mã.
- Kết quả trận online **không** vào giải; có thể có bảng thành tích sau (chưa làm).
- **Đã làm (19/12, bản 0.9.7):** trạm `online.mjs` ở kho riêng ThingEdu/tifa-server (WebSocket viết tay, lời chào đầu `{t:'mo'|'vao', token}` rồi chuyển nguyên, `GET /api/online/phong` có `proto`, một tài khoản một phòng, phiên bị đẩy thì đóng ở nhịp ping 25 s, trần 300 phòng / 1000 kết nối / khung 1 MiB). App: `net/online.ts` (`NetBackend` chung LAN/online), màn phòng chờ LAN dùng lại với chữ "Thi online" + mã phòng; vào từ ô "Giải đấu ảo · Thi online" › đăng nhập › Thi online. Phép thử `scripts/e2e-online.mjs` (máy chủ thật, hai trình duyệt, không hub LAN).
- Rủi ro: độ trễ qua Cloudflare (ảnh chụp ~30–60/s); bản đầu đo thực tế rồi giảm tần số ảnh chụp nếu cần. Chưa làm WebRTC đi thẳng như UrSim.

## 5. Không làm / chưa làm

- Không chống gian lận ở máy Host (tin tài khoản Host + trọng tài) — ghi nhật ký để tra lại.
- Không xếp hạng toàn quốc / Elo ở đợt này.
- Không đổi luật chơi, không đổi cách chấm điểm.
- Phần thật (C) chỉ có tài liệu.

## 6. Thứ tự làm phần A

1. Mô hình dữ liệu giải + quyền + lưu tệp + API trong `server.mjs` (kiểm thử như cổng đăng nhập).
2. Trang xem trực tiếp `/giai/:id` + SSE.
3. Màn admin tạo giải tối thiểu (dán danh sách / Excel).
4. Màn máy Host trong TiFa: đăng nhập Bearer, chọn bảng, lịch, thi LAN, xác nhận / thi lại, hàng chờ gửi lại.
5. Thử đầu cuối: máy chủ thật trên 202 + hai bản TiFa (e2e có sẵn `?lanhub=`).

## 7. Thi THẬT (phần C — chỉ ghi kiến trúc, làm sau)

- Dùng lại công cụ Ban tổ chức sẵn có (`btc/*`): đồng hồ trận, điện thoại trọng tài nửa sân, màn chiếu, kiểm kê sau còi, sửa kết quả có lịch sử.
- Khác thi ảo: **không chạy mô phỏng**; TiFa chỉ **đếm thời gian** và **nhập điểm** (phiếu trọng tài `HalfSheet`).
- Máy Ban tổ chức của mỗi bảng đăng nhập **tài khoản Host của bảng đó** và đẩy `live` (trận đang đấu, đồng hồ, điểm tạm) + kết quả đã chốt lên cùng API (`…/bang/:bangId/truc-tiep`, `…/ket-qua/:tranId`) ⇒ trang `/giai/:id` hiện **live theo từng bảng**.
- Chỉ Host của bảng được cập nhật; trọng tài chốt (`live.commit`) mới tính là kết quả.
- Một giải có thể trộn bảng ảo và bảng thật (trường `bang.cheDo: 'ao' | 'that'`).
- Làm cùng BTC FPT Schools từng vùng; ngày thi thử từng khu vực.

## 8. Giải nhiều Host kiểu FIRST (bổ sung 19/12/2026)

**Lời anh Tuấn:** "máy trạm khi tổ chức giải, cũng tài khoản của 1 đơn vị tổ chức, login trên server và máy host từng điểm để cập nhật, cách chia bảng ngẫu nhiên giống cách FTC hay FIRST tổ chức, tùy số lượng đội BTC đăng ký trên server theo điểm gen ra từ 1 đến 4 host theo tên 4 nhà khoa học tại local, 4 host này sẽ cập nhật kết quả lên server chung 1 giải đấu." Rồi: "chọn vòng chung kết chung như FIRST, làm luôn đi".

**Cách làm (chốt):**
- **Một tài khoản, nhiều máy.** Tài khoản admin (Ban tổ chức) mở được tối đa 5 máy cùng lúc (trình duyệt + 4 máy Host); máy thứ 6 đẩy máy lâu nhất. Mỗi máy có *mã máy* ngẫu nhiên giữ trong máy (`localStorage` `tifa.maMay`), gửi lúc đăng nhập, nằm trong token (`m`). Mentor vẫn một máy như cũ. Tệp phiên kiểu cũ vẫn đọc được.
- **Tự chia bảng.** Khung Tạo giải có chế độ "Máy chủ bốc thăm chia bảng": dán mọi đội, chọn số Host 1–4 (gợi ý `ceil(số đội / 25)`). Máy chủ xáo ngẫu nhiên (giữ `chiaSeed`, không công khai), chia đều (lệch ≤ 1), rải đội cùng trường sang các bảng khác nhau; mỗi bảng 8–30 đội. Bảng mang tên nhà khoa học theo thứ tự: **Tạ Quang Bửu, Trần Đại Nghĩa, Lê Văn Thiêm, Hoàng Tụy**; tài khoản Host của mọi bảng = tài khoản Ban tổ chức tạo giải.
- **Máy Host nhận bảng.** Máy chọn bảng chưa ai nhận là nhận luôn (lần xếp lịch / gửi kết quả đầu cũng tự nhận). Bảng đã có máy khác giữ: máy khác cùng tài khoản không xếp lịch / gửi kết quả được (409); muốn chuyển (máy hỏng) thì bấm "Nhận bảng về máy này" hai lần. Trang công khai chỉ thấy `daNhan`, không thấy mã máy.
- **Vòng chung kết chung.** Chỉ admin, chỉ khi mọi bảng đã có lịch và thi đủ. Khung đánh dấu sẵn `ceil(8 / số bảng)` đội đầu mỗi bảng (theo xếp hạng tính lại ở trình duyệt); BTC sửa lại được (đặc cách), 8–30 đội, chọn máy Host thi chung kết. Máy chủ thêm bảng `ck` (`loai: 'chung-ket'`), thi như một bảng thường: liên minh ngẫu nhiên, điểm tính lại từ 0. Mỗi giải một vòng chung kết; khung Sửa giải không đụng tới bảng `ck`.

**Các quyết định em tự chốt (anh sửa được):** 25 đội mỗi Host; tối đa 5 máy cho admin; chung kết tối thiểu 8 đội (= số đội tối thiểu một bảng); chung kết không có loại trực tiếp / liên minh chọn đội như FIRST Playoffs — vẫn xếp lịch ngẫu nhiên vì sân chỉ có 2 liên minh × 2 đội và số đội 8–30.

**Kiểm thử:** tifa-server 51 test (chia đều + rải trường, tự chia, khoá máy + giành bảng, điều kiện chung kết, admin nhiều máy, tệp phiên cũ; phá hỏng có chủ đích đều làm test đỏ); thingbot-sim `chung-ket.test.ts` + `scripts/e2e-nhieu-host.mjs` (40 đội → 2 Host, 2 máy chung tài khoản, khoá bảng theo máy, chung kết 8 đội).
