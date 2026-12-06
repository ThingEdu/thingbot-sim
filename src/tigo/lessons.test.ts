// Lời giải mẫu của 10 bài chạy thật: khối ThingBlock → bộ sinh mã của trang → bo ThingBot ảo (thingblock-sim) → vật lý
// TiGO, và phải đạt đủ 3 sao. Chương trình khởi đầu thì phải sinh mã được và KHÔNG đạt 3 sao (còn việc cho học sinh).
import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { LESSONS, lessonDone, type Lesson } from './lessons.ts'
import { TigoRunner, type SessionLike } from './runner.ts'
import { TigoWorld } from './world.ts'
import { opcodes, toolbox, ALL_TOOLS } from './prog.ts'
import { initPhysics } from './phys3d.ts'

const ROOT = resolve(import.meta.dirname, '../..')
const THINGBLOCK = resolve(process.env.THINGBLOCK_EDITOR ?? resolve(ROOT, '../thingblock-editor-sim'))
const pkg = (p: string) => join(THINGBLOCK, 'packages', p)

type Headless = {
  useDom(window: object): void
  generate(state: object): { sim: string; arduino: string; error?: string }
  known(type: string): boolean
  Session: new (code: string, opts?: { now?: () => number }) => SessionLike
}
export let H: Headless

before(async () => {
  // như trang: vật lý 3D thật (Rapier); TIGO_ENGINE=phang chạy lại mô hình phẳng cũ
  if (process.env.TIGO_ENGINE !== 'phang') await initPhysics()
  const dir = mkdtempSync(join(tmpdir(), 'tigo-headless-'))
  const outfile = join(dir, 'headless.mjs')
  await build({
    entryPoints: [join(ROOT, 'src/tigo/headless.ts')],
    bundle: true,
    format: 'esm',
    platform: 'browser',
    outfile,
    logLevel: 'error',
    nodePaths: [join(THINGBLOCK, 'node_modules')],
    loader: { '.css': 'empty', '.png': 'empty', '.svg': 'empty' },
    alias: {
      '@scratch/scratch-blocks': pkg('scratch-blocks/src/index.ts'),
      '@thingblock/thingblock-sim/checker': pkg('thingblock-sim/src/checker/index.ts'),
      '@thingblock/thingblock-sim': pkg('thingblock-sim/src/index.ts'),
      '@thingblock/resource': pkg('thingblock-resource/src'),
      '@thingblock/block-colors': pkg('scratch-gui/src/lib/settings/color-mode/default/index.js'),
    },
  })
  H = (await import(pathToFileURL(outfile).href)) as Headless
  rmSync(dir, { recursive: true, force: true })
  const { JSDOM } = createRequire(join(THINGBLOCK, 'node_modules/blockly/package.json'))('jsdom')
  H.useDom(new JSDOM().window)
})

export function runLesson(lesson: Lesson, prog: object): { run: TigoRunner; arduino: string } {
  const g = H.generate(prog)
  assert.equal(g.error, undefined, `bài ${lesson.id}: sinh mã lỗi ${g.error}`)
  const world = new TigoWorld({ arena: lesson.arena, robots: [{ robot: lesson.robot, pose: lesson.start }], items: lesson.items })
  const run = new TigoRunner(world, [new H.Session(g.sim, { now: () => 0 })])
  while (!lessonDone(lesson, run)) {
    if (lesson.pressAt !== undefined) run.press(0, run.t >= lesson.pressAt && run.t < lesson.pressAt + 0.3)
    run.run(16)
  }
  assert.equal(run.errors[0], undefined, `bài ${lesson.id}: lỗi chạy ${run.errors[0]}`)
  return { run, arduino: g.arduino }
}

test('có đúng 10 bài, số thứ tự 1…10', () => {
  assert.deepEqual(LESSONS.map((l) => l.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
})

test('mọi khối của hộp công cụ đã được đăng ký', () => {
  const types = new Set<string>()
  const walk = (o: unknown): void => {
    if (Array.isArray(o)) o.forEach(walk)
    else if (o && typeof o === 'object') {
      const r = o as Record<string, unknown>
      if (r.kind === 'block') types.add(r.type as string)
      Object.values(r).forEach(walk)
    }
  }
  walk(toolbox(ALL_TOOLS))
  for (const t of types) assert.ok(H.known(t), `khối "${t}" chưa đăng ký`)
})

for (const lesson of LESSONS) {
  test(`bài ${lesson.id} «${lesson.title}»: lời giải mẫu đạt 3 sao, chỉ dùng khối của hộp công cụ`, () => {
    const allowed = new Set<string>()
    const walk = (o: unknown): void => {
      if (Array.isArray(o)) o.forEach(walk)
      else if (o && typeof o === 'object') {
        const r = o as Record<string, unknown>
        if (r.kind === 'block') allowed.add(r.type as string)
        Object.values(r).forEach(walk)
      }
    }
    walk(lesson.toolbox)
    for (const s of ['math_number', 'math_positive_number', 'math_whole_number', 'text']) allowed.add(s)
    for (const op of opcodes(lesson.solution)) assert.ok(allowed.has(op), `khối "${op}" không có trong hộp công cụ bài ${lesson.id}`)
    const { run, arduino } = runLesson(lesson, lesson.solution)
    const g = lesson.grade(run, lesson.solution)
    const r = run.world.robots[0]
    const info = `t=${run.t.toFixed(2)} pose=(${r.x.toFixed(0)},${r.y.toFixed(0)},${((r.th * 180) / Math.PI).toFixed(1)}°) ${g.checks.map((c) => (c.ok ? '✓' : '✗') + c.text).join(' | ')}`
    if (process.env.TIGO_DEBUG) console.log(`bài ${lesson.id}: ${g.stars}★ ${info}`)
    assert.equal(g.stars, 3, info)
    assert.match(arduino, /void setup\(\)/)
    assert.match(arduino, /ledcAttach\(COBOT_LEFT_A/, 'mã Arduino phải là mã ThingCore / CoBot')
  })
  test(`bài ${lesson.id}: chương trình khởi đầu chạy được nhưng chưa đạt 3 sao`, () => {
    const { run } = runLesson(lesson, lesson.starter)
    assert.ok(lesson.grade(run, lesson.starter).stars < 3)
  })
}

async function runMatch(team: 'mau' | 'nangcao', noise?: { seed: number; level?: number }) {
  const { TEAMS } = await import('./samples.ts')
  const { rfgScore } = await import('./world.ts')
  const T = TEAMS[team]
  const gens = T.programs.map((p) => H.generate(p))
  const sims = gens.map((g) => {
    assert.equal(g.error, undefined)
    return new H.Session(g.sim, { now: () => 0 })
  })
  const world = new TigoWorld({ arena: 'rfg', robots: T.robots, items: T.items?.() ?? 'rfg', noise })
  const run = new TigoRunner(world, sims)
  while (run.t < 120) {
    const down = run.t >= 1 && run.t < 1.3
    run.press(0, down)
    run.press(1, down)
    run.run(16)
  }
  assert.deepEqual(run.errors, [undefined, undefined])
  const sc = rfgScore(world.items)
  const info = sc.lines.map((l) => `${l.got}=${l.points}`).join(' ')
  if (process.env.TIGO_DEBUG) console.log(team, info, sc.total)
  return { sc, info, gens, world }
}

test('Lượt thi đội mẫu đơn giản: Xe Lược đủ 3 mẫu vào lab, Xe Đặt Dầm khép kín vùng cách ly — 120 điểm', async () => {
  const { sc, info, gens, world } = await runMatch('mau')
  assert.equal(sc.lines[0].points, 50, info)
  assert.equal(sc.lines[1].points, 70, info)
  assert.equal(sc.total, 120, info)
  // Xe Đặt Dầm: servo SG90 thật ở IO7, xung 50 Hz
  assert.match(gens[1].arduino, /ledcAttach\(TIGO_SERVO_PIN, 50, 16\)/)
  assert.match(gens[1].arduino, /#define TIGO_SERVO_PIN 7/)
  assert.equal(world.robots[1].side.length, 0, 'kẹp bên đã nhả dầm lớn')
})

test('Lượt thi đội nâng cao: Robot 1 ≥ 75 điểm, cả đội ≥ 100 điểm', async () => {
  const { sc, info } = await runMatch('nangcao')
  assert.ok(sc.lines[0].points + sc.lines[1].points >= 75, info)
  assert.ok(sc.total >= 100, `${info} tổng ${sc.total}`)
})

test('Sai số thật: cùng seed cùng kết quả; chạy theo thời gian thuần thì điểm dao động giữa các lần', async () => {
  const a = await runMatch('mau', { seed: 7 })
  const b = await runMatch('mau', { seed: 7 })
  assert.equal(a.sc.total, b.sc.total)
  assert.deepEqual([a.world.robots[0].x, a.world.robots[0].y], [b.world.robots[0].x, b.world.robots[0].y])
  const totals: number[] = []
  for (let s = 1; s <= 8; s++) totals.push((await runMatch('mau', { seed: s })).sc.total)
  if (process.env.TIGO_DEBUG) console.log('noise totals', totals)
  assert.ok(totals.some((t) => t < 120), `đi mù theo giờ phải có lần hụt: ${totals}`)
})
