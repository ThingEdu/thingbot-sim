# TiFA — Tổ chức cuộc thi FanRoc: hai mô hình Nhiệm vụ và Thi đấu

Ngày 18/12/2026. Viết để giao cho **Claude Code CLI** trên máy Mac của anh Tuấn làm theo, từng giai đoạn một.
Đây là tài liệu **ưu tiên số 1** của TiFA hiện nay (anh Tuấn, 18/12).

## 0. Cách dùng tài liệu này (đọc trước khi làm)

- Nhánh gốc: `feat/fanroc`. Mỗi **giai đoạn** ở mục 7 là **một nhánh + một PR** vào `feat/fanroc`. Làm xong, test xanh, mở PR rồi mới sang giai đoạn sau.
- Đọc trước, theo thứ tự:
  1. Tài liệu này.
  2. `docs/fanroc/kien-truc-giai-lan.md` — hạ tầng nhiều máy (máy BTC, máy sân, máy đội, máy chủ TIFA.thing.io.vn). Tài liệu này **dùng lại**, không lặp lại.
  3. `docs/fanroc/quyet-dinh.md` (R1–R197, nhất là R141, R153, R166, R168, R170–R197).
  4. Mã: `src/fanroc/missions/*` (nhiệm vụ, chấm sao), `src/fanroc/tournament.ts` (giải mô phỏng), `src/fanroc/btc/*` + `src-tauri/src/btc.rs` (Ban tổ chức).
- Mẫu tham khảo là **URSim bản Tre Việt** (repo `tuanln/UrSim-rev`, nhánh `feat/rev-duo-starter`, chạy ở `treviet.thing.io.vn`):
  - Nhiệm vụ: `docs/superpowers/specs/2026-12-14-missions-design.md`, `src/missions/*`, `src/ui/MissionScreen.ts`.
  - Giải đấu tại lab: `docs/superpowers/specs/2026-12-13-lab-tournament-design.md`, `src/lab/tournament.ts`, `src/ui/TournamentScreen.ts`.
  - Đăng nhập Thing Notebook: `server/cuMentor.ts`.
- Mỗi quyết định kỹ thuật mới ghi một dòng R198, R199, … trong `docs/fanroc/quyet-dinh.md` (nếu `kien-truc-giai-lan.md` đã dùng số nào thì lấy số kế tiếp).
- Chỗ ghi **(giả định)** là em chọn khi anh chưa chốt: **làm theo giả định, ghi R…, không dừng lại hỏi**. Danh sách câu hỏi cho anh ở mục 8.
- Giữ phong cách sẵn có: chữ giao diện tiếng Việt, logic thuần tách khỏi DOM để test bằng `node --test`, Rust có `cargo test`, e2e như các bộ hiện có.
- **Không phá**: 12 nhiệm vụ luyện tập, Trận lẻ, Đấu tập, Giải đấu mô phỏng (1–2 bạn + đội máy), Thi qua LAN 2 máy, Ban tổ chức cho robot thật.

## 1. Mục tiêu

Một cuộc thi FanRoc trên TiFA có **hai mô hình**, giống hai phần Tre Việt đã có:

| Mô hình | Học sinh làm gì | Tre Việt đã có | TiFA đã có | TiFA còn thiếu |
| --- | --- | --- | --- | --- |
| **A. Thi Nhiệm vụ** | Lập trình robot giải các nhiệm vụ, máy chấm 0–3 sao | 10 nhiệm vụ REV DUO, chấm sao thuần, lưu sao tốt nhất, Cú giải thích khối | 12 nhiệm vụ 4 chặng, chấm sao thuần (`grade.ts`), chạy lại không cần màn 3D (`run.ts`, lời giải mẫu) | Bộ đề thi, giờ mở đề chung, đồng hồ thi, nộp bài về BTC, **chấm lại ở BTC**, bảng xếp hạng cuộc thi |
| **B. Thi Đấu** | Lái robot 2v2 trên sân FanRoc, điểm theo luật V4 | Giải tại lab: danh sách tên ⇒ lịch ⇒ 2 bạn chia đôi màn ⇒ xếp hạng, trên **một máy** | Giải mô phỏng 8 đội (1–2 bạn + đội máy), chia đôi màn (R168), LAN 2 máy, BTC robot thật | Giải **cả lớp** trên một máy (như Tre Việt), giải **nhiều máy** qua LAN (theo `kien-truc-giai-lan.md`) |

Và hai mô hình **ghép được trong một cuộc thi**: vòng Nhiệm vụ lọc đội ⇒ vòng Thi đấu chọn nhà vô địch, một bảng tổng kết.

Thất bại nếu: điểm ghi nhầm đội; đội sửa được điểm từ máy mình; mất Internet làm dừng cuộc thi; đề lộ trước giờ mở; chế độ cũ hỏng.

## 2. Quyết định đã chốt (anh Tuấn)

| Ngày | Quyết định |
| --- | --- |
| 14/12 | Vòng cơ sở: **12 nhiệm vụ bí mật** mỗi cuộc thi, thi **cùng lúc 60–90 phút** tại campus, **chạy được khi không có Internet**, ~60 đội lấy 40. Thiết kế: https://claude.ai/artifact/GEVvbJpksByeiddG8sSaDa |
| 16–17/12 | Đăng nhập duy nhất bằng **Thing Notebook** (Rogo), làm như Tre Việt. 1 kit = 1 mentor = 1 đội, tài khoản mentor hạn 3 tháng / mùa. Thi offline dùng **mã đội + PIN** in trên thẻ dự thi. |
| 18/12 | Trận đấu, vật lý, chấm điểm chạy ở **máy biên** tại điểm thi; tài khoản và điểm gom về **TIFA.thing.io.vn** trên máy 202. |
| 18/12 | Ưu tiên tổ chức cuộc thi FanRoc theo hai mô hình Nhiệm vụ và Thi đấu, như Tre Việt (tài liệu này). |

## 3. Giả định (anh chưa chốt — làm theo, ghi R…)

- **(giả định)** Đề thi Nhiệm vụ **chỉ gồm nhiệm vụ lập trình** (`kind: 'program'`, và `'match'` khi chương trình tự chạy cả trận). Không có nhiệm vụ lái tay vì không chấm lại được chính xác.
- **(giả định)** Mỗi đội **một máy**; 1–3 học sinh ngồi chung.
- **(giả định)** Điểm nhiệm vụ = sao (0–3) × hệ số độ khó (dễ ×1, vừa ×2, khó ×3); mỗi nhiệm vụ lấy lần tốt nhất. Hoà ⇒ đội **đạt điểm đó sớm hơn** xếp trên ⇒ ít lần nộp hơn.
- **(giả định)** Bảng xếp hạng Nhiệm vụ hiện trên màn chiếu, **đóng băng 15 phút cuối**.
- **(giả định)** Thi Đấu dùng **robot mẫu do BTC chọn** (`rules.stockOnly`), không robot tự chế.
- **(giả định)** Cuộc thi ghép: vòng Nhiệm vụ lấy **top N** (mặc định 40, BTC sửa được) vào vòng Thi đấu; xếp hạng chung cuối cùng **theo vòng Thi đấu**; vòng Nhiệm vụ chỉ để lọc và để hạt giống.
- **(giả định)** Giải cả lớp một máy (Giai đoạn 1) không cần tài khoản, lưu trên máy như Tre Việt.

## 4. Mô hình dữ liệu chung: Cuộc thi ⇒ Vòng

Mở rộng `src/fanroc/btc/event.ts` (không làm bộ máy mới). Một giải (`EventState`) có nhiều vòng; mỗi vòng một loại:

```ts
type RoundKind =
  | 'real'      // đã có: robot thật, trọng tài điện thoại
  | 'sim'       // Thi đấu trên TiFA, kết quả từ máy sân (kien-truc-giai-lan.md mục 4.3)
  | 'missions'  // MỚI: Thi nhiệm vụ
interface MissionsRound {
  kind: 'missions'
  packId: string            // gói đề (mục 5.1)
  durationMin: number       // 60–90
  freezeMin: number         // đóng băng bảng, mặc định 15
  openedAt: number | null   // giờ BTC bấm Mở đề (đồng hồ BTC)
  advance: number | null    // số đội đi tiếp (top N), null = không lọc
}
```

- Action mới trong `reduce`: `missions.open`, `missions.submit` (bài nộp), `missions.regrade` (BTC chấm lại xong), `missions.close`, `round.advance` (lấy top N làm danh sách đội của vòng sau).
- Xếp hạng vòng `missions` ở tệp mới `btc/missionRank.ts` (thuần, có test); vòng `sim` / `real` dùng `rank.ts` như cũ.
- File giải cũ (không có `kind`) đọc như `real`. Thêm phiên bản schema, có test đọc file cũ.

## 5. Mô hình A — Thi Nhiệm vụ

### 5.1 Gói đề

- Gói đề là **dữ liệu JSON**, không phải mã: `{ schema: 1, id, title, missions: Mission[], weights: Record<id, 1|2|3> }` dùng đúng kiểu `Mission` ở `missions/types.ts` (đã là dữ liệu thuần). `robot` / `lineup` / `toolbox` / `starter` nằm trong gói.
- Hàm `validatePack(json)` (thuần, có test): đủ trường, mỗi nhiệm vụ có ⭐, id không trùng, chỉ các loại `Goal` đã có.
- **Mã hoá**: AES-GCM 256 (Web Crypto, có sẵn trong WebView và Node). Tệp `.tifa-de` = `{ schema, id, iv, ct, sha256 }`. Khoá mở đề 128 bit hiện dạng **12 ký tự** (base32 không lẫn 0/O, 1/I) để gõ tay khi LAN hỏng.
- **Lời giải mẫu bắt buộc**: mỗi nhiệm vụ trong gói đi kèm một chương trình mẫu (không phát cho đội). Lệnh `npm run pack:check <tệp>` chạy lời giải mẫu không cần màn 3D (cách test `solutions.ts` đang làm) và báo số sao; nhiệm vụ nào không đạt ⭐⭐⭐ bằng lời giải mẫu ⇒ không cho khoá đề.
- Lệnh `npm run pack:seal <tệp.json>` ⇒ ra `.tifa-de` + khoá in ra màn hình (không ghi vào đĩa). Công cụ soạn đề có giao diện **để sau** (mục 9).
- Gói **mẫu** `packs/mau-12.json` = 12 nhiệm vụ luyện tập hiện có (để diễn tập, không bí mật). Thư mục `packs/` chỉ chứa gói mẫu; đề thật **không bao giờ commit**.

### 5.2 Chế độ thi trên máy đội

- Vào bằng ô «Vào giải» (chung với Thi đấu, `kien-truc-giai-lan.md` 4.4): tìm máy BTC ⇒ mã đội + PIN.
- Vòng đang là `missions` ⇒ màn **Phòng thi**: tên đội, đồng hồ đếm ngược **theo máy BTC**, «Chờ mở đề…», số đội đã vào.
- Máy đội nhận `.tifa-de` qua LAN lúc vào phòng. BTC bấm Mở đề ⇒ gửi khoá ⇒ máy đội giải mã **trong bộ nhớ**, không ghi bản rõ ra đĩa.
- Màn nhiệm vụ dùng lại màn ② hiện có, nhưng: chỉ hiện 12 nhiệm vụ của đề; khoá Xưởng, Trận lẻ, Giải đấu, chương trình mẫu, gợi ý có số đo **(giả định: vẫn hiện gợi ý chữ, ẩn số đo)**; Cú / chat tắt.
- Mỗi lần học sinh bấm **Chấm** ⇒ gửi bài `{ teamCode, missionId, program, seed, localStars, appVersion, t }` về BTC. Mất LAN ⇒ lưu hàng đợi trên máy, tự gửi lại; màn hiện «Đã gửi 7/9 bài».
- Hết giờ (theo BTC) ⇒ khoá nút Chấm, gửi nốt hàng đợi.
- Máy hỏng ⇒ đội vào lại trên máy khác bằng mã + PIN; BTC trả lại chương trình mới nhất mỗi nhiệm vụ.

### 5.3 Máy BTC: mở đề, đồng hồ, chấm lại

- Màn Ban tổ chức thêm thẻ vòng Nhiệm vụ: nạp `.tifa-de` (trước ngày thi), ô nhập khoá (BTC giữ), nút **Mở đề** (hai bước), **Kết thúc sớm**, **Cộng giờ** (cho cả phòng).
- **Chấm lại**: mỗi bài nộp vào hàng đợi; một **Web Worker** chạy lại chương trình trên cùng nhiệm vụ, cùng seed, không màn 3D (dùng `MissionRun` + mô phỏng như test lời giải mẫu) ⇒ sao **chính thức**. Sao máy đội báo chỉ để hiện ngay.
  - Chênh lệch (máy đội ⭐⭐⭐, BTC ⭐) ⇒ ghi nhật ký «lệch», hiện cờ cho BTC xem; điểm vẫn theo BTC.
  - Đo trước ở giai đoạn 2: thời gian chấm lại 1 bài. Mục tiêu: 60 đội × ~10 lần nộp/giờ chấm kịp trên một máy BTC (dùng `navigator.hardwareConcurrency - 1` worker). Không kịp ⇒ ghi R…, cho phép thêm **máy chấm phụ** cùng LAN.
- **Phải kiểm trước** (test bắt buộc giai đoạn 2): chạy cùng chương trình + cùng seed hai lần trên cùng máy ⇒ cùng sao. Nếu vật lý không lặp lại được hoàn toàn ⇒ chấm lại 3 lần lấy kết quả **giữa** và ghi R….
- Màn chiếu (`screen.ts`) thêm trang `nhiem-vu`: đồng hồ lớn, bảng xếp hạng (Hạng · Đội · Trường · Điểm · ⭐ từng nhiệm vụ · Lần nộp), đóng băng ⇒ hiện «Bảng đã đóng băng».
- Nhật ký: mọi bài nộp, mọi lần BTC sửa điểm (ai, lúc nào, cũ, mới) như R181.
- Xuất Excel kết quả vòng (dùng `xlsx.ts`).

### 5.4 Giao thức (thêm vào `btc/proto.ts`, cạnh vai `team` / `field` của `kien-truc-giai-lan.md` 4.3)

```ts
// khách ⇒ BTC
| { t: 'submit'; team: string; missionId: string; program: object; seed: number; localStars: number; sub: string /* id bài, chống trùng */ }
| { t: 'restore'; team: string }                       // vào lại trên máy khác
// BTC ⇒ khách
| { t: 'exam'; packId: string; enc: string /* .tifa-de */; state: 'waiting' | 'open' | 'closed'; endsAt: number | null; now: number }
| { t: 'examKey'; key: string }
| { t: 'graded'; sub: string; missionId: string; stars: number; points: number; rank: number | null }
| { t: 'restored'; programs: Record<string, object> }
```

- `sub` trùng ⇒ BTC bỏ qua (idempotent). Bài nộp sau `endsAt` ⇒ từ chối, kể cả khi đồng hồ máy đội lệch.
- Giới hạn: chương trình ≤ 256 KiB, ≤ 2 bài / giây / đội.

## 6. Mô hình B — Thi Đấu

### 6.1 Giải cả lớp trên một máy (như Tre Việt «Giải đấu tại lab»)

Mục đích: thầy cô tổ chức nhanh ở lớp, **không cần mạng, không cần tài khoản**. Đây là việc làm được ngay.

- Màn Giải đấu có thêm lựa chọn **«Giải cả lớp»** cạnh giải 8 đội hiện có.
- Nhập danh sách: mỗi dòng một đội (tên bạn hoặc tên đội), bỏ trùng, 2–24 đội. Số trận mỗi đội 1–5 (mặc định 3).
- Thể thức **(giả định)** 2v2 như FanRoc: mỗi trận 4 ghế; hai đội người chơi (một mỗi liên minh, chia đôi màn R168), hai ghế còn lại là **robot máy** mức BTC chọn (Dễ/Vừa/Khó) cùng mẫu robot. Tuỳ chọn «Đội người cả 4 ghế» khi có 4 tay cầm thì để sau.
- Xếp lịch: trộn mỗi lượt, ghép Đỏ–Xanh; số lẻ ⇒ một đội **đá bù**, không ai đá bù 2 lần khi còn đội chưa đá bù; hạn chế gặp lại (thử nhiều lần trộn, chọn lịch ít trùng nhất) — như `src/lab/tournament.ts` của Tre Việt, viết lại theo phong cách TiFA trong `src/fanroc/classTournament.ts` (thuần, có test).
- Chơi: chọn trận ⇒ màn Trước trận quen thuộc (tay cầm 1 = Đỏ, tay cầm 2 = Xanh; 1 tay cầm thì bàn phím lái Đỏ) ⇒ trận đầy đủ.
- Ghi điểm: hết trận tự ghi điểm đội; bỏ ngang không ghi; Đấu lại ⇒ kết quả mới thay cũ.
- Xếp hạng: theo luật mục E như giải hiện có (`rank.ts` / `tournament.ts`: các trận tốt nhất, hệ số nhân, hoà theo R153). Cột: Hạng · Đội · Điểm · Thắng · Trận · Cao nhất.
- Lưu một giải trong localStorage/tệp app; «Giải mới» bấm hai lần (R177); xuất Excel được.

### 6.2 Giải nhiều máy qua LAN

Làm đúng `docs/fanroc/kien-truc-giai-lan.md` giai đoạn 1–2 (phòng 4 máy `PROTO 2`, máy sân, sảnh giải, gọi lượt, vé trận, PIN, vòng `sim`). Không lặp lại ở đây.

Bổ sung cho cuộc thi ghép:
- `round.advance` từ vòng `missions` sinh danh sách đội vòng `sim`; lịch 2v2 dùng `schedule.ts`, **hạt giống** theo hạng vòng Nhiệm vụ (đội mạnh không gặp nhau ở lượt đầu).
- Sau vòng xếp hạng có thể thêm **vòng loại trực tiếp** (bán kết / chung kết liên minh) — để sau, chỉ chừa chỗ trong `RoundKind`.

## 7. Giai đoạn và tiêu chí nghiệm thu

| # | Nhánh gợi ý | Việc | Xong khi |
| --- | --- | --- | --- |
| 1 | `feat/fanroc-giai-ca-lop` | Mục 6.1 Giải cả lớp một máy | Test thuần xếp lịch (7 đội × 3 trận: không ai đá bù 2 lần, số trận mỗi đội chênh ≤ 1), xếp hạng; e2e: tạo giải 5 đội, chơi 1 trận (tua nhanh), điểm vào đúng đội; Giải đấu 8 đội cũ vẫn chạy |
| 2 | `feat/fanroc-thi-nhiem-vu` | Mục 4 (vòng `missions`) + 5.1 + 5.3 + 5.4 trên máy BTC; 5.2 trên máy đội. Vào giải bằng mã đội + PIN (phần `join role:'team'` của `kien-truc-giai-lan.md` 4.3 làm ở đây nếu chưa có) | Gói mẫu `packs/mau-12.json` qua `pack:check` (12/12 đạt ⭐⭐⭐ bằng lời giải mẫu); test mã hoá/giải mã, sai khoá; test chấm lại lặp lại được; e2e: BTC + 3 máy đội (trình duyệt dev) — mở đề, nộp, mất LAN rồi nối lại, hết giờ khoá nộp, bảng xếp hạng đúng; đo thời gian chấm lại 1 bài và ghi R… |
| 3 | `feat/fanroc-phong-4-may`, `feat/fanroc-sanh-giai` | `kien-truc-giai-lan.md` giai đoạn 1 và 2 (Thi Đấu nhiều máy) | Theo tiêu chí ở tài liệu đó |
| 4 | `feat/fanroc-cuoc-thi-ghep` | Ghép: `round.advance` top N, hạt giống, màn chiếu tổng kết (vòng Nhiệm vụ ⇒ vòng Thi đấu ⇒ bục trao giải), xuất Excel cả cuộc thi | e2e: 8 đội thi nhiệm vụ (bài nộp giả) ⇒ top 4 ⇒ 1 vòng `sim` (2 máy sân) ⇒ bảng cuối đúng; file giải mở lại sau khi tắt app |
| 5 | `feat/tifa-server` | `kien-truc-giai-lan.md` giai đoạn 3 + đồng bộ vòng `missions` (gói đề tải theo giải, kết quả nhiệm vụ đẩy lên như `Result`) | Theo tài liệu đó; **cài lên máy 202 chỉ khi anh Tuấn đồng ý** |
| 6 | — | Diễn tập 1 trường ~12 đội: 30 phút Nhiệm vụ (gói mẫu) + vòng Thi đấu 2 sân, Wi-Fi thật, thử rút mạng một máy | Ghi số đo (độ trễ, thời gian chấm lại, số lần rớt) vào R…, sửa lỗi |

Thứ tự lý do: giai đoạn 1 cho anh **dùng ngay ở lớp** (nhỏ, không mạng); giai đoạn 2 là phần **cốt lõi vòng cơ sở**; Thi Đấu nhiều máy và máy chủ phụ thuộc hạ tầng LAN lớn hơn nên làm sau.

Mỗi giai đoạn: cập nhật `docs/fanroc/huong-dan-btc.md` (cách tổ chức) và `docs/fanroc/huong-dan-hoc-sinh.md` (cách vào thi), tăng phiên bản app (0.10.x), ghi R….

## 8. Câu hỏi cho anh Tuấn (đang làm theo giả định ở mục 3)

1. Đề thi Nhiệm vụ chỉ gồm **bài lập trình**, hay giữ cả bài lái tay?
2. Mỗi đội **một máy**, hay mỗi học sinh một máy?
3. Bảng xếp hạng Nhiệm vụ: công khai, **đóng băng 15 phút cuối**, hay ẩn tới khi hết giờ?
4. Vòng Nhiệm vụ lấy **bao nhiêu đội** vào Thi đấu (mặc định 40), có chỉ tiêu theo trường không?
5. Thi Đấu: **chỉ robot mẫu** của BTC, hay cho robot tự chế từ Xưởng?
6. Giải cả lớp: 2 đội người + 2 robot máy mỗi trận là đủ, hay cần 4 bạn cùng lái (4 tay cầm)?
7. Ai soạn **đề thật đầu tiên** và hạn khi nào (cần trước diễn tập ở giai đoạn 6)?

## 9. Không làm trong đợt này

- Giao diện soạn đề kéo thả (đợt này soạn bằng JSON + `pack:check`).
- Thi online giữa các trường qua Internet; mọi bài thi vẫn ở LAN.
- Cú AI trong phòng thi; chat lớp.
- Chạy vật lý trên máy chủ 202.

## 10. Lời giao việc mẫu (dán vào Claude Code CLI)

```
Đọc docs/fanroc/to-chuc-cuoc-thi.md (mục 0 trước). Làm GIAI ĐOẠN 1 ở mục 7.
Tạo nhánh feat/fanroc-giai-ca-lop từ feat/fanroc. Theo đúng tiêu chí "Xong khi".
Chỗ chưa rõ: theo giả định mục 3, ghi R… vào docs/fanroc/quyet-dinh.md, không dừng hỏi.
Xong: chạy toàn bộ test, mở PR vào feat/fanroc, tóm tắt bằng tiếng Việt cho anh Tuấn
(đã làm gì, cách thử trong 3 bước, việc còn chờ anh).
```

Đổi «GIAI ĐOẠN 1» và tên nhánh cho các giai đoạn sau.
