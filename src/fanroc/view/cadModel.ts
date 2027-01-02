// Hình robot dựng từ mẫu CAD Onshape "Bộ thingbot mới" của anh Tuấn (assets/robot-maker.json, tạo bằng
// scripts/cad/build-maker.mjs): mỗi nhóm chuyển động (thân, 4 bánh, thanh răng, tay vòng) là một lưới màu theo đỉnh,
// toạ độ nguyên 1/q mm quanh `pivot`. Lưới giải mã một lần rồi dùng chung cho mọi robot (không giải phóng theo robot).
import * as THREE from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import maker from '../assets/robot-maker.json' with { type: 'json' }
import parts from '../assets/robot-parts.json' with { type: 'json' }
import sample from '../assets/robot-sample.json' with { type: 'json' }
import { chuteExit, type RobotDef } from '../robots.ts'

interface CadGroup {
  pivot: number[]
  n: number
  pos: string
  col: string
  idx: string
  i32: boolean
}
interface CadFile {
  q: number
  groups: Record<string, CadGroup>
}

const bytes = (b64: string): Uint8Array => {
  const s = atob(b64)
  const u = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i)
  return u
}

/** Lưới của một nhóm (mm, gốc ở pivot) — pháp tuyến gãy góc > 30° như mặt CAD, màu đỉnh theo vật liệu CAD. */
export function decodeGroup(g: CadGroup, q: number): THREE.BufferGeometry {
  const pq = new Int16Array(bytes(g.pos).buffer)
  const col = bytes(g.col)
  const idxBytes = bytes(g.idx)
  const idx = g.i32 ? new Uint32Array(idxBytes.buffer) : new Uint16Array(idxBytes.buffer)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from(pq, (v) => v / q), 3))
  // Màu CAD là sRGB 0–255; vật liệu làm việc trong không gian tuyến tính.
  const c = new THREE.Color()
  const lin = new Float32Array(col.length)
  for (let i = 0; i < col.length; i += 3) {
    c.setRGB(col[i] / 255, col[i + 1] / 255, col[i + 2] / 255, THREE.SRGBColorSpace)
    lin[i] = c.r
    lin[i + 1] = c.g
    lin[i + 2] = c.b
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(lin, 3))
  geo.setIndex(new THREE.BufferAttribute(idx, 1))
  const out = toCreasedNormals(geo, Math.PI / 6)
  geo.dispose()
  out.userData.shared = true
  return out
}

type Decoded = Record<string, { geo: THREE.BufferGeometry; pivot: THREE.Vector3 }>
let cache: Decoded | null = null
let partCache: Decoded | null = null
let cadMat: THREE.MeshStandardMaterial | null = null

const decodeFile = (f: CadFile): Decoded => {
  const out: Decoded = {}
  for (const [name, g] of Object.entries(f.groups)) out[name] = { geo: decodeGroup(g, f.q), pivot: new THREE.Vector3().fromArray(g.pivot) }
  return out
}
const material = () => (cadMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05 }))

/** Các nhóm của Mẫu Maker CAD (giải mã lần đầu gọi). */
export function makerCad(): { mat: THREE.Material; groups: Decoded } {
  cache ??= decodeFile(maker as CadFile)
  return { mat: material(), groups: cache }
}

let sampleCache: Decoded | null = null
/** Các nhóm của ba mẫu Sample (scripts/cad/build-sample.mjs). */
export function sampleCad(): { mat: THREE.Material; groups: Decoded } {
  sampleCache ??= decodeFile(sample as CadFile)
  return { mat: material(), groups: sampleCache }
}
/** Tâm xe (giữa khối bao lúc xuất phát) trong hệ bản vẽ của ba mẫu Sample, mm. */
export const sampleCentre = (def: RobotDef): { x: number; z: number } => (def.scoop ? { x: -6.5, z: 3.5 } : { x: 0, z: -28 })
/** Chỗ cột móc leo so với tâm xe trong hình (m): ba mẫu Sample có cột lệch tâm theo bản vẽ, mẫu khác ở giữa. */
export const hookPlace = (def: RobotDef): { x: number; z: number } =>
  def.tank4 ? { x: 0.0155 - sampleCentre(def).x / 1000, z: 0.022 - sampleCentre(def).z / 1000 } : { x: 0, z: 0 }

/** Linh kiện CAD rời (assets/robot-parts.json, cùng bộ "Bộ thingbot mới") để ghép vào các robot tự dựng. */
export type CadPart = 'wheel' | 'motor' | 'board' | 'servo' | 'battery'
/**
 * Một linh kiện CAD (mm), tâm khối bao đặt tại (x, y, z), xoay quanh trục đứng `rotY`. Hướng gốc như trên Mẫu Maker:
 * bánh (lốp ra phía −x), động cơ dài theo z, bo nằm ngang, servo SG90 đứng (dày theo z), khay pin nằm ngang.
 */
export function cadPart(name: CadPart, x: number, y: number, z: number, rotY = 0): THREE.Object3D {
  partCache ??= decodeFile(parts as CadFile)
  const o = new THREE.Mesh(partCache[name].geo, material())
  if (!rotY) {
    o.position.set(x, y, z)
    return o
  }
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = rotY
  g.add(o)
  return g
}

/**
 * Mẫu Maker vẽ quay đầu (anh Tuấn chốt 10/11): hai càng lõm ủn bóng ở đuôi CAD là đầu xe, nên hình xoay 180° quanh trục
 * đứng — chỉ phần hình, điểm xả bóng / kẹp cờ của vật lý giữ nguyên. Ba mẫu cải tiến giữ hướng CAD (con lăn hút ở mũi).
 */
export const cadFlipped = (def: RobotDef): boolean => def.type === 'maker'
/** Đổi một điểm của hình CAD (mm) sang hệ của hình đã xoay 180° nếu `def` vẽ quay đầu. */
export function cadToModel(def: RobotDef, v: THREE.Vector3): THREE.Vector3 {
  return cadFlipped(def) ? v.set(-v.x, v.y, -v.z) : v
}

/** Tên 4 nhóm bánh trong tệp CAD. */
export const CAD_WHEELS = ['wheel1', 'wheel3', 'wheel4', 'wheel5'] as const
/**
 * Lồng chứa bóng (anh Tuấn chốt 06/11): ống nan đứng của thân CAD (tâm x 58, z 43, vòng miệng cao 209–216 mm) cong xuống
 * phía trước bên trái, tới vòng cửa ra (nhóm `hoop`, tâm ~(−21, 93, 68)) có servo S3 chặn. Bóng xếp nối nhau theo đường
 * giữa ống (mm, hệ toạ độ hình), quả 0 ở cửa ra — quả ra trước — mỗi quả cách nhau BALL_STEP.
 */
export const BALL_CHUTE: readonly (readonly [number, number, number])[] = [
  [-14, 93, 68],
  [18, 100, 60],
  [48, 118, 50],
  [58, 140, 43],
  // Ống đứng lên tới miệng (209 mm; mẫu lồng 8 bóng nối dài tới TALL_TOP) — đường đi thừa ra trên cao không sao.
  [58, 400, 43],
]
export const BALL_STEP = 40.5

/** Miệng ống lồng nối dài của mẫu 8 bóng (mm). */
export const TALL_TOP = 350

/**
 * Vòng cửa ra của lồng ở S1 = `frac` × 180° (mm, hệ toạ độ hình): cửa nâng bằng servo (RobotDef.chuteLift) đi theo
 * chuteExit — cùng số với điểm xả của vật lý; robot không nâng cửa thì cửa ra đứng yên ở BALL_CHUTE[0].
 */
export function chuteExitModel(def: RobotDef, frac: number, out = new THREE.Vector3()): THREE.Vector3 {
  out.set(...BALL_CHUTE[0])
  const c0 = chuteExit(def, 0)
  const c = chuteExit(def, frac)
  if (c0 && c) out.add(new THREE.Vector3(0, (c.y - c0.y) * 1000, (c.reach - c0.reach) * 1000))
  return out
}

/** Tâm quả bóng thứ n trong lồng (mm, hệ toạ độ hình), đi theo BALL_CHUTE từ cửa ra (`exit`: cửa ra đã nâng). */
export function chuteSlot(n: number, out = new THREE.Vector3(), exit?: THREE.Vector3): THREE.Vector3 {
  let s = n * BALL_STEP
  for (let i = 0; i < BALL_CHUTE.length - 1; i++) {
    const a = i === 0 && exit ? (exit.toArray() as [number, number, number]) : BALL_CHUTE[i]
    const b = BALL_CHUTE[i + 1]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    if (s <= len || i === BALL_CHUTE.length - 2) {
      const k = s / len
      return out.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k)
    }
    s -= len
  }
  return out.set(...BALL_CHUTE[0])
}
