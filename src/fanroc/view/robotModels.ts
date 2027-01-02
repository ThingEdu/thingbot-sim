// Hình 3D của 4 robot mẫu và Lá Cờ, dựng bằng khối đơn giản theo bản dựng thử docs/superpowers/specs/fanroc-spike/san-3d.html
// (chuyển sang TS, Three 0.180). Chỉ là phần hình: vị trí, hướng và cơ cấu đều lấy từ trạng thái RobotBody mỗi khung.
//
// Khung toạ độ của hình (mm, nhóm `body` thu tỉ lệ 0.001): +z là mũi xe, y lên, +x là BÊN TRÁI xe
// (nhìn từ trên, mũi +z thì tay trái ở +x). Nhóm ngoài (m) đặt ở tâm xe trên sàn; cảnh xoay nó rotation.y = yaw + π
// vì yaw 0 của vật lý là mũi hướng −z.
import * as THREE from 'three'
import type { Alliance } from '../layout.ts'
import { chuteExit, FLAG_SHAPE, ROBOTS, scoopAngle, swingTip, tiltAngle, type RobotConfig } from '../robots.ts'
import { BALL_CHUTE, CAD_WHEELS, cadFlipped, cadPart, chuteExitModel, makerCad, sampleCad, sampleCentre, TALL_TOP } from './cadModel.ts'

const mat = (color: number, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...o })

const M = {
  plate: mat(0xeceeec, { roughness: 0.5 }),
  grey: mat(0x8a918d),
  dark: mat(0x232624),
  tire: mat(0x1b1b1b, { roughness: 0.95 }),
  hub: mat(0xe0b622),
  alu: mat(0xb9bec0, { metalness: 0.6, roughness: 0.35 }),
  fin: mat(0x2ea84f),
  sensor: mat(0xdddddd),
  acrylic: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, transparent: true, opacity: 0.3, depthWrite: false }),
  flagBase: mat(0x8b6b3a),
}
const BAND = { red: 0xe23b32, blue: 0x2f68e0 }

const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
  o.position.set(x, y, z)
  return o
}
const cyl = (r: number, h: number, m: THREE.Material, seg = 24): THREE.Mesh =>
  new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m)

// ---------- Lá Cờ (70–100 mm, tỉ lệ 2:3, cột 120–150 mm), đơn vị m ----------
function flagTexture(): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = 300
  c.height = 200
  const g = c.getContext('2d')!
  g.fillStyle = '#da251d'
  g.fillRect(0, 0, 300, 200)
  g.fillStyle = '#ffcd00'
  g.beginPath()
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5
    const r = k % 2 ? 26 : 64
    g.lineTo(150 + Math.cos(a) * r, 104 + Math.sin(a) * r)
  }
  g.closePath()
  g.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
let flagMat: THREE.Material | null = null
/** Chiều cao cả lá cờ (đế 45 + cột 135 mm) — khớp trụ va chạm của cờ rơi (halfH 0.09). */
export const FLAG_LEN = 0.18
/** Lá Cờ: gốc ở đáy đế, đế Ø42 cao 45 mm, cột 135 mm, lá 90 × 60 mm. */
export function makeFlag(): THREE.Group {
  flagMat ??= new THREE.MeshStandardMaterial({ map: flagTexture(), side: THREE.DoubleSide, roughness: 0.8 })
  const g = new THREE.Group()
  const F = FLAG_SHAPE
  const base = cyl(F.baseR, F.baseH, M.flagBase, 20)
  base.position.y = F.baseH / 2
  const pole = cyl(0.0025, F.pole, M.alu, 8)
  pole.position.y = F.baseH + F.pole / 2
  const f = new THREE.Mesh(new THREE.PlaneGeometry(F.clothW, F.clothH), flagMat)
  f.position.set(F.clothW / 2, F.baseH + F.pole - F.clothH / 2, 0)
  base.userData.part = 'đế'
  pole.userData.part = 'cột'
  f.userData.part = 'lá'
  g.userData.flag = true
  g.add(base, pole, f)
  return g
}

// ---------- Bánh xe ----------
type WheelKind = 'plain' | 'omni' | 'mecanum'
interface Wheel { obj: THREE.Group; x: number }

function wheel(r: number, w: number, x: number, z: number, g: THREE.Group, kind: WheelKind = 'plain'): Wheel {
  const p = new THREE.Group()
  p.position.set(x, r, z)
  if (kind === 'plain') {
    // Bánh D65 × 25 từ CAD (lốp có gai, mâm vàng); bản CAD lốp quay ra −x nên bánh bên trái (+x) xoay nửa vòng.
    p.position.y = 35.2
    p.add(cadPart('wheel', 0, 0, 0, x > 0 ? Math.PI : 0))
  } else {
    // Bánh đa hướng: đĩa giữa + con lăn nhỏ quanh vành. Omni: con lăn vuông góc trục; mecanum: nghiêng 45°.
    const hub = cyl(r * 0.7, w * 0.8, M.hub, 20)
    hub.rotation.z = Math.PI / 2
    p.add(hub)
    const n = 10
    const roll = new THREE.CylinderGeometry(5.5, 5.5, w * (kind === 'omni' ? 0.45 : 0.9), 8)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2
      const rl = new THREE.Mesh(roll, M.tire)
      rl.position.set(0, Math.cos(a) * (r - 6), Math.sin(a) * (r - 6))
      rl.quaternion.setFromEuler(new THREE.Euler(a, 0, 0))
      rl.rotateX(Math.PI / 2)
      if (kind === 'mecanum') rl.rotateZ(x > 0 === z > 0 ? Math.PI / 4 : -Math.PI / 4)
      p.add(rl)
    }
  }
  g.add(p)
  return { obj: p, x: x / 1000 }
}

// ---------- Robot ----------
/** Trạng thái cơ cấu để vẽ một khung (mọi độ dài theo m, như RobotBody). */
export interface RobotPose {
  /** Mức nâng/vươn hiện tại (RobotBody.extend). */
  extend: number
  /** Tay S1 (RobotBody.armFrac, 0…1). */
  armFrac: number
  /** Kẹp S2 đang đóng. */
  grip: boolean
  /** Cửa xả S3 đang mở. */
  gate: boolean
  /** Con lăn / tay vòng M3 đang quay (−1…1). */
  intake: number
  /** Quãng đường đi tới (m) và góc quay (rad, dương = quay trái) kể từ khung trước — để quay bánh. */
  fwd: number
  dyaw: number
  /** Đang giữ cờ. */
  hasFlag: boolean
  /** Điểm kẹp cờ (RobotBody.gripPoint) trong hệ toạ độ nhóm ngoài, m. */
  grip3: THREE.Vector3
  /** Tay cờ quay S4 (RobotBody.swingFrac, 0…1). */
  swingFrac?: number
}

export interface RobotModel {
  /** Gốc ở tâm xe trên sàn, mũi xe +z. */
  readonly group: THREE.Group
  update(p: RobotPose): void
  /** Giải phóng geometry của hình và vật liệu riêng của nó (vật liệu dùng chung giữ lại cho robot dựng sau). */
  dispose(): void
}

interface Parts {
  wheels: Wheel[]
  claw?: THREE.Group
  update: (p: RobotPose, dt: number) => void
}

type Base = { track: number; z: [number, number]; passive?: 'omni' | 'plain' }
const BASES: Partial<Record<RobotConfig['type'], Base>> = {
  ui: { track: 77, z: [50, -60] },
  co: { track: 80, z: [90, -70] },
  sort: { track: 107, z: [70, -60] },
  loCuon: { track: 135, z: [55, -70], passive: 'plain' },
  mangNghieng: { track: 135, z: [50, -85], passive: 'plain' },
  thungLat: { track: 107, z: [78, -78] },
  thangTruot: { track: 107, z: [78, -78] },
  cuuHoa: { track: 107, z: [78, -78] },
}

function buildDrive(cfg: RobotConfig, g: THREE.Group): Wheel[] {
  const { track, z, passive } = BASES[cfg.type]!
  const ws: Wheel[] = []
  if (cfg.drive === 'diff2') {
    // Bánh động cơ M1 (trái, +x) và M2 (phải) ở phía sau; phía trước là 2 bánh omni bị động hoặc bi đỡ.
    ws.push(wheel(32.5, 25, track, z[1], g), wheel(32.5, 25, -track, z[1], g))
    for (const sx of [-1, 1]) g.add(cadPart('motor', sx * (track - 30), 36, z[1]))
    if (passive) ws.push(wheel(32.5, 25, track, z[0], g, passive), wheel(32.5, 25, -track, z[0], g, passive))
    else {
      const c = new THREE.Mesh(new THREE.SphereGeometry(10, 12, 8), M.alu)
      c.position.set(0, 10, z[0])
      g.add(c)
    }
  } else {
    const k: WheelKind = cfg.drive
    for (const zz of z) ws.push(wheel(32.5, 25, track, zz, g, k), wheel(32.5, 25, -track, zz, g, k))
    for (const sx of [-1, 1]) for (const zz of z) g.add(cadPart('motor', sx * (track - 30), 36, zz))
  }
  return ws
}

/** Hộp cơ cấu M3/M4: động cơ TT (vàng) hoặc servo 360 (đen). */
/** Động cơ cơ cấu M3 / M4: động cơ CAD; servo 360 (đế 4 bánh hoặc chọn servo) thì servo CAD. */
const actBox = (cfg: RobotConfig, x: number, y: number, z: number) =>
  cadPart(cfg.drive !== 'diff2' || cfg.actuator === 's360' ? 'servo' : 'motor', x, y, z)

/** Hai má kẹp và lá cờ ở điểm kẹp; má mở ra khi kẹp nhả. */
function claw(g: THREE.Group, jawH: number): { claw: THREE.Group; flag: THREE.Group; set: (closed: boolean) => void } {
  const c = new THREE.Group()
  const jL = box(4, jawH, 16, M.grey, -8, 0, 0)
  const jR = box(4, jawH, 16, M.grey, 8, 0, 0)
  const flag = makeFlag()
  flag.scale.setScalar(1000)
  flag.position.y = -FLAG_SHAPE.gripDrop * 1000 // đáy đế cờ dưới điểm kẹp nửa má kẹp (flagEnvelope tính như vậy)
  c.add(jL, jR, flag)
  g.add(c)
  return {
    claw: c,
    flag,
    set: (closed) => {
      const d = closed ? 8 : 18
      jL.position.x = -d
      jR.position.x = d
    },
  }
}

function buildUi(_cfg: RobotConfig, g: THREE.Group): Omit<Parts, 'wheels'> {
  g.add(box(130, 3, 200, M.plate, 0, 52, -10), cadPart('board', 0, 63, -10), cadPart('battery', 0, 66, -75, Math.PI / 2))
  // S1 gàu hớt.
  const bucket = new THREE.Group()
  bucket.position.set(0, 70, 70)
  bucket.add(box(176, 3, 60, M.plate, 0, -55, 30), box(176, 60, 3, M.plate, 0, -27, 0))
  for (const sx of [-1, 1]) bucket.add(box(3, 60, 60, M.plate, sx * 87, -27, 30))
  bucket.add(cadPart('servo', -70, 8, -8))
  g.add(bucket)
  return {
    update: (p) => {
      bucket.rotation.x = -p.armFrac * 0.9
    },
  }
}

function buildCo(cfg: RobotConfig, g: THREE.Group): Omit<Parts, 'wheels'> {
  g.add(box(134, 3, 270, M.plate, 0, 52, 0), cadPart('board', 0, 63, -70))
  for (const sx of [-1, 1]) g.add(box(4, 170, 20, M.alu, sx * 55, 140, -20))
  // M4 nâng thùng, S3 cửa thùng.
  const lift = new THREE.Group()
  const hop = new THREE.Group()
  hop.position.set(0, 120, -20)
  hop.add(box(104, 3, 100, M.plate, 0, 0, 0))
  for (const [w, d, x, z] of [[104, 3, 0, -50], [3, 100, -52, 0], [3, 100, 52, 0]]) hop.add(box(w, 60, d, M.acrylic, x, 30, z))
  const door = box(104, 60, 3, M.alu, 0, 30, 50)
  hop.add(door)
  lift.add(hop)
  g.add(lift, actBox(cfg, 0, 170, -40))
  // S1 tay kẹp vươn tới trước, S2 kẹp cờ.
  const arm = new THREE.Group()
  // Gốc tay lùi vào thân (R166): tay thu thì đầu tay (z 125) và cờ (≤ 136) đều trong mũi khung (140). x, y theo kẹp.
  arm.position.set(0, 200, 80)
  arm.add(box(6, 6, 50, M.grey, 0, 0, 20), cadPart('servo', 0, 0, -8))
  // Cột đỡ tay từ tấm đế (y 52) lên khớp tay: tay + cờ đang kẹp gắn vào xe, không lơ lửng (R166). Cao 1 mm, kéo theo y kẹp.
  const mast = box(8, 1, 8, M.alu, 0, 0, 80)
  g.add(arm, mast)
  const k = claw(g, 18)
  return {
    claw: k.claw,
    update: (p) => {
      lift.position.y = p.extend * 1000
      const a = p.gate ? 1.2 : 0
      door.rotation.x = a
      door.position.y = 30 + Math.sin(a) * 25
      door.position.z = 50 + Math.sin(a) * 28
      k.claw.position.copy(p.grip3).multiplyScalar(1000)
      // Cần tay chạy thẳng từ khớp (trong thân) tới kẹp, cùng độ cao và cùng trục với kẹp: cờ đang kẹp nhìn là gắn
      // trên đầu tay, không lơ lửng tách khỏi xe (R166).
      arm.position.x = k.claw.position.x
      arm.position.y = k.claw.position.y
      mast.scale.y = Math.max(1, arm.position.y - 52)
      mast.position.y = (arm.position.y + 52) / 2
      arm.scale.z = Math.max(1, (k.claw.position.z - arm.position.z) / 46)
      k.set(p.grip)
      k.flag.visible = p.hasFlag
    },
  }
}

function buildSort(cfg: RobotConfig, g: THREE.Group): Omit<Parts, 'wheels'> {
  g.add(box(184, 3, 230, M.plate, 0, 52, -10), cadPart('board', 0, 63, -80))
  // M3 con lăn hút.
  const roller = new THREE.Group()
  roller.position.set(0, 40, 120)
  const rc = cyl(14, 170, M.dark, 16)
  rc.rotation.z = Math.PI / 2
  roller.add(rc)
  for (let k = 0; k < 6; k++) {
    const fin = box(170, 22, 2, M.fin)
    fin.rotation.x = (k / 6) * Math.PI
    roller.add(fin)
  }
  g.add(roller, actBox(cfg, -100, 40, 120), box(16, 10, 16, M.sensor, 0, 92, 70))
  // Hai ngăn mica (trái: cam, phải: xanh).
  for (const sx of [-1, 1]) {
    const bin = new THREE.Group()
    bin.position.set(sx * 50, 56, -10)
    for (const [w, d, x, z] of [[90, 3, 0, -70], [90, 3, 0, 70], [3, 140, -45, 0], [3, 140, 45, 0]]) bin.add(box(w, 70, d, M.acrylic, x, 35, z))
    g.add(bin)
  }
  // S2 cánh gạt chọn ngăn.
  const flap = new THREE.Group()
  flap.position.set(0, 100, 40)
  flap.add(box(3, 40, 70, M.alu, 0, 0, -20), cadPart('servo', 0, 30, 0))
  g.add(flap)
  return {
    update: (p, dt) => {
      roller.rotation.x -= p.intake * dt * 14
      flap.rotation.y = p.grip ? -0.6 : 0.6
    },
  }
}

/**
 * Mẫu Lô Cuốn (Onshape Ver1, 22/11): tấm đế như họ Maker, khung lô hai tấm bên quay quanh trục ở mép mũi (S1 MG996R),
 * ba vòng dây chun xanh quấn quanh khung, lô ở đầu khung quay bằng servo 360; máng cam chứa bóng ngay sau trục.
 */
function buildLoCuon(cfg: RobotConfig, g: THREE.Group): Omit<Parts, 'wheels'> {
  const t = ROBOTS[cfg.type].tilt!
  const orange = mat(0xe07a1f)
  const band = mat(0x2a4f9e, { roughness: 0.6 })
  const nose = (ROBOTS[cfg.type].size.l / 2) * 1000
  g.add(box(240, 3, 245, M.plate, 0, 45, -15), cadPart('board', 0, 56, -60), cadPart('battery', 0, 58, -110, Math.PI / 2))
  // Máng cam: đáy nghiêng về phía trục + hai thành, servo MG996R nghiêng khung bên phải, servo 360 của lô bên trái.
  const hop = new THREE.Group()
  hop.position.set(0, 48, nose - 45)
  hop.add(box(72, 3, 70, orange, 0, 18, 0), box(3, 60, 70, orange, -36, 40, 0), box(3, 60, 70, orange, 36, 40, 0), box(72, 60, 3, orange, 0, 40, -35))
  g.add(hop, box(20, 40, 40, M.dark, -61, 72, nose - 20), actBox(cfg, 61, 72, nose - 30))
  // Khung lô: gốc nhóm ở trục, +z dọc khung.
  const arm = new THREE.Group()
  arm.position.set(0, t.pivotY * 1000, nose)
  const L = t.len * 1000
  for (const sx of [-1, 1]) arm.add(box(3, 40, L, M.plate, sx * 106, 0, L / 2))
  arm.add(box(216, 3, 30, M.plate, 0, 18, L - 15))
  // Vòng dây chun: ống Ø5 theo elip 236 × 60 mm quấn quanh mặt cắt khung.
  const loop = new THREE.CatmullRomCurve3(
    Array.from({ length: 24 }, (_, k) => new THREE.Vector3(Math.cos((k / 24) * Math.PI * 2) * 118, Math.sin((k / 24) * Math.PI * 2) * 30, 0)),
    true,
  )
  const ringGeo = new THREE.TubeGeometry(loop, 64, 2.5, 6, true)
  for (let k = 0; k < 3; k++) {
    const ring = new THREE.Mesh(ringGeo, band)
    ring.position.z = L * (0.3 + k * 0.25)
    arm.add(ring)
  }
  const roller = cyl(12, 210, M.fin, 12)
  roller.rotation.z = Math.PI / 2
  roller.position.set(0, -6, L - 8)
  arm.add(roller)
  g.add(arm)
  return {
    update: (p, dt) => {
      arm.rotation.x = -tiltAngle(t, p.armFrac)
      roller.rotation.x -= p.intake * dt * 14
    },
  }
}

/**
 * Máng Nghiêng (CAD "Chốt đi"): tấm đế, máng chữ V nằm chéo từ cửa ra lệch phải ở mũi lên đầu cao lệch trái phía sau,
 * dây chun vàng giăng trên miệng máng, servo SG90 (S3) dưới cửa ra với cần chốt chặn bóng — mở thì cần quay lên.
 */
function buildMangNghieng(cfg: RobotConfig, g: THREE.Group): Omit<Parts, 'wheels'> {
  const { exit, rear, y0, y1 } = ROBOTS[cfg.type].trough!
  const yellow = mat(0xe8b923, { roughness: 0.6 })
  const blue = mat(0x2f4fd8)
  g.add(box(240, 3, 245, M.plate, 0, 45, -17), cadPart('board', 0, 30, -40), cadPart('battery', 0, 30, -100, Math.PI / 2))
  const dx = (rear.x - exit.x) * 1000
  const dz = (rear.z - exit.z) * 1000
  const len = Math.hypot(dx, dz)
  const floor = y0 * 1000 - 22 // đáy máng: tâm bóng ở cửa ra cao y0
  const trough = new THREE.Group()
  trough.position.set(exit.x * 1000, floor, exit.z * 1000)
  trough.rotation.order = 'YXZ'
  trough.rotation.set(Math.atan2((y1 - y0) * 1000, len), Math.atan2(-dx, -dz), 0)
  trough.add(box(16, 3, len, M.grey, 0, 0, -len / 2))
  for (const sx of [-1, 1]) {
    const wall = box(3, 62, len, M.grey, sx * 26, 28, -len / 2)
    wall.rotation.z = sx * -0.4
    trough.add(wall)
    const band = cyl(1.5, len, yellow, 6)
    band.rotation.x = Math.PI / 2
    band.position.set(sx * 12, 56, -len / 2)
    trough.add(band)
  }
  trough.add(box(12, 22, 23, blue, 0, -16, -12))
  const horn = new THREE.Group()
  horn.position.set(0, 2, 3)
  horn.add(box(5, 32, 3, M.sensor, 0, 16, 0))
  trough.add(horn)
  g.add(trough)
  return {
    update: (p) => {
      horn.rotation.x = p.gate ? -1.4 : 0
    },
  }
}

const YELLOW = mat(0xe8b923, { roughness: 0.6 })
const BLUE = mat(0x2f5fe0)

/**
 * Khung chung của bộ "6 robot mẫu FanRoc ThingBot" (cad/fanroc, 19/12), thu còn 240 mm ngang: tấm đế mica, hai hông nhôm,
 * pin dưới đế, bo ThingBot ở đuôi, con lăn hút (M3) giữa hai tấm đỡ ở mũi với máng dốc, và ống móc leo ở tâm xe.
 */
function khungChung(cfg: RobotConfig, g: THREE.Group): (intake: number, dt: number) => void {
  const h = ROBOTS[cfg.type].size.h * 1000
  g.add(box(184, 4, 236, M.plate, 0, 53, -28), cadPart('board', 0, 68, -112), cadPart('battery', 0, 34, -20))
  for (const sx of [-1, 1]) g.add(box(4, 22, 236, M.alu, sx * 90, 42, -28), box(4, 58, 60, M.fin, sx * 88, 38, 118))
  const ramp = box(168, 3, 60, M.fin, 0, 34, 84)
  ramp.rotation.x = 0.4
  const roller = new THREE.Group()
  roller.position.set(0, 30, 127)
  const core = cyl(12, 168, M.dark, 16)
  core.rotation.z = Math.PI / 2
  roller.add(core)
  for (let k = 0; k < 3; k++) {
    const fin = box(166, 44, 2, M.fin)
    fin.rotation.x = (k / 3) * Math.PI
    roller.add(fin)
  }
  const mast = cyl(9, h - 55, M.alu, 12)
  mast.position.set(0, (h + 55) / 2, 0)
  g.add(ramp, roller, actBox(cfg, 104, 34, 127), mast)
  return (intake, dt) => {
    roller.rotation.x -= intake * dt * 14
  }
}

/** Thùng hở nóc w × h × d (mm), đáy ở y = 0, mép trước ở z = 0, thành sau ở z = −d; `front` = có thành trước. */
function thungHo(w: number, h: number, d: number, m: THREE.Material, front: boolean): THREE.Group {
  const t = new THREE.Group()
  t.add(box(w, 3, d, m, 0, 1.5, -d / 2), box(w, h, 3, m, 0, h / 2, -d + 1.5))
  for (const sx of [-1, 1]) t.add(box(3, h, d, m, sx * (w / 2 - 1.5), h / 2, -d / 2))
  if (front) t.add(box(w, h, 3, m, 0, h / 2, -1.5))
  return t
}

/** Thùng Lật: thùng vàng xoay quanh bản lề ở đáy thành trước, MG996R (S1) bên phải. */
function buildThungLat(cfg: RobotConfig, g: THREE.Group): Omit<Parts, 'wheels'> {
  const d = ROBOTS[cfg.type].dump!
  const spin = khungChung(cfg, g)
  const y = d.pivotY * 1000
  const z = (ROBOTS[cfg.type].size.l / 2 + d.pivotReach) * 1000
  const bin = thungHo(d.width * 1000, d.lip * 1000, 100, YELLOW, true)
  bin.position.set(0, y, z)
  const hinge = cyl(3, 196, M.alu, 10)
  hinge.rotation.z = Math.PI / 2
  hinge.position.set(0, y, z)
  g.add(bin, hinge, box(20, 37, 40, M.dark, -102, y + 4, z - 12))
  for (const sx of [-1, 1]) g.add(box(4, 22, 14, M.alu, sx * 94, y - 6, z))
  return {
    update: (p, dt) => {
      spin(p.intake, dt)
      bin.rotation.x = Math.min(p.armFrac * 180, d.full) * (Math.PI / 180)
    },
  }
}

/** Thang Trượt: hai ray đứng, thanh răng M4 nâng giỏ; cửa giỏ (S3) gập đứng, mở ra thành máng dốc trước mũi. */
function buildThangTruot(cfg: RobotConfig, g: THREE.Group): Omit<Parts, 'wheels'> {
  const def = ROBOTS[cfg.type]
  const spin = khungChung(cfg, g)
  const top = def.size.h * 1000
  for (const sx of [-1, 1]) g.add(box(15, top - 55, 15, BLUE, sx * 72, (top + 55) / 2, 10))
  g.add(box(159, 10, 10, BLUE, 0, top - 5, 26), box(8, 370, 8, M.alu, 52, 245, 26), actBox(cfg, 52, 76, -24))
  const lift = new THREE.Group()
  const front = 133
  const basket = thungHo(128, 60, 92, YELLOW, false)
  basket.position.set(0, 77, front)
  const len = (def.size.l / 2 + def.release.reach) * 1000 - front
  const door = new THREE.Group()
  door.position.set(0, 79, front + 1)
  door.add(box(112, len, 3, YELLOW, 0, len / 2, 0))
  lift.add(box(150, 30, 10, BLUE, 0, 96, 34), basket, door, cadPart('servo', -74, 100, front - 14))
  g.add(lift)
  return {
    update: (p, dt) => {
      spin(p.intake, dt)
      lift.position.y = p.extend * 1000
      door.rotation.x = p.gate ? 1.7 : 0
    },
  }
}

/** Cứu Hỏa: lồng ống 6 nan chứa 8 bóng, máng hai thanh từ chân lồng tới cửa ra do MG996R (S1) nâng, cửa xả SG90 (S3). */
function buildCuuHoa(cfg: RobotConfig, g: THREE.Group): Omit<Parts, 'wheels'> {
  const def = ROBOTS[cfg.type]
  const spin = khungChung(cfg, g)
  const x = 55
  const top = def.size.h * 1000
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6
    const bar = cyl(2, top - 60, YELLOW, 8)
    bar.position.set(x + Math.cos(a) * 25, (top + 60) / 2, Math.sin(a) * 25)
    g.add(bar)
  }
  for (const y of [62, (top + 62) / 2, top - 3]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(25, 2.5, 8, 28), YELLOW)
    ring.rotation.x = Math.PI / 2
    ring.position.set(x, y, 0)
    g.add(ring)
  }
  g.add(box(20, 37, 40, M.dark, -40, 76, 30))
  const rails = [rod(2.5, BLUE, g), rod(2.5, BLUE, g)]
  const arm = rod(3, M.alu, g)
  const horn = new THREE.Vector3(-30, 92, 40)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(24, 2.5, 8, 28), BLUE)
  const gate = box(6, 34, 3, M.dark)
  g.add(ring, gate)
  const exit = new THREE.Vector3()
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  return {
    update: (p, dt) => {
      spin(p.intake, dt)
      const c = chuteExit(def, p.armFrac)!
      exit.set(0, c.y * 1000, (def.size.l / 2 + c.reach) * 1000)
      rails.forEach((r, k) => {
        const s = k ? 12 : -12
        r.set(a.set(x + s, 68, 22), b.set(exit.x + s, exit.y - 20, exit.z))
      })
      arm.set(horn, b.set(exit.x - 12, exit.y - 20, exit.z))
      ring.position.copy(exit)
      gate.position.set(0, exit.y + (p.gate ? 30 : 0), exit.z + 4)
    },
  }
}

/**
 * Ba mẫu Sample: lưới từ bản 3D Builds của anh Tuấn (assets/robot-sample.json). Bản đa năng có tay gàu, gàu và tay cờ quay quanh
 * đúng trục trong bản vẽ; góc trong tệp là góc lúc xuất phát (tay gàu 72°, gàu −62° so với tay, tay cờ 90°).
 */
function buildSample(cfg: RobotConfig, g: THREE.Group): Parts {
  const def = ROBOTS[cfg.type]
  const { mat: m, groups } = sampleCad()
  const c = sampleCentre(def)
  const root = new THREE.Group()
  root.position.set(-c.x, 0, -c.z)
  g.add(root)
  const bit = cfg.type === 'sample' ? 1 : cfg.type === 'sampleLeo' ? 2 : 4
  for (const [name, x] of Object.entries(groups)) if (/^b\d$/.test(name) && Number(name[1]) & bit) root.add(new THREE.Mesh(x.geo, m))
  const wheels: Wheel[] = []
  for (const sx of [1, -1]) for (const z of [52.3, -72.3]) {
    const w = new THREE.Group()
    w.position.set(sx * groups.banh.pivot.x, groups.banh.pivot.y, z)
    const tyre = new THREE.Mesh(groups.banh.geo, m)
    if (sx < 0) tyre.rotation.y = Math.PI
    w.add(tyre)
    root.add(w)
    wheels.push({ obj: w, x: (sx * groups.banh.pivot.x) / 1000 })
  }
  const { scoop, swing } = def
  if (!scoop || !swing) return { wheels, update: () => {} }
  const at = (name: string, parent: THREE.Object3D, from?: THREE.Vector3) => {
    const o = new THREE.Group()
    o.position.copy(groups[name].pivot)
    if (from) o.position.sub(from)
    o.add(new THREE.Mesh(groups[name].geo, m))
    parent.add(o)
    return o
  }
  const arm = at('tayGau', root)
  const bucket = at('gau', arm, groups.tayGau.pivot)
  const flagArm = at('tayCo', root)
  const flag = at('co', flagArm, groups.tayCo.pivot)
  let tip = 0
  return {
    wheels,
    update: (p, dt) => {
      const a = scoopAngle(scoop, p.armFrac)
      // Quay quanh +x đưa mũi chúc xuống, nên góc nâng đổi dấu.
      arm.rotation.x = scoop.max - a
      // Gàu ngửa: sàn gàu nằm ngang lúc xúc và chở (góc trong tệp: ngửa 10°); S3 úp: môi chúc 50°.
      const want = p.gate ? (60 * Math.PI) / 180 : (10 * Math.PI) / 180
      tip += Math.max(-dt * 6, Math.min(dt * 6, want - tip))
      bucket.rotation.x = -arm.rotation.x + tip
      flagArm.rotation.x = Math.PI / 2 - swingTip(swing, p.swingFrac ?? 0).a
      flag.visible = p.hasFlag
    },
  }
}

const BUILD = {
  thungLat: buildThungLat, thangTruot: buildThangTruot, cuuHoa: buildCuuHoa,
  ui: buildUi, co: buildCo, sort: buildSort, loCuon: buildLoCuon, mangNghieng: buildMangNghieng,
}

/**
 * Mẫu Maker theo CAD Onshape (cadModel.ts): thân + thanh răng + tay vòng + 4 bánh. Thanh răng lùi ra sau theo
 * `extend` mang servo + giá cờ; tay vòng nhấc theo thanh răng (dây kéo). Đế 4 bánh omni / mecanum: bánh CAD thay bằng
 * bánh đa hướng tự dựng ở đúng chỗ bánh CAD.
 */
/** Thanh tròn nối hai điểm (mm), cập nhật được mỗi khung bằng `set`. */
function rod(r: number, m: THREE.Material, g: THREE.Group): { set: (a: THREE.Vector3, b: THREE.Vector3) => void } {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 8), m)
  g.add(o)
  const up = new THREE.Vector3(0, 1, 0)
  const d = new THREE.Vector3()
  return {
    set: (a, b) => {
      d.subVectors(b, a)
      o.position.addVectors(a, b).multiplyScalar(0.5)
      o.scale.set(1, Math.max(1e-3, d.length()), 1)
      o.quaternion.setFromUnitVectors(up, d.normalize())
    },
  }
}

/**
 * Mẫu Maker và ba mẫu cải tiến dựng trên CAD "Bộ thingbot mới" (R142): ống lồng nối dài (8 bóng), con lăn hút trước mũi
 * (động cơ TT, M3), servo MG996R ở S1 nâng vòng cửa ra theo RobotDef.chuteLift (máng hai thanh nối cửa ra với chỗ uốn
 * của ống). Mẫu gốc không nâng hạ gì: vòng cửa ra đứng yên.
 */
function buildMakerCad(cfg: RobotConfig, g: THREE.Group): Parts {
  const def = ROBOTS[cfg.type]
  const { mat, groups } = makerCad()
  const mesh = (name: string) => {
    const o = new THREE.Mesh(groups[name].geo, mat)
    o.position.copy(groups[name].pivot)
    return o
  }
  g.add(mesh('body'))
  const rack = new THREE.Group()
  rack.add(mesh('rack'))
  g.add(rack)
  const hoop = new THREE.Group()
  hoop.add(mesh('hoop'))
  g.add(hoop)
  const tube = new THREE.Vector3(58, 0, 43)
  if (def.storage > 4) {
    // Ống lồng nối dài từ miệng ống CAD (209 mm) lên TALL_TOP: 6 nan + vòng miệng.
    const len = TALL_TOP - 209
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2
      g.add(box(4, len, 8, M.plate, tube.x + Math.cos(a) * 27, 209 + len / 2, tube.z + Math.sin(a) * 27))
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(28, 3, 8, 24), M.plate)
    ring.rotation.x = Math.PI / 2
    ring.position.set(tube.x, TALL_TOP, tube.z)
    g.add(ring)
  }
  let roller: THREE.Mesh | null = null
  if (def.mech.M3) {
    // Con lăn hút ngang trước mũi, hai má đỡ, động cơ M3 (hoặc servo 360) bên trái.
    roller = cyl(17, 150, M.fin, 16)
    roller.rotation.z = Math.PI / 2
    roller.position.set(0, 24, 168)
    g.add(roller, box(4, 40, 70, M.plate, 79, 30, 140), box(4, 40, 70, M.plate, -79, 30, 140), actBox(cfg, 98, 30, 150))
  }
  let lift: ((frac: number) => void) | null = null
  if (def.chuteLift) {
    // MG996R (40 × 20 × 37 mm) bên ống, cần nâng tới vòng cửa ra; máng hai thanh từ chỗ uốn của ống tới cửa ra.
    g.add(box(20, 37, 40, M.dark, -45, 135, 40))
    const horn = new THREE.Vector3(-45, 150, 55)
    const arm = rod(3, M.alu, g)
    const rails = [rod(2.5, M.plate, g), rod(2.5, M.plate, g)]
    const bend = new THREE.Vector3(...BALL_CHUTE[2])
    const base = new THREE.Vector3(...BALL_CHUTE[0])
    const exit = new THREE.Vector3()
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    lift = (frac) => {
      chuteExitModel(def, frac, exit)
      hoop.position.subVectors(exit, base)
      arm.set(horn, exit)
      rails.forEach((r, k) => r.set(a.copy(bend).setX(bend.x + (k ? 14 : -14)).setY(bend.y - 20), b.copy(exit).setX(exit.x + (k ? 14 : -14)).setY(exit.y - 20)))
    }
    lift(0)
  }
  const wheels: Wheel[] = CAD_WHEELS.map((name) => {
    const p = groups[name].pivot
    if (cfg.drive !== 'diff2') return wheel(32.5, 25, p.x, p.z, g, cfg.drive)
    const obj = new THREE.Group()
    obj.position.copy(p)
    const m = mesh(name)
    m.position.set(0, 0, 0)
    obj.add(m)
    g.add(obj)
    return { obj, x: p.x / 1000 }
  })
  // Cờ trong giá cờ: đáy đế cờ dưới điểm kẹp nửa chiều cao đế.
  const flag = makeFlag()
  flag.scale.setScalar(1000)
  g.add(flag)
  return {
    wheels,
    update: (p, dt) => {
      rack.position.z = -p.extend * 1000
      lift?.(p.armFrac)
      if (roller) roller.rotation.x -= p.intake * dt * 14
      flag.position.copy(p.grip3).multiplyScalar(1000)
      flag.position.y -= 22.5
      flag.visible = p.hasFlag
    },
  }
}

export function buildRobotModel(cfg: RobotConfig, alliance: Alliance): RobotModel {
  const def = ROBOTS[cfg.type]
  const group = new THREE.Group()
  const body = new THREE.Group()
  body.scale.setScalar(0.001)
  group.add(body)
  const cad = def.cad === 'maker' ? buildMakerCad(cfg, body) : def.tank4 ? buildSample(cfg, body) : null
  const mech = cad ?? BUILD[cfg.type as keyof typeof BUILD](cfg, body)
  const wheels = cad ? cad.wheels : buildDrive(cfg, body)
  // Hình CAD quay đầu (cadFlipped): bánh ở x của hình nằm ở −x của xe và lăn ngược chiều khi xe tiến.
  const flip = cadFlipped(def) ? -1 : 1
  body.rotation.y = flip < 0 ? Math.PI : 0
  // Dải màu liên minh quanh thân.
  const bandMat = mat(BAND[alliance], { transparent: true, opacity: 0.85 })
  // Hai dải mỏng ốp ngoài hai bên thân — không phủ khung / linh kiện. Mẫu Maker CAD: tấm bên khung 240 mm, cao ~35 mm.
  if (def.tank4) for (const sx of [-1, 1]) group.add(box(0.002, 0.014, 0.05, bandMat, sx * 0.0945, 0.035, 0.028 - sampleCentre(def).z / 1000))
  else if (cad) for (const sx of [-1, 1]) group.add(box(0.003, 0.014, 0.2, bandMat, sx * 0.1215, 0.032, -0.035 * flip))
  else for (const sx of [-1, 1]) group.add(box(0.003, 0.012, def.size.l * 0.6, bandMat, sx * (def.size.w / 2 + 0.0015), 0.05, 0))
  group.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material !== M.acrylic) {
      o.castShadow = true
      o.receiveShadow = true
    }
  })
  let last = performance.now()
  const grip = new THREE.Vector3()
  return {
    group,
    update(p) {
      const now = performance.now()
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      // Bánh lăn theo quãng đường của chính nó: bánh bên trái (+x) đi fwd − dyaw·x.
      for (const w of wheels) w.obj.rotation.x += (flip * (p.fwd - p.dyaw * flip * w.x)) / 0.0325
      // Cờ / kẹp nằm trong thân CAD (đã quay 180° với Mẫu Maker): đổi điểm kẹp từ hệ hình robot sang hệ thân.
      mech.update(flip < 0 ? { ...p, grip3: grip.set(-p.grip3.x, p.grip3.y, -p.grip3.z) } : p, dt)
    },
    dispose() {
      const geos = new Set<THREE.BufferGeometry>()
      group.traverse((o) => {
        // Lưới CAD dùng chung cho mọi robot (cadModel.ts): không giải phóng theo robot.
        if (o instanceof THREE.Mesh && !o.geometry.userData.shared) geos.add(o.geometry)
      })
      for (const g of geos) g.dispose()
      bandMat.dispose()
    },
  }
}
