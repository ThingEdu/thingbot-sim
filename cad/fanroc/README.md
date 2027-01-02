# CAD robot mẫu FanRoc (mạch ThingBot)

Mã Python (CadQuery) dựng 11 module và 6 robot mẫu FanRoc theo tham số, xuất STEP để kéo vào Onshape, và một công cụ
đẩy thẳng lên tài khoản Onshape bằng khoá API.

- Khung thiết kế 300 × 300 × 500 mm (anh Tuấn chốt 19/12/2026; luật V4 cho cao 850), mở rộng tối đa 500 mm.
- Phần chung: tấm đế mica 236 × 300 lưới lỗ M3 bước 24, 2 bánh D65 + động cơ TT (M1, M2), bi đỡ, pin dưới đế,
  mạch ThingBot ở đuôi. Linh kiện mua sẵn dựng gần đúng theo kích thước ngoài (`linhkien.py`).
- Thông số luật và linh kiện ở `thongso.py`; đổi một số là dựng lại cả bộ.
- Mỗi module ghi cổng ThingBot dùng và mã mẫu tham khảo (R01…R26 trong `tifa/ref-design-robot-fanroc.xlsx` ở thư
  mục chung của dự án): khung REV DUO, robot mẫu FIRST Global 2026, Everybot climber, thang trượt INTO THE DEEP…

| Robot | Module | Cổng |
|---|---|---|
| Thùng Lật | con lăn, thùng lật | M1 M2 M3, S1 |
| Thang Trượt | con lăn, thang trượt, giỏ có cửa | M1–M4, S3 |
| Móc Leo | móc leo | M1 M2, S2, S4 |
| Phân Loại | con lăn, mâm xoay | M1 M2 M3, S2 S3 |
| Cắm Cờ | tay kẹp | M1 M2 M4, S1 S3 |
| Cứu Hỏa | con lăn, lồng ống, móc leo | M1 M2 M3, S1–S4 |

## Chạy

```bash
pip install cadquery
python cad/fanroc/xuat.py          # → cad/fanroc/out/{module,robot}/*.step, robot/*.glb, bao-cao.json
python cad/fanroc/day_len_onshape.py --thu   # xem sẽ đẩy gì
ONSHAPE_ACCESS_KEY=… ONSHAPE_SECRET_KEY=… python cad/fanroc/day_len_onshape.py
```

`xuat.py` trả mã lỗi 1 nếu robot nào vượt khung 300 × 300 × 500. Khoá API tạo ở Onshape › My account › Developer ›
API keys; không dán khoá vào chat hay commit vào kho.

## Còn thiếu

- Cơ cấu dựng ở tư thế xuất phát; chưa có ràng buộc chuyển động (mate) — thêm trong Onshape sau khi import.
- Chưa có lỗ bắt vít giữa module và tấm đế, chưa có bản vẽ cắt laser.
- `day_len_onshape.py` chưa chạy thử với tài khoản thật (máy dựng không ra được cad.onshape.com).
