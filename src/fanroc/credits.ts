// Nguồn của mọi thứ game dùng lại (mã, khối, CAD, luật). Hiện ở ⚙ › Nguồn và ghi đầy đủ trong NGUON.md ở gốc kho —
// phép thử credits.test.ts giữ hai chỗ khớp nhau. Thêm thư viện / tài sản mới thì thêm một dòng ở đây.

export interface Credit {
  /** Tên hiện cho người dùng. */
  name: string
  /** Lấy từ đâu: link gốc (kèm phiên bản / commit) hoặc ghi rõ tài liệu nội bộ của ai. */
  from: string
  /** Giấy phép / quyền dùng. */
  license: string
}

export const CREDITS: readonly Credit[] = [
  {
    name: 'Khối lệnh + bo ThingBot ảo (ThingBlock)',
    from: 'https://github.com/ThingEdu/thingblock-editor @866ff1cc8',
    license: 'AGPL-3.0 (scratch-gui, scratch-vm, thingblock-resource, thingblock-sim), Apache-2.0 (scratch-blocks)',
  },
  { name: 'Đồ hoạ 3D three.js', from: 'https://github.com/mrdoob/three.js r180 (three@0.180.0)', license: 'MIT' },
  {
    name: 'Vật lý Rapier',
    from: 'https://github.com/dimforge/rapier.js (@dimforge/rapier3d-compat@0.14.0)',
    license: 'Apache-2.0',
  },
  {
    name: 'Cách đặt vận tốc robot mỗi bước (UrSimulator)',
    from: 'https://github.com/AendeGitHub/UrSimulator src/sim/RobotSim.ts — viết lại cho đế ThingBot, không chép nguyên văn',
    license: 'MIT (Copyright (c) 2026 Khussein)',
  },
  {
    name: 'Mạng LAN của app desktop (tokio-tungstenite, tokio, if-addrs)',
    from: 'https://github.com/snapview/tokio-tungstenite (tokio-tungstenite@0.26.2), https://github.com/tokio-rs/tokio (tokio@1.52.3), https://github.com/messense/if-addrs (if-addrs@0.13.4)',
    license: 'MIT (if-addrs: MIT hoặc BSD-3-Clause)',
  },
  {
    name: 'Hộp chọn tệp của app desktop (tauri-plugin-dialog, tauri-plugin-fs, rfd)',
    from: 'https://github.com/tauri-apps/plugins-workspace (tauri-plugin-dialog@2.4.2, tauri-plugin-fs@2.5.2), https://github.com/PolyMeilex/rfd (rfd@0.15.4)',
    license: 'MIT hoặc Apache-2.0 (rfd: MIT)',
  },
  { name: 'Đọc / ghi tệp .tb (JSZip)', from: 'https://github.com/Stuk/jszip (jszip@3.10.1)', license: 'MIT hoặc GPL-3.0' },
  {
    name: 'Mã QR địa chỉ trọng tài / màn chiếu (qrcode-generator)',
    from: 'https://github.com/kazuhikoarase/qrcode-generator (qrcode-generator@1.4.4)',
    license: 'MIT (Copyright (c) 2009 Kazuhiko Arase)',
  },
  {
    name: 'Số đo sân + lưới núi',
    from: 'CAD "Lắp sân.step" do anh Tuấn (ThingEdu) gửi 03/11/2026',
    license: 'của ThingEdu, đồng ý công khai 06/11/2026',
  },
  {
    name: 'Hình Mẫu Maker và linh kiện 3 mẫu cải tiến',
    from: 'CAD Onshape "Bộ thingbot mới" của anh Tuấn (ThingEdu)',
    license: 'của ThingEdu, đồng ý công khai 06/11/2026',
  },
  {
    name: 'Logo ThingEdu, Maker Việt, Làng Maker và FPT Schools',
    from: 'Logo ThingEdu và Maker Việt do anh Tuấn (ThingEdu) gửi, dùng từ 18/11/2026; biểu tượng Làng Maker (lang-maker-logo.png trong kho stem-ai-stack của anh Tuấn), dán trên rào sân 3D từ 21/11/2026; logo FPT Schools do anh Tuấn gửi 16/12/2026 (logo-FSC.webp, thu nhỏ 800 px)',
    license: 'của ThingEdu / Maker Việt / Làng Maker / FPT Schools, chỉ dùng để ghi nhận trong game',
  },
  {
    name: 'Ảnh app của Làng trong phòng Lab 3D',
    from: 'Ảnh chụp màn hình trong kho của anh Tuấn: NeoAiSport (https://github.com/ThingEdu/NeoAiSport @aa2fd66, docs/img), vinh-de-xanh (@b620d99, docs/shots), co-tuong-neo (https://github.com/tuanln/co-tuong-neo @3863a98, docs), NeoArcade (https://github.com/ThingEdu/NeoArcade @60c04cf, prototype), thu nhỏ còn 512 px',
    license: 'app của ThingEdu / Dế Foundation (tác giả anh Tuấn), ảnh chỉ trưng bày trên màn hình trong game',
  },
  {
    name: 'Luật chơi',
    from: 'Thể lệ FANROC 2026–2027 của Ban tổ chức FANROC — game tóm tắt bằng lời riêng, không chép văn bản',
    license: 'tên FANROC dùng có xin phép (06/11/2026)',
  },
]
