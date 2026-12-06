# Hướng dẫn cài đặt và sử dụng TiGO — ThingBot Robot for Good

TiGO là sân **Robot for Good 2026–27 "Health Emergencies"** ảo cho robot **ThingCore / Cobot**. Em lắp robot ảo,
lập trình bằng **khối ThingBlock thật**, chạy thử trên sân 3D có vật lý thật, chấm điểm đúng luật, rồi tải chương trình
về dạng tệp `.tb` để nạp lên robot thật.

![Màn chính TiGO](anh/01-man-chinh.jpg)

Hành trình gợi ý gồm 5 bước:

1. **Cài đặt** TiGO trên máy Mac hoặc Windows.
2. **Bài học**: 10 bài từ "xe chạy thẳng" tới "lượt thi RFG đầu tiên", mỗi bài chấm 1–3 sao.
3. **Lượt thi RFG**: hai robot tự động, 2 phút, bảng điểm chạy trực tiếp theo luật.
4. **Xưởng lập trình**: chọn robot, chọn sân, lập trình tự do.
5. **Tải tệp .tb** và nạp lên robot ThingCore thật.

## 0. Cài đặt

Tải bộ cài ở trang [Releases](https://github.com/ThingEdu/thingbot-sim/releases) (các bản có tên
`TiGO — ThingBot Robot for Good`, chọn bản có số lớn nhất, hiện là [v0.4.0](https://github.com/ThingEdu/thingbot-sim/releases/tag/tigo-v0.4.0)).

| Máy | Tệp tải | Cách cài |
| --- | --- | --- |
| **macOS** (Apple Silicon và Intel) | `TiGO_<số bản>_universal.dmg` | Mở tệp .dmg, kéo **TiGO** vào **Applications**. |
| **Windows** 10/11 | `TiGO_<số bản>_x64-setup.exe` (hoặc `.msi`) | Bấm đúp, làm theo các bước cài. |

Lần đầu mở:

- **macOS**: ứng dụng chưa ký với Apple nên máy chặn. Bấm chuột phải vào TiGO › **Mở (Open)** › **Mở**. Nếu vẫn bị chặn,
  vào **Cài đặt hệ thống › Quyền riêng tư & Bảo mật**, kéo xuống và bấm **Vẫn mở**. Từ lần sau mở như thường.
- **Windows**: nếu SmartScreen chặn, bấm **More info** › **Run anyway**.

Máy nên có card đồ hoạ hỗ trợ WebGL (máy tính trường học từ 2016 trở lên đều chạy được). Không cần mạng sau khi cài.

## 1. Màn chính

Mở app là thấy sân RFG 3D chạy demo và **4 ô lớn**:

| Ô | Dùng để |
| --- | --- |
| **Lượt thi RFG** (phím Enter) | Hai robot tự động thi một lượt 2 phút, chấm đúng luật |
| **Bài học** | 10 bài lập trình từng bước, có sao và gợi ý |
| **Xưởng lập trình** | Lập trình robot của em trên sân em chọn |
| **Robot mẫu** | Xem 6 robot mẫu: hình 3D, linh kiện, cách lắp, đấu dây |

## 2. Bài học: lập trình robot từng bước

Vào ô **Bài học**. Có 10 bài chia 3 chặng, làm theo thứ tự hay nhảy cóc đều được. Số sao tốt nhất của từng bài hiện
ngay trên thẻ.

![Danh sách bài học](anh/02-bai-hoc.jpg)

| Chặng | Bài |
| --- | --- |
| 1 · Lái robot ThingCore | 1 Lắp ThingCore và chạy thẳng · 2 Rẽ phải tới trạm y tế · 3 Đi tuần quanh vùng cách ly · 4 Chờ trọng tài bấm Start |
| 2 · Cảm biến | 5 Dừng ở vạch đen · 6 Dò line tới vùng hồi phục · 7 Siêu âm: dừng trước vách |
| 3 · Nhiệm vụ RFG | 8 Lược mẫu bệnh phẩm vào lab · 9 Chở thuốc lên bệnh viện · 10 Lượt thi RFG đầu tiên |

### Màn làm việc

Bên trái là **thanh biểu tượng** và **một khung**, bên phải là **sân 3D lớn**.

| Biểu tượng | Mở |
| --- | --- |
| 🧩 Khối | Vùng ghép khối ThingBlock |
| 📖 Hướng dẫn | Chuyện kể, các bước, mục tiêu, gợi ý, lời giải mẫu |
| 🔧 Lắp robot | Hình 3D robot, bảng đấu dây, linh kiện |
| `</>` Mã | Mã Arduino do khối sinh ra, nút **Tải tệp .tb** |
| ☰ / ⌂ | Về danh sách bài / về màn chính |

![Bảng Hướng dẫn của bài 1](anh/03-huong-dan.jpg)

### Mỗi bài diễn ra như sau

1. **Đọc Hướng dẫn** (📖). Vào bài là khung này tự mở: đọc chuyện, các bước và ba mức sao.
2. **Xem thẻ THỬ THÁCH** nổi ở góc trên phải sân: điều kiện để được ⭐, ⭐⭐, ⭐⭐⭐.
3. **Xem Lắp robot** (🔧) để biết robot có gì: động cơ trái cắm M1, phải cắm M2, mắt dò line, siêu âm, servo…
4. **Ghép khối** (🧩). Chương trình đặt dưới «khi Arduino khởi động» (chạy một lần) hoặc «vòng lặp Arduino» (chạy mãi).
   Hộp khối của mỗi bài chỉ mở những khối cần dùng.

   ![Ghép khối ThingBlock](anh/04-khoi.jpg)

5. **Bấm ▶** trên thanh chạy nổi. Robot về chỗ xuất phát rồi chạy chương trình, để lại vệt đường đi. Bài có khối
   «chờ nút BOOT (Start)» thì bấm nút **Start** trên thanh chạy, như trọng tài bấm nút trên mạch thật.
6. **Xem kết quả.** Robot dừng hẳn thì TiGO tự chấm, bảng kết quả hiện giữa sân với số sao và gợi ý sửa.
   Bấm **⟲ Thử lại**, **Sửa chương trình**, hoặc sang **Bài tiếp ▶**.

![Đạt 3 sao bài 1](anh/06-ket-qua.jpg)

Thanh chạy còn có: **■** dừng, **⟲** đặt lại sân, **×1 / ×2 / ×4** tốc độ, **⟲ Vệt** xem lại lượt vừa chạy. Góc dưới
phải đổi góc nhìn: **3D** cả sân, **Trên** nhìn từ trên xuống, **Theo R1** camera theo robot, **2D** bản đồ phẳng.
Kéo chuột để xoay, lăn chuột để phóng to.

Bí quá thì mở 📖 › **Xem lời giải mẫu**. **Làm lại từ đầu** đưa chương trình về như lúc mới vào bài. Tiến độ, số sao
và chương trình của từng bài đều tự lưu trên máy.

![Lắp robot: hình 3D, đấu dây, linh kiện](anh/07-lap-robot.jpg)

## 3. Lượt thi RFG

Vào ô **Lượt thi RFG**. Đây là lượt thi đúng luật Robot for Good 2026–27: **hai robot tự động hoàn toàn, 2 phút**,
mỗi robot một chương trình riêng.

![Bảng Lượt thi: đội mẫu, hạng, bảng điểm](anh/09-luot-thi.jpg)

1. Mở 📖 để chọn **đội mẫu** và **hạng**:
   - **Đội mẫu đơn giản**: Xe Lược (đưa 3 mẫu bệnh phẩm vào lab) + Xe Đặt Dầm (đặt 2 dầm khép vùng cách ly), mục tiêu 120 điểm.
   - **Đội mẫu nâng cao**: Cách ly + Cứu thương (thêm chở hộp thuốc lên bệnh viện).
   - **Hạng Junior** hoặc **Senior** (Senior có các khoản trừ điểm).
2. Bấm **Sửa chương trình R1** hoặc **R2** (hoặc ô chọn trên đầu khung) để sửa chương trình từng robot ở 🧩.
3. Bấm **▶**, rồi bấm **Start**: đồng hồ 2:00 bắt đầu đếm, như trọng tài bấm nút trên mạch.
4. **Bảng điểm RFG** nổi trên sân và bảng chi tiết trong 📖 cộng điểm trực tiếp: mẫu vào lab, dầm đúng chỗ, hộp thuốc,
   bệnh nhân. Tối đa 250 điểm.

![Đội mẫu đơn giản đạt 120 điểm](anh/10-luot-thi-120.jpg)

**Sai số thật.** Robot ThingCore không có bộ đếm vòng bánh, nên ngoài đời hai bánh mạnh yếu khác nhau, pin yếu dần, sàn
trơn nhám. Tích ô **Sai số thật** trên thanh chạy để TiGO mô phỏng những sai lệch đó: mỗi lần chạy lệch một kiểu. Chương
trình chỉ chạy theo giờ sẽ hụt điểm, đó là lúc em tập căn tường và dò line để robot chạy chắc ăn.

## 4. Xưởng lập trình

Ô **Xưởng lập trình** là sân tập tự do: mở 📖 rồi chọn **1 trong 6 robot mẫu** và **1 trong 5 sân** (sân lưới, vạch đen, đường
dò line, sân có tường, sân RFG). Hộp khối mở đủ mọi khối, chạy không giới hạn. Chương trình của từng robot tự lưu.

![Xưởng: robot dò line trên sân đường line](anh/11-xuong.jpg)

## 5. Robot mẫu

Ô **Robot mẫu** có 6 robot: ThingCore Cơ bản, Siêu âm, Cách ly, Cứu thương, Xe Lược, Xe Đặt Dầm. Mỗi thẻ có hình 3D,
bảng **đấu dây** (chân nào cắm gì) và **linh kiện** để lắp robot thật giống hệt.

![Robot mẫu](anh/12-robot-mau.jpg)

Mạch ThingCore (ESP32-C3): động cơ trái M1 (IO2 tiến, IO10 lùi), động cơ phải M2 (IO6 tiến, IO5 lùi), 4 mắt dò line
IO4, IO3, IO1, IO0 trên cổng P1, nút **BOOT** (IO9) là nút Start, servo SG90 cắm chân IO7.

## 6. Tải tệp .tb và nạp lên robot thật

![Mã Arduino và nút Tải tệp .tb](anh/08-ma-arduino.jpg)

1. Mở thẻ `</>` **Mã**: em thấy mã Arduino mà khối của em sinh ra.
2. Bấm **Tải tệp .tb (mở bằng ThingBlock)**. Bản app lưu vào thư mục **Downloads** (Tải về), tên dạng
   `tigo-<robot>-<ngày>.tb`.
3. Mở tệp bằng **ThingBlock** trên máy tính, chọn thiết bị **CoBot** (mạch ThingCore dùng chung khối CoBot), cắm robot
   qua cáp USB-C và nạp như mọi chương trình ThingBlock.

Lưu ý: khối **nút BOOT (Start)** và **servo SG90 (IO7)** là khối riêng của TiGO. Mã Arduino có các khối này vẫn nạp
được, nhưng tệp .tb chỉ mở được chúng khi ThingBlock thêm hai khối này.

## Câu hỏi thường gặp

| Hỏi | Đáp |
| --- | --- |
| Sân 3D đen hoặc giật | Máy thiếu WebGL hoặc card đồ hoạ yếu. Bấm **2D** để dùng bản đồ phẳng, hoặc giảm tốc độ về ×1. |
| Robot chạy lệch dù khối đúng | Kiểm tra ô **Sai số thật** đang bật hay tắt. Bài học luôn chạy không sai số. |
| Mất chương trình | Chương trình tự lưu theo từng bài trên máy này. Muốn mang sang máy khác thì tải tệp .tb. |
| Kích thước sân có chuẩn không | Sân 1181 × 1143 mm, tường 65 mm theo luật V7 và V11. Một số vùng luật chỉ có hình vẽ nên TiGO ước lượng. |

## Nguồn và giấy phép

Mã nguồn TiGO theo giấy phép AGPL-3.0, ở nhánh `tigo` của kho này. Khối lệnh và bộ sinh mã dùng lại ThingBlock, vật
lý dùng Rapier, cảnh 3D dùng three.js, như TiFa. Chi tiết kỹ thuật ở [README.md](README.md).
