// Chương trình mẫu cho Xưởng lập trình và Lượt thi RFG (2 robot, 2 phút, chấm đúng luật).
import { LESSONS, back, go, L90, R90 } from './lessons.ts'
import { button, drive, leg, onLine, program, servo, setup, stop, wait, waitUntil, ifElse, loop } from './prog.ts'
import type { RobotSpec } from './world.ts'
import type { RobotId } from './robots.ts'

/** Robot 1 "Cách ly": đúng lời giải bài 10 — đặt dầm khép vùng cách ly rồi đưa 3 mẫu vào lab (75 điểm). */
export const MATCH_R1 = LESSONS[9].solution

/**
 * Robot 2 "Cứu thương": chờ Robot 1 rời vùng xuất phát, nhích sang trái cho khay thẳng hàng Bệnh viện H, chạy lên
 * sát mép sân, lùi ra để 10 hộp thuốc ở lại H (30 điểm). Dầm thứ hai và lùa bệnh nhân để đội tự làm tiếp.
 */
export const MATCH_R2 = program(setup(waitUntil(button()), wait(7), L90(), go(0.5), R90(), go(4.2), back(1)))

/**
 * Mẫu A "Xe Lược" (không servo): đi trái cho 3 ngăn lược ôm 3 đĩa mẫu, rẽ lên tới ngang lab, rẽ trái đẩy 3 đĩa vào 3 khe,
 * lùi ra (đĩa ở lại), rồi quay lên chạy lên trên nhường hành lang cho xe B (50 điểm).
 */
export const MATCH_A = program(setup(waitUntil(button()), go(1.42), R90(), go(1.66), L90(), go(1.2), back(0.8), R90(), go(1.5)))

/**
 * Mẫu B "Xe Đặt Dầm" (1 servo SG90 ở IO7): giữ kẹp (0°), chờ xe A đi khỏi hàng dưới, LÙI sang trái cho tấm đẩy sau đặt
 * dầm nhỏ dọc từ tường dưới, tiến ra (dầm đứng lại), vòng cung rẽ lên (dầm lớn ở hông không quệt tường), chờ xe A rời
 * lab, tiến lên, quay mũi sang trái, chạy tới khi đầu dầm lớn tì vào tường trái cho dầm nằm ngang trên mép vùng cách ly, quay servo 90°
 * nhả dầm rồi lùi ra. Hai dầm chạm tường và chạm nhau: 25 + 25 + 20 = 70 điểm.
 */
export const MATCH_B = program(
  setup(
    waitUntil(button()), servo(0), wait(3),
    back(1.62), go(0.3),
    leg(36, 60, 1.69), leg(0, 0, 0.2), wait(4),
    go(0.4), L90(), go(2.6),
    servo(90), wait(0.5), back(0.5),
  ),
)

export type TeamId = 'mau' | 'nangcao'

/** Hai đội mẫu cho Lượt thi: robot, chỗ xuất phát và chương trình mặc định của từng robot. */
export const TEAMS: Record<TeamId, { name: string; note: string; robots: RobotSpec[]; programs: object[] }> = {
  mau: {
    name: 'Đội mẫu đơn giản: Xe Lược + Xe Đặt Dầm',
    note: 'Hai robot Cobot + đồ gá in 3D, 1 servo SG90. Mục tiêu 120 điểm hạng Junior (3 mẫu vào lab, 2 dầm khép kín vùng cách ly).',
    robots: [
      { robot: 'xeluoc', pose: { x: 495, y: 1030, th: -Math.PI / 2 } },
      { robot: 'xedatdam', pose: { x: 690, y: 1018, th: Math.PI / 2 } },
    ],
    programs: [MATCH_A, MATCH_B],
  },
  nangcao: {
    name: 'Đội nâng cao: Cách ly + Cứu thương',
    note: 'Robot 1 đặt dầm lớn và đưa mẫu vào lab, Robot 2 chở 10 hộp thuốc lên bệnh viện.',
    robots: [{ robot: 'cachly' }, { robot: 'cuuthuong' }],
    programs: [MATCH_R1, MATCH_R2],
  },
}

/** Chỗ xuất phát trong Xưởng: robot của đội mẫu đứng đúng chỗ như Lượt thi (chương trình mẫu chạy được ngay). */
export function workshopPose(robot: RobotId): RobotSpec['pose'] {
  return TEAMS.mau.robots.find((r) => r.robot === robot)?.pose
}

/** Chương trình khởi đầu của Xưởng theo robot. */
export function workshopStarter(robot: RobotId): object {
  switch (robot) {
    case 'sieuam':
      return LESSONS[6].solution
    case 'cachly':
      return MATCH_R1
    case 'cuuthuong':
      return MATCH_R2
    case 'xeluoc':
      return MATCH_A
    case 'xedatdam':
      return MATCH_B
    default:
      return program(
        setup(),
        loop(240, ifElse(onLine(4), [drive(55, 0)], [ifElse(onLine(1), [drive(0, 55)], [ifElse(onLine(3), [drive(50, 30)], [ifElse(onLine(2), [drive(30, 50)], [drive(45, 45)])])])])),
      )
  }
}

export { stop }
