# TiFa — Giải nội bộ (một máy hoặc hai máy cùng LAN)

Ngày 25/12/2026 · Trạng thái: CHỜ DUYỆT · Phương án: Cách 1 (phần riêng, nhỏ, chạy trên máy Host)
Thay cho đặc tả PR #3 (`docs/fanroc/giai-noi-bo-lan.md`, nhánh `claude/project-thread-9w91e3`) ở những chỗ ghi «khác PR #3».

## 1. Vì sao

Anh Tuấn (24–25/12): một **nhóm tự tổ chức** một giải nhỏ tại trường hoặc CLB, không cần Ban tổ chức, không bắt buộc
tài khoản. Các bạn **lần lượt** lên chơi, hoặc **thay nhau chơi trên một máy**, hoặc hai máy cùng mạng LAN như chế độ
LAN hiện có. Học theo giải đấu tại lab và giải online của URSim Tre Việt (`tuanln/UrSim-rev`, nhánh
`feat/rev-duo-starter`: `docs/superpowers/specs/2026-12-13-lab-tournament-design.md`,
`docs/superpowers/specs/2026-12-20-online-tournament-design.md`, `src/lab/tournament.ts`, `src/lab/onlineTournament.ts`).
Muốn ghi nhận thành tích thì người tổ chức **đăng nhập một lần** và gửi **cả giải** lên tifa.thing.io.vn.

## 2. Mục tiêu

1. Từ màn chính, người tổ chức tạo một Giải nội bộ trong dưới một phút: tên, cách chơi, kiểu, robot máy, số trận, danh sách tên.
2. Máy tự xếp lịch công bằng, gọi từng trận, ghi điểm khi trận xong, hiện bảng xếp hạng theo **luật mục E**.
3. Hai cách chơi, chọn lúc tạo giải:
   - **Một máy**: hai bạn của trận ngồi chung một máy (bàn phím hoặc tay cầm, như chế độ hai bạn hiện có).
   - **Hai máy cùng LAN**: máy Host và một máy trạm, mỗi trận một phòng LAN như **Tạo phòng / Vào phòng** hiện nay.
4. Toàn bộ giải chạy được **không Internet, không tài khoản**. Giải lưu trên máy Host, tắt app mở lại vẫn còn.
5. Nút **«Lưu thành tích»**: lúc nào cũng bấm được (kể cả sau khi giải xong). TiFa hỏi đăng nhập Thing Notebook (mentor
   hoặc admin), gửi cả giải lên tifa.thing.io.vn, xem lại được trên web.

## 3. Không làm

- Đổi giao thức LAN (`PROTO` giữ nguyên), phòng nhiều hơn hai máy, mỗi đội một máy.
- Bốn bạn trên một máy (TiFa hiện chỉ có hai bạn chơi tại chỗ: `Player = 0 | 1`).
- Gửi từng trận lên máy chủ trong lúc thi; đồng bộ hai chiều; sửa giải từ web.
- Đưa Giải nội bộ vào danh sách hay xếp hạng chính thức của Giải đấu ảo.
- Chống gian lận: điểm là do máy của nhóm tự báo; trang web ghi rõ «giải do nhóm tự tổ chức».
- Các lỗi LAN trong bản rà soát 0.9.9 (`tifa-server/docs/ra-soat-0.9.9.md`, mục 12–13): anh dặn để bản cập nhật sau.

## 4. Điều không được xảy ra

- Điểm ghi nhầm người (nhất là trận có đá bù hoặc có robot máy).
- Lịch không công bằng: một bạn đá bù lần hai khi có bạn chưa đá bù lần nào.
- Mất giải khi tắt app, mất mạng, hoặc khi bấm «Lưu thành tích» thất bại.
- Giải đấu ảo, Thi nhiệm vụ online, giải trên một máy hiện có (1–2 bạn với 6–7 đội máy) hay LAN thường bị ảnh hưởng.
- Gửi lên máy chủ hai lần thành hai giải.

## 5. Các phương án đã cân nhắc

| | Cách | Được | Mất |
|---|---|---|---|
| **1 (anh chọn 25/12)** | Phần riêng nhỏ: bộ xếp lịch mới cho 2–30 người, giải lưu trên máy Host, dùng lại trận một máy và phòng LAN có sẵn; máy chủ chỉ thêm chỗ nhận cả giải + trang xem | Không đụng giải chính thức, gọn, chạy offline | Một bộ xếp lịch thứ hai bên cạnh `makeSchedule` |
| 2 | Dùng lại bộ máy Giải đấu ảo (`btc/schedule.ts`, `giai/host.ts`), nới giới hạn 8–120 đội | Một bộ máy cho cả hai | Dễ hỏng giải chính thức; nặng thủ tục (mã trọng tài, nhiều sân) |
| PR #3 gốc | Tạo và lưu giải trên máy chủ, bắt buộc đăng nhập và Internet để tạo | Thành tích luôn gắn tài khoản | Trái ý anh: nhóm tự tổ chức, không cần mạng, không cần tài khoản |

**Khác PR #3:** không bắt buộc đăng nhập và Internet để tạo hay thi; thêm cách chơi Một máy; gửi cả giải một lần
thay vì từng trận; không dùng `makeSchedule` (nó chỉ nhận 8–120 đội, 3–10 trận, `btc/schedule.ts:238`).

## 6. Thiết kế

### 6.1 Vào và tạo giải

- Màn chính có ô **«Giải nội bộ»** (cạnh Giải đấu / Thi qua mạng LAN). Màn LAN cũng có nút «Giải nội bộ» trỏ tới cùng màn.
- Màn Giải nội bộ: danh sách giải trên máy này (đang thi / đã xong, ngày tạo, đã lưu thành tích chưa) + **Tạo giải mới**.
- Khung tạo giải:
  - **Tên giải** (bắt buộc, ≤ 60 ký tự).
  - **Cách chơi:** Một máy / Hai máy cùng LAN.
  - **Kiểu:** 1v1 / 2v2. Một máy chỉ có 1v1 (ô 2v2 mờ, ghi «2v2 cần hai máy LAN»).
  - **Robot máy:** bật / tắt, mức Dễ / Vừa / Khó (`Skill` của `agent.ts`). Mặc định bật, Vừa.
  - **Số trận mỗi bạn:** 1–6, mặc định 3.
  - **Người chơi:** ô nhiều dòng, mỗi dòng một tên; bỏ dòng trống, bỏ tên trùng (không phân biệt hoa thường), tên ≤ 30 ký tự.
    Tối thiểu 2 (cả 1v1 lẫn 2v2: 2v2 có 2–3 bạn thì ghế thiếu là robot máy hoặc đá bù), tối đa 30.
  - Dòng xem trước: «12 bạn · 2v2 · 3 trận mỗi bạn ⇒ 9 trận, khoảng 54 phút» (6 phút mỗi trận, ghi là ước lượng).
- **Tạo giải** ⇒ xếp lịch ngay trên máy (mục 6.3), mở màn giải. Không cần mạng.

### 6.2 Ghế trong một trận

**Trận FanRoc là trận hợp tác:** cả bốn ghế cùng một điểm trận (`scoring.ts`, `match.result()`: mỗi ghế được
`teamScore(score.total, pens[i])`, tức điểm trận chung trừ phạt của chính ghế đó). Không có bên thắng Đỏ/Xanh.
«1v1» nghĩa là trận có 2 bạn cùng sân (mỗi màu một bạn), «2v2» là 4 bạn cùng sân. Điểm của một bạn vì vậy phụ
thuộc những ai cùng sân, nên lịch phải trộn người cùng sân và chia đều ghế robot máy / ghế trống (mục 6.3).


Thứ tự ghế của trang: `[Đỏ0, Xanh0, Đỏ1, Xanh1]`.

| Cách chơi · kiểu | Người | Ghế còn lại |
|---|---|---|
| Một máy · 1v1 | bạn Đỏ = người chơi 0 (Đỏ0), bạn Xanh = người chơi 1 (Xanh0) trên cùng máy | Đỏ1, Xanh1 = robot máy (bật) hoặc ghế trống (tắt) |
| LAN · 1v1 | Host 1 bạn (Đỏ0), máy trạm 1 bạn (Xanh0) | như trên |
| LAN · 2v2 | Host 2 bạn (Đỏ0, Đỏ1), máy trạm 2 bạn (Xanh0, Xanh1) | ghế thiếu người = robot máy (bật) hoặc bạn đá bù (tắt) |

- **Ghế trống** = robot đứng yên ở chỗ xuất phát (driver `'idle'` đã có).
- Robot máy luôn chạy trên máy Host, mức theo giải (không theo ⚙ của từng máy), cho cả hai liên minh.
- Robot của người chơi: mỗi máy dùng robot đang chọn trên máy đó, như hiện nay.
- Một máy · 1v1: trước trận đầu của giải hiện bước **Thử phím** cho hai bạn (dùng lại `keytest` của màn Giải đấu).
- LAN: phòng chờ Host kiểm tra **số bạn ở cả hai máy** (`TeamInfo.players` của Host và của máy trạm) khớp với trận;
  lệch thì nhắc đỏ, ví dụ «Trận này máy trạm cần 2 bạn — vào ⚙ › Hai bạn chơi», và không cho bắt đầu.
- LAN: tên phòng phát qua đèn hiệu là **«<tên giải> · Trận n»**, để máy trạm khỏi vào nhầm phòng khi nhiều Host chung
  Wi-Fi. Chỉ áp dụng cho Giải nội bộ; Giải đấu ảo giữ như cũ (đổi chung để bản sau, theo mục 3).
- Màn trận và phòng chờ **trên máy Host** hiện tên người ở mỗi ghế theo lịch, như Giải đấu ảo đang làm
  (`main.ts`: `s.teams = [...giaiTran.ten]`). Máy trạm vẫn hiện tên đặt trên máy nó (giữ nguyên giao thức).
  *(Quyết định của người viết.)*

### 6.3 Xếp lịch

Hàm thuần mới trong `src/fanroc/giai/noi-bo.ts` (không DOM, test bằng `node --test`):

```ts
export type KieuGiai = '1v1' | '2v2'
export type GheNoiBo = { nguoi: number } | { ai: true } | { trong: true }   // nguoi = chỉ số trong danh sách tên
export type TranNoiBo = { id: string; luot: number; ghe: [GheNoiBo, GheNoiBo, GheNoiBo, GheNoiBo]; daBu: number[] }
export function lichNoiBo(o: { soNguoi: number; kieu: KieuGiai; ai: boolean; tranMoiNguoi: number; seed: number }): TranNoiBo[]
```

`ghe` theo thứ tự `[Đỏ0, Xanh0, Đỏ1, Xanh1]`. Lịch gồm `tranMoiNguoi` **lượt**; mỗi lượt mọi người chơi đúng một trận
chính thức. Mỗi lượt thử nhiều cách trộn (seed con), giữ cách ít lặp nhất; cùng `seed` ⇒ cùng lịch.

- Mục tiêu công bằng (theo thứ tự): ai cũng đủ trận; đá bù chia đều; số lần một bạn phải chơi cùng robot máy hoặc
  ghế trống **ở trận lệch** (nhóm thiếu người của 2v2) chia đều, không ai lần k+1 khi còn người chưa lần k; ít lặp
  người cùng sân; cân số lần Đỏ/Xanh. *(Quyết định của người viết, vì trận là hợp tác.)*
- **1v1:** trộn danh sách, ghép cặp; ưu tiên ít gặp lại người cùng sân, cân số lần Đỏ/Xanh của mỗi người.
  Số lẻ: bạn thừa đá với một bạn **đá bù** (đã có trận chính thức trong lượt), chọn người ít lần đá bù nhất, rồi ít
  trận nhất. Ghế 1 của mỗi bên là robot máy hoặc ghế trống theo giải.
- **2v2 (chỉ LAN):** trộn, chia nhóm bốn (Đỏ0, Đỏ1 / Xanh0, Xanh1); ưu tiên ít lặp đồng đội, rồi ít lặp đối thủ.
  Nhóm cuối thiếu r người (r = số người chia 4 dư, khác 0):
  - Robot máy bật: lấp bằng robot máy. r = 3 ⇒ Đỏ 2 bạn, Xanh 1 bạn + robot máy; r = 2 ⇒ mỗi bên 1 bạn + 1 robot
    máy; r = 1 ⇒ bạn + robot máy (Đỏ) cùng 2 robot máy (Xanh). Trận r = 1 không có ai ở máy trạm nên **chạy ngay trên
    máy Host như trận Một máy** (một bạn), không mở phòng LAN. *(Quyết định của người viết.)*
  - Robot máy tắt: lấp bằng bạn **đá bù** (luật chọn như 1v1). Có 2–3 bạn cả giải mà tắt robot máy ⇒ ghế thiếu là ghế trống.
- **Đá bù:** điểm trận đó **không tính** cho người đá bù (ghi trong `daBu`), vẫn tính bình thường cho người khác.
  Luật công bằng: không ai đá bù lần k+1 khi còn người chưa đá bù lần k.
- Mỗi lần chỉ một trận (một sân). Giải có tối đa 30 × 6 = 180 trận chính thức (1v1) cộng trận đá bù.

### 6.4 Màn giải

- Đầu màn: tên giải, cách chơi, kiểu, robot máy, trạng thái lưu thành tích («Chưa lưu» / «Đã lưu lúc 15:42» /
  «Có trận mới chưa lưu»).
- Lịch theo lượt: mỗi dòng một trận, tên Đỏ vs tên Xanh (robot máy ghi «🤖 Robot máy · Vừa», ghế trống ghi «—»,
  người đá bù có nhãn «đá bù»), điểm nếu đã thi. Trận kế tiếp nổi bật với nút **Thi trận này**; trận đã thi có **Đá lại**.
  Được thi lệch thứ tự (bấm Thi ở trận bất kỳ chưa thi), vì có bạn có thể vắng một lúc.
- Bảng xếp hạng ngay dưới (mục 6.6), ghi «tạm tính» khi còn trận chưa thi.
- Nút **Kết thúc giải** (bấm hai lần; còn trận chưa thi thì nhắc «Còn n trận chưa thi: các bạn trong những trận đó
  nhận 0 điểm trận ấy»): khoá lịch, trận chưa thi ghi 0 cho mọi bạn của trận, bảng thành «chính thức», bục trao giải ba hạng đầu (dùng lại kiểu
  bục của màn Giải đấu). **Xoá giải** (gõ lại tên giải).

### 6.5 Một trận

**Luật sự cố (anh chốt 25/12):** trận vẫn diễn ra dù có một bạn bị thoát; **quyết định cuối do trọng tài** (người tổ
chức giải, đứng ở máy Host). Bạn không có mặt lúc gọi trận ⇒ **0 điểm trận đó**; robot có trên sân thì có điểm.

0. **Điểm danh:** bấm Thi trận này ⇒ khung điểm danh liệt kê các bạn của trận, mặc định «có mặt». Trọng tài bỏ chọn
   bạn vắng ⇒ ghế đó thành **ghế trống**, bạn đó nhận 0 điểm trận này (vẫn tính là một trận đã thi của bạn). Các bạn
   khác thi và nhận điểm bình thường. Máy trạm không còn bạn nào ⇒ trận chạy ngay trên máy Host. Cả trận vắng hết ⇒
   ghi 0 cho tất cả, không cần chạy.
1. **Thi trận này**:
   - Một máy ⇒ vào trận tại chỗ như trận của màn Giải đấu (`GameSession`), ghế theo 6.2.
   - LAN ⇒ mở phòng như **Tạo phòng** hiện nay (`lanCreate` trong `main.ts`, cách `giaiTran` của Giải đấu ảo đang làm),
     Host là liên minh Đỏ. Máy trạm vào phòng như thường, không cần đăng nhập, không cần biết gì về giải.
2. Hết trận ⇒ khung **Kết quả**: điểm trận chung, hệ số nhân, phạt và điểm của từng người, hai nút **Lưu kết quả** (mặc định) / **Đá lại**.
3. Lưu ⇒ ghi kết quả vào giải trên máy Host (ghi ngay xuống bộ nhớ máy), về màn giải, trận kế nổi bật.
   Đá lại một trận đã có kết quả ⇒ kết quả mới thay kết quả cũ, đếm số lần thi (`lanThi`) để hiện «đá lại 1 lần».
4. Máy trạm mất LAN giữa trận ⇒ trận **vẫn chạy tới hết** (như LAN hiện nay: quá `REJOIN_MS` thì robot Xanh đứng yên
   tới hết trận); khung Kết quả ghi «máy trạm rớt mạng lúc 1:23», trọng tài chọn Lưu kết quả hoặc Đá lại.
   Người tổ chức tự thoát trận giữa chừng (nút Thoát) ⇒ trận coi như chưa thi.

Kết quả lưu cho mỗi trận: `{ ghe: [{ diem, phat }] × 4, diemTran, heSo, lanThi, luc }` (điểm theo ghế, cách
`giaiXacNhan` trong `main.ts` đang tính: `r.teams[k].score`, `penaltyPoints(m.pens[k], r.score.total)`).

### 6.6 Xếp hạng

- Mỗi **người** một dòng; robot máy và ghế trống không có dòng.
- Điểm của người trong một trận = điểm ghế của người đó; trận đá bù không tính cho người đá bù.
- Xếp bằng `rankCore` (`src/fanroc/tournament.ts`), luật mục E như Giải đấu: số trận chuẩn = ít nhất, bỏ trận thấp
  nhất cho đủ số chuẩn; rồi hệ số nhân, điểm cao nhất, ít phạt hơn; bằng hết thì bốc thăm theo seed giải.
  Mỗi trận đưa vào `rankCore` một `Played` chỉ chứa các người được tính ở trận đó.
- Bạn vắng (điểm danh hoặc trận chưa thi lúc kết thúc giải) có `Played` với điểm 0, phạt 0 cho trận đó, nên khi giải
  kết thúc ai cũng đủ `tranMoiNguoi` trận và số trận chuẩn của luật mục E không bị kéo xuống. Hệ số nhân của bạn vắng
  ở trận đó tính 0.
- Cột: Hạng · Tên · Tổng · Trận · Vắng · Cao nhất.

### 6.7 Lưu trên máy Host

- Giải lưu trong `localStorage` của app (cùng chỗ `store.ts` đang lưu giải đấu một máy), khoá riêng `tifa.noiBo.v1`,
  ghi lại sau mỗi lần đổi, đọc lại khi mở app. Ghi thất bại ⇒ báo đỏ như `SAVE_TOUR_FAILED` hiện có.
- Mỗi giải có `id` ngẫu nhiên (UUID) tạo trên máy, `phienBan` tăng **mỗi lần giải đổi** (lưu kết quả, đá lại,
  kết thúc giải). *(Quyết định của người viết.)*
- Giữ tối đa 20 giải trên máy; tạo giải thứ 21 thì nhắc xoá bớt giải cũ.
- Dữ liệu hỏng (không đọc được) ⇒ màn báo «giải này bị hỏng», cho xoá, không làm hỏng giải khác.

### 6.8 Lưu thành tích lên tifa.thing.io.vn

**Phía app:**
- Nút **«Lưu thành tích»** trên màn giải, bấm được bất cứ lúc nào có ít nhất một kết quả.
- Chưa đăng nhập ⇒ khung đăng nhập Thing Notebook **dùng chung với Giải đấu ảo** (`GiaiApi`, cùng token, mentor hoặc admin).
- Gửi **cả giải** một lần: `PUT /api/noi-bo/<id>` với tên giải, cách chơi, kiểu, robot máy, tên người, lịch, kết quả,
  bảng xếp hạng tính ở máy, `phienBan`, phiên bản app.
- Thành công ⇒ «Đã lưu lúc …» + nút **Xem trên web**. Có trận mới sau đó ⇒ nhãn «Có trận mới chưa lưu», bấm lại để gửi
  bản mới (ghi đè bản cũ trên máy chủ).
- Thất bại (mất mạng, hết phiên) ⇒ báo lý do, giải trên máy không đổi gì, bấm lại sau.
- Máy chủ giữ **một máy cho mỗi mentor** (`soMayMentor` trong `server.mjs`): mentor đăng nhập web sẽ làm token trên
  app hết hạn, và ngược lại. Chấp nhận như vậy: lần lưu sau app hỏi đăng nhập lại. Không sửa phần đăng nhập chung.
  *(Quyết định của người viết.)*

**Phía máy chủ (kho riêng `ThingEdu/tifa-server`, mô-đun mới `noi-bo.mjs`, không phụ thuộc gói ngoài như các mô-đun khác):**
- `PUT /api/noi-bo/:id` (mentor hoặc admin đã đăng nhập): lần đầu ⇒ tạo, chủ giải = tài khoản gửi; lần sau ⇒ chỉ chủ
  giải được ghi đè, và chỉ khi `phienBan` mới ≥ bản đang có (bản cũ hơn bị bỏ qua, trả bản đang có). Cùng
  `phienBan` gửi lại ⇒ trả thành công, không đổi gì.
- Kiểm hình dạng: ≤ 30 người, ≤ 400 trận, tên ≤ 60 / 30 ký tự, thân ≤ 256 KB; mỗi tài khoản ≤ 100 giải.
- `GET /api/noi-bo`: giải của tài khoản (admin: mọi giải). `GET /api/noi-bo/:id`: chủ giải và admin.
  `DELETE /api/noi-bo/:id`: chủ giải (ẩn, máy chủ giữ bản lưu).
- Lưu mỗi giải một tệp JSON trong thư mục `NOI_BO_DIR` (ghi tệp tạm rồi đổi tên như `giai.mjs`).
- Trang web `/giai/` thêm tab **«Giải nội bộ»** (chỉ khi đăng nhập): danh sách giải của mình, bấm vào xem lịch, kết
  quả và bảng xếp hạng (bảng do app gửi), dòng ghi «Giải do nhóm tự tổ chức, điểm do máy của nhóm ghi».
- Không hiện trong danh sách công khai Giải đấu ảo, không vào xếp hạng chính thức.

## 7. Kiểm thử chính

- `noi-bo.test.ts`: 2…30 người × 1v1/2v2 × robot máy bật/tắt × 1…6 trận: mỗi người đủ đúng `tranMoiNguoi` trận
  chính thức; không ai đá bù lần k+1 khi còn người chưa đá bù lần k; không ai gặp chính mình hay ngồi hai ghế một
  trận; ghế robot máy chỉ có khi bật; cùng seed cùng lịch.
- Điểm danh: bạn vắng 0 điểm, ghế trống, người khác vẫn có điểm; kết thúc giải sớm ⇒ trận chưa thi ghi 0, bảng không
  bị kéo số trận chuẩn xuống.
- Xếp hạng: trận đá bù không vào điểm người đá bù; robot máy không có dòng; đá lại thay kết quả cũ.
- Lưu máy: tắt mở app còn giải; dữ liệu hỏng một giải không làm mất giải khác.
- Máy chủ: tạo, ghi đè bằng `phienBan` cao hơn, bỏ bản cũ hơn, người khác không ghi đè được, học sinh bị chặn, vượt giới hạn bị từ chối.
- e2e: giải 4 bạn 1v1 Một máy có robot máy; giải 5 bạn 2v2 LAN tắt robot máy (có đá bù) qua `fanroc-lan-hub` trong
  trình duyệt dev; tắt máy chủ rồi bấm «Lưu thành tích» ⇒ báo lỗi, giải còn nguyên; bật lại ⇒ lưu được.
- Không đỏ thêm test hiện có (`npm run test:unit`, `npm run typecheck`, `node --test *.test.mjs` bên máy chủ).

## 8. Để người làm tự quyết

Bố cục và màu chi tiết các màn; số seed con thử mỗi lượt; tên khoá và kiểu dữ liệu nội bộ ngoài các kiểu ở 6.3;
cách chia mã giữa `ui/noi-bo.ts` và `main.ts`; câu chữ báo lỗi (tiếng Việt, ngắn).

## 9. Phát hành

Bản **0.10.0** (theo PR #3). Hướng dẫn mentor thêm mục Giải nội bộ; `docs/fanroc/quyet-dinh.md` ghi các quyết định ở đây.
Không push, deploy, phát hành khi anh chưa duyệt riêng.
