"""Linh kiện mua sẵn của bộ ThingBot, dựng gần đúng theo kích thước ngoài (mm).

Đủ để kiểm tra lắp ráp, va chạm và kích thước. Bản CAD thật của nhà sản xuất có thể thay vào sau
bằng cách import file của họ và đặt cùng gốc toạ độ.
"""
import cadquery as cq

from thongso import BANH_D, BANH_RONG, BI_D, MACH, MG996R, MG996R_TAI, PIN, SG90, SG90_TAI, TT_CAO, TT_DAI, TT_RONG, TT_TRUC


def banh_d65() -> cq.Workplane:
    """Bánh D65: trục theo X, tâm ở gốc."""
    lop = cq.Workplane("YZ").circle(BANH_D / 2).circle(BANH_D / 2 - 8).extrude(BANH_RONG).translate((-BANH_RONG / 2, 0, 0))
    vanh = cq.Workplane("YZ").circle(BANH_D / 2 - 8).circle(4).extrude(BANH_RONG - 6).translate((-(BANH_RONG - 6) / 2, 0, 0))
    nan = vanh.faces(">X").workplane().polarArray(14, 0, 360, 5).circle(4).cutThruAll()
    return lop.union(nan)


def dong_co_tt() -> cq.Workplane:
    """Động cơ TT có hộp số: dài theo Y, trục ra theo X ở cách đầu +Y một đoạn TT_TRUC. Gốc = tâm trục ra."""
    than = cq.Workplane("XY").box(TT_RONG, TT_DAI, TT_CAO).translate((0, -TT_DAI / 2 + TT_TRUC, 0))
    truc = cq.Workplane("YZ").circle(2.7).extrude(TT_RONG + 16).translate((-(TT_RONG + 16) / 2, 0, 0))
    return than.union(truc)


def servo_sg90() -> cq.Workplane:
    """SG90 đứng: trục ra hướng +Z. Gốc = tâm đáy."""
    than = cq.Workplane("XY").box(*SG90).translate((0, 0, SG90[2] / 2))
    tai = cq.Workplane("XY").box(SG90_TAI, SG90[1], 2.5).translate((0, 0, 16))
    truc = cq.Workplane("XY").circle(2.5).extrude(4).translate((SG90[0] / 2 - 6, 0, SG90[2]))
    return than.union(tai).union(truc)


def servo_mg996r() -> cq.Workplane:
    """MG996R đứng: trục ra hướng +Z. Gốc = tâm đáy."""
    than = cq.Workplane("XY").box(*MG996R).translate((0, 0, MG996R[2] / 2))
    tai = cq.Workplane("XY").box(MG996R_TAI, MG996R[1], 2.5).translate((0, 0, 27))
    truc = cq.Workplane("XY").circle(3).extrude(5).translate((MG996R[0] / 2 - 10, 0, MG996R[2]))
    return than.union(tai).union(truc)


def mach_thingbot() -> cq.Workplane:
    """Mạch ThingBot: tấm 60 × 67, linh kiện cao 18. Gốc = tâm đáy tấm."""
    tam = cq.Workplane("XY").box(MACH[0], MACH[1], 1.6).translate((0, 0, 0.8))
    tam = tam.faces(">Z").workplane().rect(MACH[0] - 8, MACH[1] - 8, forConstruction=True).vertices().hole(3.2)
    chip = cq.Workplane("XY").box(25, 18, 3).translate((0, 15, 3.1))
    cong = cq.Workplane("XY").box(50, 10, 12).translate((0, -24, 7.6))
    return tam.union(chip).union(cong)


def khay_pin() -> cq.Workplane:
    """Khay pin 2 cell 18650. Gốc = tâm đáy."""
    return cq.Workplane("XY").box(*PIN).translate((0, 0, PIN[2] / 2)).edges("|Z").fillet(3)


def bi_do() -> cq.Workplane:
    """Bi đỡ: viên bi + vỏ. Gốc = điểm chạm sàn."""
    bi = cq.Workplane("XY").sphere(BI_D / 2).translate((0, 0, BI_D / 2))
    vo = cq.Workplane("XY").circle(BI_D / 2 + 3).extrude(14).translate((0, 0, BI_D / 2))
    return bi.union(vo)


def bong(mau_cam: bool = False) -> cq.Workplane:
    from thongso import BONG_D
    return cq.Workplane("XY").sphere(BONG_D / 2)
