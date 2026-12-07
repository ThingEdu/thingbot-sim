# Giả lập sân Lab ThingEdu Maker Việt — đặc tả

Ngày 06/12/2026. Anh chốt: viết đặc tả trước, số đo điền sau. Robot ở Lab là **Cobot**, nên làm trên **TiGO** (anh chốt 06/12). Mọi chỗ ghi **[đo]** là số chưa có, chờ phiếu đo ở §6.
Chỗ ghi *(em chọn)* là con số hoặc lựa chọn Claude tự đặt, anh chưa duyệt.

## 1. Mục đích

- Học sinh tập ở nhà hoặc phòng máy trên một sân ảo giống sân thật ở Lab. Chương trình chạy đạt trên sân ảo thì mang
  sang robot thật ở Lab chạy được, chỉ cần chỉnh nhẹ.
- Sân Lab trở thành một "sân" dùng được cho gói nhiệm vụ, Thử thách bí mật và Thử thách tháng (đặc tả 19/11), không
  chỉ cho sân FANROC.
- Thêm sân mới sau này (sân Lab thứ hai, sân đối tác) chỉ là thêm một tệp dữ liệu, không viết mã.

## 2. Hiện trạng (kiểm 06/12)

- Chưa có sân Lab ở nhánh nào của `ThingEdu/thingbot-sim`.
- TiFa (`feat/fanroc`, 0.9.3): một sân FANROC, hằng số viết cứng trong `src/fanroc/layout.ts`.
- TiGO (`tigo`, 0.2.0): 5 sân khai báo bằng dữ liệu `Arena` trong `src/tigo/field.ts`. Mỗi sân gồm kích thước, lưới,
  vùng dán, băng keo đen, vật cản hình chữ nhật và tư thế xuất phát. Đơn vị mm, gốc góc trên trái, +y về phía vùng
  xuất phát. Vật trên sân (mẫu, hộp, dầm) nằm riêng trong `world.ts`.

## 3. Hướng làm

Một định dạng sân chung, gọi là **`FieldDef`**, lưu thành tệp `.san.json`. Nó là bản mở rộng của `Arena` của TiGO,
nên TiGO đọc được ngay. TiFa đọc nó khi làm đợt 4 "Sân riêng" của đặc tả gói nhiệm vụ. Sân Lab là `FieldDef` đầu tiên.

Làm trên TiGO (anh chốt 06/12: robot ở Lab là Cobot, đúng robot TiGO giả lập theo `makerviet/cobot-arduino`). Sân TiGO
đã là dữ liệu và có sẵn vẽ 2D, 3D, cảm biến dò line, siêu âm. TiFa (ThingBot FANROC) chỉ đọc `FieldDef` ở L3, khi cần
đưa sân Lab vào gói nhiệm vụ.

## 4. Định dạng `FieldDef`

Đã dựng khung ngày 06/12 (nhánh `feat/tigo-san-json`, tệp `src/tigo/san.ts`, ví dụ `src/tigo/san/vi-du.san.json`).

```ts
interface FieldDef {
  format: 'tigo-san/1'
  id: string                 // 'lab-mv-1': chữ thường không dấu, số, gạch ngang; không trùng sân dựng sẵn
  name: string               // 'Sân Lab Maker Việt số 1'
  version: number            // số nguyên ≥ 1, tăng mỗi lần sửa số đo
  w: number; h: number       // mm, mặt sân trong tường, 200–5000
  floor: {
    color: string            // '#rrggbb'
    ir: number | null        // số dò line trên nền (0–4095); null = chưa đo, dùng 3400
    friction: number | null  // ma sát bánh–sàn; null = chưa đo; chưa dùng trong mô phỏng (L2)
  }
  grid: number               // ô lưới vẽ trên sàn, 0 = không
  zones: { id; name; rect: {x,y,w,h}; fill: '#rrggbb'; tape?: boolean }[]
  tapes: { points: {x,y}[]; closed?: boolean; width: number }[]
  walls: { rect: {x,y,w,h}; height: number }[]     // height chỉ để vẽ 3D; robot và siêu âm chặn theo rect
  items: { id; kind: 'box'|'cyl'|'ball'; x; y; size: [dài, rộng, cao]; mass: number | null; color }[]
  starts: { x; y; deg }[]    // deg: 0 = mũi xe hướng lên, dương = theo chiều kim đồng hồ
  variants?: { target: string; dx: [min,max]; dy: [min,max]; ddeg?: [min,max] }[]  // target = id vật hoặc 'start:0'
  source: string             // 'phiếu đo 12/12, anh X đo'
}
```

- Số chưa đo ghi `null`: sân vẫn nạp được, kèm cảnh báo "chưa đo".
- Trong bản đầu, mặt sân phẳng. Dốc, bậc, thang như FANROC nằm ngoài định dạng này (§9).
- Mô phỏng coi mọi vật là hình tròn, bán kính bằng nửa cạnh lớn của đáy.
- Kiểm tệp khi nạp, báo lỗi theo đường dẫn trường (vd. `walls[0].rect: nằm ra ngoài sân`): vùng, vạch, tường, vật nằm
  trong sân; vật và tư thế xuất phát không đè tường; id vật không trùng; `variants` trỏ đúng vật; không nạp bản số đo
  cũ hơn bản đang có.

## 5. Hiển thị và cách dùng

- TiGO: sân Lab hiện trong danh sách chọn sân, cạnh 5 sân sẵn có. Có bản đồ 2D và 3D như các sân khác.
- Nhãn trên sân ghi tên và `version`, để khi robot thật chạy lệch, giáo viên biết đang so với bản số đo nào.
- Gói nhiệm vụ trỏ tới sân bằng `id` + `version`; gói soạn trên sân bản cũ vẫn chạy trên đúng bản đó.

## 6. Phiếu đo sân (cần từ Lab)

Một người ở Lab đo và chụp, khoảng 30 phút *(em ước)*. Mỗi sân một phiếu.

| Mục | Cần gì | Dụng cụ |
|---|---|---|
| Kích thước mặt sân | Dài × rộng phía trong tường, mm | Thước cuộn |
| Tường bao | Cao, dày, vật liệu, màu | Thước |
| Nền | Vật liệu (bạt in, ván, thảm, xốp EVA), màu | Ảnh |
| Vạch đen | Đường đi của từng vạch, bề rộng băng keo | Ảnh chụp thẳng từ trên + thước |
| Vùng màu | Vị trí, kích thước, màu từng vùng | Như trên |
| Vật cản cố định | Vị trí, kích thước, chiều cao | Thước |
| Vật di chuyển | Loại, kích thước, khối lượng, vị trí đặt đầu bài | Thước, cân |
| Vị trí xuất phát | Toạ độ và hướng robot | Thước |
| Cảm biến trên sân thật | Giá trị dò line trên nền, trên vạch, trên từng vùng màu | Robot thật, in số ra màn hình |
| Robot dùng ở Lab | Loại (ThingBot, Cobot…), bánh, cảm biến gắn ở đâu | Ảnh |

Tốt nhất là có bản vẽ hoặc tệp in của tấm sân; khi đó chỉ cần đo phần tường, vật và cảm biến.

## 7. Độ khớp thật – ảo

Sân ảo chỉ có ích khi robot ảo và robot thật đi gần như nhau trên sân đó. Ba bài đối chiếu *(em chọn)*, chạy cùng một
chương trình trên robot thật ở Lab và trên sân ảo, mỗi bài 5 lần:

| Bài | Đo gì | Ngưỡng đạt *(em chọn)* |
|---|---|---|
| Đi thẳng 1 m theo thời gian | Quãng đi được | Lệch ≤ 5 % |
| Quay tại chỗ 90° | Góc quay | Lệch ≤ 10° |
| Dò line một vòng | Có hết vòng không, thời gian | Cả hai hết vòng, thời gian lệch ≤ 15 % |

- Lệch quá ngưỡng thì chỉnh `floor.friction`, `ir` và thông số robot, không chỉnh luật chấm.
- Kết quả đối chiếu ghi vào `source` của tệp sân, kèm ngày đo.

## 8. Biến thể ẩn

Quyết định 9 (22/11) chấm Thử thách bí mật trên các biến thể sân ẩn, giống nhau cho mọi đội. Với sân Lab, mỗi
`VariantRule` cho phép một vật hoặc một tư thế xuất phát dịch trong khoảng `dx`, `dy`, `dth`. Máy chấm sinh biến thể từ
`gradeSeeds` của nhiệm vụ. Người soạn đề chọn vật nào được dịch; tường và vạch không dịch, vì sân thật ở Lab không đổi
được giữa các lượt.

## 9. Không làm trong bản này

- Địa hình: dốc, bậc, thang, sân nhiều tầng. Cần hình 3D và vật lý riêng như sân FANROC.
- Dựng sân từ ảnh chụp tự động. Bản đầu nhập tay từ phiếu đo.
- Trình vẽ sân trong app. Sửa tệp `.san.json` bằng tay hoặc nhờ Claude.
- Camera, nhận dạng màu bằng camera.

## 10. Thứ tự làm

| Đợt | Nội dung | Xong khi |
|---|---|---|
| L1 | `FieldDef` + kiểm tệp + TiGO đọc `.san.json` (**khung xong 06/12**); sân Lab dựng từ phiếu đo (chờ số đo) | Sân Lab hiện trong TiGO, đo trên sân ảo khớp phiếu đo |
| L2 | Ba bài đối chiếu thật – ảo, chỉnh thông số | Cả ba bài đạt ngưỡng §7 |
| L3 | TiFa đọc `FieldDef` (gộp vào đợt 4 "Sân riêng" của đặc tả gói nhiệm vụ) | Một gói nhiệm vụ TiFa chạy trên sân Lab |
| L4 | `VariantRule` + sinh biến thể từ `gradeSeeds` | Bài giải viết cứng toạ độ trượt ít nhất một biến thể |

L1 bắt đầu được khi có phiếu đo của một sân. L2 cần một buổi ở Lab có robot thật.

## 11. Còn mở

- Lab có mấy sân, có giống nhau không, sân nằm ở cơ sở nào.
- Cobot ở Lab có cùng cấu hình (bánh, vị trí cảm biến) với các robot mẫu trong TiGO không; nếu khác, thêm một robot
  mẫu "Cobot Lab" ở L1.
- Các con số em chọn: 3 bài đối chiếu, ngưỡng 5 % / 10° / 15 %, 30 phút đo.
