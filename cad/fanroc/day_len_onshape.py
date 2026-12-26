"""Đẩy các file STEP robot mẫu FanRoc lên tài khoản Onshape: tạo một tài liệu mới, mỗi file thành một Assembly.

Chuẩn bị (một lần, trên máy của anh hoặc trong cài đặt môi trường, KHÔNG dán vào chat):
  1. Onshape › My account › Developer › API keys › Create new API key (quyền Read + Write).
  2. Đặt hai biến môi trường:
       ONSHAPE_ACCESS_KEY=...   ONSHAPE_SECRET_KEY=...
     (Onshape doanh nghiệp: thêm ONSHAPE_URL=https://<tên>.onshape.com)

Chạy:
  python cad/fanroc/xuat.py                      # tạo cad/fanroc/out/
  python cad/fanroc/day_len_onshape.py           # đẩy out/robot/*.step và out/module/*.step
  python cad/fanroc/day_len_onshape.py --thu     # chỉ liệt kê, không gọi Onshape

Dùng API REST v10 của Onshape (xác thực Basic bằng khoá API): POST /documents tạo tài liệu, POST /blobelements tải
file với translate=true để Onshape tự chuyển STEP thành Part Studio + Assembly, GET /translations/{id} chờ xong.
"""
import argparse
import base64
import json
import mimetypes
import os
import sys
import time
import urllib.request
import uuid
from pathlib import Path

API = os.environ.get("ONSHAPE_URL", "https://cad.onshape.com").rstrip("/") + "/api/v10"


def _auth() -> str:
    ak, sk = os.environ.get("ONSHAPE_ACCESS_KEY"), os.environ.get("ONSHAPE_SECRET_KEY")
    if not ak or not sk:
        sys.exit("Thiếu ONSHAPE_ACCESS_KEY / ONSHAPE_SECRET_KEY (xem đầu tệp).")
    return "Basic " + base64.b64encode(f"{ak}:{sk}".encode()).decode()


def _goi(method: str, path: str, body: bytes | None = None, ctype: str = "application/json") -> dict:
    req = urllib.request.Request(API + path, data=body, method=method)
    req.add_header("Authorization", _auth())
    req.add_header("Accept", "application/json;charset=UTF-8; qs=0.09")
    if body is not None:
        req.add_header("Content-Type", ctype)
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read() or b"{}")


def _multipart(fields: dict[str, str], file: Path) -> tuple[bytes, str]:
    b = uuid.uuid4().hex
    out = bytearray()
    for k, v in fields.items():
        out += f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
    ct = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
    out += f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="{file.name}"\r\nContent-Type: {ct}\r\n\r\n'.encode()
    out += file.read_bytes() + f"\r\n--{b}--\r\n".encode()
    return bytes(out), f"multipart/form-data; boundary={b}"


def tao_tai_lieu(ten: str) -> tuple[str, str]:
    d = _goi("POST", "/documents", json.dumps({"name": ten, "isPublic": False}).encode())
    return d["id"], d["defaultWorkspace"]["id"]


def tai_step(did: str, wid: str, f: Path) -> str:
    body, ct = _multipart({"translate": "true", "flattenAssemblies": "false", "allowFaultyParts": "true",
                           "yAxisIsUp": "false", "formatName": "STEP", "encodedFilename": f.name}, f)
    r = _goi("POST", f"/blobelements/d/{did}/w/{wid}", body, ct)
    return r.get("translationId") or r.get("id", "")


def cho_dich(tid: str, han: float = 600) -> str:
    t0 = time.time()
    while time.time() - t0 < han:
        s = _goi("GET", f"/translations/{tid}").get("requestState", "")
        if s in ("DONE", "FAILED"):
            return s
        time.sleep(3)
    return "HẾT GIỜ"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--thu_muc", default=str(Path(__file__).parent / "out"))
    ap.add_argument("--ten", default="Robot mẫu FanRoc ThingBot")
    ap.add_argument("--chi_robot", action="store_true", help="chỉ đẩy 6 robot, bỏ 11 module")
    ap.add_argument("--thu", action="store_true", help="chỉ liệt kê file sẽ đẩy")
    a = ap.parse_args()
    goc = Path(a.thu_muc)
    files = sorted((goc / "robot").glob("*.step")) + ([] if a.chi_robot else sorted((goc / "module").glob("*.step")))
    if not files:
        sys.exit(f"Không thấy file STEP trong {goc} — chạy xuat.py trước.")
    print(f"{len(files)} file → tài liệu Onshape «{a.ten}»")
    if a.thu:
        for f in files:
            print("  ", f.relative_to(goc))
        return 0
    did, wid = tao_tai_lieu(a.ten)
    print(f"Tài liệu: {API.removesuffix('/api/v10')}/documents/{did}/w/{wid}")
    loi = 0
    for f in files:
        tid = tai_step(did, wid, f)
        kq = cho_dich(tid) if tid else "KHÔNG CÓ MÃ DỊCH"
        loi += kq != "DONE"
        print(f"  {f.relative_to(goc)}: {kq}")
    return 1 if loi else 0


if __name__ == "__main__":
    sys.exit(main())
