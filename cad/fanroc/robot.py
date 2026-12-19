"""Sáu robot mẫu FanRoc ghép từ module chung. Mỗi robot: tên, mô tả, danh sách module (ở tư thế xuất phát)."""
import cadquery as cq

import module as m

CHUNG = ("khung", "di_chuyen", "mach_pin")

ROBOT = {
    "thung_lat": {
        "ten": "Thùng Lật",
        "mo_ta": "Con lăn cuốn bóng vào thùng giữa xe, MG996R lật thùng đổ bóng ra trước vào Rãnh 1–2.",
        "module": CHUNG + ("con_lan", "thung_lat"),
    },
    "thang_truot": {
        "ten": "Thang Trượt",
        "mo_ta": "Giỏ chạy trên thanh răng đứng, nâng tới 420 mm, mở cửa SG90 thả bóng vào mọi rãnh.",
        "module": CHUNG + ("con_lan", "thang_truot", "gio_cua"),
    },
    "moc_leo": {
        "ten": "Móc Leo",
        "mo_ta": "Cần ống lồng ở tâm xe, lò xo bật móc vượt xà 657 mm, tời servo 360 kéo robot lên treo.",
        "module": CHUNG + ("moc_leo",),
    },
    "phan_loai": {
        "ten": "Phân Loại",
        "mo_ta": "Con lăn đưa bóng vào mâm ba ngăn, MG996R xoay tới ngăn đúng màu, cửa SG90 xả bóng.",
        "module": CHUNG + ("con_lan", "mam_xoay"),
    },
    "cam_co": {
        "ten": "Cắm Cờ",
        "mo_ta": "Cờ nằm trong khung lúc xuất phát; thanh răng vươn tay 190 mm, MG996R hạ tay, SG90 nhả cờ.",
        "module": CHUNG + ("tay_kep",),
    },
    "cuu_hoa": {
        "ten": "Cứu Hỏa",
        "mo_ta": "Con lăn hút bóng vào lồng ống 8 quả, MG996R nâng máng ra, SG90 mở cửa; cuối trận móc leo kéo robot lên xà.",
        "module": CHUNG + ("con_lan", "long_ong", "moc_leo"),
        "tham_so": {"moc_leo": {"x": 70.0, "y": -40.0}},
    },
}


def dung(ma: str) -> tuple[cq.Assembly, dict]:
    """Ghép robot `ma`. Trả về assembly và bảng cổng gộp từ các module."""
    r = ROBOT[ma]
    a = cq.Assembly(name=f"robot_{ma}")
    cong: dict[str, str] = {}
    tk: list[str] = []
    for mod in r["module"]:
        sub, info = m.TAT_CA[mod](**r.get("tham_so", {}).get(mod, {}))
        a.add(sub, name=mod)
        for k, v in info["cong"].items():
            if k in cong:
                raise ValueError(f"{ma}: cổng {k} dùng hai lần ({cong[k]} / {v})")
            cong[k] = v
        tk += [x for x in info["tham_khao"] if x not in tk]
    return a, {"ten": r["ten"], "mo_ta": r["mo_ta"], "cong": dict(sorted(cong.items())), "tham_khao": tk}
