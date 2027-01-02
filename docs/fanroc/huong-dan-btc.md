# TiFa cho Ban Tổ chức: hướng dẫn một ngày thi

Dành cho người điều hành giải FANROC thật bằng TiFa: nhập danh sách đội, sinh lịch, trọng tài chấm bằng điện thoại,
điểm lên màn chiếu, cuối ngày xuất Excel. Không cần internet, chỉ cần một Wi-Fi chung.

## 1. Trước ngày thi

1. **Máy BTC**: một laptop Windows hoặc macOS cài bản TiFa mới nhất. Cắm sạc, tắt chế độ ngủ.
2. **Wi-Fi**: mọi máy (máy BTC, điện thoại trọng tài, máy tính / TV chiếu) phải vào **cùng một mạng**. Đừng dùng Wi-Fi
   «khách» của trường hay của hội trường: nhiều nơi bật *cách ly thiết bị* (client isolation) nên điện thoại không thấy được
   máy BTC. Cách chắc ăn là mang theo một bộ phát Wi-Fi riêng (hoặc phát Wi-Fi từ chính laptop BTC) và để mọi máy nối vào đó.
3. **Cho phép mạng**: lần đầu mở màn Ban tổ chức, hệ điều hành hỏi cho phép TiFa nhận kết nối:
   - Windows: hộp «Windows Defender Firewall» ⇒ bấm **Cho phép truy cập** (tích cả mạng riêng tư).
   - macOS: hộp «Bạn có muốn ứng dụng nhận kết nối mạng đến?» ⇒ bấm **Cho phép**.
   Lỡ bấm từ chối thì vào cài đặt tường lửa của hệ điều hành, bật lại cho TiFa.
4. Thử trước một lần với một điện thoại: quét mã QR (mục 5) xem có vào được trang trọng tài.

## 2. Mở màn Ban tổ chức và nhập đội

1. Mở TiFa ⇒ **Giải đấu** ⇒ nút **Tổ chức giải thật (Ban tổ chức)**.
2. Mục **Giải**: đặt **Tên giải**. Mở lại app sau đó thì màn hỏi **Tiếp tục** giải cũ hay **Giải mới** (giải mới luôn tự
   sao lưu giải cũ ra file JSON trước).
3. Mục **Đội**: bấm **Tải file mẫu (.xlsx)**, điền mỗi dòng một đội (Mã đội, Tên đội, Trường, Tỉnh/Thành, Người hướng dẫn;
   không ghi số điện thoại hay thông tin cá nhân học sinh). Bấm **Nhập Excel / CSV…** chọn file: app báo lỗi theo dòng
   (thiếu tên, trùng mã) và cho xem trước; bấm **Nhận**, hoặc **Bỏ dòng lỗi và nhận**. Thêm / sửa / bớt đội ngay trên màn
   cũng được.

## 3. Tạo vòng và sinh lịch

Mục **Vòng** ⇒ **＋ Vòng mới**:

- chọn **Sơ loại** (hoặc **Chung kết**, xem mục 8), tích các đội tham gia (cần ít nhất 8 đội);
- **Số trận mỗi đội** (3–10, mặc định 5), **Số sân** chạy cùng lúc (1–4), **Phút mỗi lượt** (mặc định 7, gồm dọn sân và kiểm
  kê), **Giờ bắt đầu**;
- bấm **Sinh lịch**. App hiện bảng trận (lượt, giờ, sân, hai đội Đỏ, hai đội Xanh) và chỉ số chất lượng. Chưa ưng thì
  **Sinh lại lịch (chưa đấu)**. Số đội ít thì app tự giảm số sân và báo «dùng N sân».

**In lịch**: mục **Xuất Excel** ⇒ bấm **Xuất Excel**, mở sheet «Lịch thi» và in từ Excel (xuất lúc nào cũng được, nên in
trước giờ thi).

## 4. Phát QR cho trọng tài, mở màn chiếu

Mục **Kết nối** hiện địa chỉ máy BTC và các mã QR:

- **Trọng tài**: quét QR bằng điện thoại ⇒ chọn **sân**, chọn **Đỏ** hoặc **Xanh**, nhập **mã sân 4 số** (hiện ở mục
  **Điều hành**, thẻ từng sân). Mỗi sân có đúng một trọng tài Đỏ (đếm nửa trái, Núi A, C) và một trọng tài Xanh (nửa phải,
  Núi B, D).
- **Màn chiếu**: mở địa chỉ `…/chieu?san=1` (sân 1), `…?san=2`… trên TV hoặc máy chiếu bất kỳ cùng mạng; máy BTC cũng mở
  được. Mỗi sân một màn chiếu, mở nhiều cái cùng lúc được. Khi sân rảnh, màn chiếu hiện trận kế tiếp và bảng xếp hạng.

Thẻ sân ở mục **Điều hành** báo «Trọng tài Đỏ: đã nối · Trọng tài Xanh: đã nối»; đủ hai bên rồi hãy bắt đầu. Có ai nhập
sai mã sân, thẻ sân báo «N lần nhập sai mã»; một điện thoại nhập sai 5 lần bị bỏ qua 1 phút.

Rời màn Ban tổ chức (về Giải đấu, về màn chính) **không** dừng máy chủ: trận vẫn chạy, điện thoại vẫn chấm, màn chiếu vẫn
hiện; vào lại màn là thấy đúng giải đang chạy. Muốn tắt hẳn thì bấm **Dừng máy chủ giải** ở mục **Kết nối** (đang có trận
thì phải bấm hai lần) hoặc tắt app; **Mở lại máy chủ giải** để bật lại.

## 5. Chạy một trận

1. Mục **Điều hành**, thẻ sân: **Bắt đầu trận** (10 giây xả bóng + 180 giây thi, có âm báo). Nếu một đội của trận này
   đang đấu ở sân khác, thẻ sân báo «… đang đấu ở Sân N» và phải bấm lần nữa mới bắt đầu.
2. Hai trọng tài bấm cộng điểm theo bóng thật trên sân, bấm lỗi / thẻ khi cần. **Điểm tạm** hiện trên thẻ sân và màn
   chiếu trong vòng vài giây.
3. **Hết giờ**: còi vang, trận sang bước **kiểm kê**. Mỗi trọng tài đếm lại bóng thật trên sân, sửa số, chọn mức leo của
   robot, bấm **Gửi kiểm kê**. Gửi rồi vẫn sửa và gửi lại được cho tới khi BTC chốt.
4. Khi cả hai bên đã gửi, trọng tài chính xem chi tiết hai nửa sân và phạt trên máy BTC, bấm **Chốt kết quả**. Kết quả vào
   bảng xếp hạng và màn chiếu hiện điểm chính thức trong 45 giây, rồi về màn chờ (trận kế + bảng xếp hạng).
5. Trận sai (robot hỏng, bóng đổ…): **Hủy trận** (bấm hai lần để chắc) thì đấu lại.

Điện thoại mất Wi-Fi giữa trận: trang trọng tài giữ số đã bấm và tự gửi lại khi có mạng, không bị cộng đôi. Chữ trên đầu
trang báo «chưa gửi được» khi còn dữ liệu chờ.

## 6. Sửa kết quả

Mục **Kết quả**: cạnh trận đã chốt bấm **Sửa kết quả**, sửa số bóng, mức leo hoặc phạt rồi **Lưu kết quả**. Mỗi lần sửa
được ghi vào **nhật ký** (lúc nào, số cũ, số mới) và có trong sheet «Nhật ký sửa» khi xuất Excel. Bảng xếp hạng cập nhật ngay.

## 7. Đội đến muộn, rút lui, thay trọng tài

- **Đội rút lui**: mục **Đội**, dòng của đội ⇒ **Rút lui** (bấm hai lần). Các trận chưa đấu của đội thành ghế trống (trận
  vẫn diễn ra với 3 đội); đội đứng cuối bảng với nhãn «Rút lui».
- **Đội đến muộn / đổi số trận**: mục **Vòng** ⇒ **Thêm đội muộn / đổi số trận** ⇒ tích đội ⇒ **Áp dụng và sinh lại phần
  chưa đấu**. Chỉ phần lịch chưa đấu đổi, trận đã chốt giữ nguyên.
- **Đổi mã sân**: nút **Đổi mã** trên thẻ sân (khi nghi học sinh biết mã và vào chấm bừa). Cả hai ghế trọng tài của sân
  được giải phóng ngay: điện thoại đang chấm hiện «Ghế này đã giao cho người khác», yêu cầu xin thay đang chờ bị bỏ. Báo mã
  mới cho hai trọng tài; họ bấm quay lại, nhập mã mới và vào lại (số đã gửi lên máy BTC vẫn giữ nguyên).
- **Thay trọng tài**: người mới nhập đúng mã và chọn cùng sân, cùng bên; thẻ sân hiện yêu cầu, BTC bấm **Cho thay** (người
  cũ bị ngắt). Mất điện thoại thì bấm **Giải phóng ghế Đỏ / Xanh** (hai lần), trọng tài mới vào được ngay.

## 8. Chung kết và vòng tiếp theo

Mục **Vòng** ⇒ **＋ Vòng mới** ⇒ chọn **Chung kết**, chọn vòng trước ở ô **Theo xếp hạng …**: danh sách đội hiện theo thứ hạng
vòng đó (kèm tổng điểm), tích các đội đi tiếp. Mỗi vòng có lịch, kết quả và bảng xếp hạng riêng, **bắt đầu lại từ 0** (không cộng điểm vòng trước). Chọn đội
đi tiếp là quyết định của Ban tổ chức, TiFa không tự loại.

## 9. Xuất Excel

Mục **Xuất Excel** ⇒ **Xuất Excel**. File có các sheet Đội, Lịch thi, Kết quả (từng trận: chi tiết sân, hệ số, điểm trận, lỗi
nhẹ, thẻ vàng, thẻ đỏ, cảnh cáo, điểm bị trừ, điểm từng đội), Xếp hạng, Nhật ký sửa. Xuất lúc nào cũng được, cuối ngày
nên xuất một lần cho chắc.

## 10. Sao lưu: đừng để mất giải

- App ghi file giải mỗi khi có thay đổi; bản sao lưu tự động ghi **tối đa mỗi phút một bản** và **giữ 20 bản mới nhất**
  (khoảng 20 phút thay đổi gần nhất); tắt máy hay app sập, mở lại sẽ hỏi **Tiếp tục** giải.
- Vẫn nên bấm **Sao lưu file giải (JSON)** (mục **Giải**) đều đặn, ví dụ sau mỗi vòng và cuối buổi, rồi chép file sang
  USB hoặc gửi mình qua email.
- **Mở file giải…** nạp lại một file sao lưu (giải đang mở được sao lưu trước). Màn chiếu tự vào lại giải vừa mở; **trọng tài
  phải nhập lại mã sân** của giải đó trên điện thoại (phiếu chưa gửi của giải trước bị bỏ, không lẫn sang giải mới).
- Nếu app báo **file giải bị hỏng**, nó không tự ghi đè: bấm **Sao lưu file lỗi rồi tạo giải mới** để chép nguyên bản vào
  thư mục *Downloads* (tên `giai-loi-<ngày giờ>.json`), rồi mở file sao lưu gần nhất bằng **Mở file giải…**.
- Báo «lỗi đọc» (ổ đĩa bận): bấm **Thử lại**, không cần tạo giải mới.

## 11. Giải nội bộ: nhóm tự tổ chức, không cần Ban tổ chức

Dành cho thầy cô hoặc CLB muốn mở một giải nhỏ ở trường: các bạn lần lượt lên chơi, không cần Internet, không cần tài
khoản. Khác với Giải đấu ảo (mục 1–10): không có trọng tài điện thoại, không có màn chiếu, điểm do máy của nhóm tự ghi.

**Tạo giải (dưới một phút).** Ở màn chính bấm **Giải nội bộ** (hoặc nút cùng tên ở màn Thi qua mạng LAN) rồi **Tạo giải
mới**. Điền tên giải, chọn cách chơi (Một máy hoặc Hai máy cùng LAN), kiểu 1v1 hay 2v2 (2v2 chỉ có khi chơi hai máy),
bật hay tắt robot máy và mức Dễ / Vừa / Khó, số trận mỗi bạn (1–6), rồi gõ danh sách tên, mỗi dòng một bạn (2–30 bạn;
tên trùng hoặc dòng trống bị bỏ). Máy tự xếp lịch công bằng và cho biết ước lượng thời gian. Giải được lưu ngay trên máy,
tắt app mở lại vẫn còn (tối đa 20 giải trên một máy).

**Cách chơi một máy.** Hai bạn của trận ngồi chung một máy, như chế độ hai bạn. Trước trận đầu của giải có bước thử
phím cho hai bạn. Ghế còn lại là robot máy (hoặc để trống nếu tắt robot máy).

**Cách chơi hai máy LAN.** Máy của thầy cô là máy **Host** (liên minh Đỏ), máy kia là máy trạm (liên minh Xanh). Mỗi trận
Host tự mở một phòng tên «<tên giải> · Trận n» (tên giải dài được rút gọn bằng «…»; số trận n ghi ở đầu mỗi dòng
lịch trên màn giải để đối chiếu); máy trạm chỉ cần **Vào phòng** như thường, không cần đăng nhập hay biết gì
về giải. Phòng chờ báo màu đỏ nếu số bạn ở một máy không khớp trận (ví dụ «Trận này máy trạm cần 2 bạn — vào ⚙ › Hai bạn
chơi») và chưa cho bắt đầu. Có trận chỉ còn một bạn (nhóm cuối của 2v2) thì Host chạy luôn tại chỗ, không mở phòng.

**Điểm danh.** Bấm **Thi trận này** ⇒ hiện danh sách các bạn của trận, mặc định ai cũng «có mặt». Bỏ chọn bạn vắng:
ghế đó để trống, bạn vắng nhận **0 điểm trận đó** (vẫn tính là một trận đã thi), các bạn khác chơi và nhận điểm bình thường.
Lưu ý: bạn không có mặt lúc điểm danh thì không vào chơi giữa chừng được trong trận đó. Trận có thể thi lệch thứ tự nếu một bạn tới muộn.

**Sự cố giữa trận.** Trận **vẫn tiếp tục** dù một bạn thoát hoặc máy trạm rớt mạng. Hết trận, khung Kết quả ghi những gì xảy
ra (ví dụ «máy trạm rớt mạng lúc 1:23»). **Thầy cô là trọng tài, quyết định cuối:** bấm **Lưu kết quả** để giữ điểm, hoặc
**Đá lại** để chơi lại (kết quả mới thay kết quả cũ). Robot có trên sân thì có điểm. Thoát trận giữa chừng bằng nút
Thoát thì trận coi như chưa thi.

**Xếp hạng.** Mỗi bạn một dòng (robot máy không có dòng), theo luật mục E giống Giải đấu: số trận chuẩn là số trận ít nhất,
bỏ trận thấp nhất cho đủ số chuẩn, rồi hệ số nhân, điểm cao nhất, ít phạt hơn; bằng hết thì bốc thăm. Trận đá bù (khi số
bạn lẻ) không tính điểm cho người đá bù. Khi còn trận chưa thi bảng ghi «tạm tính». **Kết thúc giải** (bấm hai lần) khoá
lịch, trận chưa thi ghi 0 cho mọi bạn của trận đó, bảng thành chính thức và hiện bục ba hạng đầu.

**Lưu thành tích.** Bấm **Lưu thành tích** bất cứ lúc nào có ít nhất một kết quả (kể cả sau khi giải xong). Lần đầu
app hỏi đăng nhập tài khoản mentor (hoặc admin) của Thing Notebook rồi gửi **cả giải một lần** lên tifa.thing.io.vn.
Gửi lại sau khi có trận mới sẽ ghi đè bản cũ; màn giải ghi «Đã lưu lúc …» hoặc «Có trận mới chưa lưu». Mất mạng hay hết
phiên thì app báo lý do và giải trên máy không đổi gì, bấm lại sau. Nếu giải đã được lưu bản mới hơn từ máy khác, app
báo «Máy chủ đang giữ bản mới hơn của giải này» và không ghi đè. Nếu thầy cô vừa đăng nhập web bằng cùng tài khoản,
app có thể hỏi đăng nhập lại (mỗi tài khoản mentor chỉ giữ một máy đăng nhập).

**Xem trên web.** Sau khi lưu, mở **tifa.thing.io.vn/giai/** rồi vào tab **Giải nội bộ** (cần đăng nhập) để xem lịch, kết quả
và bảng xếp hạng. Trang ghi rõ «Giải do nhóm tự tổ chức, điểm do máy của nhóm ghi». Trong app desktop, nút «Xem trên web»
hiện đường dẫn và nút **Sao chép** để dán vào trình duyệt.

## 12. Workshop cơ cấu: dành cho mentor

Workshop cơ cấu là chỗ xem, tháo, lắp và quay thử 10 module cơ cấu của sân (đu xà, thu bóng, thả bóng, cờ) để dạy và
ôn trước giải. Nó **chỉ có ở bản web** trên máy chủ TiFa, **không có trong app desktop**.

1. Mở **tifa.thing.io.vn** trong trình duyệt và đăng nhập bằng tài khoản mentor (hoặc admin).
2. Ở màn chính hiện ô **Thiết kế**. Không thấy ô này nghĩa là chưa đăng nhập, tài khoản không phải mentor, hoặc đang ở app desktop.
3. Chọn một module ở cột trái. Có 4 chế độ: **Xem** (xoay, phóng, bấm chi tiết để xem tên, vật liệu, số lượng), **Rã** (kéo thanh để tách rời các chi tiết, có bảng chi tiết), **Ghép** (chọn chi tiết lắp tiếp theo, máy báo sai thứ tự) và **Chạy** (quay tay quay, xem góc / độ dịch sống).
4. Mỗi module có một **nhiệm vụ**: rã hết cỡ, ghép đủ, quay tới góc yêu cầu và trả lời câu hỏi. Làm đủ thì hiện ✓ cạnh tên module. Dấu ✓ lưu trong trình duyệt của máy đó, đổi máy hoặc xoá dữ liệu trình duyệt thì mất.
5. Mục **10 robot mẫu** ở cuối cột trái: mỗi robot một thẻ (mạnh nhất, sức chứa, nặng, động cơ, lưu ý, dùng module nào). Ba thẻ đầu dùng chung một đế: **Sample** (chỉ nhả bóng), **Sample + leo** (thêm một servo để leo xà) và **Sample đa năng** (gàu xúc bóng, tay cắm cờ, cột leo). Thẻ nào chưa có video thì ghi «Video đang làm».
6. **Hỏi Cú Mentor** (khung bên phải): hỏi về module hoặc chi tiết đang mở. Hỏi từng câu một, tối đa 600 ký tự, tối đa 6 câu mỗi phút. Nếu máy chủ chưa bật Cú thì khung này không hiện. Cú có thể trả lời sai, mentor cần kiểm lại với bản vẽ.

## Bảng kiểm nhanh sáng thi

- [ ] Máy BTC cắm sạc, Wi-Fi riêng, mọi máy cùng mạng
- [ ] Đã bấm Cho phép trên hộp hỏi của hệ điều hành
- [ ] Đội nhập đủ, lịch đã sinh, đã in lịch
- [ ] Mỗi sân có hai điện thoại đã nối (thẻ sân báo «đã nối»), màn chiếu mở đúng sân
- [ ] Đã sao lưu file giải một lần trước khi bắt đầu
