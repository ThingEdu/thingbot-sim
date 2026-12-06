// Chương trình mẫu cho Xưởng lập trình và Lượt thi RFG (2 robot, 2 phút, chấm đúng luật).
import { LESSONS, back, go, L90, R90 } from './lessons.ts'
import { button, drive, lineLeft, lt, program, setup, stop, wait, waitUntil, forever, ifElse, loop, lineRight } from './prog.ts'
import type { RobotId } from './robots.ts'

/** Robot 1 "Cách ly": đúng lời giải bài 10 — đặt dầm khép vùng cách ly rồi đưa 3 mẫu vào lab (75 điểm). */
export const MATCH_R1 = LESSONS[9].solution

/**
 * Robot 2 "Cứu thương": chờ Robot 1 rời vùng xuất phát, nhích sang trái cho khay thẳng hàng Bệnh viện H, chạy lên
 * sát mép sân, lùi ra để 10 hộp thuốc ở lại H (30 điểm). Dầm thứ hai và lùa bệnh nhân để đội tự làm tiếp.
 */
export const MATCH_R2 = program(setup(waitUntil(button()), wait(7), L90(), go(0.5), R90(), go(4.2), back(1)))

/** Chương trình khởi đầu của Xưởng theo robot. */
export function workshopStarter(robot: RobotId): object {
  switch (robot) {
    case 'sieuam':
      return LESSONS[6].solution
    case 'cachly':
      return MATCH_R1
    case 'cuuthuong':
      return MATCH_R2
    default:
      return program(
        setup(),
        loop(240, forever(ifElse(lt(lineRight(), 1500), [drive(55, 0)], [ifElse(lt(lineLeft(), 1500), [drive(0, 55)], [drive(45, 45)])]))),
      )
  }
}

export { stop }
