import { test } from 'node:test'
import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import { FanrocWorld, PHYSICS_DT } from './world.ts'
import { RobotBody, V_MAX } from './robot.ts'
import { NEUTRAL, type PortValues } from './ports.ts'
import { BALL_R, FIELD, fromMountain, HOLE, MOUNTAINS, PEAK_Y } from './layout.ts'
import { localGripPoint, portMap, ROBOTS, ruleChecks, type RobotConfig } from './robots.ts'

const MAKER: RobotConfig = { type: 'maker', drive: 'diff2', actuator: 'tt' }

/** Chạy `seconds` giây: robot nhận cổng rồi thế giới bước một bước, như vòng lặp trận. */
const drive = (w: FanrocWorld, r: RobotBody, ports: Partial<PortValues>, seconds: number) => {
  const p = { ...NEUTRAL, ...ports }
  for (let k = 0; k < Math.round(seconds / PHYSICS_DT); k++) {
    r.apply(p, PHYSICS_DT)
    w.step(PHYSICS_DT)
  }
}
const deg = (a: number) => (a * 180) / Math.PI
/** Robot ở hành lang giữa hai cặp núi (x = 0), mặt hướng −z: phía trước trống ~0.9 m. */
const corridor = async (cfg: RobotConfig = MAKER) => {
  const w = await FanrocWorld.create(1)
  const r = new RobotBody(w, cfg, 'red', 0)
  r.setPose({ x: 0, z: 0.9, yaw: 0 })
  return { w, r }
}

test('M1 = M2 = 60 trong 2 s: tiến thẳng về −z ≈ (60−20)/80 × V_MAX × 2 (± 15 %), yaw đổi < 3°', async () => {
  const { w, r } = await corridor()
  drive(w, r, { M1: 60, M2: 60 }, 2)
  const want = ((60 - 20) / 80) * V_MAX * 2
  const dz = 0.9 - r.pose.z
  assert.ok(Math.abs(dz - want) <= 0.15 * want, `tiến ${dz.toFixed(3)} m, mong ${want.toFixed(3)} m`)
  assert.ok(Math.abs(r.pose.x) < 0.02, `lệch ngang ${r.pose.x}`)
  assert.ok(Math.abs(deg(r.pose.yaw)) < 3, `yaw ${deg(r.pose.yaw)}°`)
})

test('M1 = M2 = 15 (vùng chết 20 %): đứng yên', async () => {
  const { w, r } = await corridor()
  drive(w, r, { M1: 15, M2: 15 }, 2)
  assert.ok(Math.hypot(r.pose.x, r.pose.z - 0.9) < 0.005, `trôi ${r.pose.x}, ${r.pose.z}`)
})

test('M1 = −50, M2 = 50: quay tại chỗ sang trái (yaw tăng), tâm dịch < 0.03 m', async () => {
  const { w, r } = await corridor()
  drive(w, r, { M1: -50, M2: 50 }, 1)
  assert.ok(Math.hypot(r.pose.x, r.pose.z - 0.9) < 0.03, `tâm dịch ${r.pose.x}, ${r.pose.z}`)
  assert.ok(r.pose.yaw > (30 * Math.PI) / 180, `yaw ${deg(r.pose.yaw)}°`)
})

test('Mecanum FL +60, FR −60, RL −60, RR +60: đi ngang sang phải, |Δz| < 0.05 m', async () => {
  const w = await FanrocWorld.create(1)
  const r = new RobotBody(w, { type: 'maker', drive: 'mecanum', actuator: 's360' }, 'red', 0)
  r.setPose({ x: -0.5, z: 1.0, yaw: 0 })
  drive(w, r, { M1: 60, M2: -60, M3: -60, M4: 60 }, 2)
  assert.ok(Math.abs(r.pose.z - 1.0) < 0.05, `Δz ${r.pose.z - 1.0}`)
  assert.ok(r.pose.x - -0.5 > 0.3, `Δx ${r.pose.x + 0.5}`)
})

/** Đặt bóng nằm giữa miệng hút của Xe Phân Loại (trước mũi xe ở z = 0.9 − l/2). Mẫu Maker không hút bóng. */
const ballAtMouth = (w: FanrocWorld, i: number) => {
  w.placeBall(i, { x: 0, y: BALL_R, z: 0.9 - ROBOTS.sort.size.l / 2 - 0.025 })
}
const SORT: RobotConfig = { type: 'sort', drive: 'diff2', actuator: 'tt' }

test('Hút: bóng trước mũi + M3 = 0 trong 1 s ⇒ không hút; M3 = 80 ⇒ stored.length === 1', async () => {
  const { w, r } = await corridor(SORT)
  ballAtMouth(w, 150)
  drive(w, r, {}, 1)
  assert.equal(r.stored.length, 0)
  assert.equal(w.balls[150].st, 'field')
  drive(w, r, { M3: 80 }, 0.2)
  assert.deepEqual(r.stored, [150])
  assert.equal(w.balls[150].st, 'held')
})

test('Hút M3 = 15 (vùng chết) ⇒ không hút', async () => {
  const { w, r } = await corridor(SORT)
  ballAtMouth(w, 150)
  drive(w, r, { M3: 15 }, 0.5)
  assert.equal(r.stored.length, 0)
})

test('Maker 4 bóng + S3 = 150 ⇒ sau 2 s hết bóng, 4 bóng về sân', async () => {
  const { w, r } = await corridor()
  for (let i = 0; i < 4; i++) {
    w.placeBall(i, { x: 1, y: BALL_R, z: 0.1 * i })
    assert.ok(r.take(i))
  }
  w.placeBall(6, { x: 1, y: BALL_R, z: 0.7 })
  assert.equal(r.take(6), false, 'đầy 4 bóng thì không nhận thêm')
  assert.equal(r.stored.length, 4)
  drive(w, r, { S3: 150 }, 2)
  assert.equal(r.stored.length, 0)
  for (let i = 0; i < 4; i++) assert.equal(w.balls[i].st, 'field')
})

test('Xe Ủi không có cửa xả S3 (R33): lệnh S3 = 150 không xả bóng đang giữ', async () => {
  const { w, r } = await corridor({ type: 'ui', drive: 'diff2', actuator: 'tt' })
  w.placeBall(0, { x: 1, y: BALL_R, z: 0 })
  assert.ok(r.take(0))
  drive(w, r, { S3: 150 }, 2)
  assert.deepEqual(r.stored, [0])
  assert.equal(w.balls[0].st, 'held')
})

test('Nâng/vươn M4 = 100: extend tăng 0.08 m/s, kẹp ở maxExtend, footprint dài thêm (Mẫu Maker: thanh răng ra mũi)', async () => {
  const { w, r } = await corridor()
  drive(w, r, { M4: 100 }, 1)
  assert.ok(Math.abs(r.extend - 0.08) < 0.005, `extend ${r.extend}`)
  drive(w, r, { M4: 100 }, 2)
  assert.equal(r.extend, ROBOTS.maker.maxExtend)
  const zs = r.footprint().map((c) => c.z)
  const len = Math.max(...zs) - Math.min(...zs)
  assert.ok(Math.abs(len - (ROBOTS.maker.size.l + ROBOTS.maker.maxExtend)) < 0.005, `dài ${len}`)
  assert.ok(r.forwardExtension > 0.12 && r.backExtension === 0, `trước ${r.forwardExtension} / sau ${r.backExtension}`)
  // Luật V4: thanh răng không còn giá cờ nhưng vẫn là cơ cấu thật — tính vào mở rộng (HUD / ruleChecks).
  const ext = r.extension
  assert.ok(Math.abs(ext - (0.2 - 0.039)) < 1e-6, `mở rộng theo luật ${ext}`)
  assert.ok(ruleChecks(MAKER, ext).some((c) => c.text === 'Mở rộng một chiều: 461 mm / 500 mm'))
  drive(w, r, { M4: -100 }, 3)
  assert.equal(r.extend, 0)
  assert.equal(r.extension, 0)
})

test('Maker Nâng / Hút / Pro: thanh răng M4 lùi ra sau đuôi — footprint vươn ra sau thân, mở rộng > 0', async () => {
  for (const type of ['makerLift', 'makerIntake', 'makerPro'] as const) {
    const { w, r } = await corridor({ type, drive: ROBOTS[type].drives[0], actuator: 'tt' })
    const m4 = portMap({ type, drive: ROBOTS[type].drives[0], actuator: 'tt' }).lift!
    drive(w, r, { [m4]: m4.startsWith('S') ? 180 : 100 } as Partial<PortValues>, 4)
    assert.equal(r.extend, ROBOTS[type].maxExtend, type)
    const t = r.body.translation()
    // yaw 0: mũi hướng −z ⇒ đuôi ở +z.
    const back = Math.max(...r.footprint().map((c) => c.z)) - t.z
    assert.ok(Math.abs(back - (ROBOTS[type].size.l / 2 + 0.2)) < 0.005, `${type}: đuôi footprint ${back}`)
    assert.ok(r.backExtension > 0.19 && r.forwardExtension === 0, `${type}: sau ${r.backExtension}`)
    assert.ok(r.extension > 0.15, `${type}: mở rộng ${r.extension}`)
  }
})

const CO: RobotConfig = { type: 'co', drive: 'diff2', actuator: 'tt' }

/** Đặt Xe Cắm Cờ sao cho điểm kẹp nằm ngay trên lỗ cờ Núi A (luật V4: họ Maker không còn cờ). */
const overHoleA = async () => {
  const w = await FanrocWorld.create(1)
  const r = new RobotBody(w, CO, 'red', 0)
  const h = w.holeCentres()[0]
  // yaw π: mũi hướng +z — z tâm xe = z lỗ − z điểm kẹp theo trục xe.
  r.extend = ROBOTS.co.maxExtend
  r.setPose({ x: h.x, z: h.z - localGripPoint(ROBOTS.co, r.extend, 0).z, yaw: Math.PI })
  return { w, r, h }
}

test('Cờ: S2 null lúc đầu giữ cờ; kẹp ngay trên lỗ Núi A, S2 150 → 30 ⇒ onFlag(0)', async () => {
  const { r } = await overHoleA()
  const got: number[] = []
  r.onFlag = (m) => got.push(m)
  r.apply(NEUTRAL, PHYSICS_DT)
  assert.equal(r.hasFlag, true, 'S2 chưa ra lệnh thì vẫn giữ cờ')
  r.apply({ ...NEUTRAL, S2: 150 }, PHYSICS_DT)
  r.apply({ ...NEUTRAL, S2: 30 }, PHYSICS_DT)
  assert.deepEqual(got, [0])
  assert.equal(r.hasFlag, false)
  assert.equal(r.flagBody, null)
})

test('R16: lỗ cờ đang có bóng ⇒ không cắm, lastMessage báo, robot vẫn giữ cờ', async () => {
  const { w, r, h } = await overHoleA()
  w.placeBall(150, { x: h.x, y: PEAK_Y - HOLE.depth + BALL_R, z: h.z })
  const got: number[] = []
  r.onFlag = (m) => got.push(m)
  r.apply({ ...NEUTRAL, S2: 30 }, PHYSICS_DT)
  assert.deepEqual(got, [])
  assert.equal(r.lastMessage, 'Lỗ cờ đang có bóng')
  assert.equal(r.hasFlag, true)
  w.removeBall(150) // bóng được lấy khỏi lỗ: bước sau cắm được, thông báo tắt
  r.apply({ ...NEUTRAL, S2: 30 }, PHYSICS_DT)
  assert.deepEqual(got, [0])
  assert.equal(r.lastMessage, null)
  assert.equal(r.hasFlag, false)
})

test('Cờ mở chỗ khác ⇒ rơi xuống sàn thành vật dynamic; kẹp đóng lại gần cờ ⇒ nhặt lại', async () => {
  const { w, r } = await corridor(CO)
  drive(w, r, { S2: 150 }, 0.1)
  drive(w, r, { S2: 30 }, 1)
  assert.equal(r.hasFlag, false)
  assert.ok(r.flagBody, 'cờ rơi phải có body')
  assert.ok(r.flagBody!.translation().y < 0.1, `cờ chưa chạm sàn: y ${r.flagBody!.translation().y}`)
  drive(w, r, { S2: 150 }, 0.1)
  assert.equal(r.hasFlag, true)
  assert.equal(r.flagBody, null)
})

test('Xe Phân Loại: S2 < 90 hút vào ngăn cam, ≥ 90 ngăn xanh; S3 xả đúng ngăn đang chọn', async () => {
  const { w, r } = await corridor({ type: 'sort', drive: 'diff2', actuator: 'tt' })
  const mouth = (i: number) => w.placeBall(i, { x: 0, y: BALL_R, z: 0.9 - ROBOTS.sort.size.l / 2 - 0.025 })
  mouth(10)
  drive(w, r, { M3: 80, S2: 30 }, 0.2)
  mouth(150)
  drive(w, r, { M3: 80, S2: 150 }, 0.2)
  assert.deepEqual(r.compartments, { o: [10], g: [150] })
  assert.deepEqual([...r.stored].sort((a, b) => a - b), [10, 150])
  drive(w, r, { S2: 150, S3: 150 }, 1)
  assert.deepEqual(r.compartments, { o: [10], g: [] })
  assert.deepEqual(r.stored, [10])
  assert.equal(w.balls[150].st, 'field')
})

test('Xe Ủi đẩy bóng: bóng trước mũi bị đẩy đi theo xe', async () => {
  const { w, r } = await corridor({ type: 'ui', drive: 'diff2', actuator: 'tt' })
  w.placeBall(150, { x: 0, y: BALL_R, z: 0.6 })
  drive(w, r, { M1: 80, M2: 80 }, 1.5)
  const q = w.balls[150].body!.translation()
  assert.ok(q.z < 0.6 - 0.2, `bóng chỉ tới z ${q.z}`)
  assert.equal(r.stored.length, 0, 'Xe Ủi không có cơ cấu hút')
})

test('Lao vào rào và vào núi: bị chặn, không leo lên (thân vẫn sát sàn)', async () => {
  const w = await FanrocWorld.create(1)
  const r = new RobotBody(w, MAKER, 'red', 0)
  r.setPose({ x: -0.376, z: 0.9, yaw: 0 }) // thẳng hướng Núi A
  drive(w, r, { M1: 100, M2: 100 }, 3)
  const y = r.body.translation().y
  assert.ok(Math.abs(y) < 0.01, `thân lên tới y ${y}`)
  assert.ok(r.pose.z > 0.70, `xuyên vào núi tới z ${r.pose.z}`)
  r.setPose({ x: 0, z: 0.9, yaw: Math.PI }) // quay lưng về núi, mũi hướng +z ra rào gần
  drive(w, r, { M1: 100, M2: 100 }, 2)
  assert.ok(r.pose.z < 1.2 - ROBOTS.maker.size.l / 2 + 0.01, `xuyên rào tới z ${r.pose.z}`)
})

for (const type of ['co'] as const) {
  // Luật V4: chỉ Xe Cắm Cờ còn cắm cờ, tiến mũi vào.
  const back = false
  test(`Cờ (${ROBOTS[type].name}): ${back ? 'lùi đuôi' : 'lái thẳng'} vào Núi A theo trục lỗ, vươn + tay S1, mở kẹp ⇒ onFlag(0) (không dịch chuyển tức thời)`, async () => {
    const w = await FanrocWorld.create(1)
    const r = new RobotBody(w, { type, drive: 'diff2', actuator: 'tt' }, 'red', 0)
    const h = w.holeCentres()[0]
    r.setPose({ x: h.x, z: 0.9, yaw: back ? Math.PI : 0 })
    const got: number[] = []
    r.onFlag = (m) => got.push(m)
    const v = back ? -100 : 100
    drive(w, r, { M1: v, M2: v, M4: 100, S1: 180, S2: 150 }, 4)
    assert.equal(r.hasFlag, true)
    const g = r.gripPoint()
    assert.ok(g.y > PEAK_Y, `điểm kẹp thấp hơn đỉnh núi: ${g.y}`)
    drive(w, r, { S1: 180, S2: 30 }, 0.1)
    assert.deepEqual(got, [0], `điểm kẹp cách lỗ ${Math.hypot(g.x - h.x, g.z - h.z).toFixed(3)} m`)
  })
}

test('Tay S1 của Xe Cắm Cờ vươn tới trước: footprint dài thêm phần điểm kẹp nhô khỏi mũi (flagGrip + arm.reach = 0,19, R166), S1 null giữ nguyên', async () => {
  const { w, r } = await corridor({ type: 'co', drive: 'diff2', actuator: 'tt' })
  drive(w, r, { S1: 180 }, 0.05)
  drive(w, r, {}, 0.05)
  const zs = r.footprint().map((c) => c.z)
  const len = Math.max(...zs) - Math.min(...zs)
  assert.ok(Math.abs(len - (ROBOTS.co.size.l + ROBOTS.co.flagGrip! + ROBOTS.co.arm!.reach)) < 0.005, `dài ${len}`)
  assert.ok(Math.abs(ROBOTS.co.flagGrip! + ROBOTS.co.arm!.reach - 0.19) < 1e-9, 'duỗi hết điểm kẹp phải ở mũi + 0,19 như trước')
})

test('Khoá lật: đâm chéo vào cạnh núi, thân không nghiêng (quaternion x, z ≈ 0)', async () => {
  const w = await FanrocWorld.create(1)
  const r = new RobotBody(w, MAKER, 'red', 0)
  r.setPose({ x: -0.05, z: 0.85, yaw: 0.6 }) // mũi hướng chéo về góc Núi A
  let tilt = 0
  for (let k = 0; k < 180; k++) {
    r.apply({ ...NEUTRAL, M1: 100, M2: 100 }, PHYSICS_DT)
    w.step(PHYSICS_DT)
    const q = r.body.rotation()
    tilt = Math.max(tilt, Math.abs(q.x), Math.abs(q.z))
  }
  assert.ok(tilt < 1e-3, `nghiêng ${tilt}`)
})

test('Maker Nâng: S1 = 180° ⇒ bóng ra ở cửa lồng nâng (130 mm trước mũi, cao 210 mm), mũi xe dài thêm 130 mm', async () => {
  const { w, r } = await corridor({ type: 'makerLift', drive: 'diff2', actuator: 'tt' })
  const low = r.releasePoint()
  drive(w, r, { S1: 180 }, 0.1)
  const hi = r.releasePoint()
  const t = r.body.translation()
  const ahead = (p: { x: number; z: number }) => Math.hypot(p.x - t.x, p.z - t.z)
  assert.ok(Math.abs(ahead(hi) - (0.15 + 0.13)) < 0.005, `cửa nâng cách tâm ${ahead(hi)} (${JSON.stringify(hi)}, tâm ${JSON.stringify(t)})`)
  assert.ok(Math.abs(hi.y - 0.21) < 0.003 && Math.abs(low.y - 0.093) < 0.003, `${hi.y} ${low.y}`) // gốc thân sát sàn (lúc đặt cao 2 mm rồi lắng xuống)
  assert.ok(Math.abs(r.forwardExtension - 0.13) < 1e-6)
})

test('Maker Hút: con lăn M3 hút bóng trước mũi vào lồng, 8 bóng là đầy', async () => {
  const { w, r } = await corridor({ type: 'makerIntake', drive: 'diff2', actuator: 'tt' })
  w.placeBall(150, { x: 0, y: BALL_R, z: 0.9 - ROBOTS.makerIntake.size.l / 2 - 0.025 })
  drive(w, r, { M3: 80 }, 0.2)
  assert.deepEqual(r.stored, [150])
  for (let i = 0; i < 8; i++) {
    w.placeBall(i, { x: 1, y: BALL_R, z: 0.1 * i })
    r.take(i)
  }
  assert.equal(r.stored.length, 8)
})

test('Mẫu Maker: cửa ra ở đuôi (anh Tuấn 10/11) — điểm xả 100 mm sau tâm xe, bóng lăn ra sau; Maker Nâng vẫn xả ở mũi', async () => {
  const { r } = await corridor()
  const t = r.body.translation()
  const p = r.releasePoint()
  // yaw 0: mũi hướng −z ⇒ đuôi ở +z.
  assert.ok(Math.abs(p.z - t.z - 0.1) < 0.003 && Math.abs(p.x - t.x) < 1e-6, `điểm xả ${JSON.stringify(p)}, tâm ${JSON.stringify(t)}`)
  assert.ok(Math.abs(p.y - 0.093) < 0.003)
  assert.equal(r.forwardExtension, 0)
  const lift = (await corridor({ type: 'makerLift', drive: 'diff2', actuator: 'tt' })).r
  const tl = lift.body.translation()
  assert.ok(lift.releasePoint().z < tl.z, 'Maker Nâng xả ở mũi (−z)')
})

test('Luật V4: họ Maker không có cờ — hasFlag false, S2 (móc) không làm rơi cờ nào', async () => {
  for (const type of ['maker', 'makerLift', 'makerIntake', 'makerPro'] as const) {
    const { w, r } = await corridor({ type, drive: ROBOTS[type].drives[0], actuator: 'tt' })
    assert.equal(r.hasFlag, false, type)
    drive(w, r, { S2: 180 }, 0.1)
    drive(w, r, { S2: 0 }, 0.1)
    assert.equal(r.flagBody, null, type)
  }
})

// ---------- Leo Thang Cứu Hỏa (luật V4) ----------
/** Mẫu Maker đứng dưới thanh Đỏ ở chỗ bám s, quay theo thanh (mũi từ đầu rào sang đầu Hộp Phân Phối). */
const underBar = async (s = 0.2, cfg: RobotConfig = MAKER, dyaw = 0) => {
  const { barYaw, pointAt } = await import('./ladder.ts')
  const w = await FanrocWorld.create(1, { balls: false })
  const r = new RobotBody(w, cfg, 'red', 0)
  const p = pointAt('red', s)
  r.setPose({ x: p.x, z: p.z, yaw: barYaw('red') + dyaw })
  return { w, r }
}

test('Móc S2 của Mẫu Maker: giơ 180° rồi hạ 0° dưới đoạn Đất ⇒ treo Đất, thân rủ ở y = HOOK.hangY, kinematic, quay theo thanh', async () => {
  const { HOOK, barYaw } = await import('./ladder.ts')
  const { w, r } = await underBar(0.2, MAKER, 0.4) // đứng lệch hướng thanh 0,4 rad: bám vào thì quay theo thanh
  drive(w, r, { S2: 180 }, PHYSICS_DT)
  assert.deepEqual(r.climbLevel, { level: 'contact', bar: 'red' })
  drive(w, r, { S2: 0 }, PHYSICS_DT)
  assert.deepEqual(r.climbLevel, { level: 'ground', bar: 'red' })
  assert.ok(Math.abs(r.body.translation().y - HOOK.hangY) < 1e-6, `y ${r.body.translation().y}`)
  assert.equal(r.body.bodyType(), RAPIER.RigidBodyType.KinematicPositionBased)
  assert.ok(Math.abs(r.pose.yaw - barYaw('red')) < 1e-6, `yaw ${r.pose.yaw}`)
  // Không ra lệnh móc (null) vẫn treo; bánh đứng yên thì không trượt, không rơi.
  const before = r.climb.s
  drive(w, r, {}, 1)
  assert.deepEqual(r.climbLevel, { level: 'ground', bar: 'red' })
  assert.equal(r.climb.s, before)
  assert.ok(Math.abs(r.body.translation().y - HOOK.hangY) < 1e-6)
  assert.ok(Math.abs(r.pose.yaw - barYaw('red')) < 1e-6, `treo 1 s rồi yaw ${r.pose.yaw}`)
})

test('Đang treo: M1 = M2 = 255 trong 7 s trượt sang Nước (≈ 0,15 m/s, dừng ở đầu đoạn trong sân); setPose(START) về sàn, thân dynamic', async () => {
  const { HOOK, ladderLen, pointAt } = await import('./ladder.ts')
  const { START_POSES } = await import('./layout.ts')
  // Thanh theo CAD lắp sân: Mẫu Maker bám được ở 0,320…vạch 0,451.
  const { w, r } = await underBar(0.4)
  drive(w, r, { S2: 180 }, PHYSICS_DT)
  drive(w, r, { S2: 0 }, PHYSICS_DT)
  drive(w, r, { M1: 255, M2: 255 }, 1)
  assert.ok(Math.abs(r.climb.s - (0.4 + HOOK.slideV)) < 0.01, `1 s trượt tới s = ${r.climb.s}`)
  const at = pointAt('red', r.climb.s)
  assert.ok(Math.hypot(r.pose.x - at.x, r.pose.z - at.z) < 0.01, 'thân đi theo chỗ bám')
  drive(w, r, { M1: 255, M2: 255 }, 6)
  assert.deepEqual(r.climbLevel, { level: 'water', bar: 'red' })
  assert.ok(Math.abs(r.climb.s - r.slideRange('red').max) < 1e-6 && r.climb.s < ladderLen('red') - HOOK.end, `s ${r.climb.s}`)
  assert.ok(Math.abs(r.body.translation().y - HOOK.hangY) < 1e-6)
  r.setPose(START_POSES.red[0])
  assert.equal(r.climb.mode, 'floor')
  assert.equal(r.body.bodyType(), RAPIER.RigidBodyType.Dynamic)
  assert.deepEqual(r.climbLevel, { level: 'none', bar: null })
  drive(w, r, { M1: 60, M2: 60 }, 0.5)
  assert.ok(Math.hypot(r.pose.x - START_POSES.red[0].x, r.pose.z - START_POSES.red[0].z) > 0.05, 'về sàn lái được như thường')
  assert.ok(Math.abs(r.body.translation().y) < 0.01)
})

test('Đang treo mà giơ móc lại ⇒ rơi xuống sàn (dynamic), phải bám lại từ Đất', async () => {
  const { w, r } = await underBar()
  drive(w, r, { S2: 180 }, PHYSICS_DT)
  drive(w, r, { S2: 0 }, PHYSICS_DT)
  drive(w, r, { M1: 100, M2: 100 }, 3) // sang Nước
  assert.equal(r.climbLevel.level, 'water')
  drive(w, r, { S2: 180 }, 1)
  assert.equal(r.climb.mode, 'floor')
  assert.equal(r.body.bodyType(), RAPIER.RigidBodyType.Dynamic)
  assert.ok(Math.abs(r.body.translation().y) < 0.01, `chưa rơi xuống sàn: y ${r.body.translation().y}`)
  assert.equal(r.climbLevel.level, 'contact', 'móc vẫn giơ dưới thanh: chạm')
  drive(w, r, { S2: 0 }, PHYSICS_DT)
  assert.equal(r.climb.mode, 'floor', 'hạ móc dưới đoạn Nước không bám được')
})

test('Móc theo RobotDef.hook: Xe Cắm Cờ S4, Xe Phân Loại S1, Xe Ủi S2 — cổng khác không kéo robot lên', async () => {
  for (const [type, port, wrong] of [['co', 'S4', 'S2'], ['sort', 'S1', 'S2'], ['ui', 'S2', 'S1']] as const) {
    const { w, r } = await underBar(0.2, { type, drive: 'diff2', actuator: 'tt' })
    drive(w, r, { [wrong]: 180 } as Partial<PortValues>, PHYSICS_DT)
    drive(w, r, { [wrong]: 0 } as Partial<PortValues>, PHYSICS_DT)
    assert.equal(r.climb.mode, 'floor', `${type}: ${wrong} không phải móc`)
    drive(w, r, { [port]: 180 } as Partial<PortValues>, PHYSICS_DT)
    drive(w, r, { [port]: 0 } as Partial<PortValues>, PHYSICS_DT)
    assert.deepEqual(r.climbLevel, { level: 'ground', bar: 'red' }, `${type}: móc ${port}`)
  }
})

test('peers: robot cùng trận đang treo chặn chỗ bám (khoảng cách HOOK.gap); robot thứ ba không bám được thanh đã có 2 robot', async () => {
  const { HOOK, barYaw, pointAt } = await import('./ladder.ts')
  const w = await FanrocWorld.create(1, { balls: false })
  const bots = [0, 1, 2].map((k) => new RobotBody(w, MAKER, k ? 'blue' : 'red', (k % 2) as 0 | 1))
  for (const b of bots) b.peers = bots
  const hangAt = (r: RobotBody, s: number) => {
    const p = pointAt('red', s)
    r.setPose({ x: p.x, z: p.z, yaw: barYaw('red') })
    r.apply({ ...NEUTRAL, S2: 180 }, PHYSICS_DT)
    r.apply({ ...NEUTRAL, S2: 0 }, PHYSICS_DT)
  }
  // Thanh theo CAD lắp sân: đoạn Đất bám được của Mẫu Maker chỉ 0,320…0,451 — robot 0 bám 0,4 rồi trượt đi 2 s.
  hangAt(bots[0], 0.4)
  for (let k = 0; k < 120; k++) bots[0].apply({ ...NEUTRAL, M1: 100, M2: 100 }, PHYSICS_DT) // tới 0,70
  hangAt(bots[1], 0.35)
  assert.equal(bots[1].climb.mode, 'hang')
  // Robot 1 tiến về phía robot 0: dừng cách HOOK.gap.
  for (let k = 0; k < 120; k++) bots[1].apply({ ...NEUTRAL, M1: 100, M2: 100 }, PHYSICS_DT)
  assert.ok(Math.abs(bots[0].climb.s - bots[1].climb.s - HOOK.gap) < 1e-6, `${bots[0].climb.s} − ${bots[1].climb.s}`)
  hangAt(bots[2], 0.43)
  assert.equal(bots[2].climb.mode, 'floor', 'thanh đã có 2 robot')
  assert.equal(bots[2].climbLevel.level, 'none')
})

// ---------- Thân treo không trượt xuyên rào / Hộp Phân Phối (sửa sau rà soát cuối) ----------
const outside = (r: RobotBody) => r.footprint().some((p) => Math.abs(p.x) > FIELD / 2 + 1e-6 || Math.abs(p.z) > FIELD / 2 + 1e-6)

test('Treo: giữ tiến 10 s / lùi 10 s ⇒ dừng ở đầu đoạn trong sân, mọi góc footprint vẫn trong rào', async () => {
  for (const cfg of [MAKER, { type: 'ui', drive: 'diff2', actuator: 'tt' }, { type: 'co', drive: 'diff2', actuator: 'tt' }, { type: 'sort', drive: 'diff2', actuator: 'tt' }] as RobotConfig[]) {
    const { w, r } = await underBar(0.42, cfg) // Đất (vạch ≈ 0,451)
    const hook = { S1: null, S2: null, S4: null, [ROBOTS[cfg.type].hook!.port]: 0 } as Partial<PortValues>
    drive(w, r, { [ROBOTS[cfg.type].hook!.port]: 180 } as Partial<PortValues>, PHYSICS_DT)
    drive(w, r, hook, PHYSICS_DT)
    assert.equal(r.climb.mode, 'hang', cfg.type)
    const rg = r.slideRange('red')
    drive(w, r, { ...hook, M1: 255, M2: 255 }, 10)
    assert.ok(r.climb.s <= rg.max + 1e-9 && r.climb.s > rg.max - 1e-6, `${cfg.type} tiến: s ${r.climb.s}, max ${rg.max}`)
    assert.equal(r.climbLevel.level, 'water', `${cfg.type} vẫn tới được Nước`)
    assert.ok(!outside(r), `${cfg.type} tiến: thân thò ra ngoài ${JSON.stringify(r.footprint())}`)
    drive(w, r, { ...hook, M1: -255, M2: -255 }, 10)
    assert.ok(r.climb.s >= rg.min - 1e-9 && r.climb.s < rg.min + 1e-6, `${cfg.type} lùi: s ${r.climb.s}, min ${rg.min}`)
    assert.ok(!outside(r), `${cfg.type} lùi: thân thò ra ngoài ${JSON.stringify(r.footprint())}`)
  }
})

test('Bám từ sàn ở s = 0,2 (ngoài đoạn trong sân của Mẫu Maker): vẫn bám, chỗ bám dời vào đầu đoạn, thân trong rào', async () => {
  const { w, r } = await underBar(0.2)
  drive(w, r, { S2: 180 }, PHYSICS_DT)
  drive(w, r, { S2: 0 }, PHYSICS_DT)
  assert.equal(r.climb.mode, 'hang')
  assert.ok(Math.abs(r.climb.s - r.slideRange('red').min) < 1e-9, `s ${r.climb.s}`)
  assert.ok(!outside(r), JSON.stringify(r.footprint()))
})

test('Lô Cuốn: khung dựng thì lô không cuốn; hạ khung (S1 0°) mới cuốn bóng; lô quay ra nhả bóng ở đầu khung; mở rộng ≤ 500 mm', async () => {
  const LO: RobotConfig = { type: 'loCuon', drive: 'diff2', actuator: 's360' }
  const { w, r } = await corridor(LO)
  assert.equal(r.armFrac, 1, 'xuất phát khung dựng đứng')
  w.placeBall(0, { x: 0, y: BALL_R, z: 0.9 - 0.14 - 0.025 }) // sát mũi: chỉ cổng góc khung chặn lô
  drive(w, r, { S1: 180, S4: 180 }, 1)
  assert.equal(r.stored.length, 0, 'khung dựng: lô không chạm bóng')
  drive(w, r, { S1: 0, S4: 90 }, 1)
  assert.ok(ruleChecks(LO, r.extension)[1].ok, ruleChecks(LO, r.extension)[1].text)
  drive(w, r, { S1: 0, S4: 180 }, 0.5)
  assert.deepEqual(r.stored, [0], 'khung hạ + lô quay vào: cuốn được bóng')
  drive(w, r, { S1: 110, S4: 90 }, 1)
  drive(w, r, { S1: 110, S4: 0 }, 0.05)
  assert.equal(r.stored.length, 0, 'lô quay ra: nhả bóng')
  const y = w.balls[0].body!.translation().y
  assert.ok(y > 0.15, `bóng ra ở đầu khung cao, y = ${y.toFixed(3)}`)
})

test('Máng Nghiêng: xuất phát gọn 300 mm; Human Player nạp 5 bóng; chốt S3 đóng thì giữ, mở thì bóng lăn ra cửa máng lệch phải mũi, thấp', async () => {
  const MN: RobotConfig = { type: 'mangNghieng', drive: 'diff2', actuator: 'tt' }
  assert.ok(ROBOTS.mangNghieng.size.l <= 0.3 && ROBOTS.mangNghieng.size.w <= 0.3, 'vừa khung xuất phát 300 × 300')
  const { w, r } = await corridor(MN)
  for (let i = 0; i < 6; i++) (w.placeBall(i, { x: 1.5, y: BALL_R, z: 0.3 * i }), w.trayBall(i)) // 6 bóng trên khay Human Player
  const took = [0, 1, 2, 3, 4, 5].map((i) => r.take(i))
  assert.deepEqual(took, [true, true, true, true, true, false], 'máng chứa 5 quả')
  drive(w, r, { S3: 0 }, 1)
  assert.equal(r.stored.length, 5, 'chốt đóng: bóng nằm yên trong máng')
  assert.ok(ruleChecks(MN, r.extension).every((c) => c.ok), JSON.stringify(ruleChecks(MN, r.extension)))
  drive(w, r, { S3: 180 }, 0.05)
  assert.ok(r.stored.length < 5, 'mở chốt: bóng lăn ra')
  const out = r.releasePoint()
  assert.ok(out.x > 0.04 && out.x < 0.08, `cửa máng lệch phải mũi ~57 mm, x = ${out.x.toFixed(3)}`)
  assert.ok(out.y > 0.06 && out.y < 0.09, `cửa máng thấp (Rãnh 1 / Khu Chữa Cháy), y = ${out.y.toFixed(3)}`)
  assert.ok(Math.abs(out.z - (0.9 - 0.14)) < 0.02, `cửa ra ở mũi, z = ${out.z.toFixed(3)}`)
})

test('Thùng Lật: con lăn hút bóng vào thùng; thùng nằm thì giữ, lật (S1 120°) đổ cả 12 bóng trong ~1,5 s; hạ thùng là thôi đổ; ≤ 500 mm', async () => {
  const TL: RobotConfig = { type: 'thungLat', drive: 'diff2', actuator: 'tt' }
  const { w, r } = await corridor(TL)
  w.placeBall(150, { x: 0, y: BALL_R, z: 0.9 - ROBOTS.thungLat.size.l / 2 - 0.025 })
  drive(w, r, { M3: 80 }, 0.2)
  assert.deepEqual(r.stored, [150])
  for (let i = 0; i < 12; i++) (w.placeBall(i, { x: 1, y: BALL_R, z: 0.1 * i - 0.5 }), r.take(i))
  assert.equal(r.stored.length, 12, 'thùng chứa 12 quả')
  drive(w, r, { S1: 0 }, 1)
  assert.equal(r.stored.length, 12, 'thùng nằm: giữ bóng')
  drive(w, r, { S1: 120 }, 0.3)
  assert.equal(r.stored.length, 12, 'thùng nặng, chưa lật tới góc đổ')
  drive(w, r, { S1: 120 }, 0.4)
  assert.ok(r.stored.length > 0 && r.stored.length < 12, `đang đổ: còn ${r.stored.length}`)
  assert.ok(ruleChecks(TL, r.extension).every((c) => c.ok), JSON.stringify(ruleChecks(TL, r.extension)))
  drive(w, r, { S1: 120 }, 0.8)
  assert.equal(r.stored.length, 0)
})

test('Thang Trượt: M4 nâng giỏ tới 300 mm, điểm xả lên theo; cửa giỏ (S3) mở mới nhô 110 mm trước mũi', async () => {
  const TT: RobotConfig = { type: 'thangTruot', drive: 'diff2', actuator: 'tt' }
  const { w, r } = await corridor(TT)
  assert.equal(r.forwardExtension, 0, 'cửa đóng: nằm trong khung')
  const low = r.releasePoint().y
  drive(w, r, { M4: 100 }, 4)
  assert.equal(r.extend, 0.3)
  assert.ok(Math.abs(r.releasePoint().y - low - 0.3) < 0.005)
  assert.equal(r.forwardExtension, 0, 'nâng giỏ không nhô ra trước')
  drive(w, r, { S3: 180 }, 0.1)
  assert.ok(Math.abs(r.forwardExtension - 0.11) < 1e-9, `${r.forwardExtension}`)
  assert.ok(ruleChecks(TT, r.extension).every((c) => c.ok), JSON.stringify(ruleChecks(TT, r.extension)))
})

/** Robot tì mũi vào Núi A, chở `n` bóng xanh, chạy `ports` 4 s rồi lùi; trả về số bóng xanh ở từng rãnh. */
const pourOnMountain = async (type: 'thungLat' | 'thangTruot' | 'cuuHoa', ports: Partial<PortValues>, n: number, extend = 0) => {
  const w = await FanrocWorld.create(1)
  w.balls.forEach((b, i) => { if (b.st === 'field') w.removeBall(i) })
  const r = new RobotBody(w, { type, drive: 'diff2', actuator: 'tt' }, 'red', 0)
  const m = MOUNTAINS[0]
  const p = fromMountain(m, 0, 0.42)
  r.setPose({ x: p.x, z: p.z, yaw: Math.atan2(-(m.x - p.x), -(m.z - p.z)) })
  for (let i = 100; i < 100 + n; i++) ((w.balls[i].st = 'held'), r.stored.push(i))
  drive(w, r, { M1: 40, M2: 40 }, 1.5)
  r.extend = extend
  drive(w, r, { M1: 25, M2: 25, ...ports }, 4)
  drive(w, r, { M1: -40, M2: -40 }, 1.5)
  assert.equal(r.stored.length, 0, `${type}: còn bóng trên xe`)
  return w.tally(new Set()).mtn[0].map((g) => g.g)
}

test('Ba mẫu mới đổ bóng lên núi: Thùng Lật cả thùng vào Rãnh 1; Thang Trượt / Cứu Hỏa nâng lên thì tới Rãnh 2, 3', async () => {
  const tl = await pourOnMountain('thungLat', { S1: 120 }, 12)
  assert.ok(tl[0] >= 6, `Thùng Lật ${tl}`)
  const mid = await pourOnMountain('thangTruot', { S3: 180 }, 6, 0.03)
  assert.ok(mid[1] >= 3, `Thang Trượt giỏ thấp ${mid}`)
  const high = await pourOnMountain('thangTruot', { S3: 180 }, 6, 0.18)
  assert.ok(high[2] >= 3, `Thang Trượt giỏ cao ${high}`)
  const ch = await pourOnMountain('cuuHoa', { S1: 180, S3: 180 }, 8)
  assert.ok(ch[2] >= 3, `Cứu Hỏa máng cao ${ch}`)
})

// ---------- Ba mẫu Sample (02/01) ----------
const SAMPLE = (type: 'sample' | 'sampleLeo' | 'sampleDaNang'): RobotConfig => ({ type, drive: 'diff2', actuator: 'tt' })
const four = (l: number, r = l): Partial<PortValues> => ({ M1: l, M2: r, M3: l, M4: r })

test('Sample: cả 4 động cơ cùng kéo; thiếu hai bánh sau thì chạy chậm một nửa; quay tại chỗ', async () => {
  for (const type of ['sample', 'sampleLeo', 'sampleDaNang'] as const) {
    const { w, r } = await corridor(SAMPLE(type))
    drive(w, r, four(60), 2)
    const full = 0.9 - r.pose.z
    assert.ok(Math.abs(full - V_MAX) < 0.15 * V_MAX, `${type}: ${full}`)
    const b = await corridor(SAMPLE(type))
    drive(b.w, b.r, { M1: 60, M2: 60 }, 2)
    assert.ok(Math.abs((0.9 - b.r.pose.z) / full - 0.5) < 0.05, `${type}: hai bánh`)
    const c = await corridor(SAMPLE(type))
    drive(c.w, c.r, four(-50, 50), 0.5)
    assert.ok(c.r.pose.yaw > 0.3 && Math.hypot(c.r.pose.x, c.r.pose.z - 0.9) < 0.02, `${type}: quay trái tại chỗ`)
  }
})

test('Sample và Sample + leo: giữ 1 quả, S3 180° là nhả ra trước mũi, không xúc được bóng trên sân', async () => {
  for (const type of ['sample', 'sampleLeo'] as const) {
    const { w, r } = await corridor(SAMPLE(type))
    w.placeBall(0, { x: 1, y: BALL_R, z: 0 })
    w.placeBall(1, { x: 1, y: BALL_R, z: 0.1 })
    assert.equal(r.take(0), true)
    assert.equal(r.take(1), false, 'chỉ chứa 1 quả')
    drive(w, r, { S3: 0 }, 1)
    assert.equal(r.stored.length, 1)
    drive(w, r, { S3: 180 }, 1)
    assert.equal(r.stored.length, 0)
    const q = w.balls[0].body!.translation()
    assert.ok(q.z < 0.9 - r.def.size.l / 2 && Math.abs(q.x) < 0.05 && q.y < 0.04, JSON.stringify(q))
  }
})

test('Sample không leo được: lệnh cổng nào cũng không treo; Sample + leo và đa năng treo được từ ô Thang', async () => {
  const s = await underBar(0.42, SAMPLE('sample'))
  drive(s.w, s.r, { S1: 180, S2: 180, S4: 180, S5: 180 }, 0.3)
  drive(s.w, s.r, { S1: 0, S2: 0, S4: 0, S5: 0 }, 0.3)
  assert.equal(s.r.climb.mode, 'floor')
  assert.equal(s.r.climbLevel.level, 'none')
  for (const [type, port] of [['sampleLeo', 'S2'], ['sampleDaNang', 'S5']] as const) {
    const { w, r } = await underBar(0.42, SAMPLE(type))
    drive(w, r, { [port]: 180 } as Partial<PortValues>, 0.2)
    assert.equal(r.climbLevel.level, 'contact', type)
    drive(w, r, { [port]: 0, ...four(60) } as Partial<PortValues>, 4)
    assert.equal(r.climbLevel.level, 'water', type)
  }
})

test('Sample đa năng: gàu hạ + tiến thì xúc bóng, gàu cao hoặc đứng yên thì không; thu gàu giữ bóng; S3 úp là đổ hết 16 quả trong 2 s', async () => {
  const at = (w: FanrocWorld, n: number) => { for (let i = 0; i < n; i++) w.placeBall(i, { x: ((i % 4) - 1.5) * 0.04, y: BALL_R, z: 0.9 - 0.33 - Math.floor(i / 4) * 0.05 }) }
  const up = await corridor(SAMPLE('sampleDaNang'))
  at(up.w, 1)
  drive(up.w, up.r, { S1: 180, S3: 0, ...four(60) }, 1)
  assert.equal(up.r.stored.length, 0, 'gàu cao: bóng bị đẩy, không vào gàu')
  const { w, r } = await corridor(SAMPLE('sampleDaNang'))
  assert.equal(r.armFrac, 1, 'xuất phát gàu thu gọn')
  at(w, 17)
  drive(w, r, { S1: 0, S3: 0 }, 1)
  assert.equal(r.stored.length, 0, 'đứng yên')
  drive(w, r, { S1: 0, S3: 0, ...four(50) }, 2)
  assert.equal(r.stored.length, 16, 'đầy gàu là 16 quả')
  drive(w, r, { S1: 180, S3: 0 }, 1)
  assert.equal(r.stored.length, 16)
  assert.equal(r.forwardExtension, 0)
  drive(w, r, { S1: 80, S3: 180 }, 2)
  assert.equal(r.stored.length, 0)
})

test('Sample đa năng: S4 hạ tay cờ vươn 176 mm trước mũi, kẹp lệch phải; S2 mở trên lỗ là cắm được cờ', async () => {
  const w = await FanrocWorld.create(1)
  w.balls.forEach((b, i) => { if (b.st === 'field') w.removeBall(i) })
  const r = new RobotBody(w, SAMPLE('sampleDaNang'), 'red', 0)
  let planted = -1
  r.onFlag = (m) => { planted = m }
  const h = w.holeCentres()[0]
  const a = MOUNTAINS[0].yaw
  const side = r.def.swing!.side
  const back = 0.45
  r.setPose({ x: h.x + back * Math.sin(a) - side * Math.cos(a), z: h.z + back * Math.cos(a) + side * Math.sin(a), yaw: a })
  assert.ok(r.forwardExtension === 0 && r.hasFlag)
  drive(w, r, { S2: 180, S4: 180, ...four(40) }, 2)
  assert.ok(Math.abs(r.forwardExtension - 0.176) < 1e-9)
  const g = r.gripPoint()
  const miss = Math.hypot(g.x - h.x, g.z - h.z)
  assert.ok(miss < 0.025, `kẹp cách lỗ ${(miss * 1000).toFixed(0)} mm`)
  drive(w, r, { S2: 0, S4: 180 }, 0.1)
  assert.equal(planted, 0)
  assert.equal(r.hasFlag, false)
})

test('Nhả bóng lên núi: Sample một quả vào Rãnh 1; gàu Sample đa năng đổ được Rãnh 2–3', async () => {
  const pour = async (type: 'sample' | 'sampleDaNang', s1: number, n: number) => {
    const w = await FanrocWorld.create(1)
    w.balls.forEach((b, i) => { if (b.st === 'field') w.removeBall(i) })
    const r = new RobotBody(w, SAMPLE(type), 'red', 0)
    const m = MOUNTAINS[0]
    const p = fromMountain(m, 0, 0.42)
    r.setPose({ x: p.x, z: p.z, yaw: Math.atan2(-(m.x - p.x), -(m.z - p.z)) })
    for (let i = 100; i < 100 + n; i++) ((w.balls[i].st = 'held'), r.stored.push(i))
    drive(w, r, { S1: s1, ...four(40) }, 1.5)
    drive(w, r, { S1: s1, S3: 180, ...four(25) }, 4)
    drive(w, r, four(-40), 1.5)
    return w.tally(new Set()).mtn[0].map((g) => g.g)
  }
  assert.deepEqual(await pour('sample', 0, 1), [1, 0, 0])
  const g = await pour('sampleDaNang', 90, 16)
  assert.ok(g[1] + g[2] >= 8, `gàu đổ: ${g}`)
})
