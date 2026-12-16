// Phòng Lab Làng Maker quanh sân (anh Tuấn 06/12): bố trí theo bản vẽ "Makerspace Lab — Maker Việt" (phòng
// 11,5 × 6,89 m, sân ở giữa): khu IoT/AI (bàn máy tính, mỗi bàn một NEO One, màn hình chiếu app của Làng), xưởng (máy
// in 3D, máy khắc laser, bàn maker, thùng K12 Maker, tủ dụng cụ), khu trưng bày (tủ cúp, bảng logo, TV), khu học nhóm
// (bàn lục giác). Chỉ là hình: không va chạm, không ảnh hưởng luật / điểm; mức đồ hoạ Thấp ẩn cả phòng.
// Toạ độ = toạ độ sân (m). Mỗi đồ đặt bằng (x, z, yaw): yaw quay mặt trước (+z cục bộ) của đồ, 0 = nhìn về Khu Điều Khiển.
import * as THREE from 'three'

/** Lòng phòng: x, z theo bản vẽ (11,5 × 6,89 m), cao trần 3 m (không vẽ trần). */
export const LAB_ROOM = { x0: -5.75, x1: 5.75, z0: -3.445, z1: 3.445, h: 3 }
/** Không đặt đồ trong khoảng này: sân + rào, Hộp Phân Phối phía xa, Khu Điều Khiển và lối đi sau nó. */
export const LAB_KEEP_OUT = { x0: -1.65, x1: 1.65, z0: -1.8, z1: 2.3 }

const brand = (f: string) => new URL(`../assets/brand/${f}`, import.meta.url).href
const app = (f: string) => new URL(`../assets/lab/${f}`, import.meta.url).href
/** Ảnh chụp màn hình app của Làng, chiếu trên màn máy tính (nguồn: NGUON.md). */
export const LAB_APPS = {
  neoaisport: app('app-neoaisport.jpg'),
  batDe: app('app-bat-de.jpg'),
  hungMua: app('app-hung-mua.jpg'),
  doBong: app('app-do-bong.jpg'),
  vinhDeXanh: app('app-vinh-de-xanh.jpg'),
  coTuong: app('app-co-tuong.jpg'),
  bayNeCot: app('app-bay-ne-cot.jpg'),
}
type AppKey = keyof typeof LAB_APPS
const LOGO = { thingedu: brand('thingedu.png'), makerViet: brand('maker-viet.png'), langMaker: brand('lang-maker.png'), fptSchools: brand('fpt-schools.png') }

export type LabKind = 'station' | 'workbench' | 'makerTable' | 'bins' | 'hexTable' | 'cabinet' | 'shelf' | 'fruitPiano' | 'filmStation'
/** Hộp chiếm sàn của từng loại đồ, toạ độ cục bộ (m): mặt trước là +z. */
export const LAB_SIZE: Record<LabKind, { x0: number; x1: number; z0: number; z1: number }> = {
  station: { x0: -0.5, x1: 0.5, z0: -0.55, z1: 0.6 }, // bàn 1 × 0,6 sát tường + ghế phía trước
  workbench: { x0: -0.8, x1: 0.8, z0: -0.35, z1: 0.75 }, // bàn 1,6 × 0,7: máy khắc laser, máy tính, máy in 3D + 2 ghế
  makerTable: { x0: -1.3, x1: 1.3, z0: -0.8, z1: 0.8 }, // bàn maker 2 × 1 + ghế quanh
  bins: { x0: -0.3, x1: 0.3, z0: -0.2, z1: 0.2 }, // chồng 3 thùng K12 Maker
  hexTable: { x0: -0.9, x1: 0.9, z0: -0.9, z1: 0.9 }, // bàn lục giác + 5 ghế
  cabinet: { x0: -0.5, x1: 0.5, z0: -0.23, z1: 0.23 }, // tủ cúp kính
  shelf: { x0: -0.7, x1: 0.7, z0: -0.2, z1: 0.2 }, // tủ dụng cụ / kit
  fruitPiano: { x0: -0.8, x1: 0.8, z0: -0.4, z1: 0.75 }, // bàn đàn hoa quả 1,6 × 0,7 sát tường + 3 ghế đẩu
  filmStation: { x0: -1.05, x1: 1.05, z0: -0.25, z1: 1.45 }, // phông xanh sát tường, bàn dựng cảnh, chân máy quay, 2 đèn
}
export interface LabItem {
  kind: LabKind
  x: number
  z: number
  yaw: number
  /** Màn hình bàn này chiếu app nào. */
  app?: AppKey
}
const FACE_X = Math.PI / 2 // lưng sát tường trái, nhìn sang +x
const FACE_Z = Math.PI // lưng sát tường gần (+z), nhìn về phía sân xa
export const LAB_ITEMS: readonly LabItem[] = [
  // Khu A — IoT/AI: chữ L ở góc xa bên trái.
  { kind: 'station', x: -5.0, z: -2.875, yaw: 0, app: 'neoaisport' },
  { kind: 'station', x: -3.9, z: -2.875, yaw: 0, app: 'batDe' },
  { kind: 'station', x: -2.8, z: -2.875, yaw: 0, app: 'hungMua' },
  { kind: 'station', x: -5.18, z: -1.7, yaw: FACE_X, app: 'doBong' },
  { kind: 'station', x: -5.18, z: -0.6, yaw: FACE_X, app: 'vinhDeXanh' },
  { kind: 'station', x: -5.18, z: 0.5, yaw: FACE_X, app: 'coTuong' },
  // Khu C — Xưởng: góc gần bên trái.
  { kind: 'workbench', x: -5.38, z: 1.9, yaw: FACE_X, app: 'bayNeCot' },
  { kind: 'makerTable', x: -3.2, z: 1.4, yaw: 0 },
  { kind: 'bins', x: -5.35, z: 3.225, yaw: FACE_Z },
  { kind: 'bins', x: -4.65, z: 3.225, yaw: FACE_Z },
  { kind: 'shelf', x: -3.4, z: 3.225, yaw: FACE_Z },
  // Khu E — Trưng bày: tủ cúp tường xa, cạnh trạm làm phim.
  { kind: 'cabinet', x: 2.45, z: -3.2, yaw: 0 },
  // Khu F — Trạm làm phim (stop-motion): góc xa bên phải, phông xanh sát tường.
  { kind: 'filmStation', x: 4.4, z: -3.19, yaw: 0 },
  // Khu G — Đàn hoa quả: sát tường phải, giữa phòng.
  { kind: 'fruitPiano', x: 5.35, z: -0.35, yaw: -FACE_X },
  // Khu D — Học nhóm: hai bàn lục giác thẳng hàng phía gần + một bàn giữa.
  { kind: 'hexTable', x: 2.75, z: 0.2, yaw: 0 },
  { kind: 'hexTable', x: 2.75, z: 2.4, yaw: 0 },
  { kind: 'hexTable', x: 4.7, z: 2.4, yaw: 0 },
]

/** Hộp chiếm sàn (toạ độ sân) của một đồ, đã quay theo yaw. */
export function labFootprint(it: LabItem): { x0: number; x1: number; z0: number; z1: number } {
  const s = LAB_SIZE[it.kind]
  const c = Math.cos(it.yaw)
  const n = Math.sin(it.yaw)
  const xs: number[] = []
  const zs: number[] = []
  for (const lx of [s.x0, s.x1])
    for (const lz of [s.z0, s.z1]) {
      xs.push(it.x + lx * c + lz * n)
      zs.push(it.z - lx * n + lz * c)
    }
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
}

export type Wall = 'far' | 'near' | 'left' | 'right'
export type WallArt = 'banner' | 'brandBoard' | 'tv'
/** Đồ treo tường: `at` = toạ độ dọc tường (x với tường xa / gần, z với tường trái / phải), `y` = mép dưới. */
export const LAB_WALL_ART: readonly { art: WallArt; wall: Wall; at: number; y: number; w: number; h: number }[] = [
  { art: 'brandBoard', wall: 'far', at: 0, y: 1.45, w: 2.4, h: 0.85 },
  { art: 'tv', wall: 'far', at: -2.05, y: 1.4, w: 1.4, h: 0.8 },
  { art: 'banner', wall: 'right', at: 1.25, y: 0.9, w: 0.7, h: 1.9 },
  { art: 'banner', wall: 'left', at: 1.9, y: 1.05, w: 0.7, h: 1.9 },
  { art: 'banner', wall: 'near', at: 0, y: 0.9, w: 0.7, h: 1.9 },
]

// ---------- Vật liệu + kết cấu vẽ bằng canvas ----------
const mat = (color: number, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...o })

/** Kết cấu canvas W × H: vẽ ngay (chưa có ảnh), rồi vẽ lại khi mọi ảnh trong `urls` đã tải xong. */
function canvasTexture(W: number, H: number, urls: string[], draw: (g: CanvasRenderingContext2D, img: (HTMLImageElement | null)[]) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  draw(g, urls.map(() => null))
  if (urls.length) {
    Promise.all(
      urls.map(
        (u) =>
          new Promise<HTMLImageElement | null>((ok) => {
            const im = new Image()
            im.onload = () => ok(im)
            im.onerror = () => ok(null)
            im.src = u
          }),
      ),
    ).then((imgs) => {
      draw(g, imgs)
      t.needsUpdate = true
    })
  }
  return t
}

/** Vẽ ảnh vừa khít (giữ tỉ lệ) trong khung (x, y, w, h). */
function contain(g: CanvasRenderingContext2D, im: HTMLImageElement | null, x: number, y: number, w: number, h: number): void {
  if (!im) return
  const s = Math.min(w / im.width, h / im.height)
  g.drawImage(im, x + (w - im.width * s) / 2, y + (h - im.height * s) / 2, im.width * s, im.height * s)
}

const FONT = '"Montserrat", "Arial Black", "Segoe UI", sans-serif'

/** Màn hình 16:10 nền đen, ảnh app ở giữa. */
function screenTexture(url: string): THREE.CanvasTexture {
  return canvasTexture(512, 320, [url], (g, [im]) => {
    g.fillStyle = '#0d1016'
    g.fillRect(0, 0, 512, 320)
    contain(g, im, 0, 0, 512, 320)
  })
}

/** Banner dọc "Hành trình khám phá công nghệ cùng Làng Maker" (theo banner thật trong phòng Làng Maker). */
function bannerTexture(): THREE.CanvasTexture {
  const W = 500
  const H = 1357
  return canvasTexture(W, H, [LOGO.makerViet, LOGO.langMaker], (g, [mv, lm]) => {
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, W, H)
    // Ba mảng màu chéo: cam trên phải, xanh lá giữa trái, xanh dương dưới phải.
    const blob = (color: string, pts: [number, number][]) => {
      g.fillStyle = color
      g.beginPath()
      g.moveTo(...pts[0])
      for (const p of pts.slice(1)) g.lineTo(...p)
      g.closePath()
      g.fill()
    }
    blob('#f26b2a', [[230, 190], [W, 150], [W, 640], [300, 560]])
    blob('#8cc63f', [[0, 260], [330, 330], [380, 720], [0, 860]])
    blob('#29a8e0', [[170, 760], [W, 620], [W, 1120], [240, 1060]])
    contain(g, mv, 24, 20, 220, 112)
    contain(g, lm, 276, 52, 48, 48)
    g.fillStyle = '#2b8a3e'
    g.font = `800 30px ${FONT}`
    g.textBaseline = 'middle'
    g.fillText('LÀNG MAKER', 330, 77, W - 340)
    g.fillStyle = '#141414'
    g.font = `900 58px ${FONT}`
    g.textBaseline = 'alphabetic'
    ;['HÀNH TRÌNH', 'KHÁM PHÁ', 'CÔNG NGHỆ', 'CÙNG', 'LÀNG MAKER'].forEach((s, k) => g.fillText(s, 34, 430 + k * 78, W - 60))
    g.font = `italic 700 34px ${FONT}`
    g.fillText('We play', 40, 1010)
    g.fillStyle = '#ffffff'
    g.fillText('We make', 300, 900)
    g.fillText('We know', 330, 250)
    g.fillStyle = '#8cc63f'
    g.fillRect(0, H - 170, W, 170)
    g.fillStyle = '#ffffff'
    g.font = `800 30px ${FONT}`
    g.fillText('STAY CONNECTED', 30, H - 110)
    g.fillText('BUILD TOGETHER', 30, H - 70)
    g.font = `600 24px ${FONT}`
    g.fillText('makerviet.org · vsteam.edu.vn', 30, H - 28, W - 60)
  })
}

/**
 * Bảng logo lớn sau sân: ThingEdu · Maker Việt · FPT Schools, Làng Maker là dòng phụ nhỏ dưới Maker Việt. Biểu tượng Làng Maker
 * trùng biểu tượng Maker Việt nên chỉ in nhỏ (anh Tuấn 11/12: bảng cũ thừa một biểu tượng to, Làng Maker phải nhỏ hơn).
 */
export const BRAND_BOARD = {
  W: 1200,
  H: 425,
  thingedu: { x: 40, y: 75, w: 400, h: 200 },
  makerViet: { x: 480, y: 30, w: 300, h: 230 },
  langMaker: { x: 540, y: 262, w: 40, h: 40 },
  // FPT Schools bên phải Maker Việt, trên dải chữ FANROC (anh Tuấn 16/12).
  fptSchools: { x: 820, y: 40, w: 350, h: 250 },
}
function brandBoardTexture(): THREE.CanvasTexture {
  const { W, H } = BRAND_BOARD
  return canvasTexture(W, H, [LOGO.thingedu, LOGO.makerViet, LOGO.langMaker, LOGO.fptSchools], (g, [te, mv, lm, fs]) => {
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, W, H)
    const t = BRAND_BOARD.thingedu
    contain(g, te, t.x, t.y, t.w, t.h)
    const m = BRAND_BOARD.makerViet
    contain(g, mv, m.x, m.y, m.w, m.h)
    const f = BRAND_BOARD.fptSchools
    contain(g, fs, f.x, f.y, f.w, f.h)
    const l = BRAND_BOARD.langMaker
    contain(g, lm, l.x, l.y, l.w, l.h)
    g.fillStyle = '#2b8a3e'
    g.font = `800 30px ${FONT}`
    g.textBaseline = 'middle'
    g.fillText('LÀNG MAKER', l.x + l.w + 10, l.y + l.h / 2 + 2)
    g.textBaseline = 'alphabetic'
    g.textAlign = 'center'
    g.fillStyle = '#1f4fa8'
    g.fillRect(0, H - 90, W, 90)
    g.fillStyle = '#ffffff'
    g.font = `800 46px ${FONT}`
    g.fillText('MAKER LAB · STEM MAKER LAB · FANROC', W / 2, H - 30, W - 60)
  })
}

/** TV: Faddy Dế chào — "Làng chế tác Game cùng AI" (anh Tuấn 11/12). */
export const TV_TEXT = 'LÀNG CHẾ TÁC GAME CÙNG AI'
function tvTexture(): THREE.CanvasTexture {
  return canvasTexture(640, 366, [], (g) => {
    const grad = g.createLinearGradient(0, 0, 640, 366)
    grad.addColorStop(0, '#13265a')
    grad.addColorStop(1, '#3a1f6b')
    g.fillStyle = grad
    g.fillRect(0, 0, 640, 366)
    // Faddy đứng trên vòng sáng bên trái.
    g.fillStyle = 'rgba(255,255,255,0.95)'
    g.beginPath()
    g.ellipse(170, 190, 155, 150, 0, 0, Math.PI * 2)
    g.fill()
    drawFaddy(g, 160, 205, 0.48)
    g.fillStyle = '#ffd34d'
    g.font = `900 40px ${FONT}`
    g.textAlign = 'left'
    g.textBaseline = 'alphabetic'
    g.fillText('FADDY DẾ', 340, 110, 280)
    g.fillStyle = '#ffffff'
    g.font = `900 38px ${FONT}`
    ;['LÀNG CHẾ TÁC', 'GAME', 'CÙNG AI'].forEach((t, k) => g.fillText(t, 340, 175 + k * 48, 280))
    g.font = `700 20px ${FONT}`
    g.fillStyle = '#9fd4ff'
    g.fillText('Làng Maker · ThingEdu', 340, 330, 280)
  })
}

/**
 * Faddy Dế vẽ nét theo bản vẽ tay của anh Tuấn (de-hoa-web `public/faddy.png`, xem NGUON.md):
 * thân nửa bầu dục xanh dương, đầu tròn xanh lá, quai xanh lá, chân mảnh bàn chân đen, râu dài.
 * Gốc toạ độ (cx, cy) là giữa mép trên thân; s = tỉ lệ (1 ≈ thân rộng 380 px).
 */
export function drawFaddy(g: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  g.save()
  g.translate(cx, cy)
  g.scale(s, s)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const line = (w: number, pts: [number, number][]) => {
    g.lineWidth = w
    g.beginPath()
    g.moveTo(pts[0][0], pts[0][1])
    for (const [x, y] of pts.slice(1)) g.lineTo(x, y)
    g.stroke()
  }
  const foot = (x: number, y: number, rx: number) => {
    g.beginPath()
    g.ellipse(x, y, rx, rx * 0.38, 0, 0, Math.PI * 2)
    g.fill()
  }
  g.strokeStyle = '#141414'
  g.fillStyle = '#141414'
  // Chân sau dài (gập lên trên thân) + râu, vẽ trước để thân che gốc.
  line(5, [[-120, 10], [-95, -120], [-150, 120]])
  foot(-168, 126, 38)
  g.lineWidth = 4
  g.beginPath()
  g.moveTo(110, -95)
  g.quadraticCurveTo(170, -190, 270, -230)
  g.moveTo(130, -75)
  g.quadraticCurveTo(190, -150, 285, -150)
  g.stroke()
  // Thân: nửa bầu dục xanh dương, phần dưới sẫm hơn.
  g.fillStyle = '#2443c4'
  g.beginPath()
  g.moveTo(-190, 0)
  g.lineTo(190, 0)
  g.ellipse(0, 0, 190, 160, 0, 0, Math.PI)
  g.fill()
  g.fillStyle = '#1a2f96'
  g.beginPath()
  g.ellipse(0, 55, 165, 100, 0, 0.1, Math.PI - 0.1)
  g.fill()
  g.fillStyle = '#ffffff'
  g.beginPath()
  g.arc(130, 45, 13, 0, Math.PI * 2)
  g.fill()
  // Chân dưới thân.
  g.fillStyle = '#141414'
  line(5, [[30, 150], [40, 200]])
  foot(50, 206, 24)
  line(5, [[100, 135], [125, 200]])
  foot(137, 206, 24)
  line(5, [[155, 95], [200, 175]])
  foot(213, 179, 24)
  // Quai xanh lá từ đầu xuống bụng.
  g.fillStyle = '#9ed85a'
  g.strokeStyle = '#141414'
  g.lineWidth = 3
  g.beginPath()
  g.roundRect(48, 0, 26, 150, 12)
  g.fill()
  g.stroke()
  // Đầu tròn xanh lá + mắt.
  g.beginPath()
  g.arc(70, -40, 78, 0, Math.PI * 2)
  g.fill()
  g.stroke()
  g.fillStyle = '#7fbf3f'
  g.beginPath()
  g.arc(70, -40, 78, 0.2, Math.PI - 0.2)
  g.fill()
  g.fillStyle = '#ffffff'
  g.beginPath()
  g.arc(98, -55, 10, 0, Math.PI * 2)
  g.fill()
  g.stroke()
  g.fillStyle = '#141414'
  g.beginPath()
  g.arc(101, -55, 4, 0, Math.PI * 2)
  g.fill()
  g.restore()
}

/** Màn hình đàn hoa quả: app NEO Piano (theo ảnh trạm thật) — 12 phím trắng gán phím bàn phím, phím đen xen giữa. */
export const PIANO_KEYS = ['←', '↑', '→', '↓', 'SPACE', 'A', 'S', 'D', 'F', 'G', 'H', 'J']
function pianoTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 320, [], (g) => {
    g.fillStyle = '#eef0f3'
    g.fillRect(0, 0, 512, 320)
    g.fillStyle = '#2a2d33'
    g.fillRect(0, 0, 512, 44)
    g.fillStyle = '#ffffff'
    g.font = `800 24px ${FONT}`
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    g.fillText('NEO Piano', 16, 23)
    g.font = `600 14px ${FONT}`
    g.fillStyle = '#7ee08a'
    g.textAlign = 'right'
    g.fillText('● Audio ready', 496, 23)
    const n = PIANO_KEYS.length
    const x0 = 20
    const kw = (512 - 2 * x0) / n
    const y0 = 80
    const kh = 190
    g.fillStyle = '#ffffff'
    g.fillRect(x0, y0, kw * n, kh)
    g.strokeStyle = '#1b1b1b'
    g.lineWidth = 2
    g.textAlign = 'center'
    g.fillStyle = '#1b1b1b'
    PIANO_KEYS.forEach((t, i) => {
      g.strokeRect(x0 + i * kw, y0, kw, kh)
      g.font = `800 ${t.length > 1 ? 11 : 20}px ${FONT}`
      g.fillText(t, x0 + i * kw + kw / 2, y0 + kh - 28)
    })
    // Phím đen: mẫu 2–3 như đàn thật, bỏ qua sau phím thứ 3 và 7 của mỗi quãng tám.
    for (let i = 0; i < n - 1; i++) {
      if (i % 7 === 2 || i % 7 === 6) continue
      g.fillRect(x0 + (i + 1) * kw - kw * 0.3, y0, kw * 0.6, kh * 0.6)
    }
  })
}

/** Nhãn nắp hộp kit "ROBOT BẮN BÓNG" của Maker Việt (theo ảnh hộp thật). */
function kitLabelTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 160, [LOGO.makerViet], (g, [mv]) => {
    g.fillStyle = '#f4fbff'
    g.fillRect(0, 0, 256, 160)
    contain(g, mv, 10, 12, 56, 56)
    g.fillStyle = '#1f4fa8'
    g.font = `900 22px ${FONT}`
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    g.fillText('ROBOT', 76, 30)
    g.fillText('BẮN BÓNG', 76, 58, 170)
    g.fillStyle = '#f08a1c'
    g.fillRect(10, 86, 150, 10)
    g.fillStyle = '#2bb0e8'
    g.fillRect(10, 104, 110, 8)
    g.fillStyle = '#1b2433'
    for (const x of [196, 226]) g.fillRect(x - 13, 100, 26, 26)
  })
}

/** Mặt trước NEO One (máy trắng, chữ xám — theo ảnh sản phẩm thingedges.com). */
function neoTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 64, [], (g) => {
    g.fillStyle = '#f4f5f7'
    g.fillRect(0, 0, 256, 64)
    g.fillStyle = '#4a4f57'
    g.font = `900 34px ${FONT}`
    g.textBaseline = 'middle'
    g.fillText('NEO', 60, 34)
    g.font = `500 34px ${FONT}`
    g.fillText('One', 60 + g.measureText('NEO ').width + 14, 34)
  })
}
/** Mặt trên NEO One: nửa trái sọc chéo. */
function neoTopTexture(): THREE.CanvasTexture {
  return canvasTexture(128, 128, [], (g) => {
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, 128, 128)
    g.strokeStyle = '#dfe2e7'
    g.lineWidth = 2
    for (let d = -128; d < 128; d += 9) {
      g.beginPath()
      g.moveTo(d, 0)
      g.lineTo(d + 128, 128)
      g.stroke()
    }
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.moveTo(128, 0)
    g.lineTo(0, 128)
    g.lineTo(128, 128)
    g.fill()
  })
}

/** Nhãn thùng K12 Maker. */
function k12Texture(): THREE.CanvasTexture {
  return canvasTexture(320, 110, [LOGO.makerViet], (g, [mv]) => {
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, 320, 110)
    contain(g, mv, 10, 10, 90, 90)
    g.font = `900 46px ${FONT}`
    g.textBaseline = 'middle'
    g.fillStyle = '#1f4fa8'
    g.fillText('K12', 108, 56)
    g.fillStyle = '#e23b32'
    const x = 108 + g.measureText('K12 ').width
    g.fillText('MAKER', x, 56, 316 - x)
  })
}

/** Chữ trên mặt máy khắc laser. */
function laserTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 64, [], (g) => {
    g.fillStyle = '#3a3d42'
    g.fillRect(0, 0, 256, 64)
    g.fillStyle = '#e8e8e8'
    g.font = `italic 800 34px ${FONT}`
    g.textBaseline = 'middle'
    g.fillText('FALCON', 20, 34)
  })
}

/** Số giả ngẫu nhiên cố định (mỗi lần mở game sàn y hệt). */
function seeded(seed: number): () => number {
  let s = seed
  return () => ((s = (s * 1664525 + 1013904223) >>> 0), s / 2 ** 32)
}

/** Sàn đá xám vân trắng. */
function floorTexture(): THREE.CanvasTexture {
  const t = canvasTexture(512, 512, [], (g) => {
    g.fillStyle = '#b9bcc0'
    g.fillRect(0, 0, 512, 512)
    const r = seeded(7)
    g.lineCap = 'round'
    for (let k = 0; k < 26; k++) {
      g.strokeStyle = r() < 0.6 ? 'rgba(255,255,255,0.35)' : 'rgba(90,95,100,0.22)'
      g.lineWidth = 1 + r() * 3
      g.beginPath()
      let x = r() * 512
      let y = r() * 512
      g.moveTo(x, y)
      for (let i = 0; i < 6; i++) g.lineTo((x += (r() - 0.3) * 120), (y += (r() - 0.5) * 60))
      g.stroke()
    }
    // Ron gạch 0,8 m (kết cấu lặp mỗi 0,8 m).
    g.strokeStyle = 'rgba(255,255,255,0.55)'
    g.lineWidth = 2
    g.strokeRect(0, 0, 512, 512)
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set((LAB_ROOM.x1 - LAB_ROOM.x0) / 0.8, (LAB_ROOM.z1 - LAB_ROOM.z0) / 0.8)
  return t
}

/** Tường xám sọc dọc mảnh. */
function wallTexture(): THREE.CanvasTexture {
  const t = canvasTexture(256, 256, [], (g) => {
    g.fillStyle = '#74777b'
    g.fillRect(0, 0, 256, 256)
    const r = seeded(3)
    for (let x = 0; x < 256; x += 1 + Math.floor(r() * 3)) {
      g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'
      g.fillRect(x, 0, 1, 256)
    }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(8, 3)
  return t
}

// ---------- Dựng hình ----------
interface Kit {
  wood: THREE.Material
  black: THREE.Material
  white: THREE.Material
  grey: THREE.Material
  glass: THREE.Material
  gold: THREE.Material
  neo: THREE.Material
  neoTop: THREE.Material
  k12: THREE.Material
  laser: THREE.Material
  orangeLid: THREE.Material
  green: THREE.Material
  toolbox: THREE.Material
  kitBody: THREE.Material
  kitLid: THREE.Material
  kitPinkBody: THREE.Material
  kitPinkLid: THREE.Material
  kitLabel: THREE.Material
  partYellow: THREE.Material
  piano: THREE.Material
  pcb: THREE.Material
  banana: THREE.Material
  orange: THREE.Material
  apple: THREE.Material
  lime: THREE.Material
  wireRed: THREE.Material
  wireBlack: THREE.Material
  chroma: THREE.Material
  softbox: THREE.Material
  screens: Map<AppKey, THREE.Material>
}

function box(p: THREE.Object3D, m: THREE.Material, sx: number, sy: number, sz: number, x: number, y: number, z: number): THREE.Mesh {
  const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m)
  o.position.set(x, y, z)
  p.add(o)
  return o
}
function cyl(p: THREE.Object3D, m: THREE.Material, r: number, h: number, x: number, y: number, z: number, seg = 16): THREE.Mesh {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m)
  o.position.set(x, y, z)
  p.add(o)
  return o
}
/** Tấm phẳng có ảnh, mặt nhìn +z cục bộ. */
function plate(p: THREE.Object3D, m: THREE.Material, w: number, h: number, x: number, y: number, z: number): THREE.Mesh {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m)
  o.position.set(x, y, z)
  p.add(o)
  return o
}

const DESK_Y = 0.75
/** Bàn gỗ chân chữ X đen, mặt bàn w × d, tâm (x, z). */
function desk(p: THREE.Object3D, k: Kit, w: number, d: number, x: number, z: number): void {
  box(p, k.wood, w, 0.03, d, x, DESK_Y - 0.015, z)
  for (const sx of [-1, 1]) {
    const leg = box(p, k.black, 0.04, 0.95, 0.04, x + sx * (w / 2 - 0.08), DESK_Y / 2, z)
    leg.rotation.x = 0.62
    const leg2 = box(p, k.black, 0.04, 0.95, 0.04, x + sx * (w / 2 - 0.08), DESK_Y / 2, z)
    leg2.rotation.x = -0.62
  }
}
/** Ghế nhựa đen bốn chân sắt (dãy máy tính), lưng ghế về +z; hai chân sau kéo lên đỡ lưng ghế. */
function chair(p: THREE.Object3D, k: Kit, x: number, z: number): void {
  box(p, k.black, 0.42, 0.04, 0.42, x, 0.45, z)
  box(p, k.black, 0.42, 0.34, 0.03, x, 0.68, z + 0.2)
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) cyl(p, k.grey, 0.014, sz > 0 ? 0.85 : 0.43, x + sx * 0.18, sz > 0 ? 0.425 : 0.215, z + sz * 0.18, 8)
  for (const sx of [-1, 1]) box(p, k.grey, 0.012, 0.012, 0.36, x + sx * 0.18, 0.12, z) // thanh giằng
}
/** Ghế đẩu gỗ bốn chân sắt đen (chân choãi đều quanh mặt ghế) + vòng gác chân. */
function stool(p: THREE.Object3D, k: Kit, x: number, z: number, h = 0.62): void {
  cyl(p, k.wood, 0.16, 0.03, x, h, z, 20)
  for (let n = 0; n < 4; n++) {
    const a = Math.PI / 4 + (n * Math.PI) / 2
    const leg = cyl(p, k.black, 0.012, h, x + Math.cos(a) * 0.115, h / 2, z + Math.sin(a) * 0.115, 6)
    // Choãi ra ngoài: đỉnh vào trong 0,09, chân ra 0,14.
    leg.rotation.set(Math.sin(a) * 0.08, 0, -Math.cos(a) * 0.08)
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.008, 4, 20), k.black)
  ring.rotation.x = Math.PI / 2
  ring.position.set(x, 0.22, z)
  p.add(ring)
}
/** Màn hình + bàn phím + NEO One trên mặt bàn, màn quay về +z. */
function computer(p: THREE.Object3D, k: Kit, x: number, z: number, screen: THREE.Material, neoAt: [number, number] | null = [0.36, 0.04]): void {
  box(p, k.black, 0.06, 0.12, 0.05, x, DESK_Y + 0.06, z - 0.02)
  box(p, k.black, 0.56, 0.35, 0.03, x, DESK_Y + 0.28, z)
  plate(p, screen, 0.53, 0.32, x, DESK_Y + 0.28, z + 0.0155)
  box(p, k.black, 0.42, 0.015, 0.13, x, DESK_Y + 0.008, z + 0.2)
  if (neoAt) neoOne(p, k, x + neoAt[0], z + neoAt[1])
}

/** Hộp kit lắp ghép nhựa (thân xanh nhạt nắp xanh đậm, hoặc hồng), nhãn trên nắp; hộp 0,42 × 0,3 × 0,17 m. */
function kitBox(p: THREE.Object3D, k: Kit, x: number, z: number, yaw: number, pink = false): void {
  const g = new THREE.Group()
  g.position.set(x, DESK_Y, z)
  g.rotation.y = yaw
  box(g, pink ? k.kitPinkBody : k.kitBody, 0.4, 0.14, 0.28, 0, 0.07, 0)
  box(g, pink ? k.kitPinkLid : k.kitLid, 0.42, 0.03, 0.3, 0, 0.155, 0)
  const lab = plate(g, k.kitLabel, 0.26, 0.16, 0, 0.1705, 0)
  lab.rotation.x = -Math.PI / 2
  p.add(g)
}
/** Vài thanh lắp ghép vàng/đen rải trên bàn. */
function looseParts(p: THREE.Object3D, k: Kit, x: number, z: number): void {
  const parts: [number, number, number, number][] = [[0, 0, 0.12, 0.3], [0.07, 0.05, 0.08, -0.6], [-0.06, 0.07, 0.1, 1.2], [0.03, -0.06, 0.06, 0.9], [-0.08, -0.03, 0.05, -0.2]]
  parts.forEach(([dx, dz, len, r], n) => {
    const b = box(p, n === 3 ? k.black : k.partYellow, len, 0.012, 0.016, x + dx, DESK_Y + 0.006 + (n % 2) * 0.012, z + dz)
    b.rotation.y = r
  })
}

/** Máy NEO One: hộp vuông trắng dẹt, chữ "NEO One" mặt trước, nửa mặt trên sọc chéo. */
function neoOne(p: THREE.Object3D, k: Kit, x: number, z: number): void {
  box(p, k.white, 0.13, 0.032, 0.13, x, DESK_Y + 0.016, z)
  const top = plate(p, k.neoTop, 0.128, 0.128, x, DESK_Y + 0.0325, z)
  top.rotation.x = -Math.PI / 2
  plate(p, k.neo, 0.12, 0.03, x, DESK_Y + 0.016, z + 0.0655)
}

/** Bàn xưởng: tâm x và bề rộng (m) của ba máy dàn ngang trên mặt bàn 1,6 m — không được chồng nhau. */
export const WORKBENCH_X = { laser: { x: -0.52, w: 0.5 }, monitor: { x: 0.02, w: 0.56 }, printer: { x: 0.6, w: 0.38 } }

function buildItem(it: LabItem, k: Kit): THREE.Group {
  const g = new THREE.Group()
  const screen = it.app ? k.screens.get(it.app)! : k.screens.get('neoaisport')!
  switch (it.kind) {
    case 'station':
      desk(g, k, 1.0, 0.6, 0, -0.25)
      computer(g, k, 0, -0.38, screen)
      chair(g, k, 0, 0.3)
      break
    case 'workbench': {
      desk(g, k, 1.6, 0.7, 0, 0)
      // Máy khắc laser: thân xám, nắp mica cam.
      // Ba món xếp không chồng nhau: laser x −0,77…−0,27 | màn hình −0,26…0,30 (NEO One trước, 0,28…0,41) | máy in 0,41…0,79.
      const { laser: L, monitor: M, printer: P } = WORKBENCH_X
      box(g, k.grey, L.w, 0.2, 0.45, L.x, DESK_Y + 0.1, -0.05)
      box(g, k.orangeLid, L.w - 0.02, 0.06, 0.43, L.x, DESK_Y + 0.23, -0.05)
      plate(g, k.laser, 0.22, 0.055, L.x, DESK_Y + 0.13, 0.1755)
      computer(g, k, M.x, -0.18, screen, [0.32, 0.2])
      // Máy in 3D kiểu cần chữ L: đế trắng, bàn in, cột, thanh ngang, đầu in, cuộn nhựa xanh trên đỉnh cột.
      box(g, k.white, P.w, 0.07, 0.32, P.x, DESK_Y + 0.035, 0)
      box(g, k.grey, 0.27, 0.01, 0.27, P.x + 0.03, DESK_Y + 0.09, 0.01)
      box(g, k.grey, 0.05, 0.44, 0.05, P.x - 0.16, DESK_Y + 0.29, -0.1)
      box(g, k.grey, 0.32, 0.04, 0.04, P.x, DESK_Y + 0.33, -0.1)
      box(g, k.green, 0.06, 0.08, 0.06, P.x + 0.05, DESK_Y + 0.29, -0.07)
      cyl(g, k.green, 0.09, 0.06, P.x - 0.16, DESK_Y + 0.6, -0.1, 24).rotation.z = Math.PI / 2
      // 2 ghế đẩu (máy tính là NEO One trên bàn, không còn cây máy dưới gầm).
      stool(g, k, 0.25, 0.55)
      stool(g, k, 0.62, 0.55)
      break
    }
    case 'makerTable':
      desk(g, k, 2.0, 1.0, 0, 0)
      // Hộp kit lắp ghép xếp hàng trên bàn + linh kiện đang lắp dở (theo ảnh phòng Làng Maker thật).
      kitBox(g, k, -0.7, -0.25, 0)
      kitBox(g, k, -0.22, -0.25, 0)
      kitBox(g, k, 0.26, -0.25, 0, true)
      kitBox(g, k, 0.74, -0.25, 0)
      looseParts(g, k, -0.35, 0.2)
      looseParts(g, k, 0.4, 0.22)
      for (const [x, z] of [[-0.6, -0.68], [0.6, -0.68], [-0.6, 0.68], [0.6, 0.68], [-1.15, 0], [1.15, 0]]) stool(g, k, x, z)
      break
    case 'bins':
      for (let n = 0; n < 3; n++) {
        const y = 0.15 + n * 0.29
        box(g, k.glass, 0.58, 0.27, 0.38, 0, y, 0)
        box(g, k.white, 0.6, 0.03, 0.4, 0, y + 0.145, 0)
        plate(g, k.k12, 0.3, 0.1, 0, y, 0.191)
        box(g, k.wood, 0.5, 0.1, 0.3, 0, y - 0.07, 0) // kit bên trong
      }
      break
    case 'hexTable': {
      const top = cyl(g, k.wood, 0.6, 0.035, 0, DESK_Y - 0.018, 0, 6)
      top.rotation.y = Math.PI / 6
      for (let n = 0; n < 4; n++) cyl(g, k.black, 0.02, DESK_Y - 0.03, Math.cos(n * 1.571 + 0.785) * 0.4, (DESK_Y - 0.03) / 2, Math.sin(n * 1.571 + 0.785) * 0.4, 6)
      for (let n = 0; n < 5; n++) stool(g, k, Math.cos((n * 2 * Math.PI) / 5) * 0.72, Math.sin((n * 2 * Math.PI) / 5) * 0.72)
      // Mỗi bàn nhóm một bộ hộp kit: 2 hộp + linh kiện rải ra lắp.
      kitBox(g, k, -0.12, -0.18, 0.2, Math.abs(it.x + it.z) % 2 > 1)
      kitBox(g, k, 0.1, 0.2, -0.15)
      looseParts(g, k, 0.3, -0.12)
      break
    }
    case 'cabinet':
      box(g, k.wood, 1.0, 1.8, 0.04, 0, 0.9, -0.21)
      for (const sx of [-1, 1]) box(g, k.wood, 0.04, 1.8, 0.46, sx * 0.48, 0.9, 0)
      for (const y of [0.05, 0.6, 1.15, 1.78]) box(g, k.wood, 0.96, 0.03, 0.42, 0, y, 0)
      box(g, k.glass, 0.94, 1.7, 0.01, 0, 0.92, 0.225)
      for (const y of [0.6, 1.15]) for (const x of [-0.28, 0, 0.28]) {
        cyl(g, k.gold, 0.035, 0.14, x, y + 0.085, 0, 12)
        const cup = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), k.gold)
        cup.rotation.x = Math.PI
        cup.position.set(x, y + 0.21, 0)
        g.add(cup)
      }
      break
    case 'fruitPiano': {
      // Đàn hoa quả: mỗi quả nối một dây kẹp cá sấu về mạch (kiểu Makey Makey) cắm NEO One, màn hình chiếu phím đàn.
      desk(g, k, 1.6, 0.7, 0, 0)
      computer(g, k, -0.45, -0.2, k.piano)
      box(g, k.pcb, 0.14, 0.012, 0.09, 0.05, DESK_Y + 0.006, -0.18)
      const fruits: [THREE.Material, number, number][] = [
        [k.banana, 0.07, 0], [k.orange, 0.045, 0], [k.apple, 0.045, 0], [k.orange, 0.045, 0], [k.lime, 0.035, 0], [k.apple, 0.045, 0],
      ]
      fruits.forEach(([m, r], n) => {
        const fx = -0.2 + n * 0.17
        const fz = 0.12
        if (m === k.banana) {
          const b = cyl(g, m, 0.022, 0.2, fx, DESK_Y + 0.025, fz, 10)
          b.rotation.z = Math.PI / 2
          b.rotation.y = 0.4
        } else {
          const f = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m)
          f.position.set(fx, DESK_Y + r, fz)
          g.add(f)
        }
        // dây từ quả về mạch
        const len = Math.hypot(fx - 0.05, fz + 0.18)
        const w = box(g, n % 2 ? k.wireRed : k.wireBlack, 0.006, 0.006, len, (fx + 0.05) / 2, DESK_Y + 0.004, (fz - 0.18) / 2)
        w.rotation.y = Math.atan2(fx - 0.05, fz + 0.18)
      })
      for (const x of [-0.45, 0.05, 0.55]) stool(g, k, x, 0.55)
      break
    }
    case 'filmStation': {
      // Trạm làm phim stop-motion: phông xanh cong chân sát tường, bàn dựng cảnh đất nặn, chân máy quay + máy, hai đèn hộp.
      box(g, k.chroma, 2.0, 2.2, 0.02, 0, 1.1, -0.22)
      const sweep = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 2.0, 16, 1, true, 0, Math.PI / 2), k.chroma)
      sweep.rotation.z = Math.PI / 2
      sweep.rotation.x = Math.PI
      sweep.position.set(0, 0.25, 0.03)
      g.add(sweep)
      box(g, k.chroma, 2.0, 0.01, 0.6, 0, 0.005, 0.55)
      // bàn dựng cảnh + nhân vật đất nặn
      box(g, k.white, 0.9, 0.6, 0.55, 0, 0.3, 0.45)
      for (const [x, m] of [[-0.2, k.orange], [0.05, k.lime], [0.25, k.apple]] as [number, THREE.Material][]) {
        cyl(g, m, 0.035, 0.09, x, 0.645, 0.5, 10)
        const h = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), m)
        h.position.set(x, 0.72, 0.5)
        g.add(h)
      }
      // chân máy quay ba chân + máy
      for (let n = 0; n < 3; n++) {
        const a = (n * 2 * Math.PI) / 3
        const leg = cyl(g, k.black, 0.01, 1.3, Math.sin(a) * 0.16, 0.62, 1.25 + Math.cos(a) * 0.16, 6)
        leg.rotation.set(Math.cos(a) * 0.14, 0, -Math.sin(a) * 0.14)
      }
      box(g, k.black, 0.16, 0.1, 0.1, 0, 1.3, 1.22)
      cyl(g, k.grey, 0.035, 0.08, 0, 1.3, 1.14, 12).rotation.x = Math.PI / 2
      // hai đèn hộp chéo hai bên
      for (const sx of [-1, 1]) {
        cyl(g, k.black, 0.012, 1.6, sx * 0.85, 0.8, 1.0, 6)
        const sb = box(g, k.softbox, 0.4, 0.4, 0.05, sx * 0.85, 1.65, 1.0)
        sb.rotation.y = sx * 0.6
        sb.rotation.x = -0.25
      }
      break
    }
    case 'shelf': {
      box(g, k.wood, 1.4, 1.6, 0.03, 0, 0.8, -0.185)
      for (const x of [-0.69, -0.23, 0.23, 0.69]) box(g, k.wood, 0.03, 1.6, 0.4, x, 0.8, 0)
      const r = seeded(11)
      for (const y of [0.02, 0.4, 0.8, 1.2, 1.58]) box(g, k.wood, 1.4, 0.03, 0.4, 0, y, 0)
      for (const y of [0.04, 0.42, 0.82, 1.22]) for (const x of [-0.46, 0, 0.46]) {
        const h = 0.12 + r() * 0.2
        box(g, r() < 0.5 ? k.white : k.toolbox, 0.36, h, 0.3, x, y + h / 2, 0)
      }
      break
    }
  }
  g.position.set(it.x, 0, it.z)
  g.rotation.y = it.yaw
  return g
}

/** Dựng cả phòng; mọi vật liệu / kết cấu dùng chung trong nhóm (giải phóng cùng cảnh). */
export function buildLab(): THREE.Group {
  const lab = new THREE.Group()
  lab.name = 'lab'
  const R = LAB_ROOM
  const W = R.x1 - R.x0
  const D = R.z1 - R.z0

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.35, metalness: 0.05 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.set((R.x0 + R.x1) / 2, -0.001, (R.z0 + R.z1) / 2)
  floor.receiveShadow = true
  lab.add(floor)

  // Tường: tấm một mặt nhìn vào trong ⇒ camera ở ngoài phòng (Toàn sân trên khung dọc) nhìn xuyên qua.
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTexture(), roughness: 0.9 })
  const trim = mat(0xf2f2f0, { roughness: 0.5 })
  const walls: Record<Wall, { len: number; x: number; z: number; yaw: number }> = {
    far: { len: W, x: 0, z: R.z0, yaw: 0 },
    near: { len: W, x: 0, z: R.z1, yaw: Math.PI },
    left: { len: D, x: R.x0, z: 0, yaw: Math.PI / 2 },
    right: { len: D, x: R.x1, z: 0, yaw: -Math.PI / 2 },
  }
  for (const w of Object.values(walls)) {
    const g = new THREE.Group()
    g.position.set(w.x, 0, w.z)
    g.rotation.y = w.yaw
    plate(g, wallMat, w.len, R.h, 0, R.h / 2, 0)
    plate(g, trim, w.len, 0.08, 0, 0.04, 0.003) // len chân tường trắng
    plate(g, trim, w.len, 0.1, 0, R.h - 0.05, 0.003) // phào trần
    lab.add(g)
  }

  const art: Record<WallArt, THREE.Material> = {
    banner: new THREE.MeshStandardMaterial({ map: bannerTexture(), roughness: 0.85 }),
    brandBoard: new THREE.MeshStandardMaterial({ map: brandBoardTexture(), roughness: 0.6 }),
    tv: new THREE.MeshBasicMaterial({ map: tvTexture() }),
  }
  const frame = mat(0x111214, { roughness: 0.4 })
  for (const a of LAB_WALL_ART) {
    const w = walls[a.wall]
    const g = new THREE.Group()
    // Toạ độ dọc tường → toạ độ cục bộ của tấm tường (trục x cục bộ của tường quay theo yaw).
    const along = a.wall === 'far' ? a.at : a.wall === 'near' ? -a.at : a.wall === 'left' ? -a.at : a.at
    g.position.set(w.x, 0, w.z)
    g.rotation.y = w.yaw
    if (a.art === 'tv') box(g, frame, a.w + 0.05, a.h + 0.05, 0.05, along, a.y + a.h / 2, 0.03)
    plate(g, art[a.art], a.w, a.h, along, a.y + a.h / 2, a.art === 'tv' ? 0.0555 : 0.006)
    lab.add(g)
  }

  const kit: Kit = {
    wood: mat(0xc99a5e, { roughness: 0.6 }),
    black: mat(0x1a1b1e, { roughness: 0.5 }),
    white: mat(0xf2f2f0, { roughness: 0.5 }),
    grey: mat(0x8a8e94, { roughness: 0.45, metalness: 0.3 }),
    glass: mat(0xdfe8ef, { transparent: true, opacity: 0.32, roughness: 0.1, depthWrite: false }),
    gold: mat(0xe0b03a, { roughness: 0.3, metalness: 0.8 }),
    neo: new THREE.MeshBasicMaterial({ map: neoTexture() }),
    neoTop: new THREE.MeshStandardMaterial({ map: neoTopTexture(), roughness: 0.6 }),
    k12: new THREE.MeshStandardMaterial({ map: k12Texture(), roughness: 0.7 }),
    laser: new THREE.MeshStandardMaterial({ map: laserTexture(), roughness: 0.5 }),
    orangeLid: mat(0xff8a1f, { transparent: true, opacity: 0.75, roughness: 0.15 }),
    green: mat(0x3fbf5a, { roughness: 0.5 }),
    toolbox: mat(0x2b5a8a, { roughness: 0.5 }),
    kitBody: mat(0x9cc9b4, { roughness: 0.6 }),
    kitLid: mat(0x2f6f66, { roughness: 0.5 }),
    kitPinkBody: mat(0xf3c9cf, { roughness: 0.6 }),
    kitPinkLid: mat(0xf0b3bd, { roughness: 0.5 }),
    kitLabel: new THREE.MeshStandardMaterial({ map: kitLabelTexture(), roughness: 0.6 }),
    partYellow: mat(0xf5c518, { roughness: 0.5 }),
    piano: new THREE.MeshBasicMaterial({ map: pianoTexture() }),
    pcb: mat(0x2f4fd0, { roughness: 0.5 }), // mạch xanh dương như trạm thật
    banana: mat(0xf2d33a, { roughness: 0.6 }),
    orange: mat(0xf08a1c, { roughness: 0.6 }),
    apple: mat(0xc8262b, { roughness: 0.45 }),
    lime: mat(0x6cc04a, { roughness: 0.5 }),
    wireRed: mat(0xd42a2a),
    wireBlack: mat(0x202020),
    chroma: mat(0x1fb34a, { roughness: 0.95 }),
    softbox: new THREE.MeshBasicMaterial({ color: 0xfff7e0 }),
    screens: new Map((Object.keys(LAB_APPS) as AppKey[]).map((a) => [a, new THREE.MeshBasicMaterial({ map: screenTexture(LAB_APPS[a]) })])),
  }
  for (const it of LAB_ITEMS) lab.add(buildItem(it, kit))
  return lab
}
