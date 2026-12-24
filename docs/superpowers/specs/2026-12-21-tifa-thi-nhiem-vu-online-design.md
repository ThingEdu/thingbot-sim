# TiFa 0.9.9: Thi nhiệm vụ online (lập trình + lái tay kiểu Skill Challenge)

Ngày 21/12/2026 · Trạng thái: ĐÃ DUYỆT (anh Tuấn 21/12, cả 11 điểm em chọn) · Kho: ThingEdu/thingbot-sim (máy trạm, trang web) + ThingEdu/tifa-server (máy chủ, PRIVATE)

## 1. Vì sao

Anh Tuấn (20/12): bản phát hành tới dùng để tổ chức **thi nhiệm vụ online**. Các trường thi cùng lúc trên TiFa, đề bí mật,
Ban tổ chức (BTC) ở máy chủ TiFa bấm Bắt đầu cho mọi đội cùng tính giờ, bảng xếp hạng trực tiếp hiện điểm từng nhiệm vụ và
trạng thái từng đội, giống bảng của bên FTC UrSim. Mỗi đề bí mật cho ra một sân khác nhau. 21/12 anh thêm: có cả **nhiệm vụ
lái tay kiểu Skill Challenge của FGC**, mỗi đội **3 lượt, mỗi lượt 3 phút làm liên tục**.

Thành công là: một buổi thi thật ở một khu vực (vài chục đội, nhiều trường, mỗi đội một máy ở trường mình) chạy trọn từ đấu
thử tới hết giờ, không lộ đề trước giờ, không đội nào mất điểm vì mạng chập chờn, và bảng xếp hạng cuối đúng để BTC công bố.

## 2. Lời anh Tuấn (đã chốt)

| Việc | Đã chốt |
|---|---|
| Thể thức phần lập trình (trả lời "A") | BTC bấm Bắt đầu, đề mở cùng lúc ở mọi máy, đếm ngược theo giờ máy chủ. Đội lập trình và chạy bao nhiêu lần cũng được; máy trạm chấm từng lần, gửi điểm, số sao, chương trình và giây đạt. Mỗi nhiệm vụ giữ lần tốt nhất; tổng = cộng các lần tốt nhất. Hết giờ khoá máy. Máy chủ giữ chương trình để chấm lại |
| Người soạn đề | "Maker ThingEdu soạn đề bí mật" — chỉ đội Maker ThingEdu, các trường không soạn |
| Đội | BTC đăng ký trước đội theo khu vực, mỗi đội gắn một tài khoản mentor; một mentor giữ được nhiều đội. Có **đấu thử** trước lượt thật |
| Lái tay | Có, kiểu Skill Challenge FGC: **3 lượt, mỗi lượt 3 phút làm liên tục** các nhiệm vụ |
| Chốt phần còn lại | 21/12 anh giao: "bàn xong gửi email tôi" — các mục đánh dấu *(em chọn)* dưới đây là quyết định của em, anh sửa được khi duyệt |

## 3. Mục tiêu, không làm, không được xảy ra

**Mục tiêu**
- Một **lượt thi** gồm phần lập trình và phần lái tay, chung một đồng hồ do BTC bấm.
- Đề bí mật do Maker ThingEdu soạn; mỗi đề gắn **mã sân**, cùng lượt thi mọi đội chung một sân.
- Bảng xếp hạng trực tiếp trên web cho BTC, mentor và người xem.
- Đấu thử với đề công khai trước lượt thật, có bảng riêng không tính điểm.

**Không làm ở 0.9.9**
- Trường tự soạn đề. Chấm có người giám sát qua camera. Kết quả thi nhiệm vụ không cộng vào giải đấu ảo.
- Chấm lại tự động trên máy chủ ngay khi nhận (để giai đoạn 2, mục 9).
- Soạn mẫu nhiệm vụ mới bằng giao diện: mẫu nhiệm vụ nằm trong mã, có kiểm thử.

**Không được xảy ra (dù chạy "đúng")**
- Đề hoặc mã sân lộ ra máy trạm trước khi BTC bấm Bắt đầu.
- Đề không làm được: mỗi phương án sân phải có lời giải mẫu đạt ⭐⭐⭐ đã chạy thử.
- Đội mất kết quả vì rớt mạng vài giây hay vài phút.
- Hai máy cùng thi cho một đội mà không ai biết.

## 4. Cách làm (các phương án đã cân)

1. **Thêm mô-đun "thi" vào tifa-server + màn thi trong TiFa desktop** *(em chọn)*. Dùng lại đăng nhập Thing Notebook, mã
   máy `tifa.maMay`, kho tệp JSON có nhật ký (`kho.mjs`), luồng xem trực tiếp SSE và hàng chờ gửi lại của giải đấu ảo,
   bộ chấm `grade()` thuần của 12 nhiệm vụ. Ít mã mới, cùng cách triển khai trên 202.
2. Dùng phòng WebSocket của thi online làm trạm chuyển, máy BTC giữ bảng điểm. Bỏ: máy BTC rớt mạng là cả buổi thi hỏng,
   và đề phải đi qua máy BTC.
3. Dịch vụ riêng ngoài tifa-server. Bỏ: thêm đăng nhập, thêm máy, không lợi gì ở quy mô vài trăm đội.

## 5. Mô hình

### 5.1 Đề (Thử thách)

```
ThuThach { id, ten, phut (vd. 40), dauThu: boolean,
  lapTrinh: { mau, diem: [⭐, ⭐⭐, ⭐⭐⭐] }[]          // phần lập trình
  laiTay:   { viec: { mau, diem }[], phutLuot: 3, soLuot: 3 }   // phần lái tay
  maSan?:   number  }                                 // bốc khi BTC bấm Bắt đầu, xem 5.3
```

- `mau` là tên **mẫu nhiệm vụ**. Bản thử 20/12 (bỏ đi, chỉ để tham khảo: scratchpad `spike-thu-thach/thu-thach.ts`, chưa vào
  kho nào) có 5 mẫu: tới đích, quay đầu, cắm cờ, dọn lửa, leo thang. Mẫu + mã sân ⇒ một `Mission` thật của TiFa (kiểu trong
  `missions/types.ts`), chấm bằng `grade()` có sẵn.
- **Mẫu nào ở phần nào** *(em chọn)*: phần lập trình dùng tới đích, quay đầu, leo thang (đã có lời giải chương trình ở
  nhiệm vụ 2–8, 11). Cắm cờ và dọn lửa hiện chỉ có bản lái tay (nhiệm vụ 9, 10) nên chỉ dùng ở phần lái tay. Muốn đưa chúng
  sang phần lập trình thì phải có lời giải chương trình đạt ⭐⭐⭐ trước.
- **Đề và kho phương án nằm ở máy chủ, không nằm trong app** *(em chọn)*: kho mã TiFa desktop là công khai, nên mẫu, kho
  phương án và lời giải mẫu để trong kho PRIVATE tifa-server. Khi BTC bấm Bắt đầu, máy chủ gửi xuống các `Mission` đã dựng
  sẵn (dữ liệu thuần, không kèm lời giải); app chỉ chấm. Kiểm thử lời giải mẫu chạy bằng một lệnh trong tifa-server gọi
  `headless.ts` của bản checkout thingbot-sim bên cạnh (giống `scripts/e2e-nhieu-host.mjs` dùng `../tifa-server`).
- **Kho phương án đã kiểm** *(em chọn, rút từ bản thử)*: mỗi mẫu có danh sách phương án cố định (vd. 6 điểm đích an toàn,
  5 góc quay, 4 núi cắm cờ, ngưỡng dọn lửa theo seed bóng). Mã sân chỉ **chọn** trong kho, không bốc số tự do. Mỗi phương
  án có lời giải mẫu (lập trình: chương trình khối; lái tay: chuỗi thao tác ghi sẵn) chạy trong kiểm thử đơn vị và phải
  đạt ⭐⭐⭐. Thêm phương án = thêm vào kho + lời giải mẫu, kiểm thử xanh mới phát hành.
- Leo Thang Cứu Hỏa hiện chỉ chấm thang đỏ: mọi vị trí xuất phát của đề đặt ở phía đỏ.

### 5.2 Người soạn đề

- Trang web `tifa.thing.io.vn/thi/` có khung **Soạn đề**, chỉ hiện cho tài khoản admin nằm trong danh sách `SOAN_DE`
  (biến môi trường trên 202, vd. tài khoản Maker ThingEdu) *(em chọn: admin BTC các vùng cũng là admin nên cần danh sách
  riêng)*.
- Soạn = đặt tên, thời gian, chọn mẫu cho phần lập trình (vd. 5 nhiệm vụ) và phần lái tay (vd. 3–4 việc), điền điểm.
  Xem trước được sân với một mã sân thử. Đề lưu trên máy chủ, **không có API nào trả đề cho máy trạm trước Bắt đầu**.
- BTC khu vực chỉ **chọn đề** cho lượt thi của mình, không xem được nội dung đề trước giờ *(em chọn)*. Người soạn thấy hết.

### 5.3 Lượt thi

- BTC (admin) tạo lượt thi: tên, khu vực, đề, danh sách đội (dán `Tên đội; Trường; Tỉnh; tài khoản mentor`, giống giải đấu
  ảo). Mỗi lượt thi thật có một lượt **đấu thử** đi kèm, dùng đề đấu thử công khai 5–10 phút.
- Trạng thái: `cho` (phòng chờ) → `dangThi` (BTC bấm Bắt đầu) → `het` (hết giờ, khoá) → `congBo` (BTC bấm Công bố).
- Bấm Bắt đầu: máy chủ bốc **mã sân** (ngẫu nhiên, ghi nhật ký), đặt `batDau` = giờ máy chủ, `ketThuc` = batDau + phut.
  Đề + mã sân gửi xuống máy trạm cùng lúc qua luồng của lượt thi.
- BTC có nút **Cộng giờ** cho sự cố chung (mất điện khu vực…) *(em chọn: thêm, vì thi thật sẽ cần)*: chỉ dời `ketThuc` và
  đồng hồ mọi máy; không đóng băng lần chạy hay lượt lái đang dở. Không có "tạm dừng" ở 0.9.9.

### 5.4 Máy trạm của đội (TiFa desktop 0.9.9)

1. Màn chính › **Thi nhiệm vụ** › đăng nhập tài khoản mentor (Thing Notebook).
2. Chọn khu vực / lượt thi › danh sách **chỉ các đội của mentor này** › chọn đội › vào phòng chờ.
3. Một đội một máy. Đội đã có máy giữ thì màn báo "Đội đang thi ở máy khác" và có nút **Nhận đội về máy này** (bấm hai lần,
   giống "Nhận bảng"). Máy cũ thôi gửi được kết quả.
4. Mentor nhiều đội: lúc đăng nhập, máy chủ đếm số đội của mentor trong các lượt thi chưa công bố; tài khoản mở cùng lúc
   tối đa **số đó, ít nhất 1, không quá 5 máy**, theo mã máy *(em chọn)*. Mentor không có đội trong lượt thi nào vẫn một
   máy như hiện nay, nên giải đấu ảo và thi online không đổi.
5. Phòng chờ hiện đồng hồ đếm tới giờ thi (nếu BTC đặt giờ) và "Chờ Ban tổ chức bấm Bắt đầu". Đề chưa có trên máy.
6. Khi bắt đầu: màn thi có hai thẻ **Lập trình** và **Lái tay**, đồng hồ chung (giờ máy chủ, máy trạm tự tính lệch giờ).

### 5.5 Phần lập trình

- Mỗi nhiệm vụ một thẻ như màn Nhiệm vụ hiện nay (Mục tiêu, THỬ THÁCH ⭐/⭐⭐/⭐⭐⭐, khung Khối, ▶ Chạy, Chấm).
- Chạy bao nhiêu lần cũng được. Mỗi lần chấm xong máy trạm gửi: nhiệm vụ, số sao, điểm, chương trình (JSON khối),
  `giay` = giây kể từ `batDau` (theo giờ máy chủ). Máy chủ giữ mọi lần, bảng tính lần tốt nhất.
- Lần chạy bấm ▶ trước `ketThuc` được chấm trọn (tối đa `maxTime` của nhiệm vụ, ≤ 60 s); bấm sau `ketThuc` thì không chạy.

### 5.6 Phần lái tay (Skill Challenge)

- 3 lượt, mỗi lượt 3 phút **liên tục**. Đội tự chọn lúc dùng lượt trong giờ thi *(em chọn; cách kia là BTC bấm đợt lái chung
  cho cả lượt thi)*. Bấm "Bắt đầu lượt lái" thì không huỷ được; còn dưới 3 phút thì lượt bị cắt ở `ketThuc`.
- Mỗi lượt: sân đặt lại về trạng thái đầu (cùng mã sân), robot ở chỗ xuất phát, lái bằng bàn phím hoặc tay cầm.
- **Một robot cho cả phần lái tay, do đề chọn** *(em chọn)*: Mẫu Maker hoặc Xe Cắm Cờ. Việc trong đề phải hợp robot đó
  (Xe Cắm Cờ: cắm cờ; Mẫu Maker: dọn lửa, leo thang). Chương trình lái là chương trình TeleOp mẫu cố định của robot
  (`TELEOP` / `TELEOP_CO`), đội không sửa được, nên bản ghi thao tác chỉ cần phím / tay cầm.
- Các **việc** của phần lái tay (vd. dọn Khu Chữa Cháy còn ≤ n bóng, cắm cờ Núi X, leo thang tới mức Nước, về khu xuất phát)
  làm theo **thứ tự nào cũng được**, mỗi việc tính **một lần**, điểm cố định trong đề. Máy trạm kiểm từng việc liên tục
  (dùng các `Goal` có sẵn) và ghi giây hoàn thành.
- **Lúc nào một việc được tính** *(em chọn)*: đa số việc tính ngay lúc điều kiện đúng lần đầu và giữ luôn (dọn lửa: lúc
  Khu Chữa Cháy xuống ≤ n bóng, bóng lăn lại sau không trừ; cắm cờ: sự kiện cắm cờ). Riêng **leo thang** và **về khu xuất
  phát** chấm lúc hết lượt hoặc lúc đội bấm "Xong lượt" (phải còn treo / còn đứng trong khu), giống phần cuối trận FanRoc;
  "về khu xuất phát" chỉ tính khi đã xong ít nhất một việc khác. Giây hoàn thành của hai việc này là lúc kết thúc lượt.
- Điểm lượt = tổng điểm các việc xong. Lấy **lượt tốt nhất**; bằng điểm thì lượt có giây hoàn thành việc cuối sớm hơn hơn.
- Máy trạm gửi lên mỗi lượt: điểm, danh sách việc + giây, và **bản ghi thao tác** (phím/tay cầm theo bước mô phỏng) kèm ảnh
  chụp trạng thái robot mỗi giây, để BTC phát lại khi khiếu nại.

### 5.7 Bảng xếp hạng trực tiếp

```
 Lượt thi: Khu vực Bắc · Đội Cứu Hỏa Làng Maker            ⏱ 23:41 còn lại      ● trực tiếp
 Hạng  Đội (Trường)          NV1   NV2   NV3   NV4   NV5 │ Lái tay   │ Tổng │ Trạng thái
  1    Rồng Lửa (THCS A)    40⭐⭐⭐ 15⭐⭐ 60⭐⭐⭐  –    20⭐ │ 85 (2/3)  │ 220  │ đang lái
  2    Sao Mai (THCS B)     40⭐⭐⭐ 20⭐⭐⭐ 30⭐   30⭐⭐ –   │ 70 (1/3)  │ 190  │ đang lập trình
  …                                                                          mất kết nối 0:42
```

- Tổng = cộng điểm tốt nhất từng nhiệm vụ lập trình + điểm lượt lái tốt nhất. Bằng tổng: đội đạt tổng đó **sớm hơn** xếp trên.
- Trạng thái theo nhịp máy trạm gửi mỗi 5 s: đang lập trình / đang chạy / đang lái (lượt k) / xong / mất kết nối (quá 20 s).
- BTC thấy thêm: đội có mặt / vắng / máy nào giữ đội. Cập nhật qua SSE như trang giải. Không hiện email ai.
- **Xem bảng không cần đăng nhập** *(em chọn)*: mỗi lượt thi có đường dẫn xem công khai khó đoán (như mã giải), chỉ đọc.
  Nhờ vậy mentor xem trên điện thoại không đá máy trạm của đội ra. Bảng chỉ hiện nội dung đề (tên nhiệm vụ) sau Bắt đầu.

### 5.8 Mạng và giờ

- Mọi thời điểm tính theo giờ máy chủ; máy trạm đo lệch giờ khi vào phòng và mỗi lần nhịp.
- Mất mạng: máy trạm vẫn thi tiếp, kết quả xếp hàng trong máy, tự gửi lại khi có mạng (như `giai/hang-cho.ts`). Máy chủ
  nhận kết quả đến muộn nếu `giay` của nó trước `ketThuc` và gửi trước khi BTC bấm Công bố.
- Gửi trùng (gửi lại) không tạo lần chạy mới: mỗi lần chạy có mã duy nhất do máy trạm sinh.

## 6. Đấu thử

- Đề đấu thử công khai (đội xem trước được), 5–10 phút, 2 nhiệm vụ lập trình + lái tay 1 lượt 1 phút *(em chọn)*.
- Chạy y hệt lượt thật (phòng chờ, BTC bấm Bắt đầu, bảng trực tiếp riêng) để đội và BTC kiểm máy, mạng, tay cầm.
- BTC xem được đội nào đã vào phòng, đội nào vắng, trước lượt thật.

## 7. Phần thuộc máy chủ (tifa-server)

- Mô-đun mới `thi.mjs` (thuần, có kiểm thử như `giai.mjs`): đề, lượt thi, nhận kết quả, xếp hạng, khoá giờ, quyền.
- API dưới `/api/thi/…`, kho riêng `THI_DIR`, SSE riêng cho bảng. Đề nằm ở tệp riêng, không bao giờ nằm trong bản công khai
  của lượt thi trước `dangThi`.
- Quyền: soạn đề = admin trong `SOAN_DE`; tạo lượt thi / Bắt đầu / Công bố = admin; gửi kết quả = mentor của đúng đội, đúng
  máy đang giữ đội; xem = mentor/admin.
- Giới hạn: tối đa 200 đội một lượt thi; tối đa 2 000 lần chạy một đội (chặn gửi tràn); chương trình ≤ 256 KB; bản ghi lái
  ≤ 1 MB một lượt.

## 8. Phát hành

- TiFa desktop **0.9.9** (máy trạm phải cùng bản; máy chủ từ chối bản cũ hơn khi vào lượt thi) + tifa-server mới trên 202.
- Tài liệu Word: thêm mục "Thi nhiệm vụ online" cho BTC, mentor, học sinh; email cho anh như bản 0.9.8.
- Trước khi phát hành: một buổi chạy thử thật với ít nhất 3 máy ở 2 mạng khác nhau, đấu thử rồi lượt thật.

## 9. Giai đoạn 2 (không làm ở 0.9.9)

- Chấm lại trên máy chủ: chạy lại chương trình đã lưu bằng `headless.ts` trên 202 (lệnh cho BTC) để đối chiếu điểm máy trạm.
- Phát lại lượt lái trên trang web từ bản ghi thao tác.
- Giao diện soạn mẫu nhiệm vụ mới.

## 10. Để người làm tự quyết

- Tên tệp, tên API cụ thể, cách chia màn hình máy trạm, màu bảng.
- Cách đo lệch giờ, nhịp gửi cụ thể (giữ quanh 5 s / 20 s).
- Định dạng bản ghi thao tác, miễn là phát lại được hoặc ít nhất đối chiếu được bằng ảnh chụp mỗi giây. Nếu mô phỏng không
  tất định khi phát lại thao tác, giữ ảnh chụp trạng thái làm bằng chứng và ghi rõ trong tài liệu.
- Điểm mặc định gợi ý trong khung soạn đề (bản thử dùng 20/30/40, 10/15/20, 30/45/60…).
