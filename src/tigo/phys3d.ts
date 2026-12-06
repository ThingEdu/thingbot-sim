// Vật lý 3D thật của TiGO bằng Rapier (cùng thư viện TiFa dùng, src/fanroc/world.ts): sàn, tường cao 65 mm, robot là
// vật rắn động (khung + càng), vật phẩm là vật rắn có khối lượng, ma sát, cản — bị xe đẩy, va vào nhau, trượt dọc tường.
// Robot lái bằng vận tốc mỗi bước (như TiFa robot.ts: thân động, khoá lật, bám đường do bộ điều khiển lo).
// Vật đang nằm trong càng thành một collider gắn vào thân xe (va tường cùng xe, dầm dài chạm tường thì xe dừng);
// nhả ra thì thành vật tự do ở đúng chỗ đó. Đơn vị Rapier: mét; trục X = x sân, trục Z = y sân (hướng xuống bản đồ),
// Y hướng lên. Hệ xe: mũi xe là −Z cục bộ, bên phải là +X cục bộ, yaw = −th.
import RAPIER from '@dimforge/rapier3d-compat'
import type { Rect } from './field.ts'
import type { Item, RobotState } from './world.ts'

let ready = false
let pending: Promise<void> | null = null

/** Nạp lõi WASM của Rapier (một lần). Gọi và chờ trước khi tạo thế giới 3D. */
export function initPhysics(): Promise<void> {
  pending ??= RAPIER.init().then(() => {
    ready = true
  })
  return pending
}
export const physicsReady = (): boolean => ready

const M = 0.001
/** Chiều cao tường sân RFG (mm) và chiều cao thân xe va chạm. */
export const WALL_H = 65
const BODY_H = 60
const TOOL_H = 30

// Nhóm va chạm: (thành viên << 16) | bộ lọc.
const WALL = 1
const BODY = 2
const TOOL = 4
const ITEM = 8
const HELD = 16
const groups = (member: number, filter: number) => (member << 16) | filter
const G = {
  wall: groups(WALL, BODY | TOOL | ITEM | HELD),
  body: groups(BODY, WALL | BODY | TOOL | ITEM | HELD),
  // càng chạm tường và robot khác, nhưng không đẩy vật phẩm (vật lọt vào vùng ôm của càng)
  tool: groups(TOOL, WALL | BODY | TOOL | HELD),
  item: groups(ITEM, WALL | BODY | ITEM),
  held: groups(HELD, WALL | BODY | TOOL | HELD),
}

/** Số đo vật phẩm thật (mm, kg). */
export const ITEM_SPEC = {
  sample: { h: 12, mass: 0.03 },
  pat: { h: 40, mass: 0.02 },
  kit: { h: 25, mass: 0.02 },
  beam: { h: 60, t: 20, mass: 0.15 },
  box: { h: 40, mass: 0.1 },
} as const

const ROBOT_MASS = 1.2
const ITEM_FRICTION = 0.5
const ITEM_DAMPING = 4
const ITEM_ANG_DAMPING = 6

export class Phys3D {
  readonly world: RAPIER.World
  private readonly bodies: RAPIER.RigidBody[] = []
  private readonly free = new Map<Item, RAPIER.RigidBody>()
  private readonly held = new Map<Item, RAPIER.Collider>()
  private readonly walls = new Set<number>()

  constructor(solids: Rect[], robots: RobotState[], items: Item[]) {
    if (!ready) throw new Error('Rapier chưa nạp: gọi `await initPhysics()` trước khi tạo thế giới 3D')
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
    const floor = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(5, 0.05, 5).setTranslation(0.6, -0.05, 0.6).setFriction(0.8).setCollisionGroups(G.wall), floor)
    for (const s of solids) {
      const c = this.world.createCollider(
        RAPIER.ColliderDesc.cuboid((s.w / 2) * M, (WALL_H / 2) * M, (s.h / 2) * M)
          .setTranslation((s.x + s.w / 2) * M, (WALL_H / 2) * M, (s.y + s.h / 2) * M)
          .setFriction(0.3)
          .setCollisionGroups(G.wall),
        floor,
      )
      this.walls.add(c.handle)
    }
    for (const r of robots) this.bodies.push(this.robotBody(r))
    for (const it of items) if (it.heldBy === null && it.x > -200) this.free.set(it, this.itemBody(it))
  }

  private robotBody(r: RobotState): RAPIER.RigidBody {
    const b = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .enabledRotations(false, true, false)
        .setCanSleep(false)
        .setTranslation(r.x * M, 0.001, r.y * M)
        .setRotation(yawQ(-r.th)),
    )
    const t = r.tpl
    const box = (hx: number, hz: number, x: number, z: number, h: number, group: number, mass: number) =>
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(hx * M, (h / 2) * M, hz * M)
          // càng nhấc khỏi sàn 4 mm: xe chỉ tựa lên thân (ma sát 0, bám đường do bộ điều khiển vận tốc lo)
          .setTranslation(x * M, (h / 2 + (group === G.body ? 1 : 4)) * M, z * M)
          .setMass(mass)
          .setFriction(0)
          .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
          .setRestitution(0)
          .setCollisionGroups(group),
        b,
      )
    box(t.w / 2, t.l / 2, 0, 0, BODY_H, G.body, ROBOT_MASS)
    if (t.front) box(t.front.width / 2, t.front.depth / 2, 0, -(t.l / 2 + t.front.depth / 2), TOOL_H, G.tool, 0)
    if (t.rear) box(t.rear.width / 2, t.rear.depth / 2, 0, t.l / 2 + t.rear.depth / 2, TOOL_H, G.tool, 0)
    if (t.side) box(t.side.depth / 2, t.side.width / 2, -(t.w / 2 + t.side.depth / 2), 0, TOOL_H, G.tool, 0)
    return b
  }

  private shape(it: Item): RAPIER.ColliderDesc {
    if (it.kind === 'beam') return RAPIER.ColliderDesc.cuboid((ITEM_SPEC.beam.t / 2) * M, (ITEM_SPEC.beam.h / 2) * M, ((it.len ?? 250) / 2) * M)
    if (it.kind === 'kit') return RAPIER.ColliderDesc.cuboid(it.r * M, (ITEM_SPEC.kit.h / 2) * M, it.r * M)
    return RAPIER.ColliderDesc.cylinder((ITEM_SPEC[it.kind].h / 2) * M, it.r * M)
  }

  private itemBody(it: Item): RAPIER.RigidBody {
    const h = ITEM_SPEC[it.kind].h
    const b = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        // không lật đổ: vật trượt và xoay trên sàn (đủ thật để đẩy, ủi, dồn vào tường)
        .enabledRotations(false, true, false)
        .setLinearDamping(ITEM_DAMPING)
        .setAngularDamping(ITEM_ANG_DAMPING)
        .setTranslation(it.x * M, (h / 2 + 0.5) * M, it.y * M)
        .setRotation(yawQ(it.kind === 'beam' ? ((it.a ?? 0) * Math.PI) / 180 : 0)),
    )
    this.world.createCollider(this.shape(it).setMass(ITEM_SPEC[it.kind].mass).setFriction(ITEM_FRICTION).setRestitution(0.05).setCollisionGroups(G.item), b)
    return b
  }

  /** Vật vào càng của robot `idx` tại (a tới trước, b sang phải) hệ xe; `along`: dầm dọc theo xe. */
  attach(idx: number, it: Item, a: number, b: number, along = false): void {
    const body = this.free.get(it)
    if (body) {
      this.world.removeRigidBody(body)
      this.free.delete(it)
    }
    if (this.held.has(it)) return
    const h = ITEM_SPEC[it.kind].h
    // dầm trong càng sau nằm ngang xe, trong kẹp bên nằm dọc xe; vật khác tròn / vuông không cần xoay
    const yaw = it.kind === 'beam' && !along ? Math.PI / 2 : 0
    const c = this.world.createCollider(
      this.shape(it)
        .setTranslation(b * M, (h / 2 + 4) * M, -a * M)
        .setRotation(yawQ(yaw))
        .setMass(0)
        .setFriction(0)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
        .setCollisionGroups(G.held),
      this.bodies[idx],
    )
    this.held.set(it, c)
  }

  /** Vật rời càng: thành vật tự do ở chỗ hiện tại (item.x, item.y, item.a đã đặt theo xe). */
  detach(it: Item): void {
    const c = this.held.get(it)
    if (c) {
      this.world.removeCollider(c, false)
      this.held.delete(it)
    }
    if (!this.free.has(it)) this.free.set(it, this.itemBody(it))
  }

  /** Lái robot i: v tới trước (mm/s), w (rad/s, cùng chiều th). Giữ vận tốc rơi. */
  drive(i: number, th: number, v: number, w: number): void {
    const b = this.bodies[i]
    const lv = b.linvel()
    b.setLinvel({ x: Math.sin(th) * v * M, y: Math.min(0, lv.y), z: -Math.cos(th) * v * M }, true)
    b.setAngvel({ x: 0, y: -w, z: 0 }, true)
  }

  step(dt: number): void {
    this.world.timestep = dt
    this.world.step()
  }

  /** Đọc lại tư thế robot i (mm, rad). */
  pose(i: number): { x: number; y: number; th: number } {
    const b = this.bodies[i]
    const t = b.translation()
    const q = b.rotation()
    return { x: t.x / M, y: t.z / M, th: -2 * Math.atan2(q.y, q.w) }
  }

  /** Cập nhật toạ độ vật tự do từ vật lý. */
  syncItems(): void {
    for (const [it, b] of this.free) {
      const t = b.translation()
      it.x = t.x / M
      it.y = t.z / M
      if (it.kind === 'beam') {
        const q = b.rotation()
        const deg = (2 * Math.atan2(q.y, q.w) * 180) / Math.PI
        it.a = ((deg % 180) + 180) % 180
      }
    }
  }

  /** Robot i đang tì vào tường (khung, càng hoặc vật trong càng chạm tường). */
  touchingWall(i: number): boolean {
    const b = this.bodies[i]
    let hit = false
    for (let k = 0; k < b.numColliders() && !hit; k++) {
      const c = b.collider(k)
      this.world.contactPairsWith(c, (o) => {
        if (hit || !this.walls.has(o.handle)) return
        this.world.contactPair(c, o, (m) => {
          for (let j = 0; j < m.numContacts(); j++) if (m.contactDist(j) < 0.0005) hit = true
        })
      })
    }
    return hit
  }

  dispose(): void {
    this.world.free()
  }
}

function yawQ(phi: number): { x: number; y: number; z: number; w: number } {
  return { x: 0, y: Math.sin(phi / 2), z: 0, w: Math.cos(phi / 2) }
}
