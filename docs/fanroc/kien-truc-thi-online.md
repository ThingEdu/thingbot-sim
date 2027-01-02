# Kiến trúc thi online của TiFa

Cập nhật 02/01/2027, cho bản kế tiếp sau 0.9.10. Quyết định liên quan: R218–R223 trong `quyet-dinh.md`.
Phần đánh dấu **(chưa làm)** là thiết kế cho sau này, chưa có trong mã nguồn.

## 1. Tóm tắt một phút

- Một phòng có đúng hai máy. **Chủ phòng (Đỏ)** chạy toàn bộ sân, đồng hồ, trọng tài. **Máy khách (Xanh)** gửi lệnh lái và vẽ lại hình.
- Hai máy tìm nhau qua máy chủ TiFa, rồi **nối thẳng với nhau**. Không nối thẳng được thì qua **Cloudflare TURN**. Cả hai đều hỏng thì qua **máy chủ TiFa** như trước.
- Máy khách vẽ chậm lại một chút (thường 0,04–0,13 giây) để hình luôn đều, thay vì vẽ ngay từng gói tin tới lúc nhanh lúc chậm.
- Học sinh thu nhỏ cửa sổ hoặc sang tab khác thì trận vẫn chạy, và quay lại vẫn còn trong trận.
- Dữ liệu mỗi trận giảm từ 2,6 xuống khoảng 0,3 Mbit/giây.

## 2. Phần nào ở bản nào

Nguyên tắc anh Tuấn chốt ngày 02/01/2027: tính năng lớn mới chỉ làm ở **bản Server** (tifa.thing.io.vn). **Bản Desktop** mã nguồn mở không có các tính năng đó, nhưng luôn được cập nhật để tương thích.

| Phần | Bản Server | Bản Desktop |
|---|---|---|
| Sửa lỗi rớt phòng, chạy khi cửa sổ bị che, làm mượt, gói tin gọn | Có | Có, dùng chung mã; cả khi thi qua LAN |
| Nhật ký mạng sau trận | Có (không có CPU, RAM vì trình duyệt không cho đo) | Có, kèm CPU và RAM của máy |
| Thi qua LAN | Không | Có, không cần Internet hay tài khoản |
| Phòng online, cấp mã TURN, giữ khoá Cloudflare | Có, nằm ở máy chủ | Không có. Người đã đăng nhập tài khoản mentor vào được phòng của máy chủ như ở 0.9.10, và đi cùng đường nối |
| Sảnh làng, khán giả xem trực tiếp **(chưa làm)** | Chỉ ở đây | Không |
| Bảng xếp hạng đội (`/xep-hang`, R226) | Có | Không có ô; làm chủ phòng online thì vẫn gửi điểm trận |

Tương thích giữa các phiên bản: số giao thức giữ nguyên là 2. Máy 0.9.10 vẫn đấu được với bản mới, chỉ là trận đó dùng dạng gói tin cũ và đi qua máy chủ. Muốn hết giật thì cả hai máy cùng cập nhật.

## 3. Đường đi của dữ liệu

```
   Chủ phòng (Đỏ)                                         Máy khách (Xanh)
   chạy sân 60 bước/giây                                  lái, làm mượt, vẽ
        │                                                        │
        ├── 1. Nối thẳng (WebRTC) ───────────────────────────────┤   hình, lệnh lái, ping
        ├── 2. Cloudflare TURN ──────────────────────────────────┤   khi 1 không được
        └── 3. Máy chủ TiFa /ws-online ──────────────────────────┘   luôn mở; dự phòng cuối
                       │
                       └─ luôn mang thư phải tới nơi: vào phòng, sẵn sàng, bắt đầu, kết quả cuối trận
```

- Trình duyệt tự chọn giữa 1 và 2. Đường nhanh im quá 0,8 giây thì gói tin tự chuyển sang 3, sống lại thì tự quay về.
- Đường nhanh được phép mất gói: gói sau thay gói trước, không chờ gửi lại. Đây là khác biệt lớn nhất so với bản cũ, vốn phải chờ gửi lại từng gói mất nên hình đứng rồi nhảy.
- Trên màn hình trận có chữ báo đường đang đi: «Nối thẳng», «Qua Cloudflare», «Qua máy chủ», «Mạng LAN».
- Giới hạn đang biết: đường nhanh đã hỏng hẳn giữa trận thì trận đó ở lại máy chủ, không dò lại cho tới khi máy khách vào lại phòng.
- Nối thẳng làm hai máy biết địa chỉ Internet của nhau, như mọi trò chơi nối thẳng. Nếu sau này cần giấu, ép tất cả đi qua TURN.

## 4. Các khối trong mã nguồn

| Tệp | Việc |
|---|---|
| `src/fanroc/net/room.ts` | Luật phòng: vào, sẵn sàng, mất kết nối, nối lại trong 10 giây |
| `net/direct.ts` | Dò và giữ đường nhanh, tự về máy chủ khi hỏng |
| `net/online.ts` | Nói chuyện với máy chủ TiFa: mở phòng, vào phòng, xin mã TURN |
| `net/pack.ts` | Gói tin gọn: chỉ gửi phần đổi so với hình máy khách báo đã có |
| `net/smooth.ts` | Làm mượt bên máy khách; nhịp gửi bên chủ phòng |
| `net/pulse.ts`, `pulse-worker.ts` | Nhịp chạy nền khi cửa sổ bị che |
| `net/nhat-ky.ts` | Nhật ký mạng sau trận |
| `src-tauri/src/may.rs` | Đọc CPU, RAM cho nhật ký (bản Desktop) |
| tifa-server `online.mjs`, `ice.mjs` | Trạm phòng online; cấp mã TURN tạm |

## 5. Cloudflare TURN và khoá

Khoá TURN **chỉ nằm trên máy chủ**. App xin máy chủ một mã tạm sống 3 giờ (`GET /api/online/ice`, phải đăng nhập, tối đa 30 lần trong 10 phút). Chưa có khoá, hoặc Cloudflare lỗi, thì máy chủ chỉ trả STUN: hai máy vẫn thử nối thẳng, và vẫn còn đường qua máy chủ TiFa.

Dùng chung tài khoản Cloudflare đang giữ tên miền thing.io.vn. Các bước bật, làm một lần:

1. Mở dash.cloudflare.com, vào **Realtime**, chọn **TURN Server**, bấm **Create**. Đặt tên `tifa`.
2. Cloudflare hiện hai giá trị: mã khoá (Key ID) và khoá bí mật (API Token). Khoá bí mật chỉ hiện một lần.
3. Trên máy 202, mở tệp `gate.env` của tifa-web, thêm hai dòng `TURN_KEY_ID=…` và `TURN_KEY_API_TOKEN=…`. Không gửi hai giá trị này qua chat, email, hay đưa lên GitHub.
4. Chạy `systemctl --user restart tifa-web`.
5. Thử: mở phòng online, thêm `&duong=turn` vào địa chỉ trang ở cả hai máy. Góc màn hình phải hiện «Qua Cloudflare».

Lộ khoá thì xoá khoá trong Cloudflare, tạo khoá mới, lặp lại bước 3 và 4.

## 6. Kết quả thử

**Giả lập 5 phòng, 10 máy cùng lúc, mỗi trận 45 giây**, mã phòng thật qua trạm thật. Mạng có độ trễ, chập chờn và mất gói được giả lập, và cả hai bản đều đi qua máy chủ, là đường xấu nhất.

| Tình huống | Hình đứng, bản cũ | Hình đứng, bản mới |
|---|---|---|
| Mạng tốt (10 ms, mất 0,05 %) | 14,0 % | 0,0 % |
| Mạng thường (17 ms, mất 0,5 %) | 46,9 % | 0,1 % |
| Mạng yếu (22 ms, mất 1,5 %) | 69,8 % | 0,9 % |
| Máy khách rời cửa sổ 6 giây | Trận bị hủy | Còn trong trận, 0,0 % |
| Chủ phòng rời cửa sổ 6 giây | Trận đứng 6 giây | Trận chạy đủ 45/45 giây |

**Trình duyệt Chrome thật, hai cửa sổ trên một máy**, mở tab khác đè lên 5 giây (`scripts/e2e-chuyen-tab.mjs`): đạt ở cả ba đường. TURN thử bằng một trạm TURN dựng tại chỗ, chưa phải Cloudflare. Bản 0.9.10 trượt cùng phép thử.

**Chưa thử:** hai máy thật ở hai nơi, Windows với Mac, Cloudflare TURN thật, Wi-Fi trường. Dùng nhật ký mạng (mục 8) để thử.

## 7. Máy chủ phòng cần cấu hình nào

Chủ phòng nặng hơn máy khách vì chạy cả sân.

| | Đo được | Ghi chú |
|---|---|---|
| RAM | khoảng 600–625 MB cho cả trình duyệt chạy TiFa | gần bằng bản cũ (590 MB) |
| CPU tính sân, trọng tài và gửi tin | 21–24 % của một nhân | bản cũ khoảng 26 % |
| Mạng gửi đi | 0,3–0,4 Mbit/giây | bản cũ 2,6 |
| Card đồ hoạ | **chưa đo được** | máy thử trên đám mây không có card, phải vẽ bằng CPU |

Khuyến nghị (ước lượng, cần xác nhận bằng nhật ký từ máy thật):

- **Tối thiểu:** CPU 4 nhân từ Core i3 đời 8, RAM 8 GB, đồ hoạ tích hợp, màn 60 Hz.
- **Máy của ban tổ chức:** Core i5 đời 10 trở lên, RAM 16 GB, SSD, card rời phổ thông, cắm dây mạng, cắm nguồn điện.
- Chọn máy khoẻ hơn làm chủ phòng. Máy chủ phòng vẽ dưới khoảng 15 hình/giây thì trận chạy chậm lại cho cả hai máy.

## 8. Nhật ký mạng sau trận

Hết trận, bấm **Lưu nhật ký mạng** ở màn kết quả, hoặc nút cùng tên ở màn phòng khi trận bị ngắt. Bản Desktop lưu vào Downloads; bản web tải về như tệp thường. Tệp tên `tifa-mang-chu-…json` hoặc `tifa-mang-khach-…json`.

Mỗi giây một dòng: số hình vẽ được, khoảng khựng lâu nhất, ping, đường nối, số lần hình phải đứng chờ, lúc rời cửa sổ, CPU và RAM (Desktop). Đầu tệp có tóm tắt, tên hệ điều hành, card đồ hoạ, số nhân CPU. Tệp không có tên đội, tài khoản, mã phòng hay địa chỉ mạng, và không tự gửi đi đâu.

Cách thử ba máy Windows, Mac, Linux: cài cùng một bản, cho từng cặp đấu hết trận, lưu tệp ở **cả hai** máy.

## 9. Khán giả xem trực tiếp bằng toạ độ **(chưa làm)**

Dữ liệu trận vốn là toạ độ robot và bóng, không phải video. Khán giả chỉ cần nhận đúng gói tin của máy khách rồi tự vẽ trên máy mình.

- Chủ phòng gửi **một** luồng lên máy chủ. Máy chủ phát lại cho mọi người xem, chậm 2–3 giây để không ai mách nước cho đội đang đấu.
- Người xem vào giữa trận nhận một hình đầy đủ, sau đó nhận phần đổi. Máy chủ gửi hình đầy đủ mỗi 2 giây.
- Gửi 15 hình/giây, máy xem tự làm mượt. Ước lượng 0,15–0,2 Mbit/giây mỗi người, so với 2–4 Mbit/giây nếu phát video.
- 200 người xem một trận: khoảng 30–40 Mbit/giây từ máy chủ.

## 10. Sảnh làng và tải hệ thống **(chưa làm)**

Ý tưởng của anh Tuấn: bản đồ Việt Nam thu nhỏ, mỗi tỉnh một phòng công khai có mentor trông, mỗi đội một phòng riêng. Học sinh là nhân vật hoạt hình, chat chữ hiện bong bóng, thoại để sau. Các đội gặp nhau ở đây để tập chiến thuật trước giải. Chỉ ở bản Server, đăng nhập bằng tài khoản mentor.

### Tách hai lớp

| | Lớp làng | Lớp tập trận |
|---|---|---|
| Gửi gì | Vị trí nhân vật 5 lần/giây, tin chat | Hình trận 30 lần/giây, lệnh lái |
| Đi đường nào | Máy chủ, mỗi tỉnh một phòng | Nối thẳng hai máy, TURN dự phòng |
| Ai chịu tải | Máy chủ | Máy của hai đội |

Người ở phòng nào chỉ nhận tin của phòng đó. Chia phòng quan trọng hơn chọn công nghệ: phòng 100 em nặng gấp bốn phòng 50 em. Đề nghị tối đa **50 em một phòng**, đông hơn thì mở «Thanh Hóa 2».

### Số đo

Đo trên một tiến trình máy chủ ở máy thử 4 nhân, chưa qua Internet. Lớp làng đo bằng một bản thử nhỏ viết riêng: một nửa số em đang di chuyển, mỗi em chat một câu mỗi 20 giây.

| Việc | Quy mô | CPU | RAM | Mạng máy chủ gửi ra |
|---|---|---|---|---|
| Trận đi qua máy chủ, gói cũ | 100 trận | 31 % một nhân | 103 MB | 291 Mbit/giây |
| Trận đi qua máy chủ, gói mới | 100 trận | 17 % một nhân | 67 MB | 40 Mbit/giây |
| Làng | 10 phòng × 30 em | 4 % một nhân | 66 MB | 2,8 Mbit/giây |
| Làng | 20 phòng × 50 em | 9 % một nhân | 81 MB | 15,4 Mbit/giây |

Điểm nghẽn là **đường truyền Internet của máy 202**, không phải CPU hay RAM.

### Ước lượng cho ngày đông

Giả định: 20 % số trận không nối thẳng được và phải đi TURN. Con số này phải kiểm lại bằng nhật ký từ mạng trường thật.

| Ngày đông | Máy chủ gửi ra khi có TURN | Máy chủ gửi ra nếu mọi trận phải qua máy chủ |
|---|---|---|
| 300 em trong làng, 50 trận tập | khoảng 3 Mbit/giây | khoảng 23 Mbit/giây |
| 1.000 em trong làng, 200 trận tập | khoảng 15 Mbit/giây | khoảng 96 Mbit/giây |

Trạm phòng online hiện giới hạn 300 phòng cùng lúc.

### Chi phí Cloudflare

- **TURN:** miễn phí 1.000 GB đầu, sau đó 0,05 USD mỗi GB. Một trận 3 phút ước lượng 10–25 MB, nên phần miễn phí đủ cho ít nhất khoảng 40.000 trận đi TURN.
- **Durable Objects** cho lớp làng: 1.000 em online cùng lúc tốn khoảng 450.000 lượt tính tiền mỗi giờ, vượt gói miễn phí (100.000 lượt/ngày) sau khoảng 13 phút. Gói trả phí từ 5 USD/tháng; 40 giờ đông như vậy trong một tháng ước lượng dưới 10 USD.

Nguồn giá, xem ngày 02/01/2027: [TURN](https://developers.cloudflare.com/realtime/turn/faq/), [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/).

### Đề nghị

1. Chạy lớp làng trên máy 202 trước. Dùng lại được đăng nhập và trạm phòng đang có, và sức máy dư cho khoảng 1.000 em.
2. Đo tốc độ gửi lên của máy 202. Dưới khoảng 50 Mbit/giây thì chuyển lớp làng sang Durable Objects, mỗi tỉnh một đối tượng.
3. Chat cần lọc từ, nút báo cáo, và mentor tắt được chat của phòng mình, làm cùng lúc với chat chứ không để sau.
