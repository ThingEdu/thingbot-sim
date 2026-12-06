// TiGO — ThingBot Robot for Good: trang chính. Bốn màn: Bài học (10 bài), Xưởng lập trình (chọn robot + sân, chạy
// tự do), Lượt thi RFG (2 robot, 2 phút, chấm đúng luật) và Robot mẫu (bản vẽ, linh kiện, cách lắp, đấu dây).
// Chương trình khối là khối ThingBlock thật; bấm Chạy thì sinh mã mô phỏng bằng bộ sinh mã của ThingBlock, chạy trên
// bo ThingBot ảo (thingblock-sim) khớp nhịp với vật lý TiGO (runner.ts) — giống hệt phép thử lessons.test.ts.
import { initPhysics } from './phys3d.ts'
import * as ScratchBlocks from '@scratch/scratch-blocks'
import { Session } from '@thingblock/thingblock-sim'
import { createBlocks, type BlocksApi } from '../blocks.ts'
import { generate } from '../fanroc/headless.ts'
import { toTb } from '../fanroc/tb.ts'
import { registerTigo } from './register.ts'
import { ARENAS, type ArenaId, type Pt } from './field.ts'
import { ROBOTS, ROBOT_IDS, type RobotId } from './robots.ts'
import { LESSONS, lessonDone, type Grade, type Lesson } from './lessons.ts'
import { ALL_TOOLS, toolbox } from './prog.ts'
import { TEAMS, workshopPose, workshopStarter, type TeamId } from './samples.ts'
import { tauriInvoke, wireExternal } from '../fanroc/ui/external.ts'
import { FRAME_MS, TigoRunner, type SessionLike } from './runner.ts'
import { rfgScore, TigoWorld } from './world.ts'
import { drawWorld } from './draw.ts'
import { createTigoScene, robotSnapshot, type TigoScene, type View3D } from './scene3d.ts'
import './tigo.css'

type Mode = 'lesson' | 'workshop' | 'match' | 'gallery'

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]) => {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) k === 'class' ? (e.className = v) : e.setAttribute(k, v)
  e.append(...kids)
  return e
}

// ---------- lưu trữ ----------
const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const v = localStorage.getItem(`tigo:${key}`)
      return v ? (JSON.parse(v) as T) : fallback
    } catch {
      return fallback
    }
  },
  set(key: string, v: unknown) {
    try {
      localStorage.setItem(`tigo:${key}`, JSON.stringify(v))
    } catch {
      /* hết chỗ / chế độ riêng tư: bỏ qua */
    }
  },
}
const bestStars = (): Record<number, number> => store.get('stars', {})

// ---------- trạng thái ----------
const WORKSHOP_ARENAS: ArenaId[] = ['tap', 'vach', 'line', 'tuong', 'rfg']
const ITEMS_FOR: Record<RobotId, 'none' | 'samples' | 'kits' | 'rfg'> = { coban: 'none', sieuam: 'none', cachly: 'rfg', cuuthuong: 'rfg', xeluoc: 'rfg', xedatdam: 'rfg' }

const state = {
  mode: 'lesson' as Mode,
  lesson: LESSONS[0],
  wsRobot: 'coban' as RobotId,
  wsArena: 'line' as ArenaId,
  matchSlot: 0,
  team: store.get('team', 'mau') as TeamId,
  /** Chương trình đang mở trong vùng khối (theo khoá lưu). */
  key: '',
  running: false,
  speed: 1,
  runner: null as TigoRunner | null,
  world: null as TigoWorld | null,
  trails: [] as Pt[][],
  program: [] as object[],
  graded: false,
  panel: 'guide' as 'guide' | 'build' | 'code' | 'result',
  senior: store.get('senior', false),
  /** Sai số thật (Xưởng và Thi đấu): bánh lệch, pin yếu dần, sàn dao động; mỗi lần đặt lại là một seed mới. */
  real: store.get('real', true),
  /** Băng ghi lượt chạy (10 khung/giây) để "Xem lại vệt" như TiFa; null khi đang xem trực tiếp. */
  tape: [] as Snap[],
  replayT: null as number | null,
}

/** Một khung của băng ghi: tư thế robot, chỗ vật phẩm, độ dài vệt. */
interface Snap {
  t: number
  robots: { x: number; y: number; th: number; vL: number; vR: number; servo: number | null }[]
  items: { x: number; y: number; a?: number }[]
  trail: number[]
}
const TAPE_DT = 0.1
const noiseOpt = () => (state.real ? { seed: Math.floor(Math.random() * 1e9) } : undefined)

registerTigo()
// app desktop: link mã nguồn mở bằng trình duyệt của máy (quyền ở src-tauri/capabilities)
document.querySelectorAll<HTMLAnchorElement>('a.src').forEach((a) => wireExternal(a))

// ---------- vùng khối ----------
let blocks: BlocksApi
let loading = false
function programKey(): string {
  if (state.mode === 'lesson') return `lesson:${state.lesson.id}`
  if (state.mode === 'workshop') return `ws:${state.wsRobot}`
  return `match:${state.team}:r${state.matchSlot + 1}`
}
function defaultProgram(key: string): object {
  if (key.startsWith('lesson:')) return LESSONS.find((l) => `lesson:${l.id}` === key)!.starter
  if (key.startsWith('ws:')) return workshopStarter(key.slice(3) as RobotId)
  const [, team, slot] = key.split(':')
  return (TEAMS[team as TeamId] ?? TEAMS.mau).programs[slot === 'r2' ? 1 : 0]
}
function loadProgram(key: string): object {
  return store.get(`prog:${key}`, defaultProgram(key))
}
function openProgram(): void {
  state.key = programKey()
  const tb = state.mode === 'lesson' ? state.lesson.toolbox : toolbox(ALL_TOOLS)
  blocks.setToolbox(tb)
  loading = true
  blocks.load(loadProgram(state.key))
  loading = false
}
function saveCurrent(): void {
  if (loading || !state.key) return
  store.set(`prog:${state.key}`, ScratchBlocks.serialization.workspaces.save(blocks.workspace))
}
function setProgram(p: object): void {
  loading = true
  blocks.load(p)
  loading = false
  saveCurrent()
}

// ---------- thế giới ----------
function makeWorld(): TigoWorld {
  if (state.mode === 'lesson') {
    const l = state.lesson
    return new TigoWorld({ arena: l.arena, robots: [{ robot: l.robot, pose: l.start }], items: l.items })
  }
  if (state.mode === 'workshop') {
    const items = state.wsArena === 'rfg' ? ITEMS_FOR[state.wsRobot] : 'none'
    const pose = state.wsArena === 'rfg' ? workshopPose(state.wsRobot) : undefined
    return new TigoWorld({ arena: state.wsArena, robots: [{ robot: state.wsRobot, pose }], items, noise: noiseOpt() })
  }
  const T = TEAMS[state.team]
  return new TigoWorld({ arena: 'rfg', robots: T.robots, items: T.items?.() ?? 'rfg', noise: noiseOpt() })
}

function reset(): void {
  stopRun()
  state.world = makeWorld()
  state.runner = null
  state.trails = state.world.robots.map((r) => [{ x: r.x, y: r.y }])
  state.tape = []
  state.replayT = null
  fullTrails = []
  state.graded = false
  blocks?.highlight(undefined)
  updateHud()
  renderChallenge()
  draw()
}

function programsForRun(): object[] {
  if (state.mode === 'match') return [loadProgram(`match:${state.team}:r1`), loadProgram(`match:${state.team}:r2`)]
  return [ScratchBlocks.serialization.workspaces.save(blocks.workspace)]
}

function startRun(): void {
  stopReplay()
  saveCurrent()
  reset()
  const progs = programsForRun()
  const sessions: SessionLike[] = []
  for (const [i, p] of progs.entries()) {
    const g = generate(p)
    if (g.error) {
      showError(state.mode === 'match' ? `Robot ${i + 1}: ${g.error}` : g.error)
      return
    }
    sessions.push(new Session(g.sim, { now: () => 0 }) as unknown as SessionLike)
  }
  state.program = progs
  state.runner = new TigoRunner(state.world!, sessions)
  state.running = true
  showError('')
  last = performance.now()
  updateHud()
}

function stopRun(): void {
  state.running = false
  updateHud()
}

function pressAt(): number | undefined {
  if (state.mode === 'lesson') return state.lesson.pressAt
  return 1
}
function limit(): number {
  if (state.mode === 'lesson') return state.lesson.limit
  if (state.mode === 'match') return 120
  return 300
}

let manualPress = 0
let stepCarry = 0
let last = 0
function tick(now: number): void {
  const dt = Math.min(100, now - last)
  last = now
  const run = state.runner
  if (state.running && run) {
    // bước cố định 16 ms (dư thì để dành sang khung sau): trang chạy y hệt phép thử, không lệch theo tốc độ máy
    stepCarry += dt * state.speed
    while (stepCarry >= FRAME_MS && state.running) {
      const h = FRAME_MS
      stepCarry -= h
      const pa = pressAt()
      const auto = pa !== undefined && run.t >= pa && run.t < pa + 0.3
      const manual = manualPress > performance.now()
      run.world.robots.forEach((_, i) => run.press(i, auto || manual))
      run.run(h)
      run.world.robots.forEach((r, i) => {
        const tr = state.trails[i]
        const p = tr[tr.length - 1]
        if (Math.hypot(p.x - r.x, p.y - r.y) > 6) tr.push({ x: r.x, y: r.y })
      })
      record(run.t)
      const err = run.errors.find(Boolean)
      if (err) {
        showError(err)
        finish()
        break
      }
      const done = state.mode === 'lesson' ? lessonDone(state.lesson, run) : run.t >= limit()
      if (done) finish()
    }
    blocks.highlight(run.blocks[state.mode === 'match' ? state.matchSlot : 0])
    updateHud()
    if (now - lastPanel > 250) {
      lastPanel = now
      renderChallenge()
    }
  }
  if (state.replayT !== null) stepReplay((dt / 1000) * state.speed)
  draw()
  requestAnimationFrame(tick)
}
let lastPanel = 0

// ---------- băng ghi và xem lại vệt ----------
function record(t: number): void {
  const w = state.world
  if (!w) return
  const lastT = state.tape.length ? state.tape[state.tape.length - 1].t : -1
  if (t - lastT < TAPE_DT - 1e-6) return
  state.tape.push({
    t,
    robots: w.robots.map((r) => ({ x: r.x, y: r.y, th: r.th, vL: r.vL, vR: r.vR, servo: r.servo })),
    items: w.items.map((i) => ({ x: i.x, y: i.y, a: i.a })),
    trail: state.trails.map((tr) => tr.length),
  })
}

/** Đặt thế giới (chỉ phần hình) về khung của băng ghi ở thời điểm `t`. */
function applySnap(snap: Snap): void {
  const w = state.world
  if (!w) return
  snap.robots.forEach((p, i) => Object.assign(w.robots[i], p))
  snap.items.forEach((p, i) => Object.assign(w.items[i], p))
}

let fullTrails: Pt[][] = []
function startReplay(): void {
  if (state.running || state.tape.length < 2) return
  fullTrails = state.trails.map((tr) => tr.slice())
  state.replayT = 0
  updateHud()
}
function stepReplay(dt: number): void {
  const tape = state.tape
  state.replayT = (state.replayT ?? 0) + dt
  const t = state.replayT
  let k = tape.findIndex((f) => f.t >= t)
  const end = k < 0
  if (end) k = tape.length - 1
  const snap = tape[k]
  applySnap(snap)
  state.trails = fullTrails.map((tr, i) => tr.slice(0, Math.max(1, snap.trail[i])))
  $('#clock').textContent = `Xem lại ${snap.t.toFixed(1)} s`
  if (end) stopReplay()
}
function stopReplay(): void {
  if (state.replayT === null) return
  state.replayT = null
  const tape = state.tape
  if (tape.length) applySnap(tape[tape.length - 1])
  if (fullTrails.length) state.trails = fullTrails
  updateHud()
}

// ---------- bảng thử thách nổi trên sân (như TiFa) ----------
function renderChallenge(): void {
  const box = $('#challenge')
  const run = state.runner
  if (state.mode === 'lesson') {
    const L = state.lesson
    const g = run ? L.grade(run, state.program[0] ?? {}) : null
    const rows = L.goals.map((goal, i) => {
      const ok = !!g && g.stars > i
      return el('li', { class: ok ? 'ok' : '' }, el('span', { class: 'tick' }, ok ? '✓' : '○'), el('span', { class: 'st' }, '★'.repeat(i + 1)), ` ${goal}`)
    })
    const hint = g?.checks.find((c) => !c.ok)?.text ?? (g ? 'Đạt đủ 3 sao!' : 'Bấm ▶ Chạy để thử.')
    box.replaceChildren(
      el('div', { class: 'head' }, el('b', {}, `THỬ THÁCH · BÀI ${L.id}`), el('span', {}, `${g?.stars ?? 0}/3 ★`)),
      el('ul', {}, ...rows),
      el('div', { class: 'hint' }, hint),
    )
    box.hidden = false
    return
  }
  if (state.mode === 'match' || (state.mode === 'workshop' && state.wsArena === 'rfg')) {
    const sc = rfgScore(state.world?.items ?? [], state.senior)
    box.replaceChildren(
      el('div', { class: 'head' }, el('b', {}, 'BẢNG ĐIỂM RFG'), el('span', {}, `${sc.total} điểm`)),
      el('ul', {}, ...sc.lines.map((l) => el('li', { class: l.points > 0 ? 'ok' : '' }, el('span', { class: 'tick' }, l.points > 0 ? '✓' : '○'), el('span', { class: 'st' }, l.got), ` ${l.text.replace(/ \(.*$/, '')}`))),
    )
    box.hidden = false
    return
  }
  box.hidden = true
}

function finish(): void {
  state.running = false
  blocks.highlight(undefined)
  if (!state.runner) return
  if (state.mode === 'lesson') {
    const g = state.lesson.grade(state.runner, state.program[0])
    const best = bestStars()
    if (g.stars > (best[state.lesson.id] ?? 0)) {
      best[state.lesson.id] = g.stars
      store.set('stars', best)
      renderSide()
    }
    state.graded = true
    showGrade(g)
  }
  state.graded = true
  updateHud()
  renderChallenge()
  if (state.mode !== 'lesson') renderPanel()
}

// ---------- vẽ ----------
const canvas = () => $<HTMLCanvasElement>('#field')
/** Cảnh 3D (mặc định, như TiFa) hoặc bản đồ 2D nhìn từ trên. */
let scene3d: TigoScene | null = null
let view: View3D | '2d' = store.get('view', 'san') as View3D | '2d'
let viewRobot = 0
function draw(): void {
  if (!state.world || state.mode === 'gallery') return
  const labels = state.mode === 'match' ? ['R1', 'R2'] : undefined
  const opts = { targets: state.mode === 'lesson' ? state.lesson.targets : undefined, trails: state.trails, labels }
  if (view === '2d') {
    drawWorld(canvas(), state.world, opts)
    return
  }
  try {
    scene3d ??= createTigoScene($('#stage'))
  } catch {
    // máy không có WebGL: về bản đồ 2D
    setView('2d')
    return
  }
  scene3d.sync(state.world, opts)
}
function setView(v: View3D | '2d', robot = 0): void {
  view = v
  viewRobot = robot
  store.set('view', v === 'theo' ? 'san' : v)
  canvas().hidden = v !== '2d'
  const gl = $('#stage').querySelector<HTMLCanvasElement>('canvas:not(#field)')
  if (gl) gl.hidden = v === '2d'
  if (v !== '2d') scene3d?.view(v, robot)
  for (const b of document.querySelectorAll<HTMLButtonElement>('#views button[data-view]'))
    b.classList.toggle('on', b.dataset.view === v && (v !== 'theo' || Number(b.dataset.robot) === robot))
}

function updateHud(): void {
  const t = state.runner?.t ?? 0
  const lim = limit()
  $('#clock').textContent = state.mode === 'match' ? fmtClock(Math.max(0, lim - t)) : `${t.toFixed(1)} s / ${lim} s`
  $<HTMLButtonElement>('#run').disabled = state.running
  $<HTMLButtonElement>('#stop').disabled = !state.running
  const rp = $<HTMLButtonElement>('#replay')
  rp.disabled = state.running || state.tape.length < 2
  rp.classList.toggle('on', state.replayT !== null)
  if (state.mode === 'match' || (state.mode === 'workshop' && state.wsArena === 'rfg')) {
    const sc = rfgScore(state.world?.items ?? [], state.senior)
    $('#score').textContent = `${sc.total} điểm`
    $('#score').hidden = false
    if (state.mode === 'match') renderScoreTable(sc)
  } else $('#score').hidden = true
}
const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function showError(msg: string): void {
  const e = $('#error')
  e.textContent = msg
  e.hidden = !msg
}

// ---------- cột trái ----------
function renderSide(): void {
  const side = $('#side')
  side.replaceChildren()
  if (state.mode === 'lesson') {
    const best = bestStars()
    side.append(el('h3', {}, '10 bài học mẫu'))
    for (const l of LESSONS) {
      const n = best[l.id] ?? 0
      const b = el('button', { class: `lesson${l === state.lesson ? ' on' : ''}` }, el('span', { class: 'num' }, String(l.id)), el('span', { class: 'ttl' }, l.title, el('small', {}, l.skill)), el('span', { class: 'stars' }, '★'.repeat(n) + '☆'.repeat(3 - n)))
      b.onclick = () => selectLesson(l)
      side.append(b)
    }
  } else if (state.mode === 'workshop') {
    side.append(el('h3', {}, 'Robot'))
    for (const id of ROBOT_IDS) {
      const b = el('button', { class: `pick${id === state.wsRobot ? ' on' : ''}` }, el('i', { style: `background:${ROBOTS[id].color}` }), ROBOTS[id].name)
      b.onclick = () => {
        saveCurrent()
        state.wsRobot = id
        if (ITEMS_FOR[id] === 'rfg') state.wsArena = 'rfg'
        renderSide()
        openProgram()
        reset()
        renderPanel()
      }
      side.append(b)
    }
    side.append(el('h3', {}, 'Sân'))
    for (const id of WORKSHOP_ARENAS) {
      const b = el('button', { class: `pick${id === state.wsArena ? ' on' : ''}` }, ARENAS[id].name)
      b.onclick = () => {
        state.wsArena = id
        renderSide()
        reset()
      }
      side.append(b)
    }
    side.append(el('p', { class: 'note' }, 'Xưởng mở đủ mọi khối. Robot tự bấm Start ở giây 1; nút "Nhấn Start" để bấm tay.'))
  } else if (state.mode === 'match') {
    side.append(el('h3', {}, 'Lượt thi RFG 2026–27'), el('p', { class: 'note' }, 'Hai robot tự động hoàn toàn, 2 phút, trọng tài bấm Start ở giây 1. Mỗi robot một chương trình.'))
    const team = el('select', {}, ...(Object.keys(TEAMS) as TeamId[]).map((id) => el('option', { value: id }, TEAMS[id].name))) as HTMLSelectElement
    team.value = state.team
    team.onchange = () => {
      saveCurrent()
      state.team = team.value as TeamId
      store.set('team', state.team)
      state.matchSlot = 0
      renderSide()
      openProgram()
      reset()
      renderPanel()
    }
    side.append(team, el('p', { class: 'note' }, TEAMS[state.team].note))
    TEAMS[state.team].robots.forEach((spec, i) => {
      const name = ROBOTS[spec.robot].name
      const b = el('button', { class: `pick${i === state.matchSlot ? ' on' : ''}` }, el('i', { style: `background:${ROBOTS[spec.robot].color}` }), `Sửa chương trình ${name}`)
      b.onclick = () => {
        saveCurrent()
        state.matchSlot = i
        renderSide()
        openProgram()
        renderPanel()
      }
      side.append(b)
    })
    const cat = el('select', {}, el('option', { value: 'j' }, 'Hạng Junior (vị trí cố định)'), el('option', { value: 's' }, 'Hạng Senior (có điểm trừ)')) as HTMLSelectElement
    cat.value = state.senior ? 's' : 'j'
    cat.onchange = () => {
      state.senior = cat.value === 's'
      store.set('senior', state.senior)
      updateHud()
      renderScoreTable(rfgScore(state.world?.items ?? [], state.senior))
    }
    side.append(el('label', { class: 'cat' }, cat), el('div', { id: 'scoretable' }))
    renderScoreTable(rfgScore(state.world?.items ?? [], state.senior))
  }
}

function renderScoreTable(sc: ReturnType<typeof rfgScore>): void {
  const box = document.getElementById('scoretable')
  if (!box) return
  box.replaceChildren(
    el('table', { class: 'score' }, ...sc.lines.map((l) => el('tr', {}, el('td', {}, l.text), el('td', {}, l.got), el('td', { class: 'pts' }, String(l.points)))), el('tr', { class: 'total' }, el('td', {}, 'Tổng (tối đa 250)'), el('td', {}, ''), el('td', { class: 'pts' }, String(sc.total)))),
  )
}

// ---------- bảng dưới sân ----------
function renderPanel(): void {
  const tabs = $('#tabs')
  const list: [typeof state.panel, string][] = [
    ['guide', state.mode === 'lesson' ? 'Hướng dẫn' : 'Giới thiệu'],
    ['build', 'Lắp robot'],
    ['code', 'Mã Arduino'],
    ['result', 'Kết quả'],
  ]
  tabs.replaceChildren(
    ...list.map(([id, name]) => {
      const b = el('button', { class: id === state.panel ? 'on' : '' }, name)
      b.onclick = () => {
        state.panel = id
        renderPanel()
      }
      return b
    }),
  )
  const p = $('#panel')
  p.replaceChildren()
  const robotId: RobotId = state.mode === 'lesson' ? state.lesson.robot : state.mode === 'workshop' ? state.wsRobot : TEAMS[state.team].robots[state.matchSlot].robot
  if (state.panel === 'guide') {
    if (state.mode === 'lesson') {
      const l = state.lesson
      p.append(
        el('h2', {}, `Bài ${l.id}. ${l.title}`),
        el('p', { class: 'story' }, l.story),
        el('ol', {}, ...l.guide.map((g) => el('li', {}, g))),
        el('h4', {}, 'Mục tiêu'),
        el('ul', { class: 'goals' }, ...l.goals.map((g, i) => el('li', {}, `${'★'.repeat(i + 1)} ${g}`))),
        el('details', {}, el('summary', {}, 'Gợi ý'), el('ul', {}, ...l.hints.map((h) => el('li', {}, h)))),
      )
      const sol = el('button', { class: 'ghost' }, 'Xem lời giải mẫu')
      sol.onclick = () => {
        if (confirmReplace()) setProgram(l.solution)
      }
      const rs = el('button', { class: 'ghost' }, 'Làm lại từ đầu')
      rs.onclick = () => {
        if (confirmReplace()) setProgram(l.starter)
      }
      p.append(el('div', { class: 'row' }, rs, sol))
    } else if (state.mode === 'workshop') {
      p.append(el('h2', {}, 'Xưởng lập trình'), el('p', {}, `${ROBOTS[robotId].name}: ${ROBOTS[robotId].role}`), el('p', {}, `Sân: ${ARENAS[state.wsArena].name}.`))
    } else {
      p.append(
        el('h2', {}, 'Lượt thi Robot for Good'),
        el('p', {}, 'Chủ đề 2026–27 "Health Emergencies": đưa mẫu bệnh phẩm vào lab, đặt dầm khép vùng cách ly, chở hộp thuốc lên bệnh viện và trạm y tế, đưa bệnh nhân đúng vùng.'),
        el('p', {}, state.team === 'mau' ? 'Đội mẫu đơn giản: Xe Lược đưa 3 mẫu vào lab (50 điểm), Xe Đặt Dầm đặt 2 dầm khép kín vùng cách ly (70 điểm) — 120 điểm. Phần còn lại (hộp thuốc, bệnh nhân) để đội tự làm.' : 'Đội nâng cao: Robot 1 đặt dầm lớn + 3 mẫu (75 điểm), Robot 2 chở 10 hộp thuốc (30 điểm). Phần còn lại — dầm nhỏ, bệnh nhân, chia hộp 6/2/2 — để đội tự làm.'),
        el('p', { class: 'note' }, 'Số đo sân, vùng xuất phát, vật phẩm và bảng điểm theo luật RFG 2026–27 (V7, dầm theo V11: 280 và 250 mm). Kích thước bệnh viện, trạm y tế, vùng hồi phục, vùng cách ly và chỗ đặt lab chưa có trong luật (chỉ có hình vẽ) nên là ước lượng.'),
      )
    }
  } else if (state.panel === 'build') {
    renderBuild(p, robotId)
  } else if (state.panel === 'code') {
    const prog = ScratchBlocks.serialization.workspaces.save(blocks.workspace)
    const g = generate(prog)
    const dl = el('button', {}, 'Tải tệp .tb (mở bằng ThingBlock)')
    dl.onclick = () => downloadTb(prog)
    p.append(el('div', { class: 'row' }, dl), el('pre', { class: 'code' }, g.arduino))
    p.append(el('p', { class: 'note' }, 'Mở tệp .tb bằng ThingBlock và chọn thiết bị CoBot (mạch ThingCore dùng chung khối CoBot).'))
    if (JSON.stringify(prog).includes('tigo_bootPressed'))
      p.append(el('p', { class: 'note' }, 'Khối "nút BOOT (Start)" là khối riêng của TiGO (digitalRead IO9). Mã Arduino ở trên nạp được; tệp .tb chỉ mở được khối này khi ThingBlock thêm nó.'))
  } else {
    if (state.mode === 'lesson' && state.graded && lastGrade) p.append(gradeView(lastGrade))
    else if (state.mode !== 'lesson') {
      const sc = rfgScore(state.world?.items ?? [], state.senior)
      p.append(el('h2', {}, `${sc.total} điểm`), el('ul', {}, ...sc.lines.map((l) => el('li', {}, `${l.text}: ${l.got} → ${l.points} điểm`))))
    } else p.append(el('p', {}, 'Bấm ▶ Chạy để chấm bài.'))
  }
}

function confirmReplace(): boolean {
  return window.confirm('Thay chương trình đang có trong vùng khối?')
}

function renderBuild(p: HTMLElement, id: RobotId): void {
  const t = ROBOTS[id]
  const cv = el('img', { class: 'robotcard3d', alt: `Hình 3D ${t.name}` }) as HTMLImageElement
  p.append(
    el('h2', {}, t.name),
    el('p', {}, t.role),
    el('div', { class: 'build' }, cv, el('div', {}, el('h4', {}, 'Đấu dây'), el('table', { class: 'wiring' }, ...t.wiring.map(([a, b]) => el('tr', {}, el('td', {}, a), el('td', {}, b)))))),
    el('h4', {}, 'Linh kiện'),
    el('table', { class: 'bom' }, ...t.bom.map((b) => el('tr', {}, el('td', {}, String(b.qty)), el('td', {}, b.part), el('td', { class: 'muted' }, b.note ?? '')))),
    el('h4', {}, 'Các bước lắp'),
    el('ol', {}, ...t.steps.map((s) => el('li', {}, s))),
  )
  requestAnimationFrame(() => {
    try {
      cv.src = robotSnapshot(id)
    } catch {
      cv.alt = 'Máy không hỗ trợ WebGL'
    }
  })
}

let lastGrade: Grade | null = null
function showGrade(g: Grade): void {
  lastGrade = g
  state.panel = 'result'
  renderPanel()
}
function gradeView(g: Grade): HTMLElement {
  return el(
    'div',
    { class: 'grade' },
    el('div', { class: 'bigstars' }, '★'.repeat(g.stars) + '☆'.repeat(3 - g.stars)),
    el('ul', {}, ...g.checks.map((c, i) => el('li', { class: c.ok ? 'ok' : 'no' }, `${c.ok ? '✓' : '✗'} ${'★'.repeat(i + 1)} ${c.text}`))),
    ...(g.score !== undefined ? [el('p', {}, `Điểm theo luật RFG: ${g.score}`)] : []),
    el('p', { class: 'note' }, g.stars === 3 ? 'Tuyệt vời! Sang bài tiếp theo nhé.' : 'Sửa chương trình rồi bấm ▶ Chạy lại.'),
  )
}

async function downloadTb(prog: object): Promise<void> {
  const blob = await toTb(prog)
  const name = state.mode === 'lesson' ? `bai${state.lesson.id}` : state.mode === 'workshop' ? state.wsRobot : `rfg-r${state.matchSlot + 1}`
  const d = new Date()
  const p2 = (n: number) => String(n).padStart(2, '0')
  const file = `tigo-${name}-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}.tb`
  // App desktop (Tauri): WebView của macOS bỏ qua link tải tệp ⇒ nhờ lệnh save_tb của app ghi vào thư mục Downloads
  const invoke = tauriInvoke()
  if (invoke) {
    const path = String(await invoke('save_tb', { name: file, data: Array.from(new Uint8Array(await blob.arrayBuffer())) }))
    showError(`Đã lưu ${path}`)
    return
  }
  const a = el('a', { href: URL.createObjectURL(blob), download: file })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

// ---------- chuyển màn ----------
function selectLesson(l: Lesson): void {
  saveCurrent()
  state.lesson = l
  store.set('lesson', l.id)
  state.panel = 'guide'
  lastGrade = null
  renderSide()
  openProgram()
  reset()
  renderPanel()
}

function setMode(m: Mode): void {
  saveCurrent()
  stopRun()
  state.mode = m
  document.querySelectorAll<HTMLButtonElement>('nav button').forEach((b) => b.classList.toggle('on', b.dataset.mode === m))
  $('#studio').hidden = m === 'gallery'
  $('#gallery').hidden = m !== 'gallery'
  if (m === 'gallery') return renderGallery()
  $<HTMLButtonElement>('#views button[data-robot="1"]').hidden = m !== 'match'
  $('#reallbl').hidden = m === 'lesson'
  if (view === 'theo' && viewRobot === 1 && m !== 'match') setView('theo', 0)
  state.panel = 'guide'
  renderSide()
  openProgram()
  reset()
  renderPanel()
  requestAnimationFrame(() => blocks.resize())
}

function renderGallery(): void {
  const g = $('#gallery')
  g.replaceChildren(
    el('h2', {}, 'Robot mẫu ThingCore'),
    el('p', { class: 'note' }, 'Mạch ThingCore: ESP32-C3 (WT32C3-S5) + cầu H MX1508 lái 2 động cơ (M1 trái, M2 phải), cổng cảm biến 4 mắt hồng ngoại, nút BOOT làm nút Start. Lập trình bằng khối CoBot của ThingBlock. Mạch không có cổng servo, nhưng servo SG90 nhỏ cắm thẳng chân IO7 được (Xe Đặt Dầm). Hai robot mẫu đơn giản Xe Lược, Xe Đặt Dầm là robot Cobot của ThingEdu + tấm gá in 3D 140 × 140 mm. Khung 150 × 150 mm của 4 robot còn lại là số ước lượng.'),
  )
  const grid = el('div', { class: 'cards' })
  for (const id of ROBOT_IDS) {
    const card = el('div', { class: 'card' })
    renderBuild(card, id)
    const open = el('button', {}, 'Mở trong Xưởng lập trình')
    open.onclick = () => {
      state.wsRobot = id
      state.wsArena = ITEMS_FOR[id] === 'rfg' ? 'rfg' : id === 'sieuam' ? 'tuong' : 'line'
      setMode('workshop')
    }
    card.append(open)
    grid.append(card)
  }
  g.append(grid)
}

// ---------- khởi động ----------
function boot(): void {
  document.querySelectorAll<HTMLButtonElement>('nav button').forEach((b) => (b.onclick = () => setMode(b.dataset.mode as Mode)))
  $('#run').onclick = () => startRun()
  $('#stop').onclick = () => {
    stopRun()
    finish()
  }
  $('#reset').onclick = () => reset()
  $('#replay').onclick = () => (state.replayT === null ? startReplay() : stopReplay())
  $('#press').onclick = () => (manualPress = performance.now() + 300)
  const real = $<HTMLInputElement>('#real')
  real.checked = state.real
  real.onchange = () => {
    state.real = real.checked
    store.set('real', state.real)
    if (!state.running) reset()
  }
  $<HTMLSelectElement>('#speed').onchange = (e) => (state.speed = Number((e.target as HTMLSelectElement).value))
  blocks = createBlocks($('#blocks'), state.lesson.toolbox)
  blocks.onChange(() => saveCurrent())
  const saved = LESSONS.find((l) => l.id === store.get('lesson', 1))
  if (saved) state.lesson = saved
  setMode('lesson')
  for (const b of document.querySelectorAll<HTMLButtonElement>('#views button[data-view]'))
    b.onclick = () => setView(b.dataset.view as View3D | '2d', Number(b.dataset.robot ?? 0))
  $('#big').onclick = () => document.body.classList.toggle('bigstage')
  setView(view)
  window.addEventListener('resize', () => {
    blocks.resize()
    draw()
  })
  requestAnimationFrame((t) => {
    last = t
    tick(t)
  })
}

// Vật lý 3D thật (Rapier, như TiFa): nạp lõi WASM trước khi dựng thế giới đầu tiên; lỗi thì chạy mô hình phẳng.
initPhysics()
  .catch((e) => console.warn('TiGO: không nạp được Rapier, dùng mô hình phẳng', e))
  .finally(boot)
