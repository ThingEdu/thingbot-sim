// 10 bài học mẫu của TiGO: mỗi bài lắp một robot ThingCore, chạy trên một sân, lập trình bằng khối ThingBlock thật.
// Bài đi từ "xe chạy thẳng" tới "lượt thi Robot for Good đầu tiên". Mỗi bài có: chuyện kể (gắn với nhiệm vụ RFG),
// các bước hướng dẫn, hộp công cụ chỉ mở khối cần dùng, chương trình khởi đầu, lời giải mẫu (phép thử chạy thật lời giải
// trên bo ảo + vật lý và đòi đủ 3 sao), 3 mục tiêu sao và bộ chấm.
import { ARENAS, inRect, rect, RFG_ZONES, type ArenaId, type Pose, type Rect } from './field.ts'
import type { RobotId } from './robots.ts'
import type { TigoRunner } from './runner.ts'
import { rfgScore, type WorldOpts } from './world.ts'
import {
  or as OR,
  and, button, drive, eye, forever, gt, ifElse, init, leg, loop, lt, motor, not, onLine, opcodes, program, repeat,
  repeatUntil, setup, sonar, stop, toolbox, wait, waitUntil, type Tool,
} from './prog.ts'

export interface Target {
  rect: Rect
  label: string
}

export interface Grade {
  stars: 0 | 1 | 2 | 3
  /** Mỗi mục tiêu: đạt chưa, kèm lời nhận xét. */
  checks: { ok: boolean; text: string }[]
  /** Điểm RFG (bài có chấm theo luật RFG). */
  score?: number
}

export interface Lesson {
  id: number
  title: string
  /** Kỹ năng chính (một dòng). */
  skill: string
  /** Chuyện kể gắn với nhiệm vụ Robot for Good. */
  story: string
  /** Các bước làm. */
  guide: string[]
  robot: RobotId
  arena: ArenaId
  items?: WorldOpts['items']
  start?: Pose
  targets?: Target[]
  /** Thời gian tối đa của một lần chạy (giây). */
  limit: number
  /** Trọng tài tự bấm nút Start lúc này (giây). */
  pressAt?: number
  tools: Tool[]
  toolbox: object
  starter: object
  solution: object
  /** Ba mục tiêu sao, theo thứ tự. */
  goals: [string, string, string]
  hints: string[]
  grade(run: TigoRunner, program: object): Grade
}

// ---------- tiện ích chấm ----------
const deg = (rad: number) => (rad * 180) / Math.PI
/** Lệch hướng (độ, 0…180) giữa hai góc. */
const headingErr = (a: number, b: number) => Math.abs(((deg(a - b) % 360) + 540) % 360 - 180)
const stars = (checks: { ok: boolean; text: string }[], score?: number): Grade => {
  let n = 0
  for (const c of checks) {
    if (!c.ok) break
    n++
  }
  return { stars: n as Grade['stars'], checks, ...(score !== undefined ? { score } : {}) }
}
const robot0 = (run: TigoRunner) => run.world.robots[0]
const stopped = (run: TigoRunner) => {
  const r = robot0(run)
  return r.cmdL === 0 && r.cmdR === 0 && Math.abs(r.vL) + Math.abs(r.vR) < 1
}
const centreIn = (run: TigoRunner, t: Rect) => inRect(robot0(run), t)
/** Thời điểm robot vào ô `t` lần đầu (giây) hoặc null. */
const firstIn = (run: TigoRunner, t: Rect) => run.trace.find((row) => inRect(row.robots[0].pose, t))?.t ?? null

const T = (x: number, y: number, w: number, h: number, label: string): Target => ({ rect: rect(x, y, w, h), label })

// ---------- 10 bài ----------
const L1_TARGET = T(220, 380, 160, 160, 'Bệnh viện')
const L2_TARGET = T(720, 420, 160, 160, 'Trạm y tế')
const L4_TARGET = T(220, 420, 160, 160, 'Vạch xuất phát')
const L9_START: Pose = { x: 590, y: 1000, th: 0 }
/** Quay 90° tại chỗ ở tốc độ 60 rồi dừng hẳn 0,2 s (dừng trước khi đổi việc thì góc quay mới đều). */
export const R90 = () => [...leg(60, -60, 0.51), ...leg(0, 0, 0.2)]
export const L90 = () => [...leg(-60, 60, 0.51), ...leg(0, 0, 0.2)]
/** Đi thẳng `s` giây ở tốc độ 60 (≈ 20 cm/s) rồi dừng hẳn. */
export const go = (s: number) => [...leg(60, 60, s), ...leg(0, 0, 0.2)]
export const back = (s: number) => [...leg(-60, -60, s), ...leg(0, 0, 0.2)]

export const LESSONS: Lesson[] = [
  {
    id: 1,
    title: 'Lắp ThingCore và chạy thẳng',
    skill: 'Hai động cơ trái / phải — chạy, đợi, dừng',
    story: 'Xe cứu thương ThingCore đầu tiên của đội vừa lắp xong. Hãy cho xe chạy thẳng lên ô "Bệnh viện" rồi dừng lại.',
    guide: [
      'Xem thẻ "Lắp robot": lắp khung, 2 động cơ (trái cắm M1, phải cắm M2), bánh tự lựa, pin và mạch ThingCore.',
      'Chương trình mẫu chỉ bật động cơ trái — bấm Chạy để thấy xe quay vòng vì chỉ một bánh chạy.',
      'Thêm khối "động cơ phải tốc độ 60 %" để cả hai bánh cùng chạy.',
      'Đổi số giây trong khối "đợi" cho xe dừng đúng ô xanh, rồi thêm khối "dừng ThingCore".',
    ],
    robot: 'coban',
    arena: 'tap',
    targets: [L1_TARGET],
    limit: 8,
    tools: ['wait'],
    toolbox: toolbox(['wait']),
    starter: program(setup(motor(1, 60), wait(1))),
    solution: program(setup(leg(60, 60, 2.7), stop())),
    goals: ['Xe chạy tới trước ít nhất 30 cm', 'Xe dừng trong ô "Bệnh viện"', 'Dừng trong ô, xe vẫn thẳng hướng (lệch dưới 10°)'],
    hints: ['Hai bánh cùng tốc độ thì xe đi thẳng.', 'Tốc độ 60 chạy được khoảng 20 cm mỗi giây.', 'Xe chỉ dừng khi cả hai động cơ về 0 — khối "dừng ThingCore" làm việc đó.'],
    grade(run) {
      const r = robot0(run)
      const start = run.trace[0].robots[0].pose
      return stars([
        { ok: start.y - r.y >= 300, text: `Xe tiến được ${Math.max(0, Math.round((start.y - r.y) / 10))} cm` },
        { ok: centreIn(run, L1_TARGET.rect) && stopped(run), text: centreIn(run, L1_TARGET.rect) ? 'Xe dừng trong ô Bệnh viện' : 'Xe chưa dừng trong ô Bệnh viện' },
        { ok: headingErr(r.th, 0) < 10, text: `Lệch hướng ${Math.round(headingErr(r.th, 0))}°` },
      ])
    },
  },
  {
    id: 2,
    title: 'Rẽ phải tới trạm y tế',
    skill: 'Quay tại chỗ: một bánh tiến, một bánh lùi',
    story: 'Trạm y tế nằm sau góc rẽ. Xe phải đi thẳng, quay phải 90° rồi chạy tiếp vào ô "Trạm y tế".',
    guide: [
      'Đi thẳng như bài 1 cho tới ngang hàng ô đích.',
      'Quay phải tại chỗ: động cơ trái tốc độ 60, động cơ phải tốc độ −60 (số âm là lùi).',
      'Thử số giây quay cho tới khi xe quay đúng 90°.',
      'Đi thẳng tiếp vào ô đích rồi dừng.',
    ],
    robot: 'coban',
    arena: 'tap',
    targets: [L2_TARGET],
    limit: 10,
    tools: ['wait'],
    toolbox: toolbox(['wait']),
    starter: program(setup(leg(60, 60, 2.5), stop())),
    solution: program(setup(leg(60, 60, 2.5), leg(60, -60, 0.51), leg(60, 60, 2.5), stop())),
    goals: ['Xe quay được ít nhất 60°', 'Xe dừng trong ô "Trạm y tế"', 'Tới đích trong 8 giây, không đâm tường'],
    hints: ['Trái dương + phải âm = quay phải. Trái âm + phải dương = quay trái. Khối "ThingCore xoay phải" cũng làm vậy.', 'Ở tốc độ 60, quay 90° mất chừng 0,5 giây.'],
    grade(run) {
      const r = robot0(run)
      const t = firstIn(run, L2_TARGET.rect)
      return stars([
        { ok: r.turned >= 60, text: `Xe đã quay ${Math.round(r.turned)}°` },
        { ok: centreIn(run, L2_TARGET.rect) && stopped(run), text: centreIn(run, L2_TARGET.rect) ? 'Dừng trong ô Trạm y tế' : 'Chưa dừng trong ô Trạm y tế' },
        { ok: t !== null && t <= 8 && r.bumps === 0, text: r.bumps ? `Đâm tường ${r.bumps} lần` : t !== null ? `Tới đích lúc ${t.toFixed(1)} s` : 'Chưa tới đích' },
      ])
    },
  },
  {
    id: 3,
    title: 'Đi tuần quanh vùng cách ly',
    skill: 'Vòng lặp "lặp lại" — đi hình vuông',
    story: 'Robot đi tuần một vòng vuông quanh vùng cách ly rồi trở về đúng chỗ xuất phát.',
    guide: [
      'Một cạnh hình vuông = đi thẳng + quay phải 90°.',
      'Đặt hai việc đó vào khối "lặp lại 4 lần" thay vì chép 4 lần.',
      'Chỉnh số giây đi thẳng và số giây quay cho xe về đúng chỗ cũ, đúng hướng cũ.',
    ],
    robot: 'coban',
    arena: 'tap',
    start: { x: 300, y: 900, th: 0 },
    targets: [T(240, 840, 120, 120, 'Xuất phát / về')],
    limit: 14,
    tools: ['wait', 'repeat'],
    toolbox: toolbox(['wait', 'repeat']),
    starter: program(setup(leg(60, 60, 2), leg(60, -60, 0.51), stop())),
    solution: program(setup(repeat(4, leg(60, 60, 2), leg(60, -60, 0.51)), stop())),
    goals: ['Dùng khối "lặp lại" và quay đủ một vòng (trên 300°)', 'Về cách chỗ xuất phát dưới 8 cm', 'Về cách dưới 4 cm, lệch hướng dưới 15°'],
    hints: ['Khối "lặp lại" chạy các khối bên trong nhiều lần.', 'Quay hơi thiếu thì sau 4 lần xe lệch nhiều — chỉnh từng 0,01 giây.'],
    grade(run, prog) {
      const r = robot0(run)
      const s = run.trace[0].robots[0].pose
      const d = Math.hypot(r.x - s.x, r.y - s.y)
      return stars([
        { ok: opcodes(prog).has('control_repeat') && r.turned > 300, text: opcodes(prog).has('control_repeat') ? `Quay tổng ${Math.round(r.turned)}°` : 'Chưa dùng khối "lặp lại"' },
        { ok: d < 80 && stopped(run), text: `Cách chỗ xuất phát ${Math.round(d / 10)} cm` },
        { ok: d < 40 && headingErr(r.th, s.th) < 15, text: `Lệch hướng ${Math.round(headingErr(r.th, s.th))}°` },
      ])
    },
  },
  {
    id: 4,
    title: 'Chờ trọng tài bấm Start',
    skill: 'Nút bấm trên mạch — "đợi cho tới khi"',
    story: 'Luật RFG: robot tự động hoàn toàn và chỉ chạy khi trọng tài cho xuất phát. Robot phải đứng yên tới khi nút Start được bấm.',
    guide: [
      'Dùng "đợi cho tới khi <nút BOOT (Start) đang nhấn?>" — chương trình đứng ở đây tới khi nút BOOT trên mạch được bấm.',
      'Sau đó chạy lên ô đích như bài 1.',
      'Trong mô phỏng trọng tài tự bấm nút ở giây 1,5 (hoặc bấm nút "Nhấn Start" trên màn hình).',
    ],
    robot: 'coban',
    arena: 'tap',
    targets: [L4_TARGET],
    limit: 9,
    pressAt: 1.5,
    tools: ['wait', 'waitUntil', 'button'],
    toolbox: toolbox(['wait', 'waitUntil', 'button']),
    starter: program(setup(leg(60, 60, 2.5), stop())),
    solution: program(setup(waitUntil(button()), leg(60, 60, 2.45), stop())),
    goals: ['Robot đứng yên cho tới khi bấm Start', 'Sau đó dừng trong ô đích', 'Tới ô đích trong 4 giây kể từ khi bấm'],
    hints: ['Nút BOOT nằm ở IO9; khối "nút BOOT đang nhấn?" đúng khi nút đang được giữ.', 'Khối "đợi cho tới khi" nằm trong nhóm Điều khiển.'],
    grade(run) {
      const press = 1.5
      const early = run.trace.filter((row) => row.t < press - 0.05)
      const s = run.trace[0].robots[0].pose
      const moved = early.some((row) => Math.hypot(row.robots[0].pose.x - s.x, row.robots[0].pose.y - s.y) > 5)
      const t = firstIn(run, L4_TARGET.rect)
      return stars([
        { ok: !moved, text: moved ? 'Robot chạy trước khi bấm Start (phạm luật)' : 'Robot chờ đúng hiệu lệnh' },
        { ok: centreIn(run, L4_TARGET.rect) && stopped(run), text: centreIn(run, L4_TARGET.rect) ? 'Dừng trong ô đích' : 'Chưa dừng trong ô đích' },
        { ok: t !== null && t - press <= 4, text: t !== null ? `Tới đích sau ${(t - press).toFixed(1)} s` : 'Chưa tới đích' },
      ])
    },
  },
  {
    id: 5,
    title: 'Dừng ở vạch đen',
    skill: 'Mắt hồng ngoại: trắng số lớn, đen số nhỏ',
    story: 'Trước cửa phòng lab có vạch đen. Robot chạy tới và dừng ngay tại vạch, không cần đếm giây.',
    guide: [
      'Lắp thanh 4 mắt hồng ngoại dưới mũi xe, cắm cổng cảm biến P1 (mắt 1 trái … mắt 4 phải).',
      'Mắt nhìn sàn trắng đọc khoảng 3400, nhìn băng keo đen đọc khoảng 300 (thang 0…4095).',
      'Cho xe chạy, rồi "đợi cho tới khi (đọc mắt 2) < 2000", rồi dừng.',
    ],
    robot: 'coban',
    arena: 'vach',
    limit: 8,
    tools: ['wait', 'waitUntil', 'compare', 'line'],
    toolbox: toolbox(['wait', 'waitUntil', 'compare', 'line']),
    starter: program(setup(drive(50, 50), wait(2), stop())),
    solution: program(setup(drive(50, 50), waitUntil(lt(eye(2), 2000)), stop())),
    goals: ['Xe dừng trước khi chạm tường', 'Mắt dò line dừng cách vạch dưới 4 cm', 'Dừng cách vạch dưới 1,5 cm'],
    hints: ['Thả khối "đọc mắt 2" vào ô trái của khối "<".', 'Xe chạy chậm thì dừng chính xác hơn.'],
    grade(run) {
      const r = robot0(run)
      const eyeY = r.y - 62 * Math.cos(r.th)
      const d = Math.abs(eyeY - 450)
      return stars([
        { ok: r.bumps === 0 && stopped(run), text: r.bumps ? 'Xe đâm tường' : stopped(run) ? 'Xe đã dừng' : 'Xe chưa dừng' },
        { ok: d < 40, text: `Mắt cách vạch ${(d / 10).toFixed(1)} cm` },
        { ok: d < 15, text: d < 15 ? 'Dừng rất chính xác' : 'Thử chạy chậm hơn để dừng sát vạch' },
      ])
    },
  },
  {
    id: 6,
    title: 'Dò line tới vùng hồi phục',
    skill: 'Vòng lặp + nếu/không thì — bám vạch bằng 2 mắt',
    story: 'Đường tới vùng hồi phục là một vạch đen uốn cong. Robot bám vạch bằng hai mắt và dừng khi tới ô xanh "Đích".',
    guide: [
      'Xe đặt trên vạch, vạch nằm dưới hai mắt giữa (mắt 2 và 3).',
      'Mắt bên phải (3 hoặc 4) thấy vạch mà mắt 2 không thấy ⇒ xe lệch trái ⇒ rẽ phải (bánh trái nhanh, bánh phải dừng). Ngược lại thì rẽ trái.',
      'Còn lại ⇒ đi thẳng. Lặp lại liên tục trong "lặp lại cho tới khi".',
      'Ô xanh đọc khoảng 2900 (thấp hơn sàn trắng 3400, cao hơn vạch đen): mắt 1 (ngoài cùng bên trái) đọc số trong khoảng 2500…3150 là mũi xe đã vào đích — chạy thêm 0,6 giây cho cả xe vào ô rồi dừng.',
    ],
    robot: 'coban',
    arena: 'line',
    limit: 30,
    tools: ['wait', 'forever', 'if', 'ifElse', 'repeatUntil', 'compare', 'logic', 'line'],
    toolbox: toolbox(['wait', 'forever', 'if', 'ifElse', 'repeatUntil', 'compare', 'logic', 'line']),
    starter: program(setup(), loop(240, ifElse(onLine(4), [drive(55, 0)], [drive(45, 45)]))),
    solution: program(
      setup(
        repeatUntil(
          and(lt(eye(1), 3150), gt(eye(1), 2500)),
          ifElse(
            OR(onLine(4), and(onLine(3), not(onLine(2)))),
            [drive(55, 0)],
            [ifElse(OR(onLine(1), and(onLine(2), not(onLine(3)))), [drive(0, 55)], [drive(45, 45)])],
          ),
        ),
        leg(45, 45, 0.6),
        stop(),
      ),
    ),
    goals: ['Bám vạch được ít nhất 60 cm', 'Tới ô "Đích"', 'Dừng hẳn trong ô "Đích"'],
    hints: ['Starter chỉ biết rẽ phải — thêm nhánh cho các mắt bên trái.', 'Tốc độ thẳng thấp (45) dễ bám ở khúc cua hơn.', 'Dùng "và", "hoặc", "không phải" để ghép điều kiện của nhiều mắt.'],
    grade(run) {
      const r = robot0(run)
      const fin = ARENAS.line.zones[0].rect
      return stars([
        { ok: r.travelled >= 600, text: `Đã đi ${Math.round(r.travelled / 10)} cm` },
        { ok: firstIn(run, fin) !== null, text: firstIn(run, fin) !== null ? 'Đã tới ô Đích' : 'Chưa tới ô Đích' },
        { ok: centreIn(run, fin) && stopped(run), text: centreIn(run, fin) && stopped(run) ? 'Dừng trong ô Đích' : 'Chưa dừng trong ô Đích' },
      ])
    },
  },
  {
    id: 7,
    title: 'Siêu âm: dừng trước vách',
    skill: 'Cảm biến siêu âm đo khoảng cách (cm)',
    story: 'Robot tiến tới cửa vùng cách ly và phải dừng cách vách 15 cm để không va vào người bệnh.',
    guide: [
      'Lắp cảm biến siêu âm ở mũi xe, cắm cổng P1: TRIG vào IO3, ECHO vào IO4.',
      'Khối siêu âm đọc khoảng cách tới vật cản phía trước (cm).',
      'Cho xe chạy, "đợi cho tới khi (khoảng cách) < 15", rồi dừng.',
    ],
    robot: 'sieuam',
    arena: 'tuong',
    limit: 8,
    tools: ['wait', 'waitUntil', 'compare', 'sonar'],
    toolbox: toolbox(['wait', 'waitUntil', 'compare', 'sonar']),
    starter: program(setup(drive(50, 50), wait(3), stop())),
    solution: program(setup(drive(50, 50), waitUntil(lt(sonar(), 16)), stop())),
    goals: ['Không đâm vào vách', 'Mũi xe dừng cách vách 10–20 cm', 'Dừng cách vách 13–17 cm'],
    hints: ['Khối siêu âm phải để chân TRIG 3, ECHO 4.', 'Xe cần một quãng ngắn để phanh, nên ngưỡng nên lớn hơn 15 một chút.'],
    grade(run) {
      const r = robot0(run)
      const d = (run.world.sonarMm(r)) / 10
      return stars([
        { ok: r.bumps === 0 && stopped(run), text: r.bumps ? 'Xe đâm vào vách' : stopped(run) ? 'Xe đã dừng' : 'Xe chưa dừng' },
        { ok: d >= 10 && d <= 20, text: `Mũi xe cách vách ${d.toFixed(1)} cm` },
        { ok: d >= 13 && d <= 17, text: d >= 13 && d <= 17 ? 'Rất chính xác' : 'Chỉnh ngưỡng cho gần 15 cm hơn' },
      ])
    },
  },
  {
    id: 8,
    title: 'Lược mẫu bệnh phẩm vào lab',
    skill: 'Càng thụ động: tiến là ôm, lùi là thả',
    story: 'Nhiệm vụ RFG đầu tiên: đưa 3 mẫu bệnh phẩm trong vùng cách ly vào 3 khe của phòng lab (+15 mỗi mẫu, đủ 3 thêm +5).',
    guide: [
      'Lắp robot "Cách ly": lược 3 khe ở mũi xe — mỗi khe ôm một mẫu khi xe tiến hoặc quay, lùi lại là mẫu ở lại.',
      'Chạy sang trái: 3 mẫu xếp dọc lọt vào 3 khe của lược.',
      'Quay phải lên phía lab, đi lên, quay trái hướng vào tường lab, tiến sát tường.',
      'Lùi ra: 3 mẫu ở lại trong 3 khe lab.',
    ],
    robot: 'cachly',
    arena: 'rfg',
    items: 'samples',
    limit: 20,
    tools: ['wait'],
    toolbox: toolbox(['wait']),
    starter: program(setup(leg(60, 60, 1.2), stop())),
    solution: program(setup(go(1.25), R90(), go(1.45), L90(), go(1.2), back(0.8))),
    goals: ['Ít nhất 1 mẫu vào khe lab', 'Đủ 3 mẫu vào 3 khe (50 điểm)', 'Xong trong 12 giây và lùi ra khỏi lab'],
    hints: ['Mẫu nằm trong khe lược sẽ quay theo xe khi xe quay tại chỗ.', 'Đừng lùi khi chưa tới lab — lùi là thả mẫu!'],
    grade(run) {
      const sc = rfgScore(run.world.items)
      const n = Number(sc.lines[0].got.split('/')[0])
      const r = robot0(run)
      return stars(
        [
          { ok: n >= 1, text: `${n}/3 mẫu trong khe lab` },
          { ok: n === 3, text: n === 3 ? 'Đủ 3 mẫu: 50 điểm' : 'Chưa đủ 3 mẫu' },
          { ok: n === 3 && r.front.length === 0 && run.t <= 12.5, text: r.front.length ? 'Lược còn giữ mẫu — lùi ra để thả' : `Xong lúc ${run.t.toFixed(1)} s` },
        ],
        sc.lines[0].points,
      )
    },
  },
  {
    id: 9,
    title: 'Chở thuốc lên bệnh viện',
    skill: 'Khay ủi chở hàng — đi đúng làn, lùi để dỡ',
    story: 'Robot "Cứu thương" chở sẵn 10 hộp thuốc trong khay ủi 3 làn. Đưa cả 10 hộp vào Bệnh viện H (+3 mỗi hộp).',
    guide: [
      'Lắp robot "Cứu thương": khay ủi 3 làn, xếp sẵn 6 hộp làn giữa, 2 hộp mỗi làn bên.',
      'Xe đặt thẳng hàng với Bệnh viện H. Chạy thẳng lên tới sát mép trên sân.',
      'Lùi lại: khay để 10 hộp thuốc lại trong H.',
    ],
    robot: 'cuuthuong',
    arena: 'rfg',
    items: 'kits',
    start: L9_START,
    limit: 12,
    tools: ['wait', 'waitUntil', 'compare', 'line'],
    toolbox: toolbox(['wait', 'waitUntil', 'compare', 'line']),
    starter: program(setup(leg(60, 60, 2), stop())),
    solution: program(setup(leg(80, 80, 3.2), leg(-60, -60, 1), stop())),
    goals: ['Ít nhất 5 hộp vào H', 'Đủ 10 hộp vào H (30 điểm)', 'Xong trong 6 giây, khay đã thả hết hộp'],
    hints: ['Xe tiến là khay giữ hộp; lùi là hộp ở lại.', 'Chạy tới khi khay chạm mép sân rồi mới lùi.'],
    grade(run) {
      const kits = run.world.items.filter((i) => i.kind === 'kit')
      const n = kits.filter((k) => k.heldBy === null && inRect(k, RFG_ZONES.H)).length
      const r = robot0(run)
      const lastMove = [...run.trace].reverse().find((row) => row.robots[0].m1 !== 0 || row.robots[0].m2 !== 0)?.t ?? 0
      return stars(
        [
          { ok: n >= 5, text: `${n}/10 hộp thuốc trong H` },
          { ok: n === 10, text: n === 10 ? 'Đủ 10 hộp: 30 điểm' : 'Chưa đủ 10 hộp' },
          { ok: n === 10 && r.front.length === 0 && lastMove <= 6, text: `Xong lúc ${lastMove.toFixed(1)} s` },
        ],
        n * 3,
      )
    },
  },
  {
    id: 10,
    title: 'Lượt thi RFG đầu tiên',
    skill: 'Ghép nhiệm vụ: đặt dầm rồi đưa mẫu vào lab',
    story: 'Lượt thi thật: robot "Cách ly" tự chạy, đặt dầm khép vùng cách ly (+25) rồi đưa 3 mẫu vào lab (+50). Chấm đúng luật RFG 2026–27.',
    guide: [
      'Dầm nằm sẵn trong nạng sau. Nạng chỉ giữ dầm khi xe LÙI — tiến là dầm rơi, nên đặt dầm TRƯỚC.',
      'Quay và lùi lên, lùi sang trái, rồi "lùi vòng" (bánh trái lùi, bánh phải đứng) cho mũi xe hướng lên mà không quệt tường.',
      'Lùi xuống cho dầm lớn (280 mm) nằm ngang trên mép vùng cách ly, đầu dầm chạm tường trái, rồi tiến ra để thả dầm.',
      'Vòng sang phải, lùi sát tường dưới để xe thẳng lại, quay mũi sang trái rồi lược 3 mẫu vào lab như bài 8.',
      'Robot chờ nút Start như bài 4 (trọng tài bấm ở giây 1).',
    ],
    robot: 'cachly',
    arena: 'rfg',
    items: 'rfg',
    limit: 60,
    pressAt: 1,
    tools: ['wait', 'repeat', 'waitUntil', 'compare', 'button', 'line'],
    toolbox: toolbox(['wait', 'repeat', 'waitUntil', 'compare', 'button', 'line']),
    starter: program(setup(waitUntil(button()), leg(60, 60, 1.25), stop())),
    solution: program(
      setup(
        waitUntil(button()),
        // Chặng 1 — dầm. Nạng sau chỉ giữ dầm khi xe LÙI, nên chỉ lùi và quay cho tới khi dầm nằm đúng chỗ.
        // Quay trái (mũi xuống), lùi lên, quay trái (mũi sang phải), lùi sang trái.
        L90(), back(2.0), L90(), back(1.47),
        // "Lùi vòng": bánh trái lùi, bánh phải đứng yên ⇒ xe xoay quanh bánh phải, đuôi quét xuống, mũi hướng lên — không
        // quệt tường như quay tại chỗ.
        leg(-60, 0, 1.02), leg(0, 0, 0.2),
        // lùi xuống cho dầm nằm ngang sát tường trái trên mép vùng cách ly, rồi tiến ra: dầm ở lại
        back(0.74), go(0.4),
        // Chặng 2 — về hàng mẫu: quay phải, sang phải, quay trái (mũi lên), lùi sát tường dưới (tường nắn xe thẳng), quay trái
        R90(), go(1.5), L90(), back(1.8), L90(),
        // Chặng 3 — lược mẫu vào lab như bài 8
        go(1.05), R90(), go(1.55), L90(), go(1.2), back(0.8),
      ),
    ),
    goals: ['Ghi ít nhất 15 điểm', 'Ghi ít nhất 50 điểm', 'Ghi đủ 75 điểm (dầm + 3 mẫu)'],
    hints: ['Làm từng chặng: chạy thử tới khi dầm vào đúng chỗ rồi mới làm tiếp phần mẫu.', 'Mỗi lần quay 90° hơi lệch sẽ cộng dồn — dùng mép tường để "nắn" xe cho thẳng.'],
    grade(run) {
      const sc = rfgScore(run.world.items)
      return stars(
        [
          { ok: sc.total >= 15, text: `Tổng ${sc.total} điểm` },
          { ok: sc.total >= 50, text: sc.lines.map((l) => `${l.got}`).join(' · ') },
          { ok: sc.total >= 75, text: sc.total >= 75 ? 'Đạt mức 3 sao' : 'Cần cả dầm và 3 mẫu' },
        ],
        sc.total,
      )
    },
  },
]

/** Bài kết thúc sớm khi robot đã đứng yên, không còn lệnh động cơ, 1,5 s liền (sau khi được bấm Start). */
export function lessonDone(lesson: Lesson, run: TigoRunner): boolean {
  if (run.t >= lesson.limit) return true
  const after = (lesson.pressAt ?? 0) + 0.5
  if (run.t < Math.max(1.5, after + 1.5)) return false
  const rows = run.trace.filter((row) => row.t >= run.t - 1.5)
  if (rows.length < 10) return false
  return rows.every((row) => row.robots.every((rb) => rb.m1 === 0 && rb.m2 === 0)) && run.world.robots.every((r) => Math.abs(r.vL) + Math.abs(r.vR) < 1)
}

/** Lấy init để bộ dựng chương trình ngoài (Xưởng, Lượt thi) dùng chung. */
export { init }
