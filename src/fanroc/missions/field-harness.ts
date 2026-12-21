// Bộ chạy nhiệm vụ trên sân mô phỏng dùng chung (test chấm đề, kiểm đề thi của tifa-server). Mã hỗ trợ kiểm thử,
// không phải *.test.ts. Đường dẫn tính theo chính tệp này nên chạy từ thư mục nào cũng được.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { MISSION_SEED } from './data.ts'
import { shouldGrade, touchesMountain } from './grade.ts'
import type { Mission, RunRecord } from './types.ts'
import { RobotLink } from '../link.ts'
import { FanrocWorld, PHYSICS_DT } from '../world.ts'
import { RobotBody } from '../robot.ts'
import { Trail } from '../trail.ts'
import { GameSession } from '../game.ts'
import { NEUTRAL, type PortValues } from '../ports.ts'
import type { Command, Message } from '../../sim-worker.ts'

const ROOT = resolve(import.meta.dirname, '../../..')
const THINGBLOCK = resolve(process.env.THINGBLOCK_EDITOR ?? resolve(ROOT, '../thingblock-editor-sim'))
const pkg = (p: string) => join(THINGBLOCK, 'packages', p)

export type SessionLike = { running: boolean; tick(ms: number): { pwm: number[]; error: string | undefined; running: boolean; t: number }; setInput(k: string, v: number): void }
export type Headless = {
  useDom(window: object): void
  generate(state: object): { sim: string; arduino: string; error?: string }
  blockTypes(state: object): string[]
  Session: new (code: string, opts?: { now?: () => number }) => SessionLike
}

let loading: Promise<Headless> | null = null

/** Gói headless.ts bằng esbuild (một lần mỗi tiến trình) và nạp JSDOM cho Blockly. */
export function loadHeadless(): Promise<Headless> {
  loading ??= (async () => {
    if (!existsSync(join(THINGBLOCK, 'node_modules/blockly/package.json')))
      throw new Error(`Không thấy kho thingblock-editor-sim tại ${THINGBLOCK}. Đặt biến môi trường THINGBLOCK_EDITOR trỏ tới thư mục đó.`)
    const { JSDOM } = createRequire(join(THINGBLOCK, 'node_modules/blockly/package.json'))('jsdom')
    const dir = mkdtempSync(join(tmpdir(), 'fanroc-missions-'))
    try {
      const outfile = join(dir, 'headless.mjs')
      await build({
        entryPoints: [join(ROOT, 'src/fanroc/headless.ts')],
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
      const H = (await import(pathToFileURL(outfile).href)) as Headless
      H.useDom(new JSDOM().window)
      return H
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })()
  loading.catch(() => { loading = null })
  return loading
}

/**
 * Chạy chương trình của nhiệm vụ trên sân như vòng lặp trận (bo ảo một nhịp, vật lý một bước) và dừng đúng thời điểm
 * chấm do `shouldGrade` quyết (R57/R59), không bấm Chấm. `trail.time` = Trail.lastMoveTime.
 */
export async function runOnField(H: Headless, m: Mission, state: object): Promise<RunRecord & { gradedAt: number; why: 'rest' | 'maxTime' }> {
  const g = H.generate(state)
  assert.equal(g.error, undefined, `sinh mã lỗi: ${g.error}`)
  const world = await FanrocWorld.create(1, { balls: false })
  try {
    const robot = new RobotBody(world, m.robot, 'red', 0)
    robot.setPose(m.start)
    let session: SessionLike | null = null
    let run = 0
    const link = new RobotLink((c: Command) => {
      if (c.type === 'load') ((session = new H.Session(c.code, { now: () => 0 })), (run = c.run))
      else if (c.type === 'run' && session) session.running = true
      else if (c.type === 'stop') session = null
    })
    link.load(g.sim)
    link.start()
    const trail = new Trail()
    let touched = false
    trail.add(0, robot.pose, link.ports())
    let why: 'rest' | 'maxTime' = 'maxTime'
    for (let k = 1; ; k++) {
      if (session) link.receive({ type: 'snapshot', run, snapshot: (session as SessionLike).tick(PHYSICS_DT * 1000), bus: {} } as unknown as Message)
      const ports = link.ports()
      robot.apply(ports, PHYSICS_DT)
      world.step(PHYSICS_DT)
      trail.add(k * PHYSICS_DT, robot.pose, ports)
      if (touchesMountain(robot.footprint())) touched = true
      const reason = shouldGrade(m, { elapsed: trail.time, hasMoved: trail.hasMoved, lastMoveTime: trail.lastMoveTime, pressed: false }, () => {
        throw new Error('nhiệm vụ lập trình không cần bản ghi để quyết lúc chấm')
      })
      if (reason) {
        why = reason === 'rest' ? 'rest' : 'maxTime'
        break
      }
    }
    assert.notEqual(link.state, 'error', `chương trình lỗi: ${link.error}`)
    return {
      start: m.start, end: robot.pose, trail: { distance: trail.distance, turned: trail.turned, time: trail.lastMoveTime },
      touchedMountain: touched, events: [], program: state, gradedAt: trail.time, why,
    }
  } finally {
    world.rapier.free()
  }
}

/** Giữ `ports` từ giây `s` tới lệnh sau. */
export type LenhCong = { s: number; ports: Partial<PortValues> }

/** Tối đa chừng này lần mỗi giây dựng bản ghi mới có đếm bóng (tally tốn), như MissionRun. */
const RECORD_HZ = 4

/**
 * Phát lại một bản lái tay trên sân nhiệm vụ thật: không `setPose` sau lúc đầu, mỗi bước vật lý gọi `kiem(bản ghi, t)`.
 * Bản ghi dựng như MissionRun.snapshot (chương trình null vì nhiệm vụ lái).
 */
export async function driveOnField(m: Mission, lenh: LenhCong[], kiem: (rec: RunRecord, t: number) => void): Promise<void> {
  const sorted = [...lenh].sort((a, b) => a.s - b.s)
  const game = await GameSession.create({
    mode: 'mission', seed: MISSION_SEED, balls: m.balls, start: m.start,
    seats: [{ cfg: m.robot, team: 'Em', driver: { kind: 'program', link: new RobotLink(() => {}) } }],
  })
  try {
    const robot = game.robots[0]
    const trail = new Trail()
    let touched = false
    let cache: { t: number; tally: RunRecord['tally'] } | null = null
    let ports: PortValues = { ...NEUTRAL }
    trail.add(0, robot.pose, ports)
    touched = touchesMountain(robot.footprint())
    let next = 0
    const steps = Math.round(m.maxTime / PHYSICS_DT)
    for (let k = 1; k <= steps; k++) {
      const t = k * PHYSICS_DT
      while (next < sorted.length && sorted[next].s <= t - PHYSICS_DT + 1e-9) ports = { ...NEUTRAL, ...sorted[next++].ports }
      game.match.step(PHYSICS_DT, [ports])
      trail.add(t, robot.pose, ports)
      if (!touched && touchesMountain(robot.footprint())) touched = true
      if (!cache || t - cache.t >= 1 / RECORD_HZ) cache = { t, tally: game.match.tally() }
      kiem({
        start: m.start, end: { ...robot.pose },
        trail: { distance: trail.distance, turned: trail.turned, time: trail.lastMoveTime },
        touchedMountain: touched, events: [...game.match.events], tally: cache.tally, program: null,
      }, t)
    }
  } finally {
    game.dispose()
  }
}
