"""Chín module của robot mẫu FanRoc. Mỗi module là một cq.Assembly đặt sẵn đúng chỗ trên khung chung.

Mỗi hàm trả về (assembly, thông tin). Thông tin ghi cổng ThingBot và mẫu tham khảo (mã R.. trong
tifa/ref-design-robot-fanroc.xlsx). Toạ độ mm, gốc ở sàn giữa robot, +Y mũi xe, +Z lên.
"""
import math

import cadquery as cq

import linhkien as lk
from thongso import (BANH_X, BANH_Y, BI_Y, BONG_D, DE_DAY, DE_X, DE_Y, DE_Z, HONG_CAO, HONG_DAY, LO_BUOC, LO_D, MACH,
                     MACH_COT, MACH_Y, MG996R, PIN, PIN_Y, TT_RONG)

MAU = {
    "khung": cq.Color(0.78, 0.80, 0.83, 0.55),
    "ke": cq.Color(0.70, 0.73, 0.77),
    "di_chuyen": cq.Color(0.17, 0.18, 0.21),
    "banh": cq.Color(0.95, 0.78, 0.10),
    "mach": cq.Color(0.10, 0.45, 0.20),
    "pin": cq.Color(0.20, 0.22, 0.26),
    "servo": cq.Color(0.12, 0.16, 0.27),
    "lay": cq.Color(0.13, 0.64, 0.36),
    "nang": cq.Color(0.07, 0.25, 0.88),
    "tha": cq.Color(0.95, 0.76, 0.0),
    "leo": cq.Color(0.54, 0.25, 0.99),
    "loai": cq.Color(0.06, 0.71, 0.77),
    "kep": cq.Color(0.88, 0.19, 0.16),
    "thep": cq.Color(0.69, 0.71, 0.75),
    "bong_xanh": cq.Color(0.18, 0.70, 0.36),
    "bong_cam": cq.Color(1.0, 0.48, 0.10),
}
MAT_DE = DE_Z + DE_DAY  # mặt trên tấm đế


def _hop(x, y, z, cx=0.0, cy=0.0, z0=0.0) -> cq.Workplane:
    """Hộp kích thước x × y × z, tâm (cx, cy), đáy ở z0."""
    return cq.Workplane("XY").box(x, y, z).translate((cx, cy, z0 + z / 2))


def _ong(d, dai, x=0.0, y=0.0, z=0.0, truc="X") -> cq.Workplane:
    plane = {"X": "YZ", "Y": "XZ", "Z": "XY"}[truc]
    s = cq.Workplane(plane).circle(d / 2).extrude(dai)
    off = {"X": (-dai / 2, 0, 0), "Y": (0, dai / 2, 0), "Z": (0, 0, 0)}[truc]
    return s.translate(off).translate((x, y, z))


def _hop_mo(x, y, z, day=3.0) -> cq.Workplane:
    """Thùng hở nóc, thành dày `day`, đáy ở z = 0."""
    return _hop(x, y, z).cut(_hop(x - 2 * day, y - 2 * day, z, z0=day))


# ---------------------------------------------------------------- khung chung
def khung() -> tuple[cq.Assembly, dict]:
    """Tấm đế mica 236 × 300 lưới lỗ M3 bước 24, hai tấm hông, cột đỡ mạch. Học theo khung kênh REV DUO (R01, R07)."""
    de = _hop(DE_X, DE_Y, DE_DAY, z0=DE_Z).edges("|Z").fillet(6)
    de = (de.faces(">Z").workplane()
          .rarray(LO_BUOC, LO_BUOC, int((DE_X - 30) // LO_BUOC), int((DE_Y - 30) // LO_BUOC)).hole(LO_D))
    a = cq.Assembly(name="khung")
    a.add(de, name="tam_de", color=MAU["khung"])
    for s in (-1, 1):
        a.add(_hop(HONG_DAY, DE_Y, HONG_CAO, cx=s * (DE_X / 2 - HONG_DAY / 2), z0=DE_Z - HONG_CAO), name=f"hong_{'trai' if s > 0 else 'phai'}", color=MAU["ke"])
    for s in (-1, 1):
        a.add(_hop(DE_X, HONG_DAY, HONG_CAO, cy=s * (DE_Y / 2 - HONG_DAY / 2), z0=DE_Z - HONG_CAO), name=f"can_{'truoc' if s > 0 else 'sau'}", color=MAU["ke"])
    return a, {"ten": "Khung", "cong": {}, "tham_khao": ["R01", "R07"]}


def di_chuyen() -> tuple[cq.Assembly, dict]:
    """2 bánh D65 chủ động (M1 phải, M2 trái) + bi đỡ sau. Bánh lắp ngoài tấm hông."""
    a = cq.Assembly(name="di_chuyen")
    z = 65.0 / 2
    for s, cong in ((-1, "M1"), (1, "M2")):
        a.add(lk.banh_d65(), name=f"banh_{cong}", color=MAU["banh"], loc=cq.Location((s * BANH_X, BANH_Y, z)))
        a.add(lk.dong_co_tt(), name=f"dong_co_{cong}", color=MAU["di_chuyen"], loc=cq.Location((s * (DE_X / 2 - HONG_DAY - TT_RONG / 2 - 1), BANH_Y, z)))
    a.add(lk.bi_do(), name="bi_do", color=MAU["thep"], loc=cq.Location((0, BI_Y, 0)))
    a.add(_hop(34, 34, DE_Z - 39, cy=BI_Y, z0=39), name="de_bi", color=MAU["di_chuyen"])
    return a, {"ten": "Di chuyển", "cong": {"M1": "Bánh phải (TT)", "M2": "Bánh trái (TT)"}, "tham_khao": ["R01", "R09"]}


def mach_pin() -> tuple[cq.Assembly, dict]:
    """Pin dưới tấm đế giữa hai động cơ; mạch ThingBot trên 4 cột ở đuôi."""
    a = cq.Assembly(name="mach_pin")
    a.add(lk.khay_pin(), name="khay_pin", color=MAU["pin"], loc=cq.Location((0, PIN_Y, DE_Z - PIN[2] - 2)))
    z = MAT_DE + MACH_COT
    a.add(lk.mach_thingbot(), name="mach_thingbot", color=MAU["mach"], loc=cq.Location((0, MACH_Y, z)))
    for sx in (-1, 1):
        for sy in (-1, 1):
            a.add(_ong(5, MACH_COT, sx * (MACH[0] / 2 - 4), MACH_Y + sy * (MACH[1] / 2 - 4), MAT_DE, "Z"), name=f"cot_{sx}_{sy}", color=MAU["thep"])
    return a, {"ten": "Mạch và pin", "cong": {}, "tham_khao": []}


# ---------------------------------------------------------------- lấy bóng
def con_lan(rong: float = 196.0, y: float = 128.0) -> tuple[cq.Assembly, dict]:
    """Con lăn dây chun ở mũi (M3) + máng dốc vào thân. Học theo intake REV DUO / FGC 2026 (R01, R07, R22)."""
    a = cq.Assembly(name="lay_bong")
    zc = 30.0
    for s in (-1, 1):
        tam = _hop(4, 60, 62, cx=s * (rong / 2 + 6), cy=y - 10, z0=10)
        tam = tam.faces(">X" if s > 0 else "<X").workplane(centerOption="CenterOfBoundBox").center(10 * s, zc - 41).hole(5)
        a.add(tam, name=f"tam_{'trai' if s > 0 else 'phai'}", color=MAU["lay"])
    lo = _ong(30, rong - 10, 0, y, zc)
    for k in range(6):
        ang = k * 60
        canh = _hop(rong - 14, 2, 14).translate((0, 0, 15 - 7)).rotate((0, 0, 0), (1, 0, 0), ang).translate((0, y, zc))
        lo = lo.union(canh)
    a.add(lo, name="con_lan", color=MAU["lay"])
    a.add(_ong(4, rong + 16, 0, y, zc), name="truc", color=MAU["thep"])
    a.add(lk.dong_co_tt(), name="dong_co_M3", color=MAU["di_chuyen"], loc=cq.Location((rong / 2 + 22, y, zc)))
    mang = _hop(rong - 20, 90, 3).rotate((0, 0, 0), (1, 0, 0), -18).translate((0, y - 62, 32))
    a.add(mang, name="mang_doc", color=MAU["lay"])
    return a, {"ten": "Lấy bóng", "cong": {"M3": "Con lăn (TT)"}, "tham_khao": ["R01", "R07", "R22"]}


# ---------------------------------------------------------------- thả bóng
def thung_lat(goc: float = 0.0) -> tuple[cq.Assembly, dict]:
    """Thùng 170 × 140 × 70 bản lề ở mép trước, MG996R (S1) lật ra trước tối đa 120°. Học theo Freight Frenzy (R05, R08)."""
    a = cq.Assembly(name="tha_bong")
    thung = _hop_mo(170, 140, 70)
    bl = cq.Location((0, 70, MAT_DE + 14))
    t = thung.translate((0, -70, 0)).rotate((0, 0, 0), (1, 0, 0), goc)
    a.add(t, name="thung", color=MAU["tha"], loc=bl)
    a.add(_ong(5, 180, 0, 70, MAT_DE + 14), name="ban_le", color=MAU["thep"])
    a.add(lk.servo_mg996r().rotate((0, 0, 0), (0, 1, 0), 90), name="servo_S1", color=MAU["servo"], loc=cq.Location((-100, 70, MAT_DE + 14)))
    return a, {"ten": "Thả bóng (thùng lật)", "cong": {"S1": "Lật thùng 0–120° (MG996R)"}, "tham_khao": ["R05", "R08", "R17"]}


def thang_truot(nang: float = 0.0) -> tuple[cq.Assembly, dict]:
    """Hai ray nhôm 15 × 15 cao 400, thanh răng M1 dọc, bánh răng trên động cơ TT (M4), giỏ chạy 75–420. Học theo R03, R04, R25."""
    a = cq.Assembly(name="nang")
    y = -40.0
    for s in (-1, 1):
        a.add(_hop(15, 15, 400, cx=s * 70, cy=y, z0=MAT_DE), name=f"ray_{'trai' if s > 0 else 'phai'}", color=MAU["nang"])
    a.add(_hop(155, 15, 10, cy=y, z0=MAT_DE + 400 - 10), name="thanh_ngang", color=MAU["nang"])
    a.add(_hop(8, 10, 380, cx=40, cy=y + 12, z0=MAT_DE + 10), name="thanh_rang", color=MAU["thep"])
    a.add(lk.dong_co_tt().rotate((0, 0, 0), (0, 0, 1), 90), name="dong_co_M4", color=MAU["di_chuyen"], loc=cq.Location((40, y - 30, MAT_DE + 20)))
    z = MAT_DE + 20 + nang
    a.add(_hop(150, 20, 30, cy=y + 18, z0=z), name="xe_truot", color=MAU["nang"])
    return a, {"ten": "Nâng (thang trượt)", "cong": {"M4": "Thanh răng nâng giỏ (TT)"}, "tham_khao": ["R03", "R04", "R10", "R16", "R25"]}


def gio_cua(nang: float = 0.0) -> tuple[cq.Assembly, dict]:
    """Giỏ 126 × 110 × 60 gắn trên xe trượt, cửa trước SG90 (S3)."""
    a = cq.Assembly(name="tha_bong")
    z = MAT_DE + 20 + nang
    gio = _hop_mo(126, 110, 60).cut(_hop(110, 10, 56, cy=50, z0=4))
    a.add(gio, name="gio", color=MAU["tha"], loc=cq.Location((0, 33, z)))
    a.add(_hop(112, 3, 56, cy=33 + 55, z0=z + 4), name="cua", color=MAU["tha"])
    a.add(lk.servo_sg90().rotate((0, 0, 0), (0, 1, 0), 90), name="servo_S3", color=MAU["servo"], loc=cq.Location((70, 33 + 45, z + 30)))
    return a, {"ten": "Thả bóng (giỏ có cửa)", "cong": {"S3": "Cửa giỏ (SG90)"}, "tham_khao": ["R03", "R16"]}


def long_ong(nang_goc: float = 0.0) -> tuple[cq.Assembly, dict]:
    """Lồng 6 nan Ø4 cao 340 chứa 8 bóng; máng ra ở chân lồng do MG996R (S1) nâng; cửa xả SG90 (S3). Như Maker Pro TiFa."""
    a = cq.Assembly(name="tha_bong")
    cx, cy = -40.0, 0.0
    r = BONG_D / 2 + 4
    for k in range(6):
        g = math.radians(k * 60)
        a.add(_ong(4, 340, cx + r * math.cos(g), cy + r * math.sin(g), MAT_DE + 10, "Z"), name=f"nan_{k}", color=MAU["tha"])
    for i, z in enumerate((MAT_DE + 12, MAT_DE + 180, MAT_DE + 348)):
        vong = cq.Workplane("XY").circle(r + 3).circle(r - 1).extrude(4).translate((cx, cy, z))
        a.add(vong, name=f"vong_{i}", color=MAU["tha"])
    for i in range(8):
        a.add(lk.bong(), name=f"bong_{i}", color=MAU["bong_cam" if i % 3 == 0 else "bong_xanh"], loc=cq.Location((cx, cy, MAT_DE + 32 + i * 41)))
    mang = _hop(46, 110, 3, cy=55).rotate((0, 0, 0), (1, 0, 0), nang_goc).translate((cx, 30, MAT_DE + 12))
    a.add(mang, name="mang_ra", color=MAU["nang"])
    a.add(lk.servo_mg996r().rotate((0, 0, 0), (0, 1, 0), 90), name="servo_S1", color=MAU["servo"], loc=cq.Location((cx - 50, 30, MAT_DE + 12)))
    a.add(lk.servo_sg90(), name="servo_S3", color=MAU["servo"], loc=cq.Location((cx + 30, 120, MAT_DE + 12)))
    return a, {"ten": "Thả bóng (lồng ống) + nâng cửa lồng", "cong": {"S1": "Nâng máng ra (MG996R)", "S3": "Cửa xả (SG90)"}, "tham_khao": ["R07", "R01"]}


# ---------------------------------------------------------------- leo xà
def moc_leo(x: float = 0.0, y: float = 10.0, gio: float = 0.0) -> tuple[cq.Assembly, dict]:
    """Ống lồng 30 × 30 (ngoài, cao 400) và 20 × 20 (trong, dài 300); lò xo bật ống trong, móc J ở đỉnh; SG90 (S2) chốt;
    MG996R quay liên tục (S4) cuốn dây tời. `gio` = đoạn ống trong đã giơ lên (0 lúc xuất phát, 245 là móc vượt xà).
    Học theo Everybot climber (R14), FGC 2026 (R07)."""
    a = cq.Assembly(name="leo")
    ngoai = _hop(30, 30, 400, cx=x, cy=y, z0=MAT_DE).cut(_hop(24, 24, 400, cx=x, cy=y, z0=MAT_DE + 3))
    a.add(ngoai, name="ong_ngoai", color=MAU["leo"])
    z = MAT_DE + 95 + gio
    trong = _hop(20, 20, 300, cx=x, cy=y, z0=z)
    moc = (_hop(20, 70, 12, cx=x, cy=y + 25, z0=z + 300 - 12)
           .union(_hop(20, 12, 40, cx=x, cy=y + 56, z0=z + 300 - 40)))
    a.add(trong.union(moc), name="ong_trong_moc", color=MAU["leo"])
    a.add(lk.servo_sg90().rotate((0, 0, 0), (0, 1, 0), 90), name="servo_S2_chot", color=MAU["servo"], loc=cq.Location((x + 28, y, MAT_DE + 120)))
    a.add(lk.servo_mg996r(), name="servo_S4_toi", color=MAU["servo"], loc=cq.Location((x, y - 55, MAT_DE)))
    a.add(_ong(28, 30, x, y - 55, MAT_DE + MG996R[2] + 20), name="tang_toi", color=MAU["thep"])
    return a, {"ten": "Leo xà", "cong": {"S2": "Chốt móc (SG90)", "S4": "Tời cuốn dây (MG996R 360)"}, "tham_khao": ["R07", "R12", "R14", "R15", "R16"]}


# ---------------------------------------------------------------- phân loại
def mam_xoay(goc: float = 0.0) -> tuple[cq.Assembly, dict]:
    """Mâm Ø170 ba ngăn, MG996R (S2) xoay 0 / 90 / 180°, vòng chắn mica; cửa xả SG90 (S3) phía trước. Học theo DECODE."""
    a = cq.Assembly(name="loai")
    z = MAT_DE + 40
    mam = cq.Workplane("XY").circle(85).extrude(4)
    for k in range(3):
        mam = mam.union(_hop(80, 4, 46, cx=40).rotate((0, 0, 0), (0, 0, 1), k * 120))
    a.add(mam.rotate((0, 0, 0), (0, 0, 1), goc), name="mam", color=MAU["loai"], loc=cq.Location((0, 10, z)))
    vong = cq.Workplane("XY").circle(90).circle(87).extrude(50).cut(_hop(50, 40, 50, cy=90))
    a.add(vong, name="vong_chan", color=MAU["khung"], loc=cq.Location((0, 10, z)))
    a.add(lk.servo_mg996r(), name="servo_S2", color=MAU["servo"], loc=cq.Location((0, 10, MAT_DE)))
    a.add(_hop(46, 3, 50, cy=103, z0=z), name="cua_xa", color=MAU["tha"])
    a.add(lk.servo_sg90().rotate((0, 0, 0), (0, 1, 0), 90), name="servo_S3", color=MAU["servo"], loc=cq.Location((40, 100, z + 20)))
    return a, {"ten": "Phân loại", "cong": {"S2": "Xoay mâm (MG996R)", "S3": "Cửa xả (SG90)"}, "tham_khao": ["R13", "R06"]}


# ---------------------------------------------------------------- kẹp cờ
def tay_kep(vuon: float = 0.0) -> tuple[cq.Assembly, dict]:
    """Thanh răng 220 trượt dọc trên hai cột (M4), MG996R (S1) nâng tay, kẹp hai má SG90 (S3). Cờ nằm trong khung lúc
    xuất phát; vươn tối đa 190. Học theo kẹp + cổ tay R21, R23, R24."""
    a = cq.Assembly(name="kep")
    for s in (-1, 1):
        a.add(_hop(10, 10, 90, cx=s * 40, cy=-40, z0=MAT_DE), name=f"cot_{s}", color=MAU["kep"])
    a.add(lk.dong_co_tt().rotate((0, 0, 0), (0, 0, 1), 90), name="dong_co_M4", color=MAU["di_chuyen"], loc=cq.Location((0, -40, MAT_DE + 60)))
    z = MAT_DE + 90
    a.add(_hop(20, 220, 14, cy=-10 + vuon, z0=z), name="thanh_truot", color=MAU["kep"])
    a.add(lk.servo_mg996r().rotate((0, 0, 0), (0, 1, 0), 90), name="servo_S1", color=MAU["servo"], loc=cq.Location((0, 85 + vuon, z - 10)))
    kep = (_hop(60, 30, 6, cy=0, z0=0).union(_hop(6, 30, 40, cx=-27, z0=-40)).union(_hop(6, 30, 40, cx=27, z0=-40)))
    a.add(kep, name="ma_kep", color=MAU["kep"], loc=cq.Location((0, 110 + vuon, z - 20)))
    a.add(lk.servo_sg90(), name="servo_S3", color=MAU["servo"], loc=cq.Location((0, 110 + vuon, z - 14)))
    co = (cq.Workplane("XY").circle(21).extrude(45)
          .union(cq.Workplane("XY").circle(2.5).extrude(135).translate((0, 0, 45)))
          .union(_hop(90, 1, 60, cx=45, z0=120)))
    a.add(co, name="la_co", color=MAU["kep"], loc=cq.Location((0, 110 + vuon, z - 75)))
    return a, {"ten": "Kẹp cờ", "cong": {"M4": "Thanh răng vươn tay (TT)", "S1": "Nâng tay (MG996R)", "S3": "Kẹp (SG90)"}, "tham_khao": ["R04", "R21", "R23", "R24"]}


TAT_CA = {
    "khung": khung, "di_chuyen": di_chuyen, "mach_pin": mach_pin, "con_lan": con_lan, "thung_lat": thung_lat,
    "thang_truot": thang_truot, "gio_cua": gio_cua, "long_ong": long_ong, "moc_leo": moc_leo, "mam_xoay": mam_xoay,
    "tay_kep": tay_kep,
}
