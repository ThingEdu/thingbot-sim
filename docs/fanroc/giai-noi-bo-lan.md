# TiFA — Giải nội bộ trong «Thi qua mạng LAN» (1v1 / 2v2, có robot máy)

Ngày 24/12/2026. Viết cho Claude Code CLI làm theo. Nhánh gốc: `feat/fanroc` (bản 0.9.9).

## 0. Ý định (lời anh Tuấn, 24/12)

> Mục thi qua mạng LAN có thể Gen để tạo ra một giải đấu 1v1 hoặc 2v2 (có option chọn AI). Học chế độ này bên
> FTC Tre Việt UrSim có chế độ tạo giải nội bộ thi đấu. Giải có tài khoản đảm bảo có sự ghi nhận thành tích lên
> hệ thống. Giải mạng LAN thì chỉ thi đấu trên 1 máy Host và 1 máy trạm như LAN đang hỗ trợ hiện tại.

Tóm lại: thầy cô / mentor **tự tạo một giải nhỏ ngay trên máy Host**, không cần Ban tổ chức. Máy tự xếp lịch,
mỗi trận vẫn là **phòng LAN hai máy như hiện nay**, điểm tự ghi, có bảng xếp hạng, và kết quả **gắn với tài khoản**
nên được lưu lên tifa.thing.io.vn.

**Không làm:** đổi giao thức LAN (vẫn 1 Host + 1 máy trạm, `PROTO` giữ nguyên), mỗi đội một máy, chống gian lận
mạnh, sửa tay điểm từng người, gộp vào xếp hạng chính thức của Giải đấu ảo.

**Thất bại nếu:** điểm ghi nhầm người, lịch không công bằng (một bạn đá bù nhiều lần khi người khác chưa), Thi qua
mạng LAN thường hoặc Giải đấu ảo bị ảnh hưởng, mất kết quả khi mất mạng.

## 1. Học từ URSim Tre Việt (tuanln/UrSim-rev, nhánh `feat/rev-duo-starter`)

| URSim | Tệp | Mang sang TiFA |
| --- | --- | --- |
| Giải đấu tại lab: danh sách tên (mỗi dòng một bạn), số lượt 1–5, xếp lịch trộn ngẫu nhiên, ít gặp lại, **đá bù** công bằng, xếp hạng **N trận tốt nhất** | `docs/superpowers/specs/2026-12-13-lab-tournament-design.md`, `src/lab/tournament.ts` | Ô danh sách tên, đá bù công bằng. Xếp hạng dùng **luật mục E của TiFA** (đã có), không dùng luật riêng của URSim |
| Giải đấu online: tab «Trên máy này» / «Online», kiểu **1v1 hoặc 2v2**, lịch và kết quả lưu trên máy chủ, **mã quản lý 4 chữ**, hết trận phòng tự ghi điểm vào trận của giải | `docs/superpowers/specs/2026-12-20-online-tournament-design.md`, `server/Tournaments.ts`, `src/lab/onlineTournament.ts` | Kiểu 1v1 / 2v2, giải lưu trên máy chủ, tự ghi điểm hết trận. Thay mã quản lý bằng **tài khoản Thing Notebook** của người tạo |
| Không bắt buộc đăng nhập | — | **Khác:** TiFA bắt buộc đăng nhập để ghi nhận thành tích (ý anh) |

## 2. Tiến trình người dùng

### 2.1 Tạo giải (máy Host)

Màn **Thi qua mạng LAN** thêm nút **«Giải nội bộ»** cạnh Tạo phòng / Vào phòng. Bấm vào:

1. Chưa đăng nhập ⇒ hiện khung đăng nhập Thing Notebook **dùng chung với Giải đấu ảo** (cùng token, cùng `GiaiApi`).
   Tài khoản mentor hoặc admin tạo được. Tài khoản học sinh bị máy chủ chặn như hiện nay.
2. Danh sách giải nội bộ của tài khoản này (đang thi / đã xong) + nút **Tạo giải mới**.
3. Khung tạo giải:
   - **Tên giải** (bắt buộc, ≤ 60 ký tự).
   - **Kiểu:** `1v1` hoặc `2v2`.
   - **Robot máy (AI):** bật / tắt, mức Dễ / Vừa / Khó (dùng `Skill` sẵn có). Mặc định **bật, Vừa**.
   - **Số trận mỗi bạn:** 1–6, mặc định 3.
   - **Người chơi:** ô nhiều dòng, mỗi dòng một tên (bạn hoặc đội). Bỏ dòng trống, bỏ tên trùng (không phân biệt hoa thường).
     Số tối thiểu: 1v1 cần 2; 2v2 cần 4, hoặc 2 khi bật robot máy. Tối đa 30.
   - Dòng xem trước: «12 bạn · 2v2 · 3 trận mỗi bạn ⇒ 9 trận, khoảng 54 phút» (6 phút/trận, ghi rõ là ước lượng).
4. **Tạo giải** ⇒ máy Host xếp lịch (mục 3), gửi giải + lịch lên máy chủ, mở màn giải.

Tạo giải **cần Internet** (để có mã giải trên máy chủ). **(giả định)** Không cho tạo khi offline; báo «Cần mạng để tạo
giải. Thi các trận thì mất mạng vẫn được.» Ghi R… nếu đổi.

### 2.2 Màn giải

- Đầu màn: tên giải, kiểu, robot máy, mã giải, nút **Xem trên web** (mở `tifa.thing.io.vn/giai/<id>`).
- Lịch theo lượt: mỗi dòng một trận, Đỏ vs Xanh (tên người; ghế robot máy ghi «🤖 Robot máy · Vừa»), trạng thái
  (chưa thi / đã thi: điểm / chưa đồng bộ), nút **Thi trận này** (trận kế tiếp nổi bật) và **Đá lại** (trận đã thi).
- Bảng xếp hạng ngay dưới (mục 4), ghi «tạm tính» khi còn trận.
- Dòng hàng chờ như Giải đấu ảo: «Chưa đồng bộ n trận» + nút Gửi lại.
- Nút **Kết thúc giải** (bấm hai lần): khoá lịch, xếp hạng thành «chính thức». **Xoá giải** (gõ lại tên giải).

### 2.3 Một trận

1. Host bấm **Thi trận này** ⇒ mở phòng LAN như **Tạo phòng** hiện nay (`lanCreate`), Host = liên minh Đỏ.
   - Tên phòng phát qua đèn hiệu = **«<tên giải> · Trận <n>»** (sửa lỗi nhầm phòng khi nhiều Host chung Wi-Fi, xem
     bản rà soát LAN 21/12). Áp dụng cho cả Giải đấu ảo.
   - Ghế theo kiểu giải (mục 2.4). Tên ghế lấy theo lịch, không theo tên đặt trên máy.
2. Máy trạm vào phòng như hiện nay (danh sách phòng hoặc gõ IP). Không cần đăng nhập.
3. Phòng chờ Host kiểm tra **số bạn ở máy trạm** (`TeamInfo.players`) khớp với trận: thiếu / thừa ⇒ hiện lời nhắc đỏ
   «Trận này máy trạm cần 2 bạn — vào ⚙ › Hai bạn chơi» và **không cho bấm Sẵn sàng** cho tới khi khớp.
4. Hết trận ⇒ khung **Kết quả** (gọn hơn bảng Trọng tài của Giải đấu ảo): điểm từng người, điểm liên minh, nút
   **Lưu kết quả** (mặc định) / **Đá lại**. **(giả định)** Không bắt buộc ghi chú.
5. Lưu ⇒ ghi vào giải trong máy + xếp hàng gửi lên máy chủ (dùng lại `giai/hang-cho.ts`). Về màn giải, trận kế nổi bật.

### 2.4 Ghế theo kiểu giải

Ghế LAN hiện có: `[Đỏ0, Xanh0, Đỏ1, Xanh1]`, Host giữ Đỏ0/Đỏ1, máy trạm giữ Xanh0/Xanh1.

| Kiểu | Máy Host | Máy trạm | Ghế còn lại |
| --- | --- | --- | --- |
| 1v1, AI bật | 1 bạn (Đỏ0) | 1 bạn (Xanh0) | Đỏ1, Xanh1 = robot máy theo mức của giải |
| 1v1, AI tắt | 1 bạn (Đỏ0) | 1 bạn (Xanh0) | Đỏ1, Xanh1 = **ghế trống** (robot đứng yên ở chỗ xuất phát) |
| 2v2 đủ người | 2 bạn chia đôi màn (Đỏ0, Đỏ1) | 2 bạn (Xanh0, Xanh1) | — |
| 2v2 thiếu người ở một trận, AI bật | | | Ghế thiếu = robot máy |
| 2v2 thiếu người, AI tắt | | | Ghế thiếu = bạn **đá bù** (mục 3) |

- Robot máy luôn chạy trên **máy Host** (đúng như LAN hiện nay: `SeatWho.agent`). Mức robot máy của **cả hai liên minh**
  lấy theo giải, không theo ⚙ của từng máy.
- Robot của người chơi: mỗi máy dùng robot đang chọn trên chính máy đó (như hiện nay). Không đổi.

## 3. Xếp lịch

Hàm thuần mới `src/fanroc/giai/noi-bo.ts` (không DOM, test bằng `node --test`):

```ts
export type KieuGiai = '1v1' | '2v2'
export type GheNoiBo = { nguoi: string } | { ai: true } | { trong: true }
export type TranNoiBo = { id: string; luot: number; do: [GheNoiBo, GheNoiBo]; xanh: [GheNoiBo, GheNoiBo]; daBu: string[] /* id người đá bù trong trận */ }
export function lichNoiBo(o: { nguoi: string[]; kieu: KieuGiai; ai: boolean; tranMoiNguoi: number; seed: number }): TranNoiBo[]
```

- **2v2:** dùng lại `makeSchedule` (`btc/schedule.ts`, đã có ràng buộc ít lặp đồng đội / đối thủ, cân Đỏ/Xanh) như
  `lichBang` của Giải đấu ảo. Khác: ghế `null` mà `makeSchedule` trả về ⇒ robot máy khi AI bật. AI tắt ⇒ lấp ghế
  bằng người **đá bù**: chọn người ít trận đá bù nhất, rồi ít trận nhất, không đang ở trận đó.
- **1v1:** mỗi lượt trộn danh sách, ghép cặp Đỏ–Xanh, hạn chế gặp lại, cân Đỏ/Xanh. Số lẻ ⇒ một bạn đá bù với một
  bạn khác trong lượt (như URSim); không ai đá bù lần 2 khi còn bạn chưa đá bù. Thử nhiều seed con, giữ lịch ít lặp nhất.
- Trận đá bù: điểm **không tính** cho người đá bù (cờ `daBu`), vẫn tính cho các người còn lại.
- Cùng `seed` ⇒ cùng lịch. Lưu `seed` trong giải.
- Mỗi lượt một trận (chỉ một sân: 1 Host + 1 máy trạm).

Test bắt buộc (`noi-bo.test.ts`): 2…30 người × hai kiểu × AI bật/tắt × 1…6 trận; mỗi người đủ số trận (± 1 trận
thêm theo luật mục E); đá bù chênh ≤ 1; không ai gặp chính mình; cùng seed cùng lịch; ghế AI chỉ xuất hiện khi AI bật.

## 4. Xếp hạng

- Mỗi **người** một dòng. Điểm của người = **điểm đội của ghế người đó** trong trận (`teams[k].score`, như Giải đấu ảo),
  phạt theo ghế.
- Xếp theo **luật mục E** đã có (`rankCore` trong `tournament.ts`, như `giai/xep-hang.ts`): số trận chuẩn = ít nhất,
  bỏ trận thấp nhất; rồi hệ số nhân, điểm cao nhất, ít phạt hơn.
- Robot máy không có dòng trong bảng. Trận đá bù không tính cho người đá bù.
- Cột: Hạng · Tên · Tổng · Trận · Thắng · Cao nhất.

## 5. Máy chủ tifa.thing.io.vn

Máy chủ thật ở kho riêng **ThingEdu/tifa-server** (mã cũ trong `scripts/tifa-web/` của kho này chỉ để tham khảo —
kiểm tra kho nào đang chạy trước khi sửa). Thêm **loại giải mới**, không đổi giải hiện có:

- Giải có `loai: 'noi-bo'`, `chuSoHuu: <username Notebook người tạo>`, `kieu`, `ai: { bat, muc }`, `nguoi: string[]`,
  `tranDau: TranNoiBo[]`, `ketQua` (dùng lại cấu trúc `KetQuaDau` + `lichSu`), `trangThai`.
- `POST /api/noi-bo` (mentor hoặc admin): tạo giải. Giới hạn: ≤ 30 người, ≤ 20 giải đang mở mỗi tài khoản.
- `GET /api/noi-bo` : giải của tài khoản này. `GET /api/noi-bo/<id>`: chủ giải và admin xem.
- `POST /api/noi-bo/<id>/ket-qua` (chỉ chủ giải): gửi kết quả một trận, **idempotent theo `maGui`** như Giải đấu ảo;
  cùng trận gửi `maGui` mới = đá lại (giữ lịch sử).
- `POST /api/noi-bo/<id>/ket-thuc`, `DELETE /api/noi-bo/<id>` (chỉ chủ giải; xoá = ẩn, máy chủ giữ bản lưu).
- **Thành tích** (`GET /api/thanh-tich`): với mỗi giải nội bộ đã kết thúc của tài khoản, ghi tên giải, ngày, kiểu, số
  người, hạng và điểm của từng người. Trang web `/giai/` có tab **«Giải nội bộ»** cho chủ giải xem lại.
- Giải nội bộ **không** hiện trong danh sách Giải đấu ảo công khai, **không** vào xếp hạng chính thức.
- Dùng lại: đăng nhập, «một tài khoản một máy» (admin tối đa 5 máy), kho tệp ghi nguyên tử + sao lưu, SSE có trần.

## 6. Mã cần đổi (bên app, kho này)

| Tệp | Việc |
| --- | --- |
| `src/fanroc/giai/noi-bo.ts` (mới) + test | Xếp lịch (mục 3), xếp hạng người (mục 4), đổi kết quả trận LAN ⇒ kết quả gửi |
| `src/fanroc/giai/api.ts` | Thêm các lời gọi `/api/noi-bo…` vào `GiaiApi` |
| `src/fanroc/giai/hang-cho.ts` | Hàng chờ nhận thêm loại `noi-bo` (khoá khác Giải đấu ảo) |
| `src/fanroc/ui/lan.ts` | Nút «Giải nội bộ», kiểm tra số bạn máy trạm ở phòng chờ |
| màn mới `src/fanroc/ui/noi-bo.ts` | Danh sách giải, khung tạo, màn giải, khung Kết quả |
| `src/fanroc/main.ts` | Nối màn giải ⇔ `lanCreate` như `giaiTran` hiện có; ghế robot máy theo giải; tên phòng «<giải> · Trận n» |
| `docs/fanroc/huong-dan-hoc-sinh.md` hoặc hướng dẫn mentor | Thêm mục Giải nội bộ |
| `docs/fanroc/quyet-dinh.md` | Ghi R… cho từng quyết định ở đây (nhất là các chỗ **(giả định)**) |

## 7. Giai đoạn và nghiệm thu

| # | Việc | Xong khi |
| --- | --- | --- |
| 1 | `noi-bo.ts` + test (lịch, xếp hạng) | Test mục 3 xanh; `npm test` toàn bộ không đỏ thêm |
| 2 | Máy chủ: loại giải `noi-bo`, API, thành tích + test | Test API: tạo, gửi kết quả trùng `maGui` không tính hai lần, người khác không gửi được, học sinh bị chặn |
| 3 | App: màn giải, nối phòng LAN, khung Kết quả, hàng chờ | e2e: Host + 1 máy trạm (trình duyệt dev qua `fanroc-lan-hub`, máy chủ giả) thi hết giải 4 bạn 1v1 AI bật và giải 5 bạn 2v2 AI tắt (có đá bù); tắt máy chủ giữa giải ⇒ kết quả vào hàng chờ, bật lại ⇒ đồng bộ |
| 4 | Tên phòng theo giải + trận (cả Giải đấu ảo), kiểm tra số bạn máy trạm | e2e: hai Host cùng hub thấy hai tên phòng khác nhau |
| 5 | Hướng dẫn + phát hành 0.10.0 | Anh Tuấn thử một giải thật ở lab |

## 8. Câu hỏi còn mở (làm theo giả định, ghi R…)

1. **Thành tích ghi cho ai?** Hiện học sinh không có quyền vào tifa.thing.io.vn, nên thành tích ghi dưới tài khoản
   mentor tạo giải, mỗi người chơi là một **tên**. **(giả định)** Thêm cột tuỳ chọn «tài khoản Notebook» cho từng
   người để sau này gộp thành tích theo học sinh; chưa dùng ở đợt này.
2. **Trận có robot máy có tính thành tích không?** **(giả định)** Có, nhưng bảng ghi rõ «có robot máy · mức Vừa».
3. **Có cho tạo giải khi offline không?** **(giả định)** Không (mục 2.1).
4. **Tên gọi:** «Giải nội bộ» hay «Giải lớp / CLB»? **(giả định)** «Giải nội bộ».
