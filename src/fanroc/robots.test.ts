import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chuteExit, heldSlot, localGripPoint, portMap, rackExtent, rackOverhang, ROBOTS, ruleChecks, scoopOverhang } from './robots.ts'
import { ZONES } from './layout.ts'

test('portMap Maker diff2 + TT: L=M1, R=M2, nâng=M4, không hút (Human Player nạp bóng)', () => {
  const m = portMap({ type: 'maker', drive: 'diff2', actuator: 'tt' })
  assert.equal(m.wheels.L, 'M1')
  assert.equal(m.wheels.R, 'M2')
  assert.equal(m.intake, undefined)
  assert.equal(m.lift, 'M4')
  assert.equal(m.liftKind, 'motor')
  const sort = portMap({ type: 'sort', drive: 'diff2', actuator: 'tt' })
  assert.equal(sort.intake, 'M3')
  assert.equal(sort.intakeKind, 'motor')
})

test('portMap mecanum: 4 bánh M1..M4, cơ cấu ép sang S4/S5 servo 360', () => {
  const m = portMap({ type: 'maker', drive: 'mecanum', actuator: 'tt' })
  assert.deepEqual([m.wheels.FL, m.wheels.FR, m.wheels.RL, m.wheels.RR], ['M1', 'M2', 'M3', 'M4'])
  assert.equal(m.lift, 'S5')
  assert.equal(m.liftKind, 's360')
  const sort = portMap({ type: 'sort', drive: 'mecanum', actuator: 'tt' })
  assert.equal(sort.intake, 'S4')
  assert.equal(sort.intakeKind, 's360')
})

test('portMap diff2 + s360: nâng=S5, M3/M4 không dùng', () => {
  const m = portMap({ type: 'maker', drive: 'diff2', actuator: 's360' })
  assert.equal(m.intake, undefined)
  assert.equal(m.lift, 'S5')
  assert.equal(m.wheels.RL, undefined)
})

test('portMap Xe Cắm Cờ chỉ có cơ cấu nâng M4; Xe Phân Loại chỉ có hút M3', () => {
  const co = portMap({ type: 'co', drive: 'diff2', actuator: 'tt' })
  assert.equal(co.intake, undefined)
  assert.equal(co.lift, 'M4')
  const sort = portMap({ type: 'sort', drive: 'diff2', actuator: 's360' })
  assert.equal(sort.intake, 'S4')
  assert.equal(sort.lift, undefined)
})

test('ruleChecks Maker: R01 đạt, mở rộng 0.13 → 430 mm đạt, 3/4 động cơ (không còn M3 hút)', () => {
  const r = ruleChecks({ type: 'maker', drive: 'diff2', actuator: 'tt' }, 0.13)
  assert.ok(r.every((c) => c.ok === true), JSON.stringify(r))
  assert.ok(r.some((c) => /R01/.test(c.text) && /300/.test(c.text)))
  assert.ok(r.some((c) => /430 mm/.test(c.text)))
  assert.ok(r.some((c) => c.text === 'Động cơ TT: 3 / 4'))
  // S2 móc + S3 cửa xả (không còn S1 "nâng tay" — luật V4).
  assert.ok(r.some((c) => c.text === 'Servo: 2 / 5'), JSON.stringify(r))
})

test('ruleChecks: mở rộng quá 500 mm bị đỏ', () => {
  const r = ruleChecks({ type: 'maker', drive: 'diff2', actuator: 'tt' }, 0.25)
  const c = r.find((x) => /Mở rộng/.test(x.text))
  assert.equal(c?.ok, false)
})

test('ruleChecks Maker mecanum: 4 động cơ + 3 servo (S2, S3, S5 thanh răng servo 360) vẫn đạt', () => {
  const r = ruleChecks({ type: 'maker', drive: 'mecanum', actuator: 'tt' }, 0)
  assert.ok(r.some((c) => c.text === 'Động cơ TT: 4 / 4' && c.ok === true))
  assert.ok(r.some((c) => c.text === 'Servo: 3 / 5' && c.ok === true), JSON.stringify(r))
})

test('ruleChecks Xe Ủi: hai chiếc cạnh nhau vừa ô 375', () => {
  const safeW = ZONES.ladder.red.x1 - ZONES.ladder.red.x0
  assert.ok(2 * ROBOTS.ui.size.w <= safeW)
  const r = ruleChecks({ type: 'ui', drive: 'diff2', actuator: 'tt' }, 0)
  assert.ok(r.some((c) => /2 × 180 mm/.test(c.text) && /ô Thang Cứu Hỏa/.test(c.text) && c.ok === true), JSON.stringify(r))
})

test('ROBOTS: kích thước và kho theo spec 4.3', () => {
  assert.deepEqual(ROBOTS.maker.size, { w: 0.24, l: 0.3, h: 0.216 })
  assert.equal(ROBOTS.maker.storage, 4) // tay vòng: Human Player bỏ 4 bóng là đầy (chốt 06/11)
  assert.equal(ROBOTS.ui.storage, 15)
  assert.deepEqual(ROBOTS.ui.drives, ['diff2'])
  assert.equal(ROBOTS.co.hpLoad, true)
  assert.equal(ROBOTS.sort.storage, 10)
  assert.equal(ROBOTS.maker.maxExtend, 0.2) // thanh răng CAD lùi ~200 mm
})

test('ruleChecks Xe Cắm Cờ: tay S1 vươn hết (armFrac 1) tính vào mở rộng: 280 + 190 (điểm kẹp nhô khỏi mũi, R166) = 470 mm đạt', () => {
  const r = ruleChecks({ type: 'co', drive: 'diff2', actuator: 'tt' }, 0, 1)
  const c = r.find((x) => /Mở rộng/.test(x.text))
  assert.equal(c?.text, 'Mở rộng một chiều: 470 mm / 500 mm')
  assert.equal(c?.ok, true)
})

test('localGripPoint: Xe Cắm Cờ nâng lên theo thùng (họ Maker không còn cờ — luật V4)', async () => {
  const { localGripPoint } = await import('./robots.ts')
  const c0 = localGripPoint(ROBOTS.co, 0, 0)
  const c1 = localGripPoint(ROBOTS.co, 0.05, 0)
  assert.ok(Math.abs(c1.y - c0.y - 0.05) < 1e-9 && c1.z === c0.z)
})

test('mẫu cải tiến Maker (R142): đủ cổng ThingBot, đúng luật lúc xuất phát; Pro 4 bánh dùng hết 4 động cơ + 5 servo', () => {
  for (const type of ['makerLift', 'makerIntake', 'makerPro'] as const) {
    for (const drive of ROBOTS[type].drives) {
      const r = ruleChecks({ type, drive, actuator: 'tt' }, 0)
      assert.ok(r.every((c) => c.ok === true), `${type}/${drive}: ${JSON.stringify(r)}`)
    }
  }
  assert.equal(ROBOTS.makerPro.drives[0], 'omni')
  const pro = ruleChecks({ type: 'makerPro', drive: 'omni', actuator: 'tt' }, 0)
  assert.ok(pro.some((c) => c.text === 'Động cơ TT: 4 / 4') && pro.some((c) => c.text === 'Servo: 5 / 5'), JSON.stringify(pro))
  assert.equal(portMap({ type: 'makerIntake', drive: 'diff2', actuator: 'tt' }).intake, 'M3')
  assert.deepEqual([ROBOTS.maker.storage, ROBOTS.makerLift.storage, ROBOTS.makerIntake.storage, ROBOTS.makerPro.storage], [4, 4, 8, 8])
  assert.ok(ROBOTS.makerPro.size.h <= 0.85, 'lồng nối dài vẫn dưới trần cao 850 mm')
})

test('chuteExit: Mẫu Maker cửa ra đứng yên; Maker Nâng đi thẳng từ cửa CAD tới chuteLift theo S1 / 180', () => {
  assert.deepEqual(chuteExit(ROBOTS.maker, 1), ROBOTS.maker.chute)
  assert.deepEqual(chuteExit(ROBOTS.makerLift, 0), ROBOTS.makerLift.chute)
  assert.deepEqual(chuteExit(ROBOTS.makerLift, 1), ROBOTS.makerLift.chuteLift)
  const mid = chuteExit(ROBOTS.makerLift, 0.5)!
  assert.ok(Math.abs(mid.reach - 0.04) < 1e-9 && Math.abs(mid.y - 0.1515) < 1e-9, JSON.stringify(mid))
  assert.equal(chuteExit(ROBOTS.co, 1), null)
})

test('Maker Nâng: cửa lồng nâng hết vượt mũi 130 mm, tính vào mở rộng; cùng thanh răng lùi hết thì quá 500 mm', () => {
  const cfg = { type: 'makerLift', drive: 'diff2', actuator: 'tt' } as const
  const up = ruleChecks(cfg, 0, 1).find((c) => /Mở rộng/.test(c.text))!
  assert.equal(up.ok, true)
  assert.match(up.text, /430 mm/)
  const both = ruleChecks(cfg, 0.2, 1).find((c) => /Mở rộng/.test(c.text))!
  assert.equal(both.ok, false, both.text)
})

test('Luật V4: móc leo xà — họ Maker / Xe Ủi S2 □, Xe Cắm Cờ S4 R1, Xe Phân Loại S1 □; họ Maker bỏ cờ', () => {
  for (const t of ['maker', 'makerLift', 'makerIntake', 'makerPro'] as const) {
    assert.deepEqual(ROBOTS[t].hook, { port: 'S2', button: 'SQUARE' }, t)
    assert.equal(ROBOTS[t].flag, false, t)
    assert.equal(ROBOTS[t].servos.S2, 'Móc leo xà (lò xo bật móc)', t)
    assert.equal('rearGrip' in ROBOTS[t] || 'flagFront' in ROBOTS[t], false, t)
  }
  assert.deepEqual(ROBOTS.ui.hook, { port: 'S2', button: 'SQUARE' })
  assert.deepEqual(ROBOTS.co.hook, { port: 'S4', button: 'R1' })
  assert.deepEqual(ROBOTS.sort.hook, { port: 'S1', button: 'SQUARE' })
  assert.equal(ROBOTS.co.flag, true)
  assert.equal(ROBOTS.ui.servos.S2, 'Móc leo xà (lò xo bật móc)')
  assert.equal(ROBOTS.sort.servos.S1, 'Móc leo xà (lò xo bật móc)')
})

test('Luật V4: mọi mẫu × mọi đế × cơ cấu đều ≤ 5 servo kể cả móc; Maker Pro omni 5 / 5, Xe Cắm Cờ omni 5 / 5 (móc S4 đếm thêm)', () => {
  const servoCount = (c: { text: string }[]) => Number(c.find((x) => x.text.startsWith('Servo:'))!.text.match(/Servo: (\d+)/)![1])
  for (const type of Object.keys(ROBOTS) as (keyof typeof ROBOTS)[]) {
    for (const drive of ROBOTS[type].drives) {
      for (const actuator of ['tt', 's360'] as const) {
        const r = ruleChecks({ type, drive, actuator }, 0)
        const c = r.find((x) => x.text.startsWith('Servo:'))!
        assert.equal(c.ok, true, `${type}/${drive}/${actuator}: ${c.text}`)
        assert.ok(servoCount(r) <= 5)
      }
    }
  }
  assert.ok(ruleChecks({ type: 'makerPro', drive: 'omni', actuator: 'tt' }, 0).some((c) => c.text === 'Servo: 5 / 5'))
  assert.ok(ruleChecks({ type: 'co', drive: 'diff2', actuator: 'tt' }, 0).some((c) => c.text === 'Servo: 4 / 5'))
  assert.ok(ruleChecks({ type: 'co', drive: 'omni', actuator: 'tt' }, 0).some((c) => c.text === 'Servo: 5 / 5'))
  assert.ok(ruleChecks({ type: 'ui', drive: 'diff2', actuator: 'tt' }, 0).some((c) => c.text === 'Servo: 2 / 5'))
})

test('Thanh răng M4 họ Maker (không còn giá cờ): lúc thu không nhô; đẩy hết nhô 200 mm, mở rộng theo luật 161 mm (≤ 500 mm); robot khác 0', () => {
  for (const t of ['maker', 'makerLift', 'makerIntake', 'makerPro'] as const) {
    const def = ROBOTS[t]
    assert.equal(rackOverhang(def, 0), 0, t)
    assert.ok(Math.abs(rackOverhang(def, def.maxExtend) - 0.2) < 1e-9, t)
    assert.ok(Math.abs(rackExtent(def, def.maxExtend) - 0.161) < 1e-9, t)
    assert.ok(Math.max(def.size.w, def.size.l) + rackExtent(def, def.maxExtend) <= 0.5 + 1e-9, t)
  }
  assert.equal(ROBOTS.maker.rack!.forward, true)
  assert.equal(ROBOTS.makerLift.rack!.forward, false)
  for (const t of ['ui', 'co', 'sort'] as const) assert.equal(rackOverhang(ROBOTS[t], 0.08), 0, t)
})

test('R166: robot có cờ — lúc xuất phát (tay S1 thu, thùng hạ) cả lá cờ đang kẹp (đế + cột + lá) nằm trọn trong khung; duỗi hết tay thì điểm kẹp ra trước mũi; R01 tính đỉnh cột cờ', async () => {
  const { flagEnvelope, localGripPoint } = await import('./robots.ts')
  const flagged = Object.values(ROBOTS).filter((d) => d.flag)
  assert.ok(flagged.length >= 1)
  for (const d of flagged) {
    const { w, l } = d.size
    const e = flagEnvelope(d, 0, 0)
    assert.ok(e.x0 >= -w / 2 - 1e-9 && e.x1 <= w / 2 + 1e-9, `${d.type}: cờ thò ngang ${e.x0}…${e.x1} (khung ±${w / 2})`)
    assert.ok(e.z0 >= -l / 2 - 1e-9 && e.z1 <= l / 2 + 1e-9, `${d.type}: cờ thò dọc ${e.z0}…${e.z1} (khung ±${l / 2})`)
    // Thùng nâng hết mà tay còn thu: cờ vẫn trong khung nhìn từ trên.
    assert.ok(flagEnvelope(d, d.maxExtend, 0).z1 <= l / 2 + 1e-9, `${d.type}: thùng nâng thì cờ thò ra`)
    // Tay duỗi hết: điểm kẹp ra trước mũi đủ xa để cắm cờ (như trước R166: mũi + 0,19).
    assert.ok(Math.abs(localGripPoint(d, 0, 1).z - (l / 2 + (d.swing ? 0.176 : 0.19))) < 1e-9, `${d.type}: duỗi hết ${localGripPoint(d, 0, 1).z}`)
    const r01 = ruleChecks({ type: d.type, drive: d.drives[0], actuator: 'tt' }, 0).find((c) => /^R01/.test(c.text))!
    assert.ok(r01.ok === true && r01.text.includes(`× ${Math.round(Math.max(e.y1, d.size.h) * 1000)} mm`), r01.text)
  }
})

test('Ba mẫu từ bộ 6 robot (26/12): đúng luật với mọi đế; bóng đang chở nằm trong khung lúc xuất phát, không trùng chỗ', () => {
  for (const type of ['thungLat', 'thangTruot', 'cuuHoa'] as const) {
    const def = ROBOTS[type]
    for (const drive of def.drives) for (const actuator of ['tt', 's360'] as const) {
      const r = ruleChecks({ type, drive, actuator }, 0)
      assert.ok(r.every((c) => c.ok === true), `${type}/${drive}/${actuator}: ${JSON.stringify(r)}`)
    }
    assert.ok(def.size.h <= 0.5, `${type}: trần thiết kế 500 mm`)
    // Thùng Lật: lớp bóng trên cùng được vun hơn miệng thùng tối đa 1 cm.
    const at = Array.from({ length: def.storage }, (_, n) => heldSlot(def, n, 0, 0)!)
    for (const [i, p] of at.entries()) {
      assert.ok(Math.abs(p.x) + 0.02 <= def.size.w / 2 && Math.abs(p.z) + 0.02 <= def.size.l / 2 && p.y + 0.02 <= def.size.h + (def.dump ? 0.01 : 0), `${type} quả ${i}: ${JSON.stringify(p)}`)
      for (const q of at.slice(0, i)) assert.ok(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) >= 0.035, `${type} quả ${i} trùng chỗ`)
    }
  }
  assert.equal(heldSlot(ROBOTS.maker, 0, 0, 0), null)
})

test('Ba mẫu Sample (02/01): 4 động cơ xe tăng, đúng số servo, lọt 300 × 300 × 500 lúc xuất phát; gàu và tay cờ vươn hết vẫn ≤ 500 mm', () => {
  const servos = { sample: 1, sampleLeo: 2, sampleDaNang: 5 }
  for (const type of ['sample', 'sampleLeo', 'sampleDaNang'] as const) {
    const def = ROBOTS[type]
    const cfg = { type, drive: 'diff2', actuator: 'tt' } as const
    const r = ruleChecks(cfg, 0)
    assert.ok(r.every((c) => c.ok === true), `${type}: ${JSON.stringify(r)}`)
    assert.ok(r.some((c) => c.text === 'Động cơ TT: 4 / 4') && r.some((c) => c.text === `Servo: ${servos[type]} / 5`), JSON.stringify(r))
    assert.ok(Math.max(def.size.w, def.size.l) <= 0.3 && def.size.h <= 0.5, `${type}: trần thiết kế 500 mm`)
    const m = portMap(cfg)
    assert.deepEqual([m.wheels.L, m.wheels.R, m.wheels.RL, m.wheels.RR], ['M1', 'M2', 'M3', 'M4'])
  }
  const d = ROBOTS.sampleDaNang
  const out = Math.max(...Array.from({ length: 21 }, (_, i) => Math.max(scoopOverhang(d, i / 20), localGripPoint(d, 0, i / 20).z + 0.021 - d.size.l / 2)))
  assert.ok(d.size.l + out <= 0.5, `vươn ${out}`)
  assert.equal(scoopOverhang(d, 1), 0, 'gàu thu gọn nằm trong khung')
  for (let n = 0; n < 8; n++) for (let k = 0; k < n; k++) {
    const [p, q] = [heldSlot(d, n, 0, 1)!, heldSlot(d, k, 0, 1)!]
    assert.ok(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) >= 0.04, `bóng ${n} và ${k} trùng chỗ`)
  }
  assert.equal(ROBOTS.sample.hook, undefined, 'Sample chỉ nhả bóng')
})
