# Nguồn

ThingBot FanRoc Challenge (bộ cài TiFa) dùng lại các phần dưới đây. Danh sách này khớp với mục ⚙ › Nguồn trong game
(`src/fanroc/credits.ts`; phép thử `credits.test.ts` giữ hai chỗ khớp nhau).

| Phần | Lấy từ | Giấy phép / quyền dùng |
|---|---|---|
| Khối lệnh + bo ThingBot ảo (ThingBlock) | https://github.com/ThingEdu/thingblock-editor commit `866ff1cc8` (thư mục anh em `../thingblock-editor-sim`, CI tải đúng commit này) | AGPL-3.0 (scratch-gui, scratch-vm, thingblock-resource, thingblock-sim), Apache-2.0 (scratch-blocks) |
| Đồ hoạ 3D three.js | https://github.com/mrdoob/three.js r180 (`three@0.180.0`) | MIT |
| Vật lý Rapier | https://github.com/dimforge/rapier.js (`@dimforge/rapier3d-compat@0.14.0`) | Apache-2.0 |
| Cách đặt vận tốc robot mỗi bước (UrSimulator) | https://github.com/AendeGitHub/UrSimulator `src/sim/RobotSim.ts` — viết lại cho đế ThingBot (`src/fanroc/robot.ts`), không chép nguyên văn | MIT (Copyright (c) 2026 Khussein) |
| Tay cầm lạ: đoán bố cục từ tư thế nghỉ, Cài nút từng bước, lưu theo id tay; camera chia đôi nhìn cố định từ phía người lái (UrSimulator) | https://github.com/AendeGitHub/UrSimulator `src/input/gamepad.ts` (`guessMapping`), `src/input/remap.ts` (`RemapWizard`), `src/camera/CameraRig.ts` (follow) — viết lại cho tay PS2 của ThingBot (`src/fanroc/gamepad.ts`: `guessMapping`, `PadSetup`, `RestTracker`; `src/fanroc/view/scene.ts`: `fieldFollow`) | MIT (Copyright (c) 2026 Khussein) |
| Mạng LAN của app desktop (tokio-tungstenite, tokio, if-addrs) | https://github.com/snapview/tokio-tungstenite (`tokio-tungstenite@0.26.2`), https://github.com/tokio-rs/tokio (`tokio@1.52.3`), https://github.com/messense/if-addrs (`if-addrs@0.13.4`) — `src-tauri/src/lan.rs` (Thi qua mạng LAN) | MIT (if-addrs: MIT hoặc BSD-3-Clause) |
| Hộp chọn tệp của app desktop (tauri-plugin-dialog, tauri-plugin-fs, rfd) | https://github.com/tauri-apps/plugins-workspace (`tauri-plugin-dialog@2.4.2`, `tauri-plugin-fs@2.5.2`), https://github.com/PolyMeilex/rfd (`rfd@0.15.4`) — `src-tauri/src/lib.rs` (`pick_open`, nhập danh sách đội / mở file giải) | MIT hoặc Apache-2.0 (rfd: MIT) |
| Đọc / ghi tệp .tb (JSZip) | https://github.com/Stuk/jszip (`jszip@3.10.1`) | MIT hoặc GPL-3.0 |
| Mã QR địa chỉ trọng tài / màn chiếu (qrcode-generator) | https://github.com/kazuhikoarase/qrcode-generator (`qrcode-generator@1.4.4`) — `src/fanroc/btc/qr.ts` (màn Ban tổ chức) | MIT (Copyright (c) 2009 Kazuhiko Arase) |
| Số đo sân + lưới núi | CAD "Lắp sân.step" do anh Tuấn (ThingEdu) gửi 03/11/2026 → `src/fanroc/layout.ts`, `src/fanroc/assets/mountain-mesh.json` | của ThingEdu, đồng ý công khai 06/11/2026 |
| Hình Mẫu Maker và linh kiện 3 mẫu cải tiến | CAD Onshape "Bộ thingbot mới" của anh Tuấn (ThingEdu) → `src/fanroc/assets/robot-maker.json`, `robot-parts.json` (công cụ `scripts/cad/`) | của ThingEdu, đồng ý công khai 06/11/2026 |
| Logo ThingEdu, Maker Việt, Làng Maker và FPT Schools | Logo ThingEdu, Maker Việt do anh Tuấn (ThingEdu) gửi, dùng từ 18/11/2026; biểu tượng Làng Maker lấy từ `stem-ai-stack/webui/brand/lang-maker-logo.png` của anh Tuấn, dán trên rào sân 3D từ 21/11/2026; logo FPT Schools do anh Tuấn gửi 16/12/2026 (logo-FSC.webp, thu nhỏ 800 px) → `src/fanroc/assets/brand/` | của ThingEdu / Maker Việt / Làng Maker / FPT Schools, chỉ dùng để ghi nhận trong game |
| Ảnh app của Làng trong phòng Lab 3D | Ảnh chụp màn hình trong kho của anh Tuấn: NeoAiSport (https://github.com/ThingEdu/NeoAiSport @aa2fd66, docs/img), vinh-de-xanh (@b620d99, docs/shots), co-tuong-neo (https://github.com/tuanln/co-tuong-neo @3863a98, docs), NeoArcade (https://github.com/ThingEdu/NeoArcade @60c04cf, prototype), thu nhỏ còn 512 px → `src/fanroc/assets/lab/` | app của ThingEdu / Dế Foundation (tác giả anh Tuấn), ảnh chỉ trưng bày trên màn hình trong game |
| Faddy Dế trên TV phòng Lab 3D | Linh vật Faddy Dế vẽ lại bằng nét canvas (`drawFaddy` trong `src/fanroc/view/lab.ts`) theo bản vẽ tay của anh Tuấn, kho https://github.com/tuanln/de-hoa-web @586e0ae `public/faddy.png` (chỉ tham khảo, không chép ảnh) | linh vật Làng Maker / Dế Foundation (tác giả anh Tuấn) |
| Workshop cơ cấu — 10 module | Bản thiết kế «Bộ 10 module cơ cấu FanRoc» của ThingEdu (Tuấn), dựng bằng Claude 3D Builds (Partdown); artifact `80fbe6d5-0aac-4d2b-955e-731752f16503`, phiên bản `1798321043-76dc`. Hình trong game (`public/workshop/m01.glb` … `m10.glb`, `manifest.json`, `scripts/workshop/joints.json`) là **bản xuất lại** từ thiết kế đó ngày 27/12/2026 bằng công cụ dòng lệnh của loại 3D Builds (cách làm: `scripts/workshop/README.md`) | của ThingEdu, đồng ý công khai |
| Luật chơi | Thể lệ FANROC 2026–2027 của Ban tổ chức FANROC — game tóm tắt bằng lời riêng, không chép văn bản | tên FANROC dùng có xin phép (06/11/2026) |

Mã của game: AGPL-3.0 (`LICENSE`), https://github.com/ThingEdu/thingbot-sim nhánh `feat/fanroc`; mã đúng của từng bản
phát hành ở tag `fanroc-v<số bản>`. Văn bản giấy phép của các phần bên thứ ba: `THIRD_PARTY_LICENSES.txt`. Bộ cài
kèm cả ba tệp `LICENSE`, `NGUON.md`, `THIRD_PARTY_LICENSES.txt`.
