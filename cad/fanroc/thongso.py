"""Thông số chung cho robot mẫu FanRoc (mm).

Nguồn:
- Luật FanRoc 2026–27 bản V4 (src/fanroc/layout.ts, ladder.ts, robots.ts): bóng Ø40, xà leo cao 657,
  khung xuất phát 300 × 300 × 850, mở rộng tối đa 500.
- Anh Tuấn (19/12/2026): robot mẫu dùng mạch ThingBot, khung thiết kế 300 × 300 × 500.
- Linh kiện ThingBot: lấy theo hộp bao CAD "Bộ thingbot mới" (src/fanroc/assets/robot-parts.json).

Hệ toạ độ: gốc ở sàn, giữa robot; +Y là mũi xe, +Z hướng lên (giống Onshape).
"""

# Khung luật
KHUNG_X = 300.0  # rộng
KHUNG_Y = 300.0  # dài
KHUNG_Z = 500.0  # cao (trần anh Tuấn chọn; luật cho 850)
MO_RONG = 500.0  # tổng phần vươn ra khi chạy

# Sân
BONG_D = 40.0
XA_Z = 657.0
XA_D = 25.0

# Tấm đế chung
DE_X = 236.0
DE_Y = 300.0
DE_DAY = 5.0  # mica 5 mm
DE_Z = 50.0   # mặt dưới tấm đế
HONG_DAY = 4.0
HONG_CAO = 30.0
LO_D = 3.2    # lỗ bắt vít M3
LO_BUOC = 24.0

# Bánh D65 + động cơ TT
BANH_D = 65.0
BANH_RONG = 26.0
BANH_X = 133.0      # tâm bánh theo X
BANH_Y = 55.0       # trục bánh
TT_DAI = 64.0       # hộp số + động cơ
TT_RONG = 22.4
TT_CAO = 18.8
TT_TRUC = 11.0      # trục ra cách đầu hộp số
BI_D = 25.0         # bi đỡ sau
BI_Y = -120.0

# Mạch ThingBot (ESP32-C3 + PCA9685) và khay pin
MACH = (60.0, 67.0, 18.0)
MACH_Y = -105.0
MACH_COT = 18.0
PIN = (93.0, 108.0, 23.0)
PIN_Y = -30.0

# Servo
SG90 = (23.0, 12.5, 22.5)       # thân, chưa kể tai
SG90_TAI = 32.5
MG996R = (40.5, 20.0, 37.0)
MG996R_TAI = 54.5

# Cổng ThingBot
CONG_DONG_CO = ("M1", "M2", "M3", "M4")
CONG_SERVO = ("S1", "S2", "S3", "S4", "S5")
