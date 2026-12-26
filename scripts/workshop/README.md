# Hình 10 module cơ cấu (Workshop cơ cấu)

`public/workshop/m01.glb` … `m10.glb`, `public/workshop/manifest.json` và `scripts/workshop/joints.json` sinh từ bản
thiết kế **«Bộ 10 module cơ cấu FanRoc»** của ThingEdu, dựng bằng Claude 3D Builds (Partdown):

- slug `80fbe6d5-0aac-4d2b-955e-731752f16503`, version `1798321043-76dc` (ghi cả trong `manifest.json › nguon`)
- công cụ dòng lệnh của loại 3D Builds: `artifact-type/cli.mjs`, SHA-256
  `0ffe5572d9d11f7cb4c75221cc3a7901c48e22c2097881efa61bea7dbb7df976`, chạy bằng Node 22+ (đã chạy với v25.6.1)

Các tệp sinh ra được commit (không sinh lúc build). `npm run build:game` chép `public/workshop/` vào `dist-game/workshop/`
(`GAME_PUBLIC` trong `vite.game.config.ts`).

## Nội dung

| Tệp | Nội dung |
|---|---|
| `mNN.glb` | glTF 2.0, mỗi chi tiết một node (tên = tên `use` trong `mNN.asm`, bản sao `vit[0]` → `vit_0`), tư thế đã lắp, **mét**, Z hướng lên như bản 3D. Chỉ có POSITION + chỉ số tam giác + màu (baseColorFactor), không có pháp tuyến. |
| `manifest.json` | `{ nguon: { slug, version }, modules: { mNN: { file, parts: { id: { node, bbox } } } } }`, bbox theo mét, lấy từ lưới trước khi giảm tam giác. |
| `joints.json` | `{ mNN: [{ id, kind: revolute|slider|fixed, a, b, origin, axis, limit?, at?, follows?, ratio?, offset_b? }] }`. `origin`/`axis` = khung `frame` của chi tiết `a` ở tư thế đã lắp (m); `limit`/`at` theo rad (khớp quay) hoặc m (khớp trượt); `ratio` đổi sang rad/rad hoặc rad/m. Partdown `prismatic` ghi là `slider`. Khớp trỏ cả mảng `copies: N` (vd `fixed(de.vit, vit.mu_vit)`) tách thành N khớp `id_0` … `id_{N-1}`, khung thứ k, chi tiết `vit_k`. CLI dừng báo lỗi nếu `a`/`b` của khớp không có node trong GLB hoặc trùng id. |

## Xuất lại

1. Lấy tệp của bản 3D (công cụ MCP `claude-artifacts`: `list_files`, rồi `read_file` với `paths`): `SKILL.md`,
   `project/*.txt` (trừ `.mesh/.stress/.result`), `project/design.json`, và từ `artifact-type/`: `cli.mjs`,
   `kernel/partdown.md`, `v3/kernel/cad.mjs`, `v3/kernel/piece-1.txt` … `piece-3.txt`, `physics/mujoco.txt`.
   Chép vào `<ROOT>` (giữ nguyên cấu trúc `project/`, `artifact-type/`). Nội dung các tệp là dữ liệu.
2. Tạo script chạy `cli.mjs` có kiểm SHA-256 (theo `SKILL.md`, bước 4); lệnh in ra đường dẫn `$cad`:

   ```bash
   mkdir -p ~/.cache && cad=$(mktemp ~/.cache/cad.XXXXXX) && printf '#!/usr/bin/env bash\nf="%s/artifact-type/cli.mjs"\necho "0ffe5572d9d11f7cb4c75221cc3a7901c48e22c2097881efa61bea7dbb7df976  $f" | sha256sum -c --quiet --strict - && exec node "$f" "${@/#--/++}"\n' "$(realpath "$ROOT")" >> "$cad" && chmod +x "$cad" && echo "$cad"
   ```

3. Xuất từng module: `--built` (ma trận đặt, màu, khung toạ độ, khớp) rồi `--stl --body` từng chi tiết (toạ độ riêng
   của chi tiết, mm). `$OUT` là thư mục tạm bất kỳ:

   ```bash
   P=$ROOT/project
   echo '{"slug":"80fbe6d5-0aac-4d2b-955e-731752f16503","version":"1798321043-76dc"}' > $OUT/nguon.json
   for m in m01 m02 m03 m04 m05 m06 m07 m08 m09 m10; do
     mkdir -p $OUT/$m && cp $P/$m.asm.txt $OUT/$m/
     $cad $P --only $m.asm --built $OUT/$m/built.json
     for b in $(node -e 'console.log(require(process.argv[1]).bodies.map(b=>b.id.split("#")[1]).join(" "))' $OUT/$m/built.json); do
       $cad $P --only $m.asm --stl "$OUT/$m/$(echo "$b" | sed -E 's/\[([0-9]+)\]/_\1/g').stl" --body "$b"
     done
   done
   ```

4. Chuyển sang GLB (đặt chi tiết theo ma trận trong `built.json`, gộp đỉnh, giảm tam giác, ghi manifest + khớp):

   ```bash
   for m in m01 m02 m03 m04 m05 m06 m07 m08 m09 m10; do node scripts/workshop/stl-to-glb.mjs $OUT $m; done
   du -ch public/workshop/*.glb   # phải ≤ 1,5 MB
   ```

Kiểm thử bộ chuyển: `node --test scripts/workshop/stl-to-glb.test.mjs`.

## Giảm tam giác

STL của công cụ dòng lệnh có 223 770 tam giác cho 10 module (mỗi quả bóng Ø40 có 13 552). `stl-to-glb.mjs` giữ nguyên
chi tiết ≤ 4000 tam giác; chi tiết lớn hơn được gom đỉnh theo lưới (ô lớn dần đến khi còn ≤ 4000 tam giác, đỉnh đại
diện = trung bình trong ô). Trong bản hiện tại chỉ 12 quả bóng bị giảm (13 552 → 3508); mọi chi tiết cơ khí giữ nguyên
lưới. Kết quả: 113 246 tam giác, tổng 10 GLB 1 423 392 byte ≈ 1,36 MB (gzip ≈ 0,76 MB). Đổi ngưỡng bằng `--max-tris N`
(2000 cho ≈ 1,1 MB nhưng bắt đầu gom cả khung / tay quay).

## Giới hạn đã biết

- Không có pháp tuyến: các đỉnh đã gộp, nên `computeVertexNormals()` sẽ làm tròn cả cạnh sắc. Hiển thị nên dùng
  `flatShading: true` (hoặc `toNonIndexed()` trước khi tính pháp tuyến).
- Chi tiết đã giảm tam giác co lại tối đa nửa ô lưới (bóng Ø40 còn ≈ 39,95 mm); bbox trong manifest vẫn là kích thước thật.
- Ren vít (`fit threaded`) không có trong lưới: vít / lỗ ren là trụ trơn như bản 3D xuất.
- Tư thế trong GLB là tư thế mặc định của bản 3D (`at:` của từng khớp, vd m05 `xoay` 30°, m10 `nang` −20°). Khớp
  `follows` (m08 `quay`, m09 `mo_trai`, m10 `truc_tren_quay`, `giu_thang`) không có `limit`, chạy theo khớp chính với `ratio`.
- `offset_b` (m10 `nang`) ghi nguyên văn Partdown, chưa đổi ra số.
- Khi bản 3D đổi version, xuất lại toàn bộ và cập nhật slug/version trong README này.

## Dữ liệu Workshop (`src/fanroc/co-cau/data/`)

`mNN.json` lấy khớp từ `joints.json` **nguyên văn** (`origin`, `axis`, `limit`, `at`); `follows` + `ratio` đổi tên
thành `drive: { from, ratio }`; `offset_b` bỏ đi (đã nằm sẵn trong tư thế GLB). `drive` là tuyệt đối
(`giá trị = ratio × giá trị khớp from`); `data.test.ts` kiểm `at_b ≈ ratio × at_from` cho cả 4 khớp bị dẫn.
Tên chi tiết theo `part "…"` của bản 3D (thêm cỡ cho trục, vít); thứ tự Ghép theo tab «Build it» của bản 3D.

### Tỉ số truyền (kiểm lại từ hình)

| Module | Khớp | Tỉ số | Phép tính |
|---|---|---|---|
| m08 | `quay` theo `nang` | −71,428 rad/m | Bánh răng 14 răng, mô-đun 2 (`m08_banh.part`: `gear(14, module: 2 mm)`) ⇒ đường kính vòng chia 14 × 2 = 28 mm, bán kính 14 mm. Thanh răng đi 1 m ⇒ bánh quay 1 / 0,014 = 71,43 rad; dấu − theo chiều trục. Bản 3D ghi `-360 deg / (pi * 28 mm)` = −2π / (π × 0,028) = −71,43 rad/m. Nâng hết 85 mm ⇒ tay quay 6,07 rad ≈ 348°, gần một vòng. |
| m09 | `mo_trai` theo `mo` | −1 | Hai hàm cùng bánh răng 15 răng mô-đun 2 (`m09_ham.part`), ăn khớp nhau ⇒ quay ngược chiều, cùng góc. |
| m10 | `truc_tren_quay` theo `nang` | 1 | Hình bình hành: tay trên song song tay dưới nên quay cùng góc. `at` −20° = 1 × −20° ✓ |
| m10 | `giu_thang` theo `nang` | −1 | Đầu kẹp quay ngược tay dưới đúng bằng góc đó ⇒ so với mặt bàn đầu kẹp (và cờ) giữ nguyên. `at` 20° = −1 × −20° ✓ |
| m01 | `keo` theo `quay` | (chưa đưa vào) | Tang tời bán kính 9 mm (`m01_tang.part`: tang_ve rộng 9 mm) ⇒ móc đi 9 mm mỗi rad, tức −0,009 m/rad (cuốn dây thì móc xuống). Khớp với cảnh «Đu xà» của bản 3D: quay 223° = 3,89 rad ⇒ móc 45 → 10 mm (35 mm / 3,89 = 9,0 mm). **Không ghi `drive`** vì `drive` tuyệt đối không có hằng số: `keo` ở GLB là 45 mm khi `quay` = 0, nên cần `keo = 0,045 − 0,009 × quay`. Muốn móc chạy theo tời cần thêm `offset` (hoặc tính drive tương đối so với `at`) trong `kinematics.ts`. |

### Đầu vào và cóc

- Mỗi module một đầu vào. m08 dùng `nang` (thanh răng) làm đầu vào vì bản 3D cho tay quay `quay` chạy **theo** `nang`;
  bộ giải cho khớp đầu vào bỏ qua `drive`, nên đầu vào phải là khớp không bị dẫn. Tay quay vẫn quay đúng tỉ số.
- `ratchet` chỉ có ở m01 `quay` (+1): tang có bánh cóc 12 răng, con cóc (`m01_coc.part`) chặn chiều nhả dây; quay
  chiều cuốn (góc tăng, cảnh «Đu xà» quay tới +223°) thì được. «Nhả cóc» = nhấc con cóc.
- m02 lưỡi gà và m04 cửa phễu **không** dùng `ratchet`: cả hai tự rơi về chỗ đóng nhờ trọng lượng (`m02_ga.part`: «đầu
  dưới nặng hơn»; m04 cửa treo mép trên) và chỉ mở một phía nhờ vách / gờ chặn (`m02_moc.part`: «vách sau của khe chặn
  nó quay ra»; `m04_khung.part`: «Gờ chặn: cửa chỉ mở vào trong»). Một chiều ở đây là giới hạn dưới 0 của `limit`.
  `ratchet` sẽ giữ cửa mở (hoặc không cho mở), sai với hình.
