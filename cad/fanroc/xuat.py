"""Xuất CAD robot mẫu FanRoc: STEP (kéo vào Onshape), GLB (xem nhanh) và bảng kiểm tra kích thước.

Chạy:  python cad/fanroc/xuat.py [thư_mục_ra]      (mặc định cad/fanroc/out)
Cần:   pip install cadquery
"""
import json
import sys
from pathlib import Path

import cadquery as cq

import module as m
import robot as r
from thongso import KHUNG_X, KHUNG_Y, KHUNG_Z


def kich_thuoc(a: cq.Assembly) -> tuple[float, float, float, float]:
    bb = a.toCompound().BoundingBox()
    return bb.xlen, bb.ylen, bb.zlen, bb.zmin


def main(out: Path) -> int:
    (out / "module").mkdir(parents=True, exist_ok=True)
    (out / "robot").mkdir(parents=True, exist_ok=True)
    bao_cao = {"module": {}, "robot": {}}
    for ma, ham in m.TAT_CA.items():
        a, info = ham()
        a.export(str(out / "module" / f"{ma}.step"))
        bao_cao["module"][ma] = info
        print(f"module {ma:12s} {info['ten']}")
    loi = 0
    for ma in r.ROBOT:
        a, info = r.dung(ma)
        x, y, z, zmin = kich_thuoc(a)
        dat = x <= KHUNG_X + 0.5 and y <= KHUNG_Y + 0.5 and z <= KHUNG_Z + 0.5 and zmin >= -0.5
        loi += not dat
        info["kich_thuoc_mm"] = [round(x, 1), round(y, 1), round(z, 1)]
        info["trong_khung"] = dat
        a.export(str(out / "robot" / f"{ma}.step"))
        a.export(str(out / "robot" / f"{ma}.glb"))
        bao_cao["robot"][ma] = info
        print(f"robot  {ma:12s} {x:6.1f} × {y:6.1f} × {z:6.1f} mm  {'đạt' if dat else 'VƯỢT'} {KHUNG_X:.0f} × {KHUNG_Y:.0f} × {KHUNG_Z:.0f}")
    (out / "bao-cao.json").write_text(json.dumps(bao_cao, ensure_ascii=False, indent=2), encoding="utf-8")
    return 1 if loi else 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent / "out"))
