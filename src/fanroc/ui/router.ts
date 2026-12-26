// Các màn của ThingBot FanRoc Game và thứ mỗi màn cần từ vỏ giao diện (biểu tượng, thanh chạy, bảng điểm, camera mặc
// định). Thuần, chạy được trong Node; trang (main.ts) giữ `go(screen, arg?)` và dựng lại phiên chơi theo màn.
import type { CameraView } from '../view/scene.ts'
import type { Activity } from './shell.ts'

/** 'tournament' = các màn giải đấu phủ sân (ghi danh, thử phím, lịch, Pit, bục trao giải); 'tmatch' = trận của giải có
 * người chơi; 'treplay' = Xem nhanh một trận máy đã chơi ngầm (×40, không ghi kết quả); 'rules' = Luật chơi, 'robots' =
 * Robot mẫu (hai mục nhỏ của màn chính, phủ sân như màn chính); 'lan' = phòng chờ Thi qua mạng LAN (phủ sân), 'lanmatch' =
 * trận hai máy (máy chủ chạy sân, máy khách vẽ theo ảnh chụp — net/); 'btc' = Ban tổ chức điều hành giải thật
 * (đội, lịch, trọng tài chấm bằng điện thoại — btc/, phủ sân như màn giải đấu); 'giaiHost' = máy Host của một cụm sân giải
 * đấu ảo (đăng nhập Thing Notebook, lịch bảng, mở trận LAN, trọng tài xác nhận rồi đẩy kết quả lên máy chủ — giai/); 'thi' = Thi nhiệm vụ ở máy trạm của đội (đăng nhập mentor, phòng chờ, thẻ
 * Lập trình / Lái tay — ui/thi.ts, thi/; nhiệm vụ của đề mở ở màn 'mission'); 'noiBo' = Giải nội bộ (danh sách, tạo,
 * lịch, điểm danh — ui/noi-bo.ts, giai/noi-bo*.ts), 'nbmatch' = trận của Giải nội bộ chạy ngay trên máy này (Một máy, hoặc
 * trận LAN mà máy trạm không còn ai); trận LAN của giải dùng 'lan' / 'lanmatch' như thường; 'coCau' = Workshop cơ cấu (mentor, web máy chủ TiFa; phủ sân). */
export type Screen = 'home' | 'match' | 'practice' | 'workshop' | 'missions' | 'mission' | 'tournament' | 'tmatch' | 'treplay' | 'rules' | 'robots' | 'lan' | 'lanmatch' | 'btc' | 'giaiHost' | 'thi' | 'noiBo' | 'nbmatch' | 'coCau'

export const SCREENS: readonly Screen[] = ['home', 'match', 'practice', 'workshop', 'missions', 'mission', 'tournament', 'tmatch', 'treplay', 'rules', 'robots', 'lan', 'lanmatch', 'btc', 'giaiHost', 'thi', 'noiBo', 'nbmatch', 'coCau']

/**
 * Camera mặc định khi vào màn (spec §6.5; camera không lưu — §8.7): màn chính quay chậm quanh sân, trận / đấu tập
 * Ghế lái, Xưởng theo robot của em, nhiệm vụ toàn sân (thấy rõ vệt), giải đấu (ghi danh, Pit) toàn sân.
 */
export function defaultCamera(s: Screen, players: 1 | 2 = 1): CameraView {
  switch (s) {
    case 'home':
    case 'rules':
    case 'robots':
      return 'orbit'
    // Trận: góc Ghế lái (góc thứ 3, nhìn rộng cả sân — anh Tuấn chốt 10/11), hai bạn cùng nhìn chung một màn hình.
    case 'match':
    case 'practice':
    case 'tmatch':
    case 'nbmatch':
    case 'lanmatch':
      // Hai bạn (chia đôi màn hình): mỗi nửa bám robot của mình như UrSim (anh Tuấn 19/12).
      return players === 2 ? 'follow' : 'driver'
    case 'workshop':
      return 'follow'
    default:
      return 'field'
  }
}

export interface ScreenChrome {
  /** Biểu tượng của cột biểu tượng (⚙ luôn có); [] = ẩn cả cột (màn chính). */
  activity: Activity[]
  /** Thanh chạy nổi trên sân. */
  runbar: boolean
  /** Bảng điểm trận Đỏ | chung | Xanh. */
  scoreboard: boolean
  /** Sân chạy vật lý và vẽ mỗi khung (màn chính: robot máy chơi nền); false = sân nền đứng yên, vẽ thưa. */
  live: boolean
  /** Vỏ đủ kiểu VS Code (khối, Serial, thanh trạng thái); false = màn chơi gọn (bật Chế độ giáo viên ở ⚙ để hiện). */
  dev: boolean
}

/** Màn nào hiện phần nào của vỏ. */
export function chrome(s: Screen): ScreenChrome {
  switch (s) {
    case 'home':
      return { activity: [], runbar: false, scoreboard: false, live: true, dev: false }
    case 'rules':
    case 'robots':
    case 'coCau':
      // Sân nền tạm dừng: em đọc chữ / xoay robot mẫu (Robot mẫu có ngữ cảnh WebGL riêng), không cần vật lý phía sau.
      return { activity: [], runbar: false, scoreboard: false, live: false, dev: false }
    case 'match':
    case 'practice':
    case 'tmatch':
    case 'nbmatch':
      return { activity: ['blocks', 'code', 'serial'], runbar: true, scoreboard: true, live: true, dev: false }
    case 'treplay':
      return { activity: [], runbar: false, scoreboard: true, live: true, dev: false }
    // Trận hai máy: không ⏸ ⏭ ×2 (thanh chạy ẩn), vẫn mở được khối / mã / Serial của robot mình.
    case 'lanmatch':
      return { activity: ['blocks', 'code', 'serial'], runbar: false, scoreboard: true, live: true, dev: false }
    case 'workshop':
      return { activity: ['blocks', 'code', 'serial'], runbar: true, scoreboard: false, live: true, dev: true }
    case 'mission':
      return { activity: ['blocks', 'code', 'serial', 'missions'], runbar: true, scoreboard: false, live: true, dev: true }
    case 'missions':
    case 'tournament':
    case 'lan':
    case 'btc':
    case 'giaiHost':
    case 'thi':
    case 'noiBo':
      return { activity: [], runbar: false, scoreboard: false, live: true, dev: false }
  }
}
