// Cảnh 3D của TiGO (Three.js, cùng cách dựng với cảnh TiFa src/fanroc/view/scene.ts): cả sân RFG 1181 × 1143 mm có
// tường gỗ 65 mm, vùng / băng keo vẽ lên mặt sàn, lab 3 khe có vách, vật phẩm thật cỡ (đĩa mẫu Ø56, hộp thuốc, bệnh nhân,
// dầm 280 / 250 dựng đứng trên cạnh dài) và robot ThingCore / Cobot dựng khối theo đúng kích thước khung, bánh, mắt dò
// line, siêu âm và đồ gá (lược, khay ủi, nạng, tấm đẩy, kẹp bên có tay móc servo SG90 quay theo góc servo).
// Chỉ vẽ: mọi vị trí đọc từ TigoWorld mỗi khung; vật lý vẫn ở world.ts (mặt sân RFG phẳng nên vật lý 2D là đủ).
//
// Toạ độ cảnh = mm của sân: x cảnh = x sân − W/2, z cảnh = y sân − H/2 (phía vùng xuất phát là +z, gần người xem), y lên.
// Robot: mũi xe là −z của hình, bên phải xe là +x; rotation.y = −th (th của world.ts: 0 = hướng lên, dương = cùng chiều kim
// đồng hồ nhìn từ trên).
import { cadPart } from '../fanroc/view/cadModel.ts'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { allTapes, LAB_SLOTS, type Arena, type Pt } from './field.ts'
import type { Target } from './lessons.ts'
import { ROBOTS, type RobotId, type RobotTemplate, type Tool } from './robots.ts'
import type { Item, RobotState, TigoWorld } from './world.ts'

/** Góc nhìn: cả sân từ phía vùng xuất phát, nhìn thẳng từ trên, theo sau robot. */
/** 'quay' = camera quay chậm quanh sân (màn chính, như TiFa). */
export type View3D = 'san' | 'tren' | 'theo' | 'quay'

export interface SceneOpts {
  targets?: Target[]
  trails?: Pt[][]
  labels?: string[]
}

export interface TigoScene {
  /** Cập nhật hình theo thế giới rồi vẽ một khung. */
  sync(world: TigoWorld, opts?: SceneOpts): void
  /** Đổi góc nhìn; `robot` là robot được theo ở góc 'theo'. */
  view(v: View3D, robot?: number): void
  readonly current: { view: View3D; robot: number }
  dispose(): void
}

const WALL_H = 65
const WALL_T = 25
const COLORS = {
  background: 0xe9e4d8,
  ground: 0xb9b4a6,
  wood: 0xc79a63,
  floor: '#fbfbf8',
  tool: 0x5b6470,
  beam: 0xff922b,
  sample: 0x7b2cbf,
  pat: { r: 0xe03131, g: 0x2f9e44, y: 0xf2b705 },
}

const mat = (color: number, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...o })

const M = {
  pcb: mat(0x0b6b3a, { roughness: 0.5 }),
  chip: mat(0xb9bec0, { metalness: 0.6, roughness: 0.3 }),
  dark: mat(0x232624),
  tire: mat(0x1b1b1b, { roughness: 0.95 }),
  hub: mat(0xe0b622),
  tool: mat(COLORS.tool, { roughness: 0.55 }),
  red: mat(0xd62839, { roughness: 0.4 }),
  white: mat(0xf4f4f2),
  sensor: mat(0xdddddd),
  eye: mat(0xff5d5d, { emissive: 0x661111 }),
  servo: mat(0x1f5fbf, { roughness: 0.5 }),
  wood: mat(COLORS.wood, { roughness: 0.8 }),
  beam: mat(COLORS.beam, { roughness: 0.6 }),
  sample: mat(COLORS.sample, { roughness: 0.6 }),
}

const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
  o.position.set(x, y, z)
  o.castShadow = o.receiveShadow = true
  return o
}
const cyl = (r: number, h: number, m: THREE.Material, seg = 24): THREE.Mesh => {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m)
  o.castShadow = o.receiveShadow = true
  return o
}

// ---------- Mặt sân ----------
/** Mặt sàn vẽ lên canvas: nền, lưới, vùng có tên, ô đích của bài, băng keo đen. */
function floorTexture(a: Arena, targets: readonly Target[]): THREE.CanvasTexture {
  const k = 2048 / Math.max(a.w, a.h)
  const c = document.createElement('canvas')
  c.width = Math.round(a.w * k)
  c.height = Math.round(a.h * k)
  const g = c.getContext('2d')!
  g.scale(k, k)
  g.fillStyle = COLORS.floor
  g.fillRect(0, 0, a.w, a.h)
  if (a.grid) {
    g.strokeStyle = '#e4e7ec'
    g.lineWidth = 1.5
    g.beginPath()
    for (let x = a.grid; x < a.w; x += a.grid) (g.moveTo(x, 0), g.lineTo(x, a.h))
    for (let y = a.grid; y < a.h; y += a.grid) (g.moveTo(0, y), g.lineTo(a.w, y))
    g.stroke()
  }
  const label = (text: string, x: number, y: number, w: number, color: string) => {
    g.fillStyle = color
    g.font = '600 30px system-ui, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'top'
    g.fillText(text, x + w / 2, y + 10, w - 8)
  }
  for (const z of a.zones) {
    g.fillStyle = z.fill
    g.fillRect(z.rect.x, z.rect.y, z.rect.w, z.rect.h)
    if (z.id !== 'LAB') label(z.name, z.rect.x, z.rect.y, z.rect.w, '#5b6270')
  }
  for (const t of targets) {
    g.fillStyle = 'rgba(47,158,68,0.18)'
    g.fillRect(t.rect.x, t.rect.y, t.rect.w, t.rect.h)
    g.setLineDash([16, 10])
    g.strokeStyle = '#2f9e44'
    g.lineWidth = 6
    g.strokeRect(t.rect.x, t.rect.y, t.rect.w, t.rect.h)
    g.setLineDash([])
    label(t.label, t.rect.x, t.rect.y - 44, t.rect.w, '#2b8a3e')
  }
  g.strokeStyle = '#16181d'
  g.lineCap = 'round'
  g.lineJoin = 'round'
  for (const t of allTapes(a)) {
    g.lineWidth = t.width
    g.beginPath()
    t.points.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)))
    if (t.closed) g.closePath()
    g.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

/** Sân: sàn, tường gỗ bao, tường trong (sân Có tường), lab 3 khe có vách (sân RFG). */
function buildArena(a: Arena, targets: readonly Target[]): THREE.Group {
  const g = new THREE.Group()
  const cx = a.w / 2
  const cz = a.h / 2
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(a.w, a.h), new THREE.MeshStandardMaterial({ map: floorTexture(a, targets), roughness: 0.95 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  g.add(floor)
  const L = a.w + 2 * WALL_T
  const D = a.h + 2 * WALL_T
  g.add(
    box(L, WALL_H, WALL_T, M.wood, 0, WALL_H / 2, -cz - WALL_T / 2),
    box(L, WALL_H, WALL_T, M.wood, 0, WALL_H / 2, cz + WALL_T / 2),
    box(WALL_T, WALL_H, D, M.wood, -cx - WALL_T / 2, WALL_H / 2, 0),
    box(WALL_T, WALL_H, D, M.wood, cx + WALL_T / 2, WALL_H / 2, 0),
  )
  const inner = mat(0x8d6e4a, { roughness: 0.8 })
  for (const w of a.walls) g.add(box(w.w, WALL_H, w.h, inner, w.x + w.w / 2 - cx, WALL_H / 2, w.y + w.h / 2 - cz))
  if (a.id === 'rfg') {
    // Lab: vách 10 mm cao 40 mm giữa / quanh 3 khe (chỉ là hình — mẫu vào khe theo toạ độ, như luật chấm).
    const labMat = mat(0x9c7fd6, { roughness: 0.6 })
    const ys = [LAB_SLOTS[0].y - 10, ...LAB_SLOTS.map((s) => s.y + s.h)]
    for (const y of ys) g.add(box(LAB_SLOTS[0].w, 40, 10, labMat, LAB_SLOTS[0].w / 2 - cx, 20, y + 5 - cz))
    const back = box(14, 70, ys[ys.length - 1] + 10 - ys[0], labMat, -cx + 7, 35, (ys[0] + ys[ys.length - 1] + 10) / 2 - cz)
    g.add(back)
  }
  return g
}

// ---------- Vật phẩm ----------
function kitTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 64, 64)
  g.strokeStyle = '#d62839'
  g.lineWidth = 4
  g.strokeRect(2, 2, 60, 60)
  g.fillStyle = '#d62839'
  g.fillRect(26, 12, 12, 40)
  g.fillRect(12, 26, 40, 12)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
let kitMat: THREE.Material | null = null

function buildItem(it: Item): THREE.Object3D {
  switch (it.kind) {
    case 'sample': {
      // đĩa mẫu Ø56 dày 12, mặt trên có vòng sáng
      const g = new THREE.Group()
      const d = cyl(it.r, 12, M.sample, 32)
      d.position.y = 6
      const top = cyl(it.r * 0.55, 1, mat(0xe0c3fc), 24)
      top.position.y = 12.5
      g.add(d, top)
      return g
    }
    case 'kit': {
      kitMat ??= new THREE.MeshStandardMaterial({ map: kitTexture(), roughness: 0.6 })
      const o = box(25, 20, 25, kitMat)
      o.position.y = 10
      const g = new THREE.Group()
      g.add(o)
      return g
    }
    case 'pat': {
      const g = new THREE.Group()
      const body = cyl(10, 20, mat(COLORS.pat[it.color ?? 'g'], { roughness: 0.5 }), 20)
      body.position.y = 10
      g.add(body)
      return g
    }
    case 'beam': {
      // dầm 20 × 60 dựng đứng trên cạnh dài, dài len; trục dài theo z khi a = 0
      const g = new THREE.Group()
      const len = it.len ?? 250
      g.add(box(20, 60, len, M.beam, 0, 30, 0))
      const stripe = box(21, 8, len - 20, mat(0xffffff), 0, 46, 0)
      stripe.castShadow = false
      g.add(stripe)
      return g
    }
    default: {
      const g = new THREE.Group()
      g.add(box(it.r * 2, it.r * 2, it.r * 2, mat(0x868e96), 0, it.r, 0))
      return g
    }
  }
}

// ---------- Robot ----------
interface RobotModel {
  root: THREE.Group
  /** Tay móc servo của kẹp bên (quay quanh trục dọc xe). */
  arm: THREE.Object3D | null
  wheels: THREE.Object3D[]
  label: THREE.Sprite
}

function labelSprite(text: string, color: string): THREE.Sprite {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = color
  g.beginPath()
  g.roundRect(4, 4, 120, 56, 16)
  g.fill()
  g.fillStyle = '#fff'
  g.font = '700 40px system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, 64, 34)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false }))
  s.scale.set(70, 35, 1)
  s.position.y = 150
  s.renderOrder = 5
  return s
}

/** Càng trước: tấm lưng + vách ngăn (lược) hoặc khay có đáy (khay ủi). Mũi xe là −z. */
function frontTool(t: Tool, hl: number): THREE.Group {
  const g = new THREE.Group()
  const h = t.kind === 'plow' ? 34 : 24
  g.add(box(t.width, h, 4, M.tool, 0, h / 2 + 2, -hl - 2))
  for (let i = 0; i <= t.lanes; i++) {
    const x = -t.width / 2 + (t.width * i) / t.lanes
    g.add(box(3, h, t.depth, M.tool, x, h / 2 + 2, -hl - t.depth / 2))
  }
  if (t.kind === 'plow') g.add(box(t.width, 2, t.depth, M.tool, 0, 2, -hl - t.depth / 2))
  return g
}

/** Càng sau: nạng chữ U hoặc tấm đẩy phẳng. */
function rearTool(t: Tool, hl: number): THREE.Group {
  const g = new THREE.Group()
  if (t.kind === 'plate') {
    g.add(box(t.width, 50, 5, M.tool, 0, 27, hl + t.depth - 2.5))
    g.add(box(48, 18, t.depth, M.tool, 0, 39, hl + t.depth / 2))
  } else {
    g.add(box(t.width, 30, 5, M.tool, 0, 17, hl + 2.5))
    for (const s of [-1, 1]) g.add(box(5, 30, t.depth, M.tool, (s * t.width) / 2, 17, hl + t.depth / 2))
  }
  return g
}

/** Kẹp bên trái (−x): tấm kẹp cao 72, kệ servo SG90, tay móc quay theo góc servo. */
function sideClamp(t: Tool, hw: number): { group: THREE.Group; arm: THREE.Object3D } {
  const g = new THREE.Group()
  const x0 = -(hw + t.depth)
  g.add(box(4, 72, t.width, M.tool, x0 + 2, 38, 0))
  g.add(box(30, 4, 40, M.tool, x0 + 19, 74, 0))
  g.add(cadPart('servo', x0 + 18, 93, 0, Math.PI / 2))
  // trục quay của tay móc ở đỉnh servo, tay chìa ra ngoài (−x) rồi ngón thả xuống phía ngoài dầm
  const pivot = new THREE.Group()
  pivot.position.set(x0 + 10, 100, 0)
  pivot.add(box(46, 5, 8, M.white, -23, 0, 0), box(4, 30, 8, M.white, -44, -15, 0))
  g.add(pivot)
  return { group: g, arm: pivot }
}

function buildRobot(t: RobotTemplate, name: string): RobotModel {
  const root = new THREE.Group()
  const hw = t.w / 2
  const hl = t.l / 2
  const color = new THREE.Color(t.color).getHex()
  const plate = mat(color, { roughness: 0.55 })
  // hai tầng khung, cột đồng
  root.add(box(t.w, 4, t.l, plate, 0, 16, 0), box(t.w - 6, 4, t.l - 6, plate, 0, 46, 0))
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) root.add(cyl(3, 28, M.hub, 8).translateX(sx * (hw - 10)).translateY(32).translateZ(sz * (hl - 10)))
  // linh kiện CAD thật (bộ "Bộ thingbot mới" của TiFa, assets/robot-parts.json): khay pin 2 × 18650 giữa hai tầng,
  // mạch ThingBot Core trên nóc, 2 động cơ giảm tốc
  root.add(cadPart('battery', 0, 30, 8, Math.PI / 2))
  root.add(cadPart('board', 0, 57, -4))
  for (const s of [-1, 1]) root.add(cadPart('motor', s * (t.track / 2 - 22), 30, 0))
  // nút dừng khẩn cấp nắp đỏ (luật RFG)
  root.add(cyl(11, 14, M.red, 20).translateY(55).translateZ(hl - 22).translateX(-hw + 24))
  // bánh 65 mm hai bên giữa khung, bánh tự lựa ở đuôi
  const wheels: THREE.Object3D[] = []
  for (const s of [-1, 1]) {
    const w = new THREE.Group()
    // bánh CAD: lốp quay ra phía −x ở bánh trái, xoay 180° cho bánh phải
    w.add(cadPart('wheel', 0, 0, 0, s > 0 ? Math.PI : 0))
    w.position.set(s * (t.track / 2 + 8), 34.5, 0)
    wheels.push(w)
    root.add(w)
  }
  root.add(new THREE.Mesh(new THREE.SphereGeometry(9, 12, 10), M.chip).translateY(9).translateZ(hl - 18))
  // thanh mắt dò line dưới mũi
  if (t.line.length) {
    root.add(box(96, 4, 14, M.pcb, 0, 7, -t.line[0].y))
    for (const e of t.line) root.add(box(6, 2, 6, M.eye, e.x, 4.5, -e.y))
  }
  // siêu âm HC-SR04 ở mũi
  if (t.sonar) {
    root.add(box(46, 21, 2, M.servo, 0, 62, -hl - 1))
    for (const s of [-1, 1]) {
      const eye = cyl(8, 12, M.sensor, 16)
      eye.rotation.x = Math.PI / 2
      eye.position.set(s * 13, 62, -hl - 8)
      root.add(eye)
    }
  }
  if (t.front) root.add(frontTool(t.front, hl))
  if (t.rear) root.add(rearTool(t.rear, hl))
  let arm: THREE.Object3D | null = null
  if (t.side) {
    const c = sideClamp(t.side, hw)
    root.add(c.group)
    arm = c.arm
  }
  const label = labelSprite(name, t.color)
  root.add(label)
  return { root, arm, wheels, label }
}

// ---------- Cảnh ----------
export function createTigoScene(el: HTMLElement): TigoScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.width = '100%'
  renderer.domElement.style.height = '100%'
  el.prepend(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(COLORS.background)
  const camera = new THREE.PerspectiveCamera(42, 1, 5, 20000)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.maxPolarAngle = Math.PI * 0.49
  controls.minDistance = 150
  controls.maxDistance = 6000

  scene.add(new THREE.HemisphereLight(0xffffff, 0x667766, 1.7))
  const sun = new THREE.DirectionalLight(0xffffff, 2.1)
  sun.position.set(700, 2200, 1100)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -900, right: 900, top: 900, bottom: -900, near: 200, far: 5000 })
  sun.shadow.bias = -0.0004
  scene.add(sun)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), mat(COLORS.ground, { roughness: 1 }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -1
  ground.receiveShadow = true
  scene.add(ground)

  let arena: Arena | null = null
  let arenaKey = ''
  let arenaGroup: THREE.Group | null = null
  const items = new Map<string, { obj: THREE.Object3D; kind: string; len?: number }>()
  let robots: { id: RobotId; name: string; model: RobotModel }[] = []
  const trailLines: THREE.Line[] = []
  const trailMats = [new THREE.LineBasicMaterial({ color: 0x1554c0 }), new THREE.LineBasicMaterial({ color: 0xd62839 })]
  const current = { view: 'san' as View3D, robot: 0 }
  let needCamera = true
  let lastT = 0
  let w0 = 0
  let h0 = 0

  const resize = () => {
    const w = el.clientWidth || 600
    const h = el.clientHeight || 400
    if (w === w0 && h === h0) return
    w0 = w
    h0 = h
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    needCamera = true
  }

  /** Đặt camera theo góc nhìn (cả sân vừa khung theo tỉ lệ khung hình). */
  const placeCamera = () => {
    if (!arena) return
    const span = Math.max(arena.w, arena.h)
    const fit = (size: number) => size / 2 / Math.tan(((camera.fov / 2) * Math.PI) / 180) / Math.min(1, camera.aspect)
    controls.enabled = current.view !== 'theo'
    controls.autoRotate = current.view === 'quay'
    controls.autoRotateSpeed = 0.5
    if (current.view === 'quay') {
      const d = fit(span + 100) * 0.9
      camera.position.set(d * 0.5, d * 0.55, d * 0.75)
      controls.target.set(0, 0, 0)
    } else if (current.view === 'tren') {
      camera.position.set(0, fit(span + 140) * 1.02, 1)
      controls.target.set(0, 0, 0)
    } else if (current.view === 'san') {
      const d = fit(span + 100) * 0.95
      camera.position.set(0, d * 0.78, d * 0.72)
      controls.target.set(0, 0, 40)
    }
    camera.lookAt(controls.target)
    controls.update()
  }

  const followRobot = (r: RobotState) => {
    if (!arena) return
    const x = r.x - arena.w / 2
    const z = r.y - arena.h / 2
    const fx = Math.sin(r.th)
    const fz = -Math.cos(r.th)
    camera.position.set(x - fx * 420, 330, z - fz * 420)
    camera.lookAt(x + fx * 160, 20, z + fz * 160)
  }

  const setArena = (a: Arena, targets: readonly Target[]) => {
    const key = `${a.id}|${targets.map((t) => `${t.rect.x},${t.rect.y},${t.rect.w},${t.rect.h},${t.label}`).join(';')}`
    if (key === arenaKey) return
    arenaKey = key
    if (arenaGroup) {
      scene.remove(arenaGroup)
      disposeTree(arenaGroup)
    }
    const firstOrNew = arena?.id !== a.id
    arena = a
    arenaGroup = buildArena(a, targets)
    scene.add(arenaGroup)
    if (firstOrNew) needCamera = true
  }

  const syncItems = (world: TigoWorld) => {
    const seen = new Set<string>()
    const cx = world.arena.w / 2
    const cz = world.arena.h / 2
    for (const it of world.items) {
      seen.add(it.id)
      let e = items.get(it.id)
      if (!e || e.kind !== it.kind || e.len !== it.len) {
        if (e) (scene.remove(e.obj), disposeTree(e.obj))
        e = { obj: buildItem(it), kind: it.kind, len: it.len }
        items.set(it.id, e)
        scene.add(e.obj)
      }
      e.obj.visible = it.x > -200
      e.obj.position.set(it.x - cx, 0, it.y - cz)
      e.obj.rotation.y = it.kind === 'beam' ? (-(it.a ?? 0) * Math.PI) / 180 : 0
      // vật đang ôm trong càng nhấc nhẹ khỏi sàn để thấy rõ
      e.obj.position.y = it.heldBy !== null && it.kind !== 'beam' ? 2 : 0
    }
    for (const [id, e] of items) {
      if (seen.has(id)) continue
      scene.remove(e.obj)
      disposeTree(e.obj)
      items.delete(id)
    }
  }

  const syncRobots = (world: TigoWorld, labels: readonly string[]) => {
    const want = world.robots.map((r, i) => ({ id: r.tpl.id, name: labels[i] ?? `R${i + 1}` }))
    if (want.length !== robots.length || want.some((w, i) => w.id !== robots[i].id || w.name !== robots[i].name)) {
      for (const r of robots) (scene.remove(r.model.root), disposeTree(r.model.root))
      robots = want.map((w) => {
        const model = buildRobot(ROBOTS[w.id], w.name)
        scene.add(model.root)
        return { ...w, model }
      })
    }
    const cx = world.arena.w / 2
    const cz = world.arena.h / 2
    world.robots.forEach((r, i) => {
      const m = robots[i].model
      m.root.position.set(r.x - cx, 0, r.y - cz)
      m.root.rotation.y = -r.th
      m.label.visible = world.robots.length > 1 || labels.length > 0
      // bánh quay theo quãng mặt bánh đi được từ khung trước
      const dt = Math.max(0, Math.min(0.2, world.t - lastT))
      for (const [k, w] of m.wheels.entries()) w.rotation.x -= ((k ? r.vR : r.vL) * dt) / 32.5
      if (m.arm) {
        // 0° = tay móc nằm ngang ôm mép dầm, 90° = dựng đứng (nhả dầm)
        const deg = r.servo ?? 0
        m.arm.rotation.z = (-Math.min(180, Math.max(0, deg)) * Math.PI) / 180
      }
    })
  }

  const syncTrails = (world: TigoWorld, trails: readonly Pt[][]) => {
    const cx = world.arena.w / 2
    const cz = world.arena.h / 2
    while (trailLines.length > trails.length) {
      const l = trailLines.pop()!
      scene.remove(l)
      l.geometry.dispose()
    }
    trails.forEach((tr, i) => {
      let l = trailLines[i]
      if (!l) {
        l = new THREE.Line(new THREE.BufferGeometry(), trailMats[i % 2])
        l.frustumCulled = false
        trailLines[i] = l
        scene.add(l)
      }
      const n = l.userData.n ?? 0
      if (n === tr.length) return
      const pos = new Float32Array(tr.length * 3)
      tr.forEach((p, k) => pos.set([p.x - cx, 1.5, p.y - cz], k * 3))
      l.geometry.dispose()
      l.geometry = new THREE.BufferGeometry()
      l.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      l.userData.n = tr.length
    })
  }

  return {
    current,
    sync(world, opts = {}) {
      resize()
      setArena(world.arena, opts.targets ?? [])
      syncItems(world)
      syncRobots(world, opts.labels ?? [])
      syncTrails(world, opts.trails ?? [])
      lastT = world.t
      if (needCamera) {
        needCamera = false
        placeCamera()
      }
      if (current.view === 'theo') followRobot(world.robots[Math.min(current.robot, world.robots.length - 1)])
      else controls.update()
      renderer.render(scene, camera)
    },
    view(v, robot = 0) {
      current.view = v
      current.robot = robot
      needCamera = true
    },
    dispose() {
      controls.dispose()
      disposeTree(scene)
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}

/** Ảnh 3D một robot mẫu (thẻ Robot mẫu): dựng một lần trên renderer riêng, trả data URL PNG. */
let snapRenderer: THREE.WebGLRenderer | null = null
export function robotSnapshot(id: RobotId, w = 420, h = 300): string {
  snapRenderer ??= new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true })
  const r = snapRenderer
  r.setPixelRatio(2)
  r.setSize(w, h, false)
  r.shadowMap.enabled = true
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0xf1f3f5)
  scene.add(new THREE.HemisphereLight(0xffffff, 0x667766, 1.8))
  const sun = new THREE.DirectionalLight(0xffffff, 2)
  sun.position.set(300, 600, 200)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -300, right: 300, top: 300, bottom: -300 })
  scene.add(sun)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), mat(0xf1f3f5, { roughness: 1 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)
  const t = ROBOTS[id]
  const m = buildRobot(t, '')
  m.label.visible = false
  scene.add(m.root)
  // dầm mẫu trong kẹp / càng cho dễ hình dung
  if (t.side) scene.add(buildItem({ id: 'b', kind: 'beam', x: 0, y: 0, r: 14, a: 0, len: 280, heldBy: 0 }).translateX(-(t.w / 2 + t.side.depth + 10)))
  if (t.rear) {
    const b = buildItem({ id: 'b2', kind: 'beam', x: 0, y: 0, r: 14, a: 90, len: 250, heldBy: 0 })
    b.rotation.y = Math.PI / 2
    b.position.z = t.rear.kind === 'plate' ? t.l / 2 + t.rear.depth + 10 : t.l / 2 + 20
    scene.add(b)
  }
  const cam = new THREE.PerspectiveCamera(32, w / h, 5, 5000)
  const span = Math.max(t.w + (t.front?.depth ?? 0) + (t.rear?.depth ?? 0) + 120, (t.front?.width ?? t.w) + 120, t.side ? 380 : 0)
  cam.position.set(-span * 1.15, span * 1.05, -span * 1.25)
  cam.lookAt(0, 30, 0)
  r.render(scene, cam)
  const url = r.domElement.toDataURL('image/png')
  disposeTree(scene)
  return url
}

/** Giải phóng mỗi geometry / material / texture trong cây một lần (vật liệu dùng chung M không giải phóng). */
function disposeTree(root: THREE.Object3D): void {
  const shared = new Set<THREE.Material>([...Object.values(M), ...(kitMat ? [kitMat] : [])])
  const done = new Set<{ dispose(): void }>()
  root.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.Sprite || o instanceof THREE.Line) {
      // lưới CAD dùng chung cho mọi robot (cadModel.ts đánh dấu userData.shared): không giải phóng
      if (!o.geometry.userData.shared) done.add(o.geometry)
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (shared.has(m) || o.geometry.userData.shared) continue
        done.add(m)
        const map = (m as THREE.MeshStandardMaterial).map
        if (map) done.add(map)
      }
    }
  })
  for (const d of done) d.dispose()
}

