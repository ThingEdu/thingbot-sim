# TiFa — Workshop cơ cấu («Thiết kế»): thiết kế

Ngày: 27/12/2026 · Trạng thái: **anh Tuấn duyệt 27/12** (kèm 3 bổ sung §8) · Kho: ThingEdu/thingbot-sim (công khai), nhánh feat/fanroc; máy chủ ThingEdu/tifa-server (riêng), nhánh main

## 1. Ý định

Anh Tuấn (26–27/12): thêm phần **Thiết kế** vào TiFa, làm giống «Workshop cơ khí» bên mô phỏng FTC (UrSim Tre Việt,
`~/Ai-Code/UrSim-rev/docs/workshop/WORKSHOP_SPEC.md`), để thí sinh làm quen cơ cấu robot trước khi in và lắp thật.
Anh chốt:

- Workshop **để học sinh hiểu cơ cấu**. Robot / module ghép trong Workshop **không** mang ra sân thi.
- Nguồn là bộ **10 module cơ cấu FanRoc** (bản 3D Builds «Bộ 10 module cơ cấu FanRoc»,
  claude.ai/artifact/Gvo62t1LjSHgW7kn9mDkjL, phiên bản 1798321043-76dc): mỗi module quay bằng tay, in 3D được.
- **Cách A**: dùng đúng hình chi tiết từ bản 3D (chi tiết học sinh sẽ in), không vẽ lại bằng khối.
- Code để **công khai**, nhưng **chỉ bản web chạy trên máy chủ TiFa (tifa.thing.io.vn)** hiện ô Workshop. Bộ
  cài desktop và bản mở từ tệp / máy chủ tĩnh khác không hiện.

Thành công khi: một học sinh lớp 7–9 mở một module, tự tách rời, ghép lại và quay tay quay để thấy cơ cấu chạy, rồi
trả lời được câu hỏi của nhiệm vụ module đó, không cần mentor chỉ, trong khoảng 15 phút.

## 2. Mục tiêu / không làm / không được

**Mục tiêu**

1. Thư viện 10 module, xếp theo việc trên sân: Đu xà (1 Tời cóc kéo móc, 2 Móc tự khoá), Thu bóng (3 Con lăn dây chun,
   4 Phễu cửa một chiều, 5 Mâm xoay ba ngăn), Thả bóng (6 Thùng lật, 7 Trống nhả từng quả, 8 Thang thanh răng), Cờ
   (9 Kẹp bánh răng, 10 Tay bốn thanh).
2. Bốn chế độ cho mỗi module, theo vòng «Rã – Ghép – Chạy» của FTC:
   - **Xem**: xoay / phóng / kéo, bấm một chi tiết thấy tên, vật liệu, số lượng; ẩn / hiện chi tiết.
   - **Rã**: thanh trượt tách rời (exploded view), bảng chi tiết (BOM: tên, số lượng, vật liệu PLA / PETG, vít M3…).
   - **Ghép**: các chi tiết nằm rời trên bàn; học sinh chọn đúng chi tiết tiếp theo theo thứ tự lắp, chi tiết bay về chỗ;
     chọn sai thì báo bằng lời vì sao (ví dụ «phải lắp trục trước khi gắn tay quay»).
   - **Chạy**: kéo tay quay (hoặc thanh trượt góc quay); các khớp chạy theo: quay, trượt, ăn khớp bánh răng – thanh
     răng, cóc một chiều, cửa một chiều. Hiện số đo sống: góc, độ nâng (mm), tỉ số truyền.
3. **10 nhiệm vụ**, mỗi module một nhiệm vụ: một câu hỏi lớn, vài bước làm, kiểm tra tự động (đã rã hết, đã ghép đúng,
   đã quay tới mức, chọn đúng câu trả lời), gợi ý. Khai báo bằng tệp dữ liệu, thêm nhiệm vụ không sửa code.
4. Ghi tiến độ (nhiệm vụ đã đạt) trong trình duyệt của máy đang dùng.
5. Ghi nguồn: bản thiết kế 10 module của ThingEdu (anh Tuấn), dựng bằng Claude 3D Builds; thêm vào `NGUON.md`.

**Không làm (bản này)**

- Không tự ghép robot từ module để mang ra sân, không Cook robot, không chỉnh tham số module, không bài chạy thử có vật
  lý, không không lưu tiến độ lên máy chủ, không 7 robot mẫu mới (làm ở thiết kế riêng sau).
- Không trình vẽ CAD.

**Không được**

- Hình trong Workshop khác chi tiết sẽ in (sai tỉ lệ, thiếu chi tiết) — học sinh sẽ không nhận ra khi cầm bản in.
- Làm chậm phần thi đấu: tài nguyên Workshop chỉ tải khi mở Workshop.
- Hiện Workshop trong bộ cài desktop.
- Hiểu nhầm module 1–2 là cỡ thật trên sân: chúng là cỡ học, chưa với tới xà 657 mm — ghi rõ trên màn.

## 3. Ràng buộc

- Client Vite/TS + three.js như phần còn lại của TiFa; không thêm gói npm nặng (đọc GLB dùng `GLTFLoader` có sẵn trong
  three/examples).
- Mở được trên laptop / Chromebook phổ thông: mục tiêu ≥ 30 khung hình/giây với một module.
- Tổng hình 10 module sau nén ≤ khoảng 1,5 MB, tải theo từng module.
- Điều kiện hiện ô: không chạy trong Tauri **và** `location.host === 'tifa.thing.io.vn'`; thêm `?workshop=1` để thử
  (e2e / máy dev). Cách dò máy chủ dùng lại `mayChu()` trong `src/fanroc/giai/api.ts`.
- Trang trên máy chủ TiFa đã nằm sau đăng nhập TiFa; Workshop không thêm đăng nhập riêng.
- Tiếng Việt, câu ngắn, hợp lứa tuổi.

## 4. Các cách đã cân nhắc

| Cách | Mô tả | Được | Mất |
|---|---|---|---|
| **A (anh chọn)** | Xuất hình từng chi tiết từ bản 3D, khớp nối lấy từ tệp lắp ráp của bản 3D | Đúng chi tiết sẽ in | Phải xuất / nén hình, ghi nguồn; nặng hơn |
| B | Vẽ lại bằng khối three.js như robot TiFa / Workshop FTC | Nhẹ, nhanh | Hình khác chi tiết thật |
| C | Nhúng trang 3D Builds | Không phải làm hình | Cần đăng nhập Claude, học sinh không mở được — loại |

## 5. Cách làm (phần đã chốt)

### 5.1 Hình chi tiết

- Bản 3D có 52 lưới chi tiết (`project/design.mesh.txt`, định dạng riêng) và tệp lắp ráp `m01.asm.txt` … `m10.asm.txt`
  (Partdown: `use`, `joint revolute / slider / fixed`, `fit threaded`, giới hạn góc, khung toạ độ `frame`).
- Xuất từng chi tiết ra STL bằng công cụ dòng lệnh của loại 3D Builds (Share › Export có STEP / STL / 3MF), một lần, ở
  máy dev; ghi cách làm vào `scripts/workshop/README.md`. Script chuyển STL → một tệp GLB mỗi module (gộp đỉnh, giảm
  tam giác nếu cần, giữ đúng kích thước mm), để ở `public/workshop/` và chép vào `dist-game/` (thêm vào `GAME_PUBLIC`
  của `vite.game.config.ts`).
- Tệp GLB được commit vào kho (tài nguyên, không sinh lúc build).
- **Việc đầu tiên là thử xuất (spike)** [quyết định của em]: tệp của bản 3D lấy bằng công cụ artifact (`list_files` /
  `read_file` slug 80fbe6d5-0aac-4d2b-955e-731752f16503, thư mục `project/`); công cụ dòng lệnh `artifact-type/cli.mjs`
  của loại 3D Builds cần Node 22+ và các tệp `artifact-type/` theo hướng dẫn `SKILL.md` của loại đó. Xuất mỗi chi tiết ở
  **tư thế đã lắp** (toạ độ lắp ráp, đơn vị mm), nên vị trí lắp lấy thẳng từ hình, không gõ tay. Trục khớp và giới hạn
  lấy bằng script từ khung `frame` và `joint` trong tệp `.asm`. Nếu không xuất được bằng dòng lệnh thì dừng và nhờ anh
  bấm Share › Export (STL) trên trang 3D cho từng module.

### 5.2 Dữ liệu module

Thư mục mới `src/fanroc/co-cau/` (khác `ui/workshop.ts` — đó là «Xưởng lập trình» khối lệnh, giữ nguyên).

Mỗi module một tệp `src/fanroc/co-cau/data/mNN.json`, viết tay theo tệp `.asm` của bản 3D:

- `parts`: id, tên tiếng Việt, tên lưới trong GLB, vật liệu, số lượng, vị trí lắp, hướng tách khi rã.
- `order`: thứ tự lắp cho chế độ Ghép, kèm lời giải thích khi chọn sai.
- `joints`: kiểu (quay / trượt / cố định), trục, giới hạn (vd Thùng lật 0–115°), và **quan hệ truyền động** từ tay quay
  (bánh răng – thanh răng: độ nâng = góc × bán kính vòng chia; cóc: chỉ quay một chiều, nhả bằng chốt).
- `readouts`: số đo hiện khi Chạy.
- [quyết định của em] **Chạy là chuỗi động học, một đầu vào mỗi module**: tay quay (hoặc thanh trượt khi module không có
  tay quay, ví dụ đẩy bóng qua cửa một chiều ở module 4); không mô phỏng đàn hồi dây chun hay lò xo — cửa / lẫy về chỗ
  theo luật đơn giản; bóng di chuyển theo kịch bản của module. Một bộ giải khớp chung (quay, trượt, tỉ số truyền, cóc)
  cho cả 10 module, phần riêng của module chỉ là dữ liệu.
- [quyết định của em] Vít, đai ốc, trục, tay quay dùng chung cũng là chi tiết trong BOM và Ghép; các bản giống nhau (vd
  2 vít) gộp thành một bước Ghép. `fit threaded` không cần hoạt cảnh.
- [quyết định của em] `daRa` đạt khi thanh rã kéo hết; trạng thái Rã / Ghép giữ nguyên khi đổi chế độ trong cùng module.

### 5.3 Nhiệm vụ

`src/fanroc/co-cau/data/missions.json`, theo mẫu khai báo nhiệm vụ của Workshop FTC (§7), rút gọn: `id`, `module`,
`cauHoiLon`, `buoc[]`, `kiemTra[]` (kiểu `daRa`, `daGhep`, `quayToi {joint, giaTri}`, `chon {dapAn}`), `goiY[]`.
Câu chữ nhiệm vụ do người làm soạn nháp, anh Tuấn duyệt.

### 5.4 Giao diện

- Màn hình chính: thêm ô **Thiết kế** («Workshop cơ cấu: tháo, lắp, quay thử 10 module») khi đủ điều kiện §3; phím mũi
  tên vẫn đi được giữa các ô. Không đủ điều kiện thì lưới ô như hiện nay.
- Màn Workshop: cột trái danh sách 10 module theo 4 nhóm việc (dấu ✓ nhiệm vụ đã đạt); giữa là khung 3D; phải là thanh
  chế độ Xem / Rã / Ghép / Chạy và thẻ nhiệm vụ. Nút về màn hình chính.
- Mỗi lúc hiện không quá 6 công cụ (theo tiêu chí FTC).

### 5.5 Kiểm thử

- Phép thử đơn vị: đọc dữ liệu module (mọi `part` có lưới trong GLB, `order` đủ mọi chi tiết), quan hệ truyền động
  (góc → độ nâng), cóc một chiều, kiểm tra nhiệm vụ, điều kiện hiện ô.
- e2e (scripts/fanroc-e2e.mjs): mở `?workshop=1`, vào module 6, rã, ghép đúng thứ tự, quay tới 115°, nhiệm vụ đạt.
- Không có `?workshop=1` trên máy dev thì không thấy ô.

## 6. Để người làm tự quyết

- Định dạng nén GLB (meshopt / draco hay chỉ gộp đỉnh), mức giảm tam giác miễn nhìn không khác bản 3D.
- Bố cục chi tiết, màu nền, cách vẽ mũi tên chỉ hướng tách.
- Cách chọn chi tiết khi Ghép (bấm thẻ hay kéo thả), miễn dùng được bằng chuột và màn cảm ứng.
- Câu chữ nháp của 10 nhiệm vụ.

## 7. Việc ngoài thiết kế này

- 7 robot mẫu mới (Push bot, Mẫu 1–3, bộ ba Lính cứu hỏa / Người trồng rừng / Leo núi): thiết kế riêng.
- Chat FanRoc: thiết kế riêng.

## 8. Bổ sung anh Tuấn duyệt 27/12

### 8.1 Cần tài khoản mentor

Ô Thiết kế chỉ hiện khi đủ §3 **và** `GET /api/toi` trả 200 với `kind` là `mentor` hoặc `admin`. Gọi lỗi / 401 ⇒ không
hiện. `?workshop=1` (thử) bỏ qua kiểm tra máy chủ nhưng vẫn cần `/api/toi` hợp lệ, trừ khi kèm `&maychu=` trỏ máy chủ
giả của e2e.

### 8.2 Video dựng lại 7 robot mẫu

Trong Workshop có mục **«7 robot mẫu»**: thẻ cho Push bot, Mẫu 1 Thanh Hỏa, Mẫu 2, Mẫu 3, Lính cứu hỏa, Người trồng
rừng, Leo núi — tên, một câu «mạnh nhất ở», sức chứa, ghi chú lưu ý (theo Doc «Tổng hợp robot mẫu FanRoc: 7 robot và 10
module cơ cấu»), và nút **Xem video dựng lại**. Dữ liệu ở `src/fanroc/co-cau/data/robots7.json`, trường `video` là URL
(YouTube / Drive). Anh gửi link sau; trường trống thì nút ẩn và thẻ ghi «Video đang làm». Link mở tab mới.
Mỗi thẻ cũng ghi các module (1–10) mà robot đó dùng nếu Doc nêu; không nêu thì bỏ trống.

### 8.3 Hỏi Cú Mentor

Khung chat cạnh khung 3D: hỏi về **cách chế tạo** (in, lắp, vật liệu), **linh kiện phù hợp** (động cơ, servo, vít,
nhựa) và **giải thích cơ chế** của kết cấu đang xem.

- Máy chủ tifa-server thêm `POST /api/cu` (cần đăng nhập mentor / admin): nhận `{ cauHoi, module, chiTiet?, lichSu[] }`,
  ghép lời nhắc hệ thống ngắn (vai trò, ngữ cảnh module đang mở: tên, nhóm việc, chi tiết đang chọn, khớp; trả lời tiếng
  Việt ≤ khoảng 150 từ, hướng dẫn chứ không làm hộ, an toàn khi chế tạo) rồi gọi cổng Cú của ThingEdu mô hình
  `cu-mentor-fanroc`, `stream: true`, gửi `user: <tên mentor>` và User-Agent riêng. Trả về luồng chữ cho trình duyệt.
- Khoá cổng Cú ở biến môi trường `CU_KEY` (chỉ trên máy chủ, không vào kho), địa chỉ `CU_URL`. Thiếu `CU_KEY` ⇒ `/api/cu` trả 404 và
  giao diện ẩn khung chat. Không bao giờ gửi khoá xuống trình duyệt, không ghi khoá ra nhật ký.
- Giới hạn tại tifa-server: câu hỏi ≤ 600 ký tự, lịch sử ≤ 6 lượt, mỗi tài khoản 1 câu đang chạy + 6 câu/phút; cổng Cú
  trả 429 ⇒ «Cú đang bận, thử lại sau ít giây».
- Ghi nhật ký hỏi đáp (thời gian, tài khoản, module, câu hỏi, độ dài trả lời) vào tệp JSON-lines nếu đặt `CU_LOG`.
- Tạo khoá riêng cho TiFa ở cổng Cú và đặt vào biến môi trường trên máy chủ là việc lúc triển khai, **cần anh duyệt riêng**.
