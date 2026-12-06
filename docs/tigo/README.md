# TiGO — ThingBot Robot for Good

TiGO là phần mềm mô phỏng và học liệu cho cuộc thi **Robot for Good 2026–27 "Health Emergencies"** (ITU + WHO) trên
robot **ThingCore**, làm cùng khuôn với TiFa (ThingBot FanRoc). Học sinh lắp robot ảo, lập trình bằng **khối ThingBlock
thật**, chạy thử trên sân ảo, rồi tải chương trình xuống robot thật.

**Hướng dẫn cài đặt và sử dụng cho học sinh, giáo viên: [huong-dan.md](huong-dan.md).**

Mã nguồn: nhánh `tigo` của kho `ThingEdu/thingbot-sim` (tách từ nhánh TiFa `feat/fanroc`), giấy phép AGPL-3.0.

## Chạy thử

Cần checkout ThingBlock `thingblock-editor-sim` ở commit `866ff1c` nằm cạnh kho này (như TiFa) và `npm ci` ở cả hai.

```bash
npm run dev            # rồi mở http://localhost:5190/mo-phong/tigo.html
npm run build:tigo     # bản độc lập ⇒ dist-tigo/ (mở index.html bằng máy chủ tĩnh bất kỳ)
npm run test:tigo      # 33 phép thử: vật lý, chấm điểm, 10 lời giải mẫu, lượt thi của 2 đội mẫu
```

### Bộ cài desktop (macOS, Windows)

Dùng chung `src-tauri/` với TiFa, cấu hình riêng `src-tauri/tauri.tigo.conf.json` (tên TiGO, mã `vn.thingedu.tigo`, trang
`dist-tigo/`). Đẩy lên nhánh `tigo-release` ⇒ GitHub Actions (`.github/workflows/tigo-desktop.yml`) dựng bản macOS universal và
Windows, gắn vào bản phát hành `tigo-v<version>` (tăng `version` trong tauri.tigo.conf.json để ra bản mới). Dựng tay trên máy Mac:
`npx tauri build --config src-tauri/tauri.tigo.conf.json`.

## Cảnh 3D

Như TiFa, sân hiện bằng 3D (Three.js, `src/tigo/scene3d.ts`): cả sân RFG có tường gỗ 65 mm, vùng và băng keo trên mặt
sàn, lab 3 khe có vách, vật phẩm thật cỡ (đĩa mẫu, hộp thuốc, bệnh nhân, dầm dựng đứng) và robot dựng khối theo kích
thước khung, bánh, mắt dò line, siêu âm và đồ gá (tay móc servo của Xe Đặt Dầm quay theo góc servo). Góc nhìn: 3D cả
sân, nhìn từ trên, theo robot R1 / R2 (kéo chuột để xoay, lăn để phóng to), nút ⛶ phóng sân ra cả màn, và Bản đồ 2D.
Thẻ Robot mẫu có hình 3D. Robot dùng linh kiện CAD của TiFa (bánh, động cơ, mạch, khay pin, servo SG90 —
`src/fanroc/assets/robot-parts.json`). Bảng thử thách nổi trên sân (3 mức sao của bài, hoặc bảng điểm RFG trực tiếp) và
nút "⟲ Xem lại vệt" chạy lại lượt vừa rồi (băng ghi 10 khung/giây).

## Vật lý 3D thật (Rapier, như TiFa)

Từ v0.3.0 TiGO chạy trên Rapier 3D (`src/tigo/phys3d.ts`, cùng thư viện TiFa dùng): sàn, tường cao 65 mm, robot là vật
rắn động lái bằng vận tốc (khoá lật, như `src/fanroc/robot.ts`), vật phẩm có khối lượng, ma sát, cản — bị thân xe đẩy,
va vào nhau, trượt dọc tường. Càng trước / sau / kẹp bên va tường thật (lược rộng 21 cm quét vòng bán kính ~18 cm khi
quay tại chỗ, sát tường là kẹt); vật trong càng gắn vào thân xe nên dầm dài chạm tường thì xe dừng. Hệ quả cho chiến
thuật (đã sửa lời giải mẫu theo):

- Đặt dầm trước thì dầm chặn đường đưa mẫu ra khỏi vùng cách ly ⇒ bài 10 lược mẫu TRƯỚC, rồi đẩy dầm nhỏ dọc tường dưới.
- Gần tường thì quay trụ (một bánh đứng) thay cho quay tại chỗ (bài 8, bài 10, đội nâng cao).
- Đẩy vật dài lệch tâm làm xe xoay ⇒ đẩy ngang tâm dầm.

`WorldOpts.engine`: `'3d'` (mặc định khi Rapier đã nạp, trang gọi `initPhysics()` lúc mở) hoặc `'phang'` (mô hình phẳng
cũ, `world.test.ts`). Phép thử bài học / lượt thi chạy 3D; `TIGO_ENGINE=phang` chạy lại bằng mô hình phẳng.

## Bố cục (v0.4, chia mục như TiFa/FanRoc)

- **Màn chính**: sân 3D chạy demo, camera quay chậm; 4 ô lớn Lượt thi RFG (Enter), Bài học, Xưởng lập trình, Robot mẫu.
- **Bài học**: thẻ bài chia 3 chặng (1–4, 5–7, 8–10), hiện số sao.
- **Màn làm việc** (bài học, xưởng, lượt thi): thanh biểu tượng bên trái (Khối · Hướng dẫn · Lắp robot · Mã Arduino · ☰ bài · ⌂), một khung bên trái, sân 3D lớn bên phải với thanh chạy nổi ở trên, nút góc nhìn ở góc dưới phải, thanh trạng thái dưới cùng. Kết quả hiện thành bảng nổi giữa sân.
- 3D luôn là mặc định; 2D chỉ khi chọn nút "2D" trong màn làm việc.

## Bốn màn hình

| Màn | Dùng để |
| --- | --- |
| **Bài học** | 10 bài từ "xe chạy thẳng" tới "lượt thi RFG đầu tiên". Mỗi bài: chuyện kể, các bước, thẻ Lắp robot, hộp khối chỉ mở khối cần dùng, chấm 1–3 sao, gợi ý, lời giải mẫu. |
| **Xưởng lập trình** | Chọn 1 trong 6 robot mẫu và 1 trong 5 sân, mở đủ khối, chạy tự do. |
| **Lượt thi RFG** | Chọn đội mẫu (đơn giản: Xe Lược + Xe Đặt Dầm; nâng cao: Cách ly + Cứu thương), 2 robot, 2 phút, trọng tài bấm Start ở giây 1, bảng điểm chạy trực tiếp theo luật (tối đa 250). Mỗi robot một chương trình. |
| **Robot mẫu** | Bản vẽ nhìn từ trên, bảng linh kiện, các bước lắp, bảng đấu dây của 6 robot. |

Ở mọi màn: thẻ **Mã Arduino** hiện mã C++ do ThingBlock sinh ra, nút **Tải tệp .tb** để mở bằng ThingBlock desktop và
nạp xuống mạch thật.

## 10 bài học mẫu

| # | Bài | Robot | Kỹ năng |
| - | --- | --- | --- |
| 1 | Lắp ThingCore và chạy thẳng | Cơ bản | 2 động cơ M1/M2, đợi, dừng |
| 2 | Rẽ phải tới trạm y tế | Cơ bản | Quay tại chỗ |
| 3 | Đi tuần quanh vùng cách ly | Cơ bản | Vòng lặp "lặp lại" — hình vuông |
| 4 | Chờ trọng tài bấm Start | Cơ bản | Nút trên mạch, "đợi cho tới khi" (luật tự động hoàn toàn) |
| 5 | Dừng ở vạch đen | Cơ bản | Mắt hồng ngoại, so sánh ngưỡng |
| 6 | Dò line tới vùng hồi phục | Cơ bản | Nếu / không thì, bám vạch 2 mắt, nhận ô màu |
| 7 | Siêu âm: dừng trước vách | Siêu âm | Đo khoảng cách (cm) |
| 8 | Lược mẫu bệnh phẩm vào lab | Cách ly | Càng thụ động: tiến là ôm, lùi là thả |
| 9 | Chở thuốc lên bệnh viện | Cứu thương | Khay ủi 3 làn |
| 10 | Lượt thi RFG đầu tiên | Cách ly | Ghép nhiệm vụ: đặt dầm + 3 mẫu (75 điểm) |

Mỗi lời giải mẫu được phép thử chạy thật (khối → bộ sinh mã ThingBlock → bo ThingBot ảo → vật lý) và phải đạt 3 sao;
chương trình khởi đầu phải chưa đạt 3 sao. Lượt thi đội mẫu đơn giản đạt đúng 120 điểm, đội nâng cao từ 100 điểm.

## Hai robot mẫu đơn giản (theo bản thiết kế "2 robot mẫu RFG")

Cả hai là robot **Cobot** của ThingEdu (mã mẫu `makerviet/cobot-arduino`: bánh IO2/IO10 và IO6/IO5, 4 mắt IO4/IO3/IO1/IO0,
cảm biến màu TCS34725 qua I2C) gắn tấm gá in 3D 140 × 140 mm. Bấm nút BOOT (S2) là chạy.

| Robot | Đồ gá | Việc | Điểm |
| --- | --- | --- | --- |
| A "Xe Lược" | Lược 3 ngăn bước 70 mm ở mũi, không servo | Gom 3 đĩa mẫu trong vùng cách ly, đẩy vào 3 khe lab, lùi ra, chạy lên nhường đường | 50 |
| B "Xe Đặt Dầm" | Tấm đẩy sau (dầm nhỏ 250) + kẹp bên trái có servo SG90 ở IO7 (dầm lớn 280) | Lùi đặt dầm nhỏ dọc từ tường dưới; vòng lên, chạy sát tường trái, servo 90° nhả dầm lớn | 25 + 25 + 20 |

Mạch ThingCore không có cổng servo (các đầu 3 chân ghi "EXTERN-SERVO" thực ra là ngõ ra động cơ M1/M2), nhưng SG90 cắm
thẳng chân IO7 trên hàng chân P4 (5 V, GND cạnh bên). TiGO thêm khối **servo SG90 (IO7) quay tới … độ**: mã Arduino
`ledcAttach(7, 50, 16)` + xung 0,5–2,5 ms; trong mô phỏng servo đi qua kênh S1 của PCA9685 ảo.

## Kiến trúc (src/tigo/)

| Tệp | Nội dung |
| --- | --- |
| `field.ts` | 5 sân (sân tập lưới, vạch đen, đường dò line, có tường, sân RFG), vùng, băng keo, mặt sàn dưới mắt hồng ngoại |
| `robots.ts` | 6 robot mẫu ThingCore / Cobot: kích thước, cảm biến, càng, linh kiện, cách lắp, đấu dây |
| `world.ts` | Thế giới: động cơ TT (vùng chết 20 %, gia tốc giới hạn, sai số thật có seed), càng thụ động, cảm biến, bảng điểm RFG; va chạm bằng `phys3d.ts` (Rapier 3D) hoặc mô hình phẳng cũ |
| `phys3d.ts` | Vật lý 3D thật Rapier: sàn, tường, thân xe + càng, vật phẩm có khối lượng |
| `scene3d.ts` | Cảnh Three.js: sân, vật phẩm, robot với linh kiện CAD của TiFa, góc nhìn |
| `runner.ts` | Chạy chương trình trên bo ThingBot ảo (`thingblock-sim`) khớp nhịp với vật lý |
| `thingcore/` | Khối ThingCore = gói CoBot của ThingBlock (chép, AGPL) + bản mô phỏng `sim.ts` |
| `blocks-tigo.ts` | Hai khối TiGO thêm: "nút BOOT (Start)" (IO9) và "servo SG90 (IO7)" |
| `prog.ts`, `lessons.ts`, `samples.ts` | Bộ dựng chương trình, 10 bài học + bộ chấm, chương trình mẫu |
| `draw.ts`, `main.ts`, `tigo.css` | Vẽ sân và giao diện |

Dùng lại của TiFa: khối ThingBlock và bộ sinh mã (`src/blocks.ts`), giải mã PWM (`src/fanroc/ports.ts`), xuất `.tb`
(`src/fanroc/tb.ts`), cách chạy khối không giao diện trong phép thử (`src/fanroc/headless.ts`).

## Mạch ThingCore (theo bản thiết kế ThingCore-RD32WB)

Đọc từ sơ đồ nguyên lý và mạch in Altium anh Tuấn gửi (06/12/2026):

| Phần | Chân |
| --- | --- |
| Vi điều khiển | ESP32-C3, module WT32C3-S5 (có chỗ cho ESP32-C3-MINI-1) |
| Động cơ M1 (bánh trái) | MX1508 kênh 1: IO2 tiến, IO10 lùi — cổng 3 chân P6/J2 |
| Động cơ M2 (bánh phải) | MX1508 kênh 2: IO6 tiến, IO5 lùi — cổng 3 chân P5/J1 |
| Cổng cảm biến P1 (8 chân) | 5V · SDA IO8 · SCL IO9 · IO0 · IO1 · IO3 · IO4 · GND (4 mắt hồng ngoại analog) |
| Nút | S2 = BOOT (IO9, kéo lên, nhấn = LOW), S1 = EN (khởi động lại) |
| Nguồn | Cầu đấu pin P2 / P7 (VBAT), USB-C, ổn áp 3,3 V |
| Hàng rào P3 / P4 | TXD, RXD, IO0–IO7, IO10, SDA, SCL, 3,3 V, 5 V, GND |

Đây trùng khớp với mạch **CoBot** trong ThingBlock (nhánh `develop`, gói `cobot-core`: bánh trái IO2/IO10, bánh phải
IO6/IO5, mắt 1…4 = IO4, IO3, IO1, IO0). Vì vậy TiGO dùng nguyên khối CoBot (chép vào `src/tigo/thingcore/`, tiếng Việt
hiện "ThingCore"), mã Arduino là mã CoBot thật và tệp `.tb` mở được trong ThingBlock khi chọn thiết bị CoBot. TiGO viết
thêm bản mô phỏng cho các khối này (`thingcore/sim.ts`) và hai khối riêng: **nút BOOT (Start)**, **servo SG90 (IO7)**.

## Sân RFG

Theo luật V7 và V11: sân mỗi đội 1181 × 1143 mm (vừa trong tấm 1,2 × 1,2 m), tường 65 mm; vùng xuất phát 480 × 280 mm ở mép
dưới, vùng hồi phục nằm trong vùng xuất phát; bệnh viện giữa mép trên, hai trạm y tế ở hai góc trên; vùng cách ly góc dưới
trái dùng 2 tường làm 2 cạnh, 2 dầm khép 2 cạnh còn lại; lab 3 khe 60 mm cạnh vùng cách ly; 12 bệnh nhân, 6 mỗi bên hông.
Vật: mẫu Ø56 mm, hộp thuốc 25 × 25 × 20 mm, bệnh nhân 20 × 20 mm. Luật V11: dầm lớn 280 × 60 × 20 và dầm nhỏ
250 × 60 × 20, cả hai xuất phát trong vùng xuất phát; khép kín = mỗi dầm chạm một tường cố định và hai dầm chạm nhau ở
một đầu (không có vạch băng keo). TiGO đặt vùng cách ly 270 × 260 mm: dầm lớn ngang từ tường trái, dầm nhỏ dọc từ tường
dưới, mỗi dầm chỉ tính điểm ở đúng chỗ của nó. Bảng điểm Junior và các khoản
trừ Senior chấm đúng luật (chọn hạng ở màn Lượt thi).

## Giả định cần xác nhận

- Khung robot 150 × 150 mm (Cobot mẫu A/B: 140 × 140), khoảng cách hai bánh 130 mm, thanh 4 mắt cách nhau 24 mm ở mũi xe: ước lượng.
- Siêu âm cắm cổng P1: TRIG IO3, ECHO IO4 (robot Siêu âm không gắn thanh mắt).
- Kích thước bệnh viện, trạm y tế, vùng hồi phục, vùng cách ly (270 × 260), lab bước 70 mm (khe 60 + vách 10), chỗ đặt lab và nhãn bệnh nhân: luật
  chỉ có hình vẽ, không ghi số — TiGO ước lượng. Sửa ở `src/tigo/field.ts` khi có bản vẽ kích thước.

## Việc tiếp theo đề xuất

1. Đóng gói desktop như TiFa (Tauri, `src-tauri/`), hoặc tách kho riêng `ThingEdu/tigo-robot-for-good`.
2. Thêm khối "nút BOOT" và bản mô phỏng khối CoBot vào ThingBlock; nâng TiFa/TiGO lên commit ThingBlock có gói cobot-core.
3. Cập nhật toạ độ sân khi có bản vẽ chính thức; thêm thử thách bệnh nhân và chia hộp 6/2/2.
4. Lớp học, giải đấu ảo (dùng lại phần giải đấu của TiFa).

## Nguồn

- Khối ThingCore: gói `cobot-core` và `shared/localize.ts` của ThingBlock nhánh `develop` commit `8a4fb7e` — AGPL-3.0.
- Khối lệnh, bộ sinh mã và bo ThingBot ảo: ThingBlock (`ThingEdu/thingblock-editor`, commit `866ff1cc8`) — AGPL-3.0 /
  Apache-2.0, như TiFa (xem `NGUON.md` ở gốc kho).
- Luật chơi: Robot for Good 2026–27 "Health Emergencies" (ITU + WHO, rulebook V7) — TiGO tóm tắt bằng lời riêng, không
  chép văn bản; toạ độ sân là ước lượng.
- Vật lý 2D, robot mẫu, bài học: viết mới cho TiGO.
