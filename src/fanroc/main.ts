/**
 * Trang ThingBot FanRoc Game: vỏ giao diện kiểu VS Code (ui/shell.ts) quanh sân 3D và các màn của game (ui/router.ts):
 * màn chính kiểu game (ui/home.ts, mở trang là vào đây), Trước trận (chọn robot như chọn đội), Trận lẻ / Đấu tập, Xưởng
 * lập trình (ui/workshop.ts), Nhiệm vụ con rùa (ui/missions.ts: danh sách ①, làm nhiệm vụ ② có vệt, số đo, chấm ⭐);
 * Giải đấu (ui/tournament.ts: ghi danh, thử phím, lịch, Pit, trận có người chơi ở màn 'tmatch', trận máy chạy ngầm bằng
 * playAgents, Xem nhanh ở màn 'treplay', bục trao giải; chỉ ghi kết quả khi trận đấu xong). `go(screen, arg?)` đổi màn và dựng lại phiên chơi (GameSession, game.ts) của màn
 * đó; trang chỉ khởi tạo, nối nút và vẽ. Vệt robot chỉ có ở màn ② (`scene.trail`; màn khác xoá vệt).
 *
 * Người chơi và ghế: bạn 1 (và bạn 2 khi "Hai bạn chơi") mỗi bạn một thẻ khối (editors tab 0 / 1), một bo ThingBot ảo,
 * một tay PS2 ảo = tay cầm thật thứ p (R26) gộp với bàn phím (`mergePad`; một bạn dùng cả bàn phím, hai bạn chia đôi).
 * Ghế theo thứ tự [Đỏ 0, Xanh 0, Đỏ 1, Xanh 1]; robot của bạn 1 ngồi ô trái của liên minh bạn chọn, bạn 2 ô trái liên
 * minh kia, ghế còn lại là máy (ui/settings.ts `defaultSeats`). ⚙ › Nâng cao chọn tay ai lái từng ghế (R27).
 * Trận lẻ / Đấu tập: robot của em chạy chương trình đã lưu ở Xưởng ("Của em vN") hoặc Mặc định (TeleOp mẫu); chương
 * trình nạp sẵn lúc vào trận, chạy khi hết 10 s xả bóng (Đấu tập: chạy ngay). Có chương trình khối thì tốc độ ×1 (R24).
 *
 * Bàn phím không lái khi đang gõ (ô nhập / ô số của khối — `typing`), và nhả hết phím khi cửa sổ mất tiêu điểm hoặc
 * bị ẩn (Review Focus 1). `window.__fanroc` mở cho kiểm thử trình duyệt (ruling R4).
 */
import { GameSession, type Driver, type SeatSpec } from './game.ts'
import type { Skill } from './agent.ts'
import { RobotLink, type LinkState } from './link.ts'
import type { RobotConfig } from './robots.ts'
import { PadSeats, PadSetup, padUsable, PS2_NEUTRAL, SETUP_ORDER, SETUP_TEXT, type SeatStatus } from './gamepad.ts'
import { KeyPad, layoutFor, mergePad, typing } from './keys.ts'
import { effectiveSpeed } from './pace.ts'
import { configControls, createEditors, workerCount } from './editor.ts'
import { sample, TOOLBOX } from './programs.ts'
import { NEUTRAL } from './ports.ts'
import { MISSION_SEED, MISSIONS } from './missions/data.ts'
import { grade, loopEmpty, restWaits } from './missions/grade.ts'
import { MissionRun, type RunView } from './missions/run.ts'
import type { Mission, RunRecord } from './missions/types.ts'
import { PHYSICS_DT } from './world.ts'
import { createScene, defaultQuality, type CameraView, type Quality } from './view/scene.ts'
import { createHud, deadZoneLines } from './view/hud.ts'
import { countdownCue, createScoreboard, MULT_POP, programLabel, resultView, ScoreTicker } from './ui/scoreboard.ts'
import { createSound } from './ui/sound.ts'
import { createStore, OLD_PROGRAM_TEXT, oldRulesProgram } from './store.ts'
import { FANROC_2026 } from './season.ts'
import { createShell, highlightCpp, serialNews, serialPatch, type InputKind, type SerialMark } from './ui/shell.ts'
import { chrome, defaultCamera, type Screen } from './ui/router.ts'
import { createCoCauScreen } from './ui/co-cau.ts'
import type { CuPanelFactory } from './co-cau/screen.ts'
import { kiemTraCoCau } from './co-cau/gate.ts'
import { createHome, createPick, programText, robotName, type HomeInfo, type HomeItem } from './ui/home.ts'
import { createRules } from './ui/rules.ts'
import { createRobotsGallery, viewerCount } from './ui/robots-gallery.ts'
import { fanrocRules } from './rules-data.ts'
import { assignSeat, createSettings, defaultSeats, playerSeat, seatOf, seatOptions, splitSeats, type SeatMode, type SettingsCtx } from './ui/settings.ts'
import { createWorkshopBar, Drafts, resetVerified, saveVerified, sameProgram } from './ui/workshop.ts'
import { createRobotCards, WarningHold, type CardInfo } from './ui/robotcard.ts'
import { climbItem, createFeed, EventFeed, foulItem, scoreItem } from './ui/feed.ts'
import { lineupConfig, penaltyPoints, playAgents } from './quickmatch.ts'
import { isOldRules, nextMatch, record, type Played, type TournamentState } from './tournament.ts'
import {
  createTournamentScreen, matchSeed, newTournament, pendingMachines, played, playersIn, progressText, SAVE_TOUR_FAILED,
  saveTournamentVerified, seatIds, standingRows, type PitView,
} from './ui/tournament.ts'
import { THINGBLOCK_URL } from '../../scripts/game-config.ts'
import { createMissionHud, createMissionList, mergeProgress, missionCards, pendingGoals, renderSideList, saveMissionVerified, totalStars } from './ui/missions.ts'
import { brandStrip } from './ui/brand.ts'
import { createLanScreen, lanSeats, localSeat, teamInfo, type LanView, type Role } from './ui/lan.ts'
import { lanBackend, type LanRoom } from './net/backend.ts'
import { createBtcScreen } from './ui/btc.ts'
import { createGiaiHost, type GiaiHostView } from './ui/giai-host.ts'
import { GiaiApi, LoiApi, maMay, mayChu, type NhanBang } from './giai/api.ts'
import { HangCho } from './giai/hang-cho.ts'
import { gheDoi, ketQuaTuTran, lichBang } from './giai/host.ts'
import type { GiaiCongKhai, GiaiTomTat, TranDau } from './giai/types.ts'
import { GuestRoom, HostRoom, type TeamInfo } from './net/room.ts'
import type { Transport } from './net/transport.ts'
import { chuanMa, guiKetQuaOnline, lanNetBackend, onlineBackend, type NetBackend } from './net/online.ts'
import { apply as applySnapshot } from './net/snapshot.ts'
import { Unpacker } from './net/pack.ts'
import { SnapshotSender, SnapshotSmoother } from './net/smooth.ts'
import { btcBackend } from './btc/backend.ts'
import { NhatKyMang, tenTep, type May } from './net/nhat-ky.ts'
import { createPulse, starved } from './net/pulse.ts'
import tauriConf from '../../src-tauri/tauri.conf.json' with { type: 'json' }
import { createThi, dongHoText, renderThiSide, viewThi, type ThiView, type TrangThaiThi } from './ui/thi.ts'
import { canTaiPhong, ThiApi } from './thi/api.ts'
import { HangChoThi } from './thi/hang-cho.ts'
import { maNgauNhien } from './thi/ma.ts'
import { DongHo } from './thi/gio.ts'
import { PhienThi } from './thi/phien.ts'
import { LuotLai } from './thi/lai-tay.ts'
import { diemLan, dungLaiTay, dungNhiemVu } from './thi/dung.ts'
import type { DeDaDung, LuotCongKhai, LuotLaiGui, TrangThaiDoi, VaoThi } from './thi/types.ts'
import type { ChoThi } from './thi/hang-cho.ts'
import { createNoiBoScreen, chayTrenHost, gheChay, ketQuaTheoLich, kiemSoBan, tenGheThat, tenPhongNoiBo, type NoiBoState } from './ui/noi-bo.ts'
import { ghiKetQua, ghiVangCa, ketThucGiai, type GiaiNoiBo, type KetQuaTran } from './giai/noi-bo-giai.ts'
import type { TranNoiBo } from './giai/noi-bo.ts'
import { taoKhoGiuChuaGhi, taoKhoNoiBo } from './giai/noi-bo-luu.ts'
import { EXTERNAL_URLS, linkAction, tauriInvoke } from './ui/external.ts'

const shell = createShell(document.querySelector<HTMLElement>('#app')!, { thingblockUrl: THINGBLOCK_URL })
const stage = shell.stage

/** Tên đội của 4 ghế khi ghế đó là máy (ghế người chơi mang tên bạn đó). */
const TEAMS = ['Dế Xanh', 'Chuồn Chuồn', 'Kiến Lửa', 'Ong Vàng']
const ALLIANCE_SEAT = ['Đỏ', 'Xanh', 'Đỏ', 'Xanh']
/** Số bước vật lý tối đa mỗi khung ở tốc độ ×1 (nhân theo tốc độ xem). */
const MAX_STEPS = 4
/** Ngân sách thời gian chạy vật lý mỗi khung, ms. */
const STEP_BUDGET_MS = 45
/** Màn sân nền đứng yên (chrome.live = false): khoảng cách giữa hai lần vẽ sân, ms. */
const IDLE_DRAW_MS = 500
const SPEEDS = [1, 4, 40]
const CAMERAS: CameraView[] = ['field', 'follow', 'driver']
const PLAYERS = [0, 1] as const
type Player = 0 | 1
/** Tham số của `go`: bạn nào (Xưởng), nhiệm vụ nào, Xưởng mở từ Pit của giải. */
type GoArg = { player?: Player; id?: string; returnTo?: 'tournament' }
/** Thẻ thử thách tự tích ✓ trong lúc chạy: chấm thử tối đa chừng này lần mỗi giây (đếm bóng tốn). */
const PREVIEW_HZ = 4
const TOUR_LAYOUT_LOCKED = 'Giải đấu: số bạn đã chọn lúc ghi danh'
/** Trận máy chạy ngầm: mỗi lát chừng này ms rồi nhường cho khung hình / nút bấm. */
const MACHINE_SLICE_MS = 24
/** Lưu chương trình đang làm của nhiệm vụ sau khi vùng khối thôi đổi chừng này ms. */
const MISSION_SAVE_MS = 1000

const CSS = `
.sh-serial { margin: 0; white-space: pre-wrap; word-break: break-all; font: inherit; color: #d4d4d4; }
.sh-serial:empty::before { content: 'Chưa có dòng Serial nào. Khối "Serial in" của chương trình in ra ở đây.'; color: #858585; font-family: var(--font); }
.sh-code-warn { margin: 8px 10px 0; padding: 6px 8px; border-radius: 6px; background: rgba(240, 170, 30, 0.18); color: #f0c674; font-size: 12.5px; line-height: 1.45; }
.sh-code-note { padding: 6px 10px 0; font-size: 12px; color: #969696; }
`

async function start(): Promise<void> {
  const style = document.createElement('style')
  style.textContent = CSS
  document.head.append(style)

  const store = createStore(FANROC_2026.id)
  const settings = store.settings()
  const profile = store.profile()
  const names = profile.names
  const saveSettings = () => store.saveSettings(settings)

  const editors = createEditors(
    shell.side.blocks,
    PLAYERS.map((p) => ({ label: `${names[p]} · robot của em`, cfg: p === 0 ? settings.robot : settings.robot2 })),
  )
  const cfgOf = (p: Player): RobotConfig => editors.cfg(p)
  /**
   * Số bạn của giải đang mở, chỉ áp khi ở màn của giải (R132): không ghi vào ⚙ › Hai bạn chơi của em; rời màn giải thì
   * về lại cài đặt của em. null = không ở màn giải.
   */
  let tourLayout: 1 | 2 | null = null
  const players = (): 1 | 2 => tourLayout ?? (settings.layout2p ? 2 : 1)
  const seats = new PadSeats()

  // ---------- Trạng thái màn ----------
  let screen: Screen = 'home'
  let seed = 1
  /** Robot của em chạy bản đã lưu ở Xưởng (khi có) hay Mặc định (⚙ / Trước trận). */
  let runMine = true
  /** Trước trận: Trận lẻ hay Đấu tập. */
  let pickPractice = false
  let pickPlayer: Player = 0
  /** Xưởng: chương trình của bạn nào. */
  let wsPlayer: Player = 0
  /** Màn ②: nhiệm vụ đang làm; lần chạy từ ▶ (null: chưa chạy / vừa Về chỗ cũ). */
  let mission: Mission | null = null
  let mrun: MissionRun | null = null
  /** «lặp mãi» của chương trình lúc ▶ rỗng (R95). */
  let mEmptyLoop = true
  /** Nhiệm vụ trận (nhiệm vụ 12): đang chơi ở màn Trận lẻ với robot máy mức Dễ, chấm khi hết giờ. */
  let matchMission: Mission | null = null
  /** Ai lái từng ghế ở trận lẻ / đấu tập (R27); vào trận ⇒ về mặc định theo liên minh / mức máy / số bạn. */
  let modes: SeatMode[] = defaultSeats(settings.alliance, settings.skill, players())
  // ---------- Giải đấu ----------
  const loadedTour = store.tournament()
  /** Giải đang có (dở hoặc đã xong); null = chưa có / vừa bỏ. */
  let tour: TournamentState | null = loadedTour === 'corrupt' ? null : loadedTour
  /** Giải lưu trong trình duyệt bị hỏng (màn chính báo, màn giải đấu mời Giải mới). */
  let tourCorrupt = loadedTour === 'corrupt'
  /** Trận của giải đang chơi ('tmatch') hay đang Xem nhanh ('treplay'). */
  let tourIndex = -1
  /** Ghi danh: số bạn, số trận mỗi đội. */
  const reg = { players: players() as 1 | 2, perTeam: 4 }
  /** Lần lưu giải gần nhất không đọc lại được (bộ nhớ chặn / đầy). */
  let tourSaveFailed = false
  /** Dòng báo ở Pit (vừa lưu chương trình ở Xưởng…), xoá khi rời Pit. */
  let tourNote: { text: string; ok: boolean } | null = null
  /** Đổi giải (Giải mới) ⇒ trận máy đang chạy ngầm của giải cũ bỏ kết quả. */
  let tourToken = 0
  /** Đang chạy ngầm trận máy (đặt trước khi chạy: vẽ Pit trong lúc chạy không khởi động thêm lần nữa). */
  let machineRun = false
  let machineBusy: string | null = null
  /** Phép thử trình duyệt đặt seed bốc thăm (`__fanroc.setTournamentSeed`). */
  let tourSeed: number | null = null
  /** Xưởng mở từ Pit: lưu xong quay lại Pit, robot giữ như lúc ghi danh. */
  let wsReturn: 'tournament' | null = null
  /** Đội của bạn p trong giải. */
  const tourEntrant = (p: Player) => tour?.entrants.find((e) => e.kind === 'player' && e.player === p) ?? null
  /** Ghế của bạn p ở trận giải đang chơi (−1: bạn đó không đấu trận này). */
  const tourSeat = (p: Player): number => {
    if (screen !== 'tmatch' || !tour || tourIndex < 0) return -1
    return playersIn(tour, tourIndex).find((x) => x.player === p)?.seat ?? -1
  }
  /** Đang ở màn của giải (Pit / ghi danh, trận giải, Xem nhanh, Xưởng mở từ Pit): ⚙ không đổi số bạn. */
  const tourLocksLayout = () =>
    screen === 'tournament' || screen === 'tmatch' || screen === 'treplay' || (screen === 'workshop' && wsReturn === 'tournament') || nbGiuSoBan(screen)
  /** Nhãn chương trình của bạn p trong giải: bản lưu ở Xưởng cho robot của giải, không thì Mặc định (Review Focus 5). */
  const tourLabel = (p: Player) => {
    const e = tourEntrant(p)
    return programText(e ? store.program(p, e.robot) : null)
  }
  /** Cảnh báo luật cũ cho chương trình đã lưu của bạn p ở robot cfg (bản lưu 0.8 của họ Maker: S2 nay là móc). */
  const oldWarn = (p: Player, cfg: RobotConfig): string | null => (oldRulesProgram(store.program(p, cfg), cfg) ? OLD_PROGRAM_TEXT : null)
  const tourProgram = (p: Player) => {
    const e = tourEntrant(p)
    const cfg = e?.robot ?? cfgOf(p)
    return store.program(p, cfg)?.state ?? sample(cfg, 'teleop')
  }

  const followers: ({ link: ReturnType<typeof editors.follow>['link']; dispose(): void } | null)[] = [null, null, null, null]
  /** Bo ảo không chương trình: ghế đứng yên (Xưởng: sân chỉ có robot của em chạy thử). */
  const idle = [0, 1, 2, 3].map(() => new RobotLink(() => {}))
  /** Tay PS2 ảo từ bàn phím của từng bạn (một bạn: cả bàn phím; hai bạn: nửa trái / nửa phải). */
  let keypads: KeyPad[] = []
  const makePads = () => {
    keypads.forEach((k) => k.releaseAll())
    keypads = PLAYERS.slice(0, players()).map((p) => new KeyPad(layoutFor(p, players() === 2)))
  }
  makePads()

  const saved = (p: Player, cfg = cfgOf(p)) => store.program(p, cfg)
  /** Nhãn chương trình robot bạn p đang chạy ở trận ("Của em vN" / "Mặc định"). */
  const label = (p: Player) => programText(saved(p), runMine)
  const programFor = (p: Player) => {
    const rec = saved(p)
    return rec && runMine ? rec.state : sample(cfgOf(p), 'teleop')
  }
  const isMatch = () => screen === 'match' || screen === 'practice'
  /** Ghế của bạn p ở màn này (−1: bạn đó không lái robot nào). */
  const seatOfPlayer = (p: Player): number => {
    if (screen === 'workshop') return p === wsPlayer ? seatOf(p, settings.alliance) : -1
    if (screen === 'mission') return p === 0 ? 0 : -1
    if (screen === 'tmatch') return tourSeat(p)
    if (screen === 'nbmatch') return nbGheCua(p)
    if (screen === 'lanmatch') return lan ? localSeat(lan.role, p, players()) : -1
    return isMatch() ? playerSeat(modes, p) : -1
  }
  /** Ghế camera "Theo robot" bám theo: robot của bạn đang mở thẻ khối, không có thì Robot 1. */
  const mySeat = () => Math.max(0, seatOfPlayer(editors.active as Player))

  const modeOwner = (m: SeatMode): Player | null => (m.startsWith('player-') || m.startsWith('copy-') ? (Number(m.slice(-1)) as Player) : null)
  const seatCfg = (i: number): RobotConfig => {
    const p = modeOwner(modes[i])
    if (p !== null) return cfgOf(p)
    // Nhiệm vụ trận có đội hình riêng (nhiệm vụ 12: 4 Mẫu Maker, R166); Trận lẻ thường: đội hình đa dạng (R162).
    return matchMission?.lineup?.[i] ?? lineupConfig(i)
  }
  const seatDriver = (i: number): Driver => {
    const m = modes[i]
    if (m.startsWith('player-')) return { kind: 'program', link: editors.link(Number(m.slice(-1))) }
    const f = followers[i]
    if (m.startsWith('copy-') && f) return { kind: 'program', link: f.link }
    return { kind: 'agent', skill: m.startsWith('agent-') ? (m.slice(6) as Skill) : settings.skill }
  }
  const seatTeam = (i: number): string => {
    const m = modes[i]
    return m.startsWith('player-') ? names[Number(m.slice(-1))] : TEAMS[i]
  }

  /** Tên đội từng ghế của phiên đang chạy (bảng điểm: một lần tally mỗi nhịp). */
  let teamNames = TEAMS.slice()
  /** Tên đội chỉ đổi khi phiên mới đã dựng xong (R130): phiên cũ còn vẽ bảng điểm thì vẫn đúng tên của nó. */
  const named = (p: Promise<GameSession>, teams: string[]) =>
    p.then((g) => {
      teamNames = teams
      return g
    })
  const newGame = (s: number): Promise<GameSession> => {
    let mode: 'match' | 'practice' = 'practice'
    let list: SeatSpec[]
    let balls = true
    if (screen === 'mission' && mission) {
      // Một robot (ghế 0, R61) ở chỗ xuất phát của nhiệm vụ, sân cố định (R96), có bóng hay không theo nhiệm vụ.
      const seats = [{ cfg: mission.robot, team: names[0], driver: { kind: 'program', link: editors.link(0) } as Driver }]
      return named(GameSession.create({ mode: 'mission', seed: MISSION_SEED, seats, balls: mission.balls, start: mission.start }), [names[0]])
    }
    if ((screen === 'tmatch' || screen === 'treplay') && tour && tourIndex >= 0) {
      // Trận của giải: đội theo lịch bốc thăm (ghế SEATS), bạn lái robot của mình bằng chương trình khối, đội máy là
      // agent; Xem nhanh: cả 4 là agent (trận máy). Sân theo seed của trận (đấu lại / Xem nhanh cùng sân).
      const t = tour
      list = seatIds(t.schedule[tourIndex]).map((id) => {
        const e = t.entrants.find((x) => x.id === id)!
        const driver: Driver =
          e.kind === 'player' && screen === 'tmatch' ? { kind: 'program', link: editors.link(e.player ?? 0) } : { kind: 'agent', skill: e.skill ?? 'medium' }
        return { cfg: e.robot, team: e.name, driver }
      })
      return named(GameSession.create({ mode: 'match', seed: matchSeed(t, tourIndex), seats: list }), list.map((x) => x.team))
    }
    const nb = screen === 'nbmatch' ? nbHienTai() : null
    if (nb) {
      // Trận Giải nội bộ chạy ngay trên máy này (Một máy, hoặc LAN mà máy trạm không còn ai): ghế theo lịch; robot máy
      // theo mức của giải (không theo ⚙); ghế trống / bạn vắng đứng yên. Sân theo seed của giải + chỉ số trận.
      const ghe = nbGheChay(nb.t, nb.coMat, 'mot-may')
      list = ghe.map((x, i) => ({
        cfg: x.kind === 'nguoi' ? cfgOf(x.p) : lineupConfig(i),
        team: nbTenGhe(nb.g, nb.t, nb.coMat, i),
        driver: x.kind === 'nguoi' ? { kind: 'program', link: editors.link(x.p) } : x.kind === 'ai' ? { kind: 'agent', skill: nb.g.ai.muc } : { kind: 'program', link: idle[i] },
      }))
      return named(GameSession.create({ mode: 'match', seed: nbSeed(nb.g, nb.t), seats: list }), list.map((x) => x.team))
    }
    if (screen === 'lanmatch' && lan?.host && lan.guest) {
      // Trận hai máy: máy chủ lái ghế mình bằng chương trình, ghế máy khách bằng cổng gửi lên ('remote'), ghế trống là
      // robot máy. Máy khách dựng phiên gương cùng seed / robot (không advance); ghế máy chủ đứng yên ở phía khách.
      const L = lan
      const host = L.room instanceof HostRoom ? L.room : null
      const s = lanSeats(L.host!, L.guest!)
      // Trận giải đấu ảo ở máy Host: cả bốn ghế mang tên đội theo lịch bảng (máy trạm vẫn hiện tên của máy nó).
      if (host && giaiTran) s.teams = [...giaiTran.ten]
      // Trận Giải nội bộ ở máy Host: tên theo lịch; ghế robot máy (mức của giải) / ghế trống / bạn vắng đè lên ghế LAN.
      const nbL = host && nbTran?.tren === 'lan' ? nbHienTai() : null
      const nbG = nbL ? nbGheChay(nbL.t, nbL.coMat, 'lan') : null
      if (nbL) s.teams = [0, 1, 2, 3].map((i) => nbTenGhe(nbL.g, nbL.t, nbL.coMat, i, 'lan'))
      list = s.who.map((w, i) => {
        let driver: Driver
        const x = nbG?.[i]
        if (nbL && x && x.kind !== 'nguoi') driver = x.kind === 'ai' ? { kind: 'agent', skill: nbL.g.ai.muc } : { kind: 'program', link: idle[i] }
        else if ('agent' in w) driver = { kind: 'agent', skill: w.agent }
        else if (w.side === L.role) driver = { kind: 'program', link: editors.link(w.player) }
        else if (host) {
          const k = w.player
          driver = { kind: 'remote', ports: () => host.ports(k) }
        } else driver = { kind: 'program', link: idle[i] }
        return { cfg: s.cfgs[i], team: s.teams[i], driver }
      })
      return named(GameSession.create({ mode: 'match', seed: L.room.seed, seats: list }), s.teams)
    }
    if (isMatch()) {
      mode = screen === 'practice' ? 'practice' : 'match'
      list = [0, 1, 2, 3].map((i) => ({ cfg: seatCfg(i), team: seatTeam(i), driver: seatDriver(i) }))
    } else if (screen === 'workshop') {
      // Sân Đấu tập trống bóng, chỉ robot của em chạy (ghế khác đứng yên).
      balls = false
      const mine = seatOf(wsPlayer, settings.alliance)
      list = [0, 1, 2, 3].map((i) =>
        i === mine
          ? { cfg: cfgOf(wsPlayer), team: names[wsPlayer], driver: { kind: 'program', link: editors.link(wsPlayer) } }
          : { cfg: lineupConfig(i), team: TEAMS[i], driver: { kind: 'program', link: idle[i] } },
      )
    } else {
      // Màn chính / màn chờ: nền là 4 robot máy chơi luyện tập trên sân.
      list = [0, 1, 2, 3].map((i) => ({ cfg: lineupConfig(i), team: TEAMS[i], driver: { kind: 'agent', skill: 'medium' } }))
    }
    return named(GameSession.create({ mode, seed: s, seats: list, balls }), list.map((x) => x.team))
  }

  let game = await newGame(seed)
  stage.querySelector('.sh-loading')?.remove()
  const scene = createScene(stage)
  let q: Quality = settings.quality ?? defaultQuality()
  scene.quality(q)
  const hud = createHud(shell.panel.events)
  const board = createScoreboard(stage)
  const cards = createRobotCards(stage)
  const feedView = createFeed(stage)
  const feed = new EventFeed()
  const holds = [new WarningHold(), new WarningHold()]
  const ticker = new ScoreTicker()
  const sound = createSound(() => settings.sound)
  const popover = createSettings()

  /** Nhãn chương trình từng ghế trên bảng điểm. */
  const programs = () =>
    game.robots.map((_, i) => {
      if (screen === 'tmatch') {
        const p = PLAYERS.find((x) => tourSeat(x) === i)
        return p === undefined ? programLabel(game.driver(i)) : tourLabel(p)
      }
      if (screen === 'nbmatch') return nbGheCua(0) === i ? label(0) : nbGheCua(1) === i ? label(1) : programLabel(game.driver(i))
      if (screen === 'lanmatch' && lan?.host && lan.guest) {
        if (nbTran?.tren === 'lan' && lan.role === 'host' && game.driver(i).kind !== 'remote' && seatOfPlayer(0) !== i && seatOfPlayer(1) !== i) return programLabel(game.driver(i))
        const w = lanSeats(lan.host, lan.guest).who[i]
        if ('agent' in w) return programLabel({ kind: 'agent', skill: w.agent })
        return w.side === lan.role ? label(w.player) : 'Máy bạn'
      }
      if (!isMatch()) return programLabel(game.driver(i))
      const m = modes[i]
      const p = modeOwner(m)
      if (p !== null) return m.startsWith('copy-') ? `Chương trình của ${names[p]}` : label(p)
      return programLabel(game.driver(i))
    })
  editors.setGate(
    () => game.canRun,
    () =>
      game.paused ? 'Đang tạm dừng — bấm Chạy để chạy tiếp' : game.match.phase === 'end' ? 'Trận đã kết thúc — bấm Về chỗ cũ để chơi trận mới' : 'Đã nạp, chờ hết 10 giây xả bóng…',
  )
  editors.onError((i, msg) => hud.log(`${names[i]}: ${msg}`))
  const showTabs = () =>
    editors.tabs(
      PLAYERS.map((p) => {
        // Xưởng: chỉ thẻ của bạn đang sửa (Chạy / Lưu cùng tác động lên một chương trình).
        if (screen === 'mission') return p === 0 && mission ? `${names[0]} · Nhiệm vụ ${mission.n}` : null
        if (screen === 'tmatch') return tourSeat(p) >= 0 ? `${names[p]} · ${robotName(cfgOf(p))}` : null
        if (screen === 'lanmatch' || screen === 'nbmatch') return seatOfPlayer(p) >= 0 ? `${names[p]} · ${robotName(cfgOf(p))}` : null
        const used = screen === 'workshop' ? p === wsPlayer : p === 0 || players() === 2 || modes.some((m) => modeOwner(m) === p)
        return used ? `${names[p]} · ${robotName(cfgOf(p))}` : null
      }),
    )
  showTabs()

  // Khung bên "Khối": vẽ lại vùng khối mỗi khi khung đổi cỡ (mở, đóng, kéo mép).
  new ResizeObserver(() => editors.resize()).observe(shell.side.blocks)

  // Khung bên "Mã Arduino": chỉ xem, sinh lại (chờ 250 ms) khi vùng khối đổi hoặc đổi thẻ (R37 như cũ).
  const codeNote = Object.assign(document.createElement('div'), { className: 'sh-code-note' })
  const codeWarn = Object.assign(document.createElement('div'), { className: 'sh-code-warn' })
  codeWarn.setAttribute('role', 'status')
  const codeView = Object.assign(document.createElement('pre'), { className: 'sh-code-view' })
  codeView.setAttribute('aria-label', 'Mã Arduino sinh từ khối')
  shell.side.code.append(codeNote, codeWarn, codeView)
  let codeTimer = 0
  const showCode = () => {
    const i = editors.active
    const { code, warning } = editors.arduino(i)
    codeNote.textContent = `${names[i]} · mã C++ sinh từ khối, chỉ xem`
    codeWarn.hidden = !warning
    codeWarn.textContent = warning ?? ''
    codeView.innerHTML = highlightCpp(code)
  }
  editors.onChange(() => {
    clearTimeout(codeTimer)
    codeTimer = window.setTimeout(showCode, 250)
  })
  showCode()

  // Khung đáy "Serial": như Task 11 (đếm dòng bằng bộ đếm của RobotLink, chỉ vẽ phần thêm).
  const serialPre = Object.assign(document.createElement('pre'), { className: 'sh-serial' })
  shell.panel.serial.append(serialPre)
  const markOf = (l: RobotLink): SerialMark => ({ loads: l.loads, chars: l.serialChars, lines: l.serialLines, len: l.serial.length })
  let serialOf = -1
  let counted: SerialMark | null = null
  let drawn: SerialMark | null = null
  let serialUnseen = 0
  const showSerial = () => {
    const i = editors.active
    const link = editors.link(i)
    const m = markOf(link)
    if (i !== serialOf) {
      serialOf = i
      serialUnseen = 0
      drawn = null
    } else if (counted && shell.panelTab !== 'serial') serialUnseen += serialNews(counted, m)
    counted = m
    if (shell.panelTab === 'serial') {
      serialUnseen = 0
      const patch = serialPatch(drawn, m)
      if (patch !== 'same') {
        const body = shell.panel.serial
        const atEnd = body.scrollTop + body.clientHeight >= body.scrollHeight - 4
        const text = serialPre.firstChild as Text | null
        if (patch === 'full' || !text) serialPre.textContent = link.serial
        else text.appendData(link.serial.slice(-patch))
        if (atEnd) body.scrollTop = 1e9
        drawn = m
      }
    }
    shell.badge('serial', serialUnseen)
  }

  // ---------- Tốc độ (R24) ----------
  let requested = 1
  // Lượt lái thi: luôn ×1 (công bằng giữa các đội); tốc độ em chọn giữ nguyên, hết lượt dùng lại.
  const speedNow = () => (thiLai ? 1 : effectiveSpeed(requested, editors.anyActive()))
  const setSpeed = (s: number) => {
    if (thiLai) return speedNow()
    requested = Math.max(0, s)
    popover.update()
    return speedNow()
  }

  // ---------- Camera ----------
  let cam: CameraView = 'orbit'
  const setCamera = (v: CameraView) => {
    cam = v
    scene.camera(v, mySeat())
  }

  const expose = () => {
    ;(window as unknown as { __fanroc: unknown }).__fanroc = {
      world: game.world, robots: game.robots, match: game.match, humans: game.humans, setSpeed, editors, session: game, shell, store,
      go: (s: Screen, arg?: GoArg) => go(s, arg),
      /** Phép thử (R166): hộp bao lá cờ đang kẹp như đang vẽ; camera nhìn thẳng xuống. */
      heldFlag: (i: number) => scene.heldFlag(i),
      lookDown: (x: number, z: number, h: number, span: number) => scene.lookDown(x, z, h, span),
      lookFrom: (from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }, fov: number) => scene.lookFrom(from, to, fov),
      /** Giải đấu: trạng thái, ghế của từng bạn ở trận giải đang chơi, đặt seed bốc thăm cho phép thử. */
      tour: {
        get state() {
          return tour
        },
        get view() {
          return tScreen.view
        },
        get index() {
          return tourIndex
        },
        seat: (p: Player) => tourSeat(p),
        busy: () => machineBusy,
      },
      setTournamentSeed: (n: number | null) => void (tourSeed = n),
      /** Giải nội bộ (e2e): giải đang mở, trận đang thi. */
      noiBo: {
        get giai() {
          return nbGiai
        },
        get tran() {
          return nbTran
        },
        ds: () => khoNB.ds(),
      },
      /** Thi nhiệm vụ (phép thử e2e Task 12): view, lượt lái đang chạy, hàng chờ. */
      thi: () => ({ view: thiView(), lai: thiLai ? { k: thiLai.k, t: thiLai.t, xong: thiLai.luot.xong, diem: thiLai.luot.diem } : null, cho: thiHang.ds() }),
      get screen() {
        return screen
      },
      /** Vệt của lần chạy nhiệm vụ (chỉ màn ②; màn khác null — không có vệt ngoài nhiệm vụ). */
      get trail() {
        return screen === 'mission' ? (mrun?.trail ?? null) : null
      },
      /** Số hình vệt / đường gợi ý đang vẽ trên sân. */
      get trailObjects() {
        return scene.trailObjects
      },
      /** Nhiệm vụ đang làm và kết quả chấm của lần chạy (null: chưa chấm). */
      get mission() {
        return screen === 'mission' && mission ? { id: mission.id, result: mrun?.result ?? null, reason: mrun?.reason ?? null } : null
      },
      mySeat, keypads: () => keypads, workers: workerCount, viewers: viewerCount,
      /** Hai ghế đang chia đôi màn hình (null: một màn) — 0.9.1. */
      splitSeats: () => scene.splitSeats,
      pause: () => setPaused(true), resume: () => setPaused(false), stepBlock: () => stepBlock(),
      pose: (i: number) => {
        const p = game.robots[i].pose
        return { x: p.x, z: p.z, yaw: p.yaw }
      },
      /** Thi qua mạng LAN (e2e): vai, giai đoạn phòng, lời báo; máy chủ tua giờ trận. */
      lan: {
        get role() {
          return lan?.role ?? null
        },
        get stage() {
          return lan?.room.stage ?? null
        },
        get note() {
          return lan ? (lan.room instanceof GuestRoom ? (lan.room.rejected ?? lan.room.note) : lan.room.note) : lanChoose.note
        },
        get guestOnline() {
          return lan?.room instanceof HostRoom ? lan.room.guestOnline : null
        },
        get seed() {
          return lan?.room.seed ?? null
        },
        nhatKy: () => nhatKy && { ...nhatKy.k.tomTat(), suKien: nhatKy.k.suKien },
        get route() {
          return lan?.room.route ?? null
        },
        /** Tên phòng máy này phát qua đèn hiệu lần Tạo phòng gần nhất (bản trình duyệt không có đèn hiệu để máy kia dò). */
        get name() {
          return lanTenPhong
        },
        setTime: (t: number) => {
          if (lan?.role === 'host' && screen === 'lanmatch') game.match.t = t
        },
        /** Như rút dây mạng: máy này thôi gửi thư (vẫn chạy, vẫn giữ phím). */
        mute: () => {
          const t = (lan?.room as unknown as { transport?: { send(d: unknown): void } } | undefined)?.transport
          if (t) t.send = () => {}
        },
      },
      /** Ban tổ chức (e2e): bộ điều hành giải thật; tua đồng hồ trận của sân `field` tới `elapsedSec` giây đã chạy. */
      btc: {
        get host() {
          return btcScreen.host
        },
        setClock: (field: number, elapsedSec: number) => btcScreen.host?.skipTo(field, elapsedSec),
      },
    }
  }

  /**
   * Dựng lại phiên của màn hiện tại (vào màn, Về chỗ cũ, đổi robot / ghế / chế độ): mọi chương trình dừng, robot về ô
   * xuất phát; trận lẻ / đấu tập nạp lại chương trình của các bạn đang lái (chạy khi cổng mở). Chỉ một lần dựng chạy
   * một lúc; yêu cầu đến giữa chừng dồn thành một lần dựng lại ngay sau đó.
   */
  let restarting: Promise<void> | null = null
  /** Phiên đang bị thay trong restart (đã tạm dừng): bảng điểm / ghi kết quả giải không xét nó. */
  let replacing: GameSession | null = null
  let restartAgain = false
  const restart = (): Promise<void> => {
    if (restarting) {
      restartAgain = true
      return restarting
    }
    restarting = (async () => {
      try {
        do {
          restartAgain = false
          editors.stopAll()
          const old = game
          // Phiên cũ đứng hẳn ngay (R126): trong lúc chờ dựng phiên mới, vòng khung hình không được chạy nó tới hết giờ
          // (trận giải bỏ dở mà ghi kết quả, màn kết quả loé lên). Bảng điểm bỏ qua phiên đang bị thay.
          old.pause()
          replacing = old
          try {
            game = await newGame(++seed)
          } finally {
            replacing = null
          }
          old.dispose()
          board.hideResult()
          board.clearFx()
          feed.clear()
          if (isMatch()) {
            for (const p of PLAYERS) if (playerSeat(modes, p) >= 0) editors.run(p)
            game.match.log(
              screen === 'practice'
                ? 'Đấu tập: không xả bóng, không hết giờ — robot của em chạy ngay'
                : 'Trận mới: robot của em chạy chương trình khi hết 10 giây xả bóng',
            )
            if (matchMission && screen === 'match') game.match.log(`Nhiệm vụ ${matchMission.n} · ${matchMission.title}: chơi hết trận cùng ba robot máy mức Dễ`)
          }
          if (screen === 'tmatch' && tour) {
            for (const p of PLAYERS) if (tourSeat(p) >= 0) editors.run(p)
            game.match.log(`Giải đấu · trận ${tourIndex + 1}/${tour.schedule.length}: robot của em chạy chương trình khi hết 10 giây xả bóng`)
          }
          if (screen === 'nbmatch') {
            for (const p of PLAYERS) if (seatOfPlayer(p) >= 0) editors.run(p)
            const nb = nbHienTai()
            if (nb) game.match.log(`${nb.g.ten} · trận ${nb.t.id}: robot của em chạy chương trình khi hết 10 giây xả bóng`)
          }
          if (screen === 'treplay') game.match.log(`Xem nhanh trận ${tourIndex + 1} (×40) — kết quả đã ghi không đổi`)
          if (screen === 'lanmatch' && lan) {
            for (const p of PLAYERS) if (seatOfPlayer(p) >= 0) editors.run(p)
            lan.sender = new SnapshotSender()
            lan.smooth = new SnapshotSmoother()
            lan.unpack = new Unpacker()
            if (lan.room instanceof HostRoom) {
              game.match.log('Thi qua mạng LAN: robot của em chạy chương trình khi hết 10 giây xả bóng')
              lan.room.hostLoaded()
            } else lan.room.loaded()
          }
          if (screen === 'mission') missionReady()
          expose()
          scene.camera(cam, mySeat())
        } while (restartAgain)
      } finally {
        restarting = null
      }
    })()
    return restarting
  }

  // ---------- Ghế (Nâng cao, R27) ----------
  const syncFollowers = () => {
    modes.forEach((m, i) => {
      const want = m.startsWith('copy-') ? Number(m.slice(-1)) : -1
      const f = followers[i] as ({ src?: number } & NonNullable<(typeof followers)[number]>) | null
      if (f && f.src === want) return
      f?.dispose()
      followers[i] = want < 0 ? null : Object.assign(editors.follow(want, (msg) => hud.log(`Robot ${i + 1}: ${msg}`)), { src: want })
    })
  }
  const clearFollowers = () => {
    followers.forEach((f, i) => {
      f?.dispose()
      followers[i] = null
    })
  }
  const setMode = (i: number, m: SeatMode) => {
    const before = modes
    modes = assignSeat(modes, i, m, settings.skill)
    syncFollowers()
    // Bạn không còn lái ghế nào ⇒ chương trình của bạn đó dừng (không khoá tốc độ, không chạy ngầm).
    for (const p of PLAYERS) if (playerSeat(before, p) >= 0 && playerSeat(modes, p) < 0) editors.stop(p)
    showTabs()
    if (modes.some((_, k) => JSON.stringify(seatCfg(k)) !== JSON.stringify(game.cfgs[k]))) return void restart()
    modes.forEach((x, k) => {
      if (x !== before[k] || k === i) game.setDriver(k, seatDriver(k))
    })
  }

  // ---------- Tạm dừng / từng khối (spec §6.1b) ----------
  const setPaused = (p: boolean) => {
    if (p) game.pause()
    else game.resume()
  }
  const stepBlock = () => game.stepBlock()

  const handlers = {
    run() {
      if (game.paused) return setPaused(false)
      if (screen === 'mission') return void startMission()
      const p = editors.active as Player
      editors.run(p)
      // Trận lẻ: bạn đó chưa lái robot nào ⇒ ngồi ô của mình (thấy ngay ở ⚙ › Nâng cao).
      if (isMatch() && playerSeat(modes, p) < 0) {
        setMode(seatOf(p, settings.alliance), `player-${p}`)
        game.match.log(`${names[p]}: lái robot bằng chương trình khối`)
      }
    },
    pause: () => setPaused(true),
    step: () => void stepBlock(),
    stop: () => {
      if (screen === 'mission') pressMission() // Dừng giữa lần chạy nhiệm vụ = bấm Chấm (R57 b)
      if (!thiLai) editors.stop(editors.active) // lượt lái thi: Dừng = "Xong lượt" (bấm hai lần), TeleOp chạy tiếp
    },
    // Trận giải đã ghi kết quả thì không đấu lại (về Pit); chưa xong thì đấu lại từ đầu.
    // Lượt lái thi chạy liên tục: không Về chỗ cũ giữa lượt.
    reset: () => void (thiLai ? undefined : screen === 'tmatch' && tour && nextMatch(tour) !== tourIndex ? go('tournament') : restart()),
    download: () => editors.download(editors.active),
    camera() {
      const k = CAMERAS.indexOf(cam)
      setCamera(CAMERAS[(k + 1) % CAMERAS.length])
    },
  }

  // ---------- Màn chính, Trước trận, màn chờ ----------
  const homeInfo = (): HomeInfo => ({
    season: FANROC_2026.name,
    robot: robotName(cfgOf(0)),
    program: label(0),
    player: names[0],
    stars: totalStars(store),
    missions: { done: MISSIONS.filter((m) => store.mission(m.id).done).length, total: MISSIONS.length },
    tournament: tourCorrupt ? { text: 'Không đọc được giải đang dở', corrupt: true } : tour ? { text: progressText(tour), corrupt: false } : null,
  })
  const overlay = document.body
  const home = createHome(overlay, {
    open: (t: HomeItem) => {
      if (t === 'match') {
        home.hide()
        pickPlayer = 0
        pickMsg = null
        pick.show()
      } else if (t === 'online') void go('giaiHost')
      else if (t === 'noibo') {
        nbGiai = null // từ màn chính: mở danh sách giải
        nbLoi = null
        void go('noiBo')
      } else if (t === 'xephang') location.assign('/xep-hang')
      else if (t === 'thietke') void go('coCau')
      else void go(t)
    },
    settings: () => popover.toggle(settingsCtx()),
  })
  // Khung hỏi Cú Mentor nằm trong chunk riêng, chỉ tải khi mở Workshop (không nặng thêm gói trang thi đấu).
  const cuKhung: CuPanelFactory = (host, ctx) => {
    let huy = false
    let don: (() => void) | void
    void import('./co-cau/cu-panel.ts')
      .then((m) => {
        if (!huy) don = m.taoKhungCu(fetch, mayChu())(host, ctx)
      })
      .catch((e: unknown) => console.warn('Khung hỏi Cú:', e))
    return () => {
      huy = true
      don?.()
    }
  }
  const coCauScreen = createCoCauScreen(overlay, { home: () => void go('home'), cu: cuKhung })
  // Ô Bảng xếp hạng, ô Thiết kế (Workshop cơ cấu): chỉ khi bản web ở máy chủ TiFa (hay ?workshop=1) và mentor / admin đã đăng nhập.
  void kiemTraCoCau(fetch, mayChu(), { tauri: tauriInvoke() !== null, host: location.host, search: location.search }).then((ok) => home.setThietKe(ok))
  const pick = createPick(
    overlay,
    () => ({
      practice: pickPractice, players: players(), player: pickPlayer, names, cfg: cfgOf,
      saved: (p, cfg) => saved(p, cfg)?.version ?? null,
      alliance: settings.alliance, skill: settings.skill, runMine,
      draft: (p, cfg) => drafts.has(p, cfg),
      draftMsg: pickMsg,
      warn: (p, cfg) => (runMine ? oldWarn(p, cfg) : null),
      pads: seats.read().status.filter(padUsable).length,
    }),
    {
      saveDraft(p, cfg) {
        const d = drafts.get(p, cfg)
        if (!d) return
        const r = saveVerified(store, p, cfg, d.state)
        if (r.ok) drafts.drop(p, cfg)
        pickMsg = r
        pick.render()
      },
      dropDraft(p, cfg) {
        drafts.drop(p, cfg)
        pickMsg = { text: 'Đã bỏ bản đang sửa — robot của em chạy bản đã lưu', ok: true }
        pick.render()
      },
      setPlayer: (p) => ((pickPlayer = p), pick.render()),
      setPlayers: (n) => {
        // Như ⚙ › Hai bạn chơi; trận dựng theo số bạn mới lúc bấm Vào trận.
        settings.layout2p = n === 2
        saveSettings()
        makePads()
        pickPlayer = 0
        showTabs()
        pick.render()
      },
      setCfg: (p, cfg) => (editors.setConfig(p, cfg), pick.render()),
      setPractice: (v) => ((pickPractice = v), pick.render()),
      setAlliance: (a) => ((settings.alliance = a), saveSettings(), pick.render()),
      setSkill: (s) => ((settings.skill = s), saveSettings(), pick.render()),
      setRunMine: (v) => ((runMine = v), pick.render()),
      start: () => void go(pickPractice ? 'practice' : 'match'),
      home: () => (pick.hide(), home.show(homeInfo())),
    },
  )
  // Làm quen đề thi (spec §6.7): thẻ Luật chơi do mùa giải cấp (§6.8: FANROC 2026–2027 ⇒ rules-data.ts).
  const rules = createRules(overlay, { season: FANROC_2026.name, cards: fanrocRules, home: () => void go('home') })
  // Robot mẫu ⇒ "Mở trong Xưởng": robot của bạn 1 đổi sang robot đó rồi vào Xưởng. Bản đang sửa dở ở Xưởng đã được giữ
  // lúc rời Xưởng (captureDraft, R94) theo đúng robot cũ; Xưởng nạp bản nháp của robot mới nếu có.
  const gallery = createRobotsGallery(overlay, {
    season: FANROC_2026.name,
    open: (cfg) => {
      if (JSON.stringify(cfg) !== JSON.stringify(cfgOf(0))) editors.setConfig(0, cfg)
      void go('workshop', { player: 0 })
    },
    home: () => void go('home'),
  })
  const tScreen = createTournamentScreen(overlay, {
    setPlayers: (n) => {
      reg.players = n
      setPlayersCount(n)
      showTour()
    },
    setName: (p, name) => {
      names[p] = name
      store.saveProfile(profile)
      showTabs()
      showTour()
    },
    setPerTeam: (n) => ((reg.perTeam = n), showTour()),
    register: () => (reg.players === 2 ? showTour('keytest') : drawTour()),
    keysDone: () => (nbThuPhim ? nbSauThuPhim() : drawTour()),
    pit: () => showTour('pit'),
    schedule: () => showTour('schedule'),
    workshop: (p) => void tourWorkshop(p),
    play: () => void playTour(),
    replay: (i) => {
      tourIndex = i
      void go('treplay')
    },
    newTour: () => {
      tourToken++
      tour = null
      tourCorrupt = false
      tourSaveFailed = !saveTournamentVerified(store, null)
      showTour('register')
    },
    btc: () => void go('btc'),
    giaiHost: () => void go('giaiHost'),
    home: () => void go('home'),
  })
  const tControls = PLAYERS.map((p) => configControls(() => cfgOf(p), (cfg) => editors.setConfig(p, cfg)))
  const missionList = createMissionList(overlay, { open: (id) => void go('mission', { id }), home: () => void go('home') })
  shell.onHome(() => void go('home'))

  // ---------- Xưởng lập trình ----------
  const wsControls = PLAYERS.map((p) => configControls(() => cfgOf(p), (cfg) => editors.setConfig(p, cfg)))
  /**
   * Bản nháp chưa lưu (R94, chỉ trong phiên): rời Xưởng hay đổi robot / đế ở Xưởng thì giữ chương trình đang sửa theo
   * (bạn, cấu hình lúc mở); vào lại Xưởng với đúng (bạn, robot) đó thì nạp lại bản nháp, nhãn "Chưa lưu". Trận vẫn
   * chạy bản ĐÃ LƯU (hoặc Mặc định).
   */
  const drafts = new Drafts()
  /** Cấu hình robot và chương trình gốc (bản đã lưu / Mặc định, dạng lưu của vùng khối) lúc nạp vào Xưởng. */
  let wsCfg: RobotConfig | null = null
  let wsBase: object = {}
  const wsDirty = () => screen === 'workshop' && !sameProgram(editors.program(wsPlayer), wsBase)
  const captureDraft = () => {
    if (screen === 'workshop' && wsCfg) drafts.keep(wsPlayer, wsCfg, editors.program(wsPlayer), wsBase)
  }
  /** Nạp chương trình của bạn wsPlayer vào Xưởng: bản nháp nếu có, không thì bản đã lưu / Mặc định. */
  const loadWorkshop = () => {
    const cfg = cfgOf(wsPlayer)
    const d = drafts.get(wsPlayer, cfg)
    if (d) {
      editors.load(wsPlayer, d.state)
      wsBase = d.base
    } else {
      const rec = saved(wsPlayer, cfg)
      editors.load(wsPlayer, rec ? rec.state : sample(cfg, 'teleop'))
      wsBase = editors.program(wsPlayer)
    }
    wsCfg = cfg
  }
  let pickMsg: { text: string; ok: boolean } | null = null
  const wsBar = createWorkshopBar((p) => wsControls[p], {
    setPlayer: (p) => void (wsReturn ? tourWorkshop(p) : go('workshop', { player: p })),
    save() {
      const state = editors.program(wsPlayer)
      const r = saveVerified(store, wsPlayer, cfgOf(wsPlayer), state)
      if (r.ok) {
        wsBase = state
        drafts.drop(wsPlayer, cfgOf(wsPlayer))
      }
      wsBar.message(r.text, r.ok)
      showWorkshop()
      // Mở từ Pit: lưu được thì quay lại Pit, trận sau chạy bản vừa lưu.
      if (r.ok && wsReturn === 'tournament') {
        tourNote = { text: `${r.text} — trận sau robot của ${names[wsPlayer]} chạy bản này`, ok: true }
        void go('tournament')
      }
    },
    back: () => void go('tournament'),
    reset() {
      const r = resetVerified(store, wsPlayer, cfgOf(wsPlayer))
      if (r.ok) {
        drafts.drop(wsPlayer, cfgOf(wsPlayer))
        editors.load(wsPlayer, sample(cfgOf(wsPlayer), 'teleop'))
        wsBase = editors.program(wsPlayer)
      }
      wsBar.message(r.text, r.ok)
      showWorkshop()
    },
    download: () => editors.download(wsPlayer),
  })
  shell.side.blocks.prepend(wsBar.el)
  let shownDirty = false
  const showWorkshop = () => {
    shownDirty = wsDirty()
    wsBar.show({
      player: wsPlayer, players: players(), names, label: shownDirty ? 'Chưa lưu' : programText(saved(wsPlayer), true), tournament: wsReturn === 'tournament',
      warn: oldWarn(wsPlayer, cfgOf(wsPlayer)),
    })
  }
  // Nhãn Xưởng đổi "Chưa lưu" ⇄ "Của em vN / Mặc định" khi vùng khối đổi (chờ 200 ms, chỉ vẽ lại khi trạng thái đổi).
  let dirtyTimer = 0
  editors.onChange(() => {
    if (screen !== 'workshop') return
    clearTimeout(dirtyTimer)
    dirtyTimer = window.setTimeout(() => {
      if (screen === 'workshop' && wsDirty() !== shownDirty) showWorkshop()
    }, 200)
  })

  // Đổi robot / đế / cơ cấu (Trước trận, ⚙, Xưởng): nhớ vào cài đặt; ở trận / Xưởng nạp chương trình của robot mới.
  editors.onConfig((p, cfg) => {
    if (p === 0) settings.robot = cfg
    else settings.robot2 = cfg
    saveSettings()
    showTabs()
    if (isMatch()) {
      editors.load(p, programFor(p as Player))
      void restart()
    } else if (screen === 'tournament') {
      if (tScreen.view === 'register') showTour()
    } else if (screen === 'workshop' && p === wsPlayer) {
      captureDraft() // giữ bản đang sửa của robot cũ (wsCfg) trước khi nạp chương trình của robot mới
      loadWorkshop()
      wsBar.message(null)
      showWorkshop()
      void restart()
    }
  })

  // ---------- Nhiệm vụ con rùa (màn ②) ----------
  const missionHud = createMissionHud(stage, { grade: () => pressMission(), list: () => (thiLai ? thiXong() : void go(thiCua(mission) ? 'thi' : 'missions')) })
  /** Robot ghế 0 và trận của phiên `g` nhìn từ lần chạy nhiệm vụ. */
  const viewOf = (g: GameSession): RunView => ({
    get pose() {
      return g.robots[0].pose
    },
    get ports() {
      return g.ports[0] ?? NEUTRAL
    },
    get events() {
      return g.match.events
    },
    get climb() {
      const c = g.robots[0].climbLevel
      return c.bar === g.robots[0].alliance ? c.level : 'none'
    },
    footprint: () => g.robots[0].footprint(),
    tally: () => g.match.tally(),
  })
  let missionView: RunView | null = null
  const showSide = () => {
    if (thiCua(mission)) return thiSide() // Thi nhiệm vụ: danh sách là các nhiệm vụ của đề
    if (mission) renderSideList(shell.side.missions, missionCards(store), mission.id, (id) => void go('mission', { id }))
  }
  /** Phiên nhiệm vụ mới vừa dựng (vào màn, ▶, Về chỗ cũ): chưa có lần chạy, vệt xoá, mục tiêu chưa tích. */
  const missionReady = () => {
    if (!mission) return
    mrun = null
    scene.trail(null)
    missionView = viewOf(game)
    game.onStep = thiLai && mission === thiLai.mission ? thiLaiStep : missionStep // lượt lái thi: chấm theo việc
    missionHud.hideResult()
    missionHud.goals(pendingGoals(mission), null)
  }
  /** ▶ ở màn ②: robot về chỗ xuất phát, vệt xoá, rồi chạy chương trình đang có trên vùng khối. */
  const startMission = async () => {
    if (!mission) return
    if (thiCua(mission) && !thiChoChay(mission)) return // thi: đang lái / hết giờ ⇒ không chạy; ghi lúc ▶
    await restart()
    if (screen !== 'mission' || !mission || !missionView) return
    const program = editors.program(0)
    mEmptyLoop = loopEmpty(program)
    mrun = new MissionRun(mission, program, missionView)
    editors.run(0)
  }
  /** Mỗi bước vật lý của phiên nhiệm vụ: ghi vệt, xét lúc chấm (R57/R59/R95). */
  const missionStep = (g: GameSession) => {
    if (g !== game || !mission || !mrun || mrun.done || !missionView) return
    const link = editors.link(0)
    const waiting = mission.kind === 'program' && restWaits(editors.blockType(0, link.block), link.phase, mEmptyLoop)
    if (mrun.step(missionView, PHYSICS_DT, waiting)) finishMission()
  }
  /** Chương trình của nhiệm vụ dừng vì lỗi (chia cho 0…): chấm ngay, không đạt — robot đứng yên vì lỗi không được sao. */
  editors.onError((i, msg) => {
    if (i !== 0 || screen !== 'mission' || !mission || mission.kind === 'drive' || !mrun || mrun.done || !missionView) return
    mrun.fail(missionView, msg)
    finishMission()
  })
  /** Bấm Chấm / Dừng giữa lần chạy: chấm ngay. */
  const pressMission = () => {
    if (screen !== 'mission' || !mission) return
    if (thiLai && mission === thiLai.mission) return thiXong() // lượt lái: Chấm = "Xong lượt"
    if (mrun && !mrun.done && missionView) {
      mrun.press(missionView)
      finishMission()
    } else if (!mrun) missionHud.goals(pendingGoals(mission), mission.kind === 'drive' ? 'Bấm ▶, lái robot, rồi bấm Chấm.' : 'Bấm ▶ để chạy trước đã.')
  }
  const nextOf = (m: Mission) => MISSIONS[MISSIONS.indexOf(m) + 1] ?? null
  /** Lưu kết quả (sao tốt nhất không giảm), hiện màn sao. */
  const showGraded = (m: Mission, r: ReturnType<typeof grade>, program: object | null) => {
    if (thiCua(m)) return thiKetQua(m, r) // thi: xếp vào hàng gửi, không lưu tiến độ học
    const prev = store.mission(m.id)
    const next = mergeProgress(prev, r, program)
    const saved = saveMissionVerified(store, m.id, next)
    if (saved.ok) {
      profile.stars = totalStars(store)
      store.saveProfile(profile)
    }
    if (r.done) sound.ting()
    const after = nextOf(m)
    missionHud.result(r, saved.ok ? next.stars : prev.stars, saved.ok ? { ok: true, text: 'Đã lưu tiến độ' } : saved, {
      retry: () => (m.kind === 'match' ? void go('mission', { id: m.id }) : void startMission()),
      list: () => void go('missions'),
      next: after ? () => void go('mission', { id: after.id }) : undefined,
    })
  }
  const finishMission = () => {
    if (!mission || !mrun?.result) return
    editors.stop(0)
    missionHud.goals(mrun.result.goals, mrun.result.hint)
    showGraded(mission, mrun.result, editors.program(0))
    showSide()
  }
  /** Nhiệm vụ trận: chấm khi hết giờ trên điểm và nhật ký của trận. */
  const finishMatchMission = (m: Mission) => {
    const seat = Math.max(0, playerSeat(modes, 0))
    const r = grade(m, {
      start: m.start, end: game.robots[seat].pose, trail: { distance: 0, turned: 0, time: 0 }, touchedMountain: false,
      events: [...game.match.events], tally: game.match.tally(), program: null,
    })
    showGraded(m, r, store.mission(m.id).program)
  }
  // Chương trình đang làm của nhiệm vụ: lưu sau khi vùng khối thôi đổi 1 s (đọc lại để chắc đã lưu). Lưu theo nhiệm vụ
  // mà vùng khối đang giữ chương trình (`wsMission`, đặt lúc nạp) — không theo `mission`, vì `go` đổi `mission` trước
  // khi vào màn mới; chuyển nhanh sang nhiệm vụ khác trong 1 s thì lưu ngay cho nhiệm vụ cũ.
  let mSaveTimer = 0
  let mSaveId: string | null = null
  let wsMission: string | null = null
  const saveMissionProgram = () => {
    clearTimeout(mSaveTimer)
    mSaveTimer = 0
    const id = mSaveId
    mSaveId = null
    if (!id || id !== wsMission) return
    const prev = store.mission(id)
    const program = editors.program(0)
    if (sameProgram(prev.program, program)) return
    const r = saveMissionVerified(store, id, { ...prev, program })
    missionHud.note(r.ok ? null : 'Không lưu được chương trình — trình duyệt đang chặn bộ nhớ. Tải .tb về máy để giữ.')
  }
  /** Lưu ngay nếu còn bản chờ lưu (rời nhiệm vụ / đổi nhiệm vụ). */
  const flushMissionProgram = () => {
    if (mSaveTimer) saveMissionProgram()
  }
  editors.onChange(() => {
    if (screen !== 'mission' || !wsMission) return
    clearTimeout(mSaveTimer)
    mSaveId = wsMission
    mSaveTimer = window.setTimeout(saveMissionProgram, MISSION_SAVE_MS)
  })

  // ---------- ⚙ ----------
  const stControls = PLAYERS.map((p) => configControls(() => cfgOf(p), (cfg) => editors.setConfig(p, cfg)))
  const reopen = () => popover.open(settingsCtx())
  /** "Của em v2" (một bạn) hoặc "Của em (Bạn 1 v2 · Bạn 2 chưa lưu)"; null khi không bạn nào có bản lưu. */
  const mineText = (): string | null => {
    const ps = PLAYERS.slice(0, players())
    const vs = ps.map((p) => saved(p)?.version ?? null)
    if (vs.every((v) => v === null)) return null
    if (ps.length === 1) return `Của em v${vs[0]}`
    return `Của em (${ps.map((p, k) => `${names[p]} ${vs[k] === null ? 'chưa lưu' : `v${vs[k]}`}`).join(' · ')})`
  }
  const settingsCtx = (): SettingsCtx => ({
    screen,
    camera: cam === 'orbit' ? 'field' : cam,
    setCamera,
    quality: q,
    setQuality: (v) => {
      q = v
      scene.quality(v)
      settings.quality = v
      saveSettings()
    },
    sound: settings.sound,
    setSound: (v) => ((settings.sound = v), saveSettings()),
    layout2p: players() === 2,
    pads: (() => {
      const { status, ids } = seats.read()
      const su = seats.setup
      return {
        lines: [padLine(status[0], ids[0], 1), padLine(status[1], ids[1], 2)],
        ready: status.filter(padUsable).length,
        seats: [0, 1].map((i) => ({ present: status[i] !== 'none' && status[i] !== 'lost', custom: status[i] === 'custom' })),
        setup: su && su.wizard.current ? { n: su.seat + 1, step: su.wizard.index, count: SETUP_ORDER.length, text: SETUP_TEXT[su.wizard.current] } : null,
        startSetup: (seat) => ((seats.setup = { seat, wizard: new PadSetup() }), reopen()),
        skipStep: () => {
          seats.setup?.wizard.skip()
          finishPadSetup()
          reopen()
        },
        cancelSetup: () => ((seats.setup = null), reopen()),
        resetPad: (seat) => {
          const id = seats.read().ids[seat]
          if (id) seats.store.set(id, null)
          reopen()
        },
        swapPads: () => (seats.swap(), reopen()),
      }
    })(),
    layoutLocked: nbGiuSoBan(screen) ? 'Giải nội bộ: số bạn theo trận' : tourLocksLayout() ? TOUR_LAYOUT_LOCKED : undefined,
    setLayout2p: (v) => {
      // Giải đấu: số bạn (bố cục bàn phím) chốt lúc ghi danh — đổi giữa giải thì trận ghi với tay lái sai.
      if (tourLocksLayout()) return reopen()
      settings.layout2p = v
      saveSettings()
      makePads()
      // Trận / Xưởng dựng lại theo số bạn mới (đổi màn đóng ⚙ ⇒ mở lại sau khi dựng xong).
      if (isMatch()) void go(screen).then(reopen)
      else if (screen === 'workshop') void go('workshop', { player: v ? wsPlayer : 0 }).then(reopen)
      else (showTabs(), reopen())
    },
    teacher: settings.teacher,
    setTeacher: (v) => {
      settings.teacher = v
      saveSettings()
      applyChrome(screen)
      reopen()
    },
    names,
    cfg: cfgOf,
    match: isMatch()
      ? {
          practice: screen === 'practice',
          setPractice: (v) => void go(v ? 'practice' : 'match').then(reopen),
          robots: PLAYERS.slice(0, players()).map((p) => ({ label: players() === 2 ? `Robot của ${names[p]}` : 'Robot của em', ...stControls[p] })),
          alliance: settings.alliance,
          setAlliance: (a) => ((settings.alliance = a), saveSettings(), void go(screen).then(reopen)),
          skill: settings.skill,
          setSkill: (s) => ((settings.skill = s), saveSettings(), void go(screen).then(reopen)),
          runMine,
          saved: mineText(),
          setRunMine: (v) => {
            // Không về ghế mặc định: chỉ nạp lại chương trình của các bạn đang lái rồi dựng lại trận.
            runMine = v
            for (const p of PLAYERS) if (playerSeat(modes, p) >= 0) editors.load(p, programFor(p))
            void restart().then(reopen)
          },
          speeds: SPEEDS,
          speed: speedNow,
          locked: () => editors.anyActive() || !!thiLai,
          setSpeed: (s) => void setSpeed(s),
          seats: {
            modes,
            labels: [0, 1, 2, 3].map((i) => `Robot ${i + 1} · ${ALLIANCE_SEAT[i]}`),
            options: seatOptions(names, players()),
            set: (i, m) => {
              setMode(i, m)
              reopen() // ô chọn ghế khác có thể đã đổi (mỗi bạn một ghế — assignSeat)
            },
          },
        }
      : undefined,
  })
  shell.onSettings(() => popover.toggle(settingsCtx()))

  // ---------- Đổi màn ----------
  /** Màn chơi gọn; Xưởng / nhiệm vụ, hoặc Chế độ giáo viên ở màn có khối, thì đủ vỏ lập trình. */
  const applyChrome = (s: Screen) => {
    const c = chrome(s)
    const dev = c.dev || (settings.teacher && c.activity.length > 0)
    shell.chromeMode(dev ? 'dev' : 'game', s !== 'home')
  }
  /** Phần giao diện của màn (không dựng lại phiên). */
  const enter = (next: Screen, arg?: GoArg) => {
    captureDraft() // rời Xưởng (kể cả đổi bạn): giữ bản đang sửa
    flushMissionProgram() // rời / đổi nhiệm vụ: lưu ngay bản đang làm cho đúng nhiệm vụ đó
    thiRoi(next) // thi: lưu chương trình nhiệm vụ đề; rời lượt lái ⇒ lượt kết thúc
    wsMission = null
    popover.close()
    home.hide()
    pick.hide()
    rules.hide()
    gallery.hide()
    tScreen.hide()
    lanScreen.hide()
    btcScreen.hide()
    giaiHostScreen.hide()
    giaiHostScreen.dongXacNhan()
    thiScreen.hide()
    nbScreen.hide()
    coCauScreen.hide()
    nbThuPhim = false
    // Trận Giải nội bộ chỉ sống qua phòng LAN / trận của nó; rời đi chỗ khác (Về màn chính, Thoát) ⇒ trận chưa thi.
    if (next !== 'lan' && next !== 'lanmatch' && next !== 'nbmatch') nbTran = null
    if (next !== 'giaiHost' && next !== 'noiBo') nbChoDangNhap = null
    if (next !== 'lan' && next !== 'lanmatch' && lan) closeLan(null)
    if (next !== 'lan' && next !== 'lanmatch' && next !== 'giaiHost') giaiTran = null
    if (next !== 'lan' && next !== 'lanmatch' && netOnline) {
      netOnline = null
      lanChoose.rooms = []
      lanChoose.addr = ''
    }
    missionList.hide()
    if (next !== 'mission') missionHud.hide()
    mrun = null
    scene.trail(null) // vệt chỉ có ở màn ②, vẽ lại từ khung sau
    const prevScreen = screen
    screen = next
    // Rời màn giải (R132): bàn phím về đúng số bạn em chọn ở ⚙ (giải chỉ áp số bạn của nó khi đang ở màn giải).
    const tourScreen = next === 'tournament' || next === 'tmatch' || next === 'treplay' || (next === 'workshop' && arg?.returnTo === 'tournament') || nbGiuSoBan(next)
    if (!tourScreen && tourLayout !== null) {
      const before = players()
      tourLayout = null
      if (players() !== before) makePads()
    }
    const c = chrome(next)
    applyChrome(next)
    shell.activity(c.activity)
    shell.runbarVisible(c.runbar)
    board.visible(c.scoreboard)
    board.hideResult()
    board.clearFx()
    feed.clear()
    feedView.visible(c.scoreboard)
    cards.visible(isMatch() || next === 'workshop' || next === 'tmatch' || next === 'lanmatch' || next === 'nbmatch')
    lanBadge.hidden = next !== 'lanmatch'
    // Xem nhanh chạy ×40 (không có chương trình nào nên R24 không khoá); rời Xem nhanh về ×1.
    if (next === 'treplay') requested = 40
    else if (prevScreen === 'treplay') requested = 1
    if (next !== 'tournament') tourNote = null
    keypads.forEach((k) => k.releaseAll())
    editors.stopAll()
    if (isMatch()) {
      modes = defaultSeats(settings.alliance, matchMission ? 'easy' : settings.skill, players())
      clearFollowers()
      for (const p of PLAYERS) if (playerSeat(modes, p) >= 0) editors.load(p, programFor(p))
    } else clearFollowers()
    if (next === 'tmatch') for (const p of PLAYERS) if (tourSeat(p) >= 0) editors.load(p, tourProgram(p))
    if (next === 'lanmatch' || next === 'nbmatch') for (const p of PLAYERS) if (seatOfPlayer(p) >= 0) editors.load(p, programFor(p))
    // Nhiệm vụ: hộp công cụ của nhiệm vụ; màn khác: hộp công cụ đầy đủ.
    editors.setToolbox(0, next === 'mission' && mission ? mission.toolbox : TOOLBOX)
    if (next === 'mission' && mission) {
      // Thi: chương trình của em cho nhiệm vụ đề (lượt lái: thẻ 0 khóa bằng TeleOp mẫu), không lưu tiến độ học.
      const laThi = thiCua(mission)
      const prog = laThi ? thiNap(mission) : store.mission(mission.id)
      if (!editors.locked(0)) editors.load(0, prog.program ?? mission.starter ?? sample(mission.robot, 'teleop'))
      wsMission = laThi ? null : mission.id
      editors.show(0)
      wsBar.hide()
      shell.open('blocks')
      missionHud.show(mission, prog.stars)
    } else if (next === 'workshop') {
      wsReturn = arg?.returnTo ?? null
      wsPlayer = players() === 2 ? (arg?.player ?? 0) : 0
      loadWorkshop()
      editors.show(wsPlayer)
      wsBar.message(null)
      showWorkshop()
      shell.open('blocks')
    } else {
      wsBar.hide()
      shell.open(null)
    }
    showTabs()
    if (next === 'workshop' || isMatch()) editors.show(next === 'workshop' ? wsPlayer : 0)
    if (next === 'tmatch') editors.show(Math.max(0, PLAYERS.findIndex((p) => tourSeat(p) >= 0)))
    if (next === 'lanmatch') editors.show(0)
    if (next === 'nbmatch') editors.show(Math.max(0, PLAYERS.findIndex((p) => seatOfPlayer(p) >= 0)))
    cam = defaultCamera(next, players())
  }
  /** Sau khi phiên mới đã dựng: hiện màn phủ (màn chính / màn chờ). */
  const shown = (next: Screen) => {
    scene.camera(cam, mySeat())
    if (next === 'home') home.show(homeInfo())
    else if (next === 'rules') rules.show()
    else if (next === 'robots') gallery.show(cfgOf(0))
    else if (next === 'missions') missionList.show(missionCards(store))
    else if (next === 'mission') showSide()
    else if (next === 'tournament') showTour(tourCorrupt ? 'corrupt' : !tour ? 'register' : nextMatch(tour) === null ? 'podium' : 'pit')
    else if (next === 'lan') showLan()
    else if (next === 'btc') void btcScreen.show()
    else if (next === 'giaiHost') void moGiai()
    else if (next === 'thi') void moThi()
    else if (next === 'noiBo') nbHien()
    else if (next === 'coCau') coCauScreen.show()
  }
  let going = Promise.resolve()
  /** Đổi màn; 'mission' cần `arg.id` (thiếu ⇒ nhiệm vụ vừa làm). Nhiệm vụ trận (12) mở màn Trận lẻ, robot máy mức Dễ. */
  const go = (next: Screen, arg?: GoArg): Promise<void> => {
    going = going
      .then(async () => {
        flushMissionProgram() // trước khi `mission` đổi sang nhiệm vụ mới
        let to = next
        // Dựng lại Trận lẻ đang chơi nhiệm vụ trận (⚙ đổi liên minh…) thì vẫn là nhiệm vụ đó; vào Trận lẻ khác thì không.
        let mm = next === 'match' && screen === 'match' ? matchMission : null
        if (next === 'mission') {
          const m = thiTim(arg?.id) ?? MISSIONS.find((x) => x.id === arg?.id) ?? mission ?? MISSIONS[0]
          if (m.kind === 'match') ((to = 'match'), (mm = m))
          else mission = m
        }
        matchMission = mm
        enter(to, arg)
        await restart()
        shown(to)
      })
      .catch((e) => console.error('Không đổi màn được:', e))
    return going
  }

  // ---------- Giải đấu: các màn phủ sân, trận máy chạy ngầm, ghi kết quả ----------
  const tourPlayers = (t: TournamentState): 1 | 2 => (t.entrants.filter((e) => e.kind === 'player').length === 2 ? 2 : 1)
  /**
   * Số bạn của giải ⇒ bàn phím một bạn (solo) / chia đôi (left / right), như ⚙ › Hai bạn chơi — chỉ trong lúc ở màn
   * của giải, không lưu vào cài đặt của em (R132; enter() trả lại khi rời màn giải).
   */
  const setPlayersCount = (n: 1 | 2) => {
    const before = players()
    tourLayout = n
    if (players() === before) return
    makePads()
    showTabs()
  }
  /** Tên tay cầm gọn: bỏ phần "(Vendor: … Product: …)" / "(STANDARD GAMEPAD …)" của trình duyệt. */
  const padName = (id: string | null | undefined) => (id ?? '').replace(/\s*\(.*\)\s*$/, '').replace(/^[0-9a-f]+-[0-9a-f]+-/i, '').trim()
  const padLine = (st: SeatStatus | undefined, id: string | null | undefined, n: number) =>
    st === 'ok' || st === 'custom' || st === 'guessed'
      ? `Tay ${n}: đã nhận${padName(id) ? ` — ${padName(id)}` : ''}${st === 'custom' ? ' · nút đã cài' : st === 'guessed' ? ' · nút đang đoán' : ''}`
      : st === 'nonstandard'
        ? `Tay ${n}: chưa đoán được nút — bấm Cài nút`
        : st === 'lost'
          ? `Tay ${n}: vừa rút ra`
          : `Tay ${n}: chưa thấy — cắm rồi thì bấm một nút trên tay (bàn phím vẫn lái được)`
  const padText = (st: SeatStatus | undefined, n: number) =>
    padUsable(st) ? `Tay PS2 thứ ${n}: đã nhận` : st === 'nonstandard' ? `Tay thứ ${n} chưa đoán được nút — ⚙ › Cài nút` : `Chưa thấy tay thứ ${n} — cắm rồi bấm một nút trên tay (hoặc dùng bàn phím)`
  const pitView = (t: TournamentState): PitView => ({
    state: t,
    rows: standingRows(t, (e) => tourLabel(e.player ?? 0)),
    next: nextMatch(t),
    busy: machineBusy,
    notes: [
      ...(tourSaveFailed ? [{ text: SAVE_TOUR_FAILED, ok: false }] : []),
      ...(machineError ? [{ text: `Không chơi được trận máy: ${machineError}`, ok: false, retry: { label: 'Thử lại', run: retryMachines } }] : []),
      ...(tourNote ? [tourNote] : []),
      ...t.entrants.flatMap((e) => {
        const w = e.kind === 'player' ? oldWarn(e.player ?? 0, e.robot) : null
        return w ? [{ text: `${e.name}: ${w}`, ok: false }] : []
      }),
    ],
    players: t.entrants.flatMap((e) => (e.kind === 'player' ? [{ player: e.player ?? 0, name: e.name }] : [])),
  })
  /** Vẽ màn giải đấu `v` (mặc định: màn đang hiện). Chỉ khi đang ở màn 'tournament'. */
  const showTour = (v = tScreen.view ?? 'register') => {
    if (screen !== 'tournament') return
    // Ghi danh, Thử phím: chưa có giải (bốc thăm mới tạo); các màn khác cần giải.
    if (!tour && v !== 'corrupt' && v !== 'keytest') v = 'register'
    if (tour && isOldRules(tour) && v !== 'register' && v !== 'keytest' && v !== 'corrupt') v = 'old'
    if (tour && v === 'pit' && nextMatch(tour) === null) v = 'podium'
    setPlayersCount(tour ? tourPlayers(tour) : reg.players)
    if (v === 'register')
      tScreen.register({ players: reg.players, perTeam: reg.perTeam, names, cfg: cfgOf, program: (p) => programText(saved(p)), warn: (p) => oldWarn(p, cfgOf(p)), controls: (p) => tControls[p] })
    else if (v === 'keytest') {
      const st = seats.read().status
      tScreen.keytest(names, [padText(st[0], 1), padText(st[1], 2)])
    } else if (v === 'corrupt') tScreen.corrupt()
    else if (v === 'old') tScreen.old()
    else if (tour && v === 'schedule') tScreen.schedule(tour)
    else if (tour && v === 'podium') tScreen.podium(tour, standingRows(tour, (e) => tourLabel(e.player ?? 0)))
    else if (tour) {
      tScreen.pit(pitView(tour))
      runMachines()
    }
  }
  /** Bốc thăm: giải mới từ phần ghi danh (robot của từng bạn lúc này), lưu ngay (đọc lại để chắc). */
  const drawTour = () => {
    tourToken++
    machineError = null
    const seed = tourSeed ?? Math.floor(Math.random() * 2147483646) + 1
    tour = newTournament({ names, cfgs: [cfgOf(0), cfgOf(1)], players: reg.players, perTeam: reg.perTeam, seed })
    tourCorrupt = false
    tourSaveFailed = !saveTournamentVerified(store, tour)
    showTour('schedule')
  }
  /** Robot của bạn p về đúng robot đã ghi danh (Trận lẻ có thể đã đổi robot). */
  const tourRobot = (p: Player) => {
    const e = tourEntrant(p)
    if (e && JSON.stringify(cfgOf(p)) !== JSON.stringify(e.robot)) editors.setConfig(p, e.robot)
  }
  const tourWorkshop = (p: Player) => {
    if (!tourEntrant(p)) return
    tourRobot(p)
    return go('workshop', { player: p, returnTo: 'tournament' })
  }
  /** Vào trận kế tiếp của giải (trận có người chơi; trận máy trước đó đã chạy xong). */
  const playTour = () => {
    if (!tour || machineBusy || isOldRules(tour)) return
    const i = nextMatch(tour)
    if (i === null || !playersIn(tour, i).length) return
    for (const x of playersIn(tour, i)) tourRobot(x.player)
    tourIndex = i
    return go('tmatch')
  }
  /** Ghi kết quả trận i, lưu (đọc lại), chạy tiếp các trận máy, vẽ lại màn giải. */
  const commitTour = (i: number, p: Played) => {
    if (!tour || isOldRules(tour) || tour.results[i] !== null) return
    tour = record(tour, i, p)
    tourSaveFailed = !saveTournamentVerified(store, tour)
    runMachines()
    showTour()
  }
  /** Hết giờ trận giải có người chơi: ghi điểm đội + phạt theo ghế (như trận máy ngầm). Trận dở không bao giờ ghi. */
  const finishTourMatch = (m: GameSession['match']) => {
    if (!tour || game === replacing || m !== game.match || m.phase !== 'end' || nextMatch(tour) !== tourIndex) return
    const r = m.result()
    const teams = r.teams.map((t, k) => ({ score: t.score, penalty: penaltyPoints(m.pens[k], r.score.total) }))
    commitTour(tourIndex, played(seatIds(tour.schedule[tourIndex]), teams, r.score.total, r.score.multPct))
  }
  /** Trận máy lỗi (không dựng được sân…): báo ở Pit kèm "Thử lại" (R133), không tự chạy lại vòng vòng. */
  let machineError: string | null = null
  const retryMachines = () => {
    machineError = null
    runMachines()
    showTour()
  }
  /** Chạy ngầm các trận toàn máy từ trận kế tiếp (từng lát, sân / nút vẫn mượt) và ghi ngay khi xong. */
  const runMachines = () => {
    if (machineRun || machineError !== null || !tour || isOldRules(tour) || !pendingMachines(tour).length) return
    const token = tourToken
    machineRun = true
    void (async () => {
      try {
        for (;;) {
          const t = tour
          if (!t || token !== tourToken) return
          const i = pendingMachines(t)[0]
          if (i === undefined) return
          machineBusy = `Đang chơi các trận máy… (trận ${i + 1}/${t.schedule.length})`
          showTour()
          const es = seatIds(t.schedule[i]).map((id) => t.entrants.find((e) => e.id === id)!)
          const r = await playAgents({ cfgs: es.map((e) => e.robot), skills: es.map((e) => e.skill ?? 'medium'), teams: es.map((e) => e.name), seed: matchSeed(t, i), sliceMs: MACHINE_SLICE_MS })
          if (!tour || token !== tourToken) return
          commitTour(i, played(seatIds(t.schedule[i]), r.teams, r.match, r.multPct))
        }
      } catch (e) {
        machineError = e instanceof Error ? e.message : String(e)
      } finally {
        machineRun = false
        machineBusy = null
        showTour()
      }
    })()
  }

  // ---------- Thi qua mạng LAN (spec 2026-11-18-fanroc-lan-design.md) ----------
  const lanRaw = lanNetBackend(lanBackend())
  /** Đang ở Thi online (trạm chuyển trên máy chủ) thay cho LAN; null = LAN. */
  let netOnline: NetBackend | null = null
  const lanNet = (): NetBackend => netOnline ?? lanRaw
  /** `?duong=turn` chỉ đi Cloudflare, `?duong=tram` chỉ qua máy chủ TiFa: để kiểm từng đường. */
  const epDuong = () => {
    const d = new URLSearchParams(location.search).get('duong')
    return d === 'turn' || d === 'tram' ? d : null
  }
  /** Phòng đang mở (máy chủ / máy khách); null = chưa vào phòng (màn chọn Tạo / Vào phòng). */
  type Lan = {
    role: Role
    room: HostRoom | GuestRoom
    /** Đường nối đã tạo phòng (LAN hoặc online) — đóng phòng gọi đúng đường này. */
    net: NetBackend
    /** Mở lại đường truyền (máy khách nối lại bằng hàm này). */
    open: () => Promise<Transport>
    addrs: string[]
    host: TeamInfo | null
    guest: TeamInfo | null
    /** Máy chủ: nhịp gửi ảnh chụp. Máy khách: ảnh chụp đã nhận, làm mượt trước khi vẽ. Dựng lại mỗi trận. */
    sender: SnapshotSender
    smooth: SnapshotSmoother
    unpack: Unpacker
  }
  let lan: Lan | null = null
  /** Nhật ký mạng của trận hai máy gần nhất (R222), còn tới trận sau; `luu`: lời báo sau khi lưu. */
  let nhatKy: { k: NhatKyMang; vai: 'chu' | 'khach'; seed: number; luu: string } | null = null
  let mayAt = 0
  const luuNhatKy = async (): Promise<string> => {
    const n = nhatKy
    if (!n) return ''
    try {
      const may = { app: tauriConf.version, desktop: tauriInvoke() !== null, heMay: navigator.userAgent, nhanCpu: navigator.hardwareConcurrency, doHoa: scene.gpu(), manHinh: `${innerWidth}x${innerHeight} @${devicePixelRatio}` }
      n.luu = `Đã lưu: ${await btcBackend().saveFile(tenTep(n.vai, new Date()), n.k.tep(may))}`
    } catch (e) {
      n.luu = `Không lưu được: ${e instanceof Error ? e.message : String(e)}`
    }
    return n.luu
  }
  const lanChoose = { rooms: [] as LanRoom[], addr: '', note: null as string | null, busy: false }
  let lanRoomsAt = 0
  const lanInfo = (role: Role): TeamInfo => {
    const second = role === 'host' ? 2 : 3
    // Trận giải đấu ảo ở máy Host: hai ghế Đỏ mang tên hai đội Đỏ của trận theo lịch bảng.
    const g = role === 'host' ? giaiTran : null
    // Trận Giải nội bộ qua LAN ở máy Host: hai ghế Đỏ mang tên theo lịch (ghế thật, sau khi dồn bạn có mặt lên ô đầu).
    const nb = role === 'host' && nbTran?.tren === 'lan' ? nbHienTai() : null
    const nbTen = nb ? ([nbTenGhe(nb.g, nb.t, nb.coMat, 0, 'lan'), nbTenGhe(nb.g, nb.t, nb.coMat, 2, 'lan')] as const) : null
    return { ...teamInfo({
      names: g ? [g.ten[0], g.ten[2]] : nbTen ?? names,
      players: players(),
      robots: [cfgOf(0), players() === 2 ? cfgOf(1) : lineupConfig(second)],
      skill: settings.skill,
      machine: g ? g.ten[2] : nbTen ? nbTen[1] : TEAMS[second],
      app: tauriConf.version,
    }), muot: true }
  }
  const lanView = (): LanView => {
    if (!lan) return { kind: 'choose', desktop: lanNet().desktop, rooms: lanChoose.rooms, addr: lanChoose.addr, note: lanChoose.note, busy: lanChoose.busy, online: lanNet().online, nhatKy: nhatKy?.luu ?? null }
    const r = lan.room
    const host = r instanceof HostRoom
    const chan = host ? nbChanSoBan(r) : null
    // Trận Giải nội bộ: phòng chờ máy Host hiện tên theo lịch cả hai ghế Xanh (chỉ phần hiện; thư gửi máy trạm không đổi).
    const nbL = host && nbTran?.tren === 'lan' ? nbHienTai() : null
    const guest = host && r.guest && nbL ? { ...r.guest, team: nbTenGhe(nbL.g, nbL.t, nbL.coMat, 1, 'lan'), team2: nbTenGhe(nbL.g, nbL.t, nbL.coMat, 3, 'lan') } : host ? r.guest : r.info
    return {
      kind: 'lobby',
      role: lan.role,
      stage: r.stage,
      host: host ? r.info : r.host,
      guest,
      ready: r.ready,
      addrs: lan.addrs,
      note: chan ?? r.note,
      rtt: host ? (r.guestOnline ? r.rtt : null) : r.stage === 'waiting' ? null : r.rtt,
      online: lan.net.online,
      nhatKy: nhatKy?.luu ?? null,
      ...(chan ? { khoa: true } : {}),
    }
  }
  const showLan = () => {
    if (screen === 'lan') lanScreen.show(lanView())
  }
  /** Rời phòng (Về màn chính, Rời phòng, phòng đóng): báo bên kia, tắt hub / ống nối. */
  const closeLan = (note: string | null) => {
    const L = lan
    lan = null
    lanChoose.note = note
    lanChoose.busy = false
    if (!L) return
    // Phòng của trận Giải nội bộ đóng ⇒ trận đó thôi (phòng tạo sau đó là LAN thường), nhả khoá số bạn.
    if (nbTran?.tren === 'lan') {
      nbTran = null
      if (tourLayout !== null && !tourLocksLayout()) {
        tourLayout = null
        makePads()
        showTabs()
      }
    }
    if (L.room.stage !== 'closed') L.room.leave()
    void (L.role === 'host' ? L.net.stopHost() : L.net.leave()).catch(() => {})
  }
  const lanFail = (e: unknown) => {
    lanChoose.busy = false
    lanChoose.note = e instanceof Error ? e.message : String(e)
    showLan()
  }
  /** Tên phòng phát qua đèn hiệu: tên bạn 1; trận Giải nội bộ ⇒ «<tên giải> · Trận n» (spec 2026-12-25 §6.2). */
  let lanTenPhong: string | null = null
  const lanCreate = async (ten?: string) => {
    if (lan || lanChoose.busy) return
    lanChoose.busy = true
    lanChoose.note = null
    showLan()
    const net = lanNet()
    try {
      lanTenPhong = ten ?? nbTenPhong() ?? names[0]
      const { open, addrs } = await net.host(lanTenPhong)
      const room = new HostRoom(await open(), lanInfo('host'))
      const L: Lan = { role: 'host', room, net, open, addrs, host: room.info, guest: null, sender: new SnapshotSender(), smooth: new SnapshotSmoother(), unpack: new Unpacker() }
      room.onStart = (_seed, guest) => {
        L.guest = guest
        void go('lanmatch')
      }
      room.onChange = () => {
        nbGoSanSang(room) // Giải nội bộ: số bạn lệch ⇒ Host thôi Sẵn sàng (trận không bắt đầu được)
        showLan()
      }
      lan = L
      pulse.set(true)
      lanChoose.busy = false
      showLan()
    } catch (e) {
      void net.stopHost().catch(() => {})
      lanFail(new Error(`Không tạo được phòng: ${e instanceof Error ? e.message : String(e)}`))
    }
  }
  const lanJoin = async (addr: string) => {
    if (lan || lanChoose.busy) return
    const net = lanNet()
    if (net.desktop && !addr.trim()) return
    lanChoose.busy = true
    lanChoose.note = null
    lanChoose.addr = addr
    showLan()
    try {
      const open = await net.join(addr)
      const room = new GuestRoom(await open(), lanInfo('guest'))
      const L: Lan = { role: 'guest', room, net, open, addrs: [], host: null, guest: room.info, sender: new SnapshotSender(), smooth: new SnapshotSmoother(), unpack: new Unpacker() }
      room.onStart = (seed, host, guest) => {
        L.host = host
        L.guest = guest
        // Nối lại giữa trận: phiên gương cùng seed vẫn còn ⇒ báo đã sẵn, ảnh chụp chạy tiếp.
        if (screen === 'lanmatch' && game.seed === seed && game !== replacing) room.loaded()
        else void go('lanmatch')
      }
      room.onSnapshot = (b) => {
        nhatKy?.k.nhanAnh(performance.now())
        const s = L.unpack.read(b)
        if (s) L.smooth.push(s, performance.now() / 1000)
      }
      room.onReconnect = () => void open().then((t) => room.rejoin(t), () => room.rejoinFailed())
      room.onChange = showLan
      lan = L
      pulse.set(true)
      lanChoose.busy = false
      showLan()
    } catch (e) {
      void net.leave().catch(() => {})
      lanFail(new Error(`Không vào được phòng ${net.online ? chuanMa(addr) : `ở ${addr || 'máy này'}`}: ${e instanceof Error ? e.message : String(e)}`))
    }
  }
  /** Hết trận ⇒ Về phòng chờ (đấu lại cùng đối thủ: hai bên bấm Sẵn sàng lại). */
  const lanAgain = () => {
    if (lan?.room instanceof HostRoom) lan.room.again()
    void go('lan')
  }
  const lanScreen = createLanScreen(overlay, {
    create: () => void lanCreate(),
    join: (addr) => void lanJoin(addr),
    setAddr: (a) => void (lanChoose.addr = a),
    ready: (on) => {
      if (on && lan?.room instanceof HostRoom && nbChanSoBan(lan.room)) return showLan()
      lan?.room.setReady(on)
    },
    leave: () => {
      const nb = nbTran?.tren === 'lan'
      closeLan(null)
      // Phòng của một trận Giải nội bộ: rời phòng = bỏ trận, về màn giải.
      if (nb) return void go('noiBo')
      showLan()
    },
    home: () => void go('home'),
    luuNhatKy: () => void luuNhatKy().then(showLan),
    noiBo: () => {
      nbGiai = null
      nbLoi = null
      void go('noiBo')
    },
  })
  // ---------- Ban tổ chức: giải thật, trọng tài chấm bằng điện thoại (spec 2026-11-18-fanroc-btc-trong-tai-design.md) ----------
  const btcScreen = createBtcScreen(overlay, { home: () => void go('home'), tournament: () => void go('tournament'), sound })

  // ---------- Giải đấu ảo: máy Host của một cụm sân (spec 2026-12-19-tifa-giai-dau-ao-online-design.md) ----------
  // Chỉ máy Host đăng nhập (Bearer) và nói chuyện với máy chủ; máy các đội vào phòng LAN như thi LAN thường.
  const giaiKV = (() => {
    try { return globalThis.localStorage ?? null } catch { return null }
  })()
  const TOKEN_KEY = 'fanroc.giai.token'
  const giaiApi = new GiaiApi(mayChu(), (() => {
    try { return giaiKV?.getItem(TOKEN_KEY) ?? null } catch { return null }
  })())
  const hangCho = new HangCho(giaiKV)
  const gh = {
    buoc: 'dang-nhap' as 'dang-nhap' | 'chon' | 'bang',
    loi: null as string | null,
    busy: false,
    ten: '',
    ds: [] as GiaiTomTat[],
    giai: null as GiaiCongKhai | null,
    bangHost: [] as string[],
    nhan: {} as NhanBang,
    bangId: null as string | null,
  }
  /** Trận giải đang mở qua LAN ở máy Host; null = thi LAN thường. */
  let giaiTran: { giaiId: string; bangId: string; tran: TranDau; ten: [string, string, string, string]; lanThi: number } | null = null
  const giaiView = (): GiaiHostView => {
    if (gh.buoc === 'bang' && gh.giai) return { buoc: 'bang', giai: gh.giai, bangHost: gh.bangHost, nhan: gh.nhan, bangId: gh.bangId, cho: hangCho.ds(), loi: gh.loi, busy: gh.busy, ten: gh.ten }
    if (gh.buoc === 'chon') return { buoc: 'chon', ds: gh.ds, loi: gh.loi, busy: gh.busy, ten: gh.ten }
    return { buoc: 'dang-nhap', loi: gh.loi, busy: gh.busy, mayChu: giaiApi.base }
  }
  const showGiai = () => {
    if (screen === 'giaiHost') giaiHostScreen.show(giaiView())
  }
  const luuToken = (t: string | null) => {
    giaiApi.token = t
    try {
      if (t) giaiKV?.setItem(TOKEN_KEY, t)
      else giaiKV?.removeItem?.(TOKEN_KEY)
    } catch { /* bị chặn */ }
  }
  /** Chạy một việc gọi máy chủ: bận, lỗi hiện trên màn; hết phiên (401) ⇒ về đăng nhập. */
  const giaiViec = async (f: () => Promise<void>) => {
    gh.busy = true
    gh.loi = null
    showGiai()
    try {
      await f()
    } catch (e) {
      if (e instanceof LoiApi && e.status === 401) {
        luuToken(null)
        gh.buoc = 'dang-nhap'
      }
      gh.loi = e instanceof Error ? e.message : String(e)
    } finally {
      gh.busy = false
      showGiai()
    }
  }
  const taiGiai = async (id: string) => {
    const r = await giaiApi.cuaToi(id)
    gh.giai = r.giai
    gh.bangHost = r.bangHost
    gh.nhan = r.nhan ?? {}
    // Bảng mặc định: bảng máy này đang giữ; không có thì bảng đầu chưa ai nhận; cuối cùng bảng đầu.
    if (!gh.bangId || !r.bangHost.includes(gh.bangId)) {
      gh.bangId = r.bangHost.find((b) => gh.nhan[b] === 'may-nay') ?? r.bangHost.find((b) => !gh.nhan[b]) ?? r.bangHost[0] ?? null
    }
    gh.buoc = 'bang'
  }
  const dayHangCho = async () => {
    const r = await hangCho.day(giaiApi)
    if (r.bo.length) gh.loi = `Máy chủ không nhận: ${r.bo.join('; ')}`
    if (r.loi) {
      if (r.loi && /đăng nhập|phiên|máy khác/i.test(r.loi)) gh.loi = `${r.loi} — đăng nhập lại rồi bấm Gửi lại.`
      else gh.loi = `Chưa gửi được (${r.loi}). Kết quả vẫn được giữ trong máy.`
    }
  }
  const moGiai = async () => {
    if (!giaiApi.token) {
      // Bản web chạy ngay trên máy chủ đã qua cổng đăng nhập: dùng luôn phiên đó (đăng nhập lại sẽ đẩy chính máy này ra).
      const toi = giaiApi.base === location.origin ? await giaiApi.toi().catch(() => null) : null
      if (!toi) {
        gh.buoc = 'dang-nhap'
        return showGiai()
      }
      gh.ten = toi.username
    }
    await giaiViec(async () => {
      if (hangCho.ds().length) await dayHangCho()
      if (gh.giai) await taiGiai(gh.giai.id)
      else {
        // Đã đăng nhập ⇒ màn chọn (Thi online luôn có) dù danh sách giải chưa tải được.
        gh.buoc = 'chon'
        gh.ds = await giaiApi.danhSach()
      }
    })
  }
  const giaiHostScreen = createGiaiHost(overlay, {
    dangNhap: (u, p) =>
      void giaiViec(async () => {
        const r = await giaiApi.dangNhap(u.trim(), p, maMay(giaiKV))
        luuToken(r.token)
        gh.ten = r.username
        // Đăng nhập để «Lưu thành tích» Giải nội bộ: quay lại giải đó và gửi luôn.
        const nbId = nbChoDangNhap
        if (nbId) {
          nbChoDangNhap = null
          void go('noiBo').then(() => nbSauDangNhap(nbId))
          return
        }
        gh.buoc = 'chon'
        gh.ds = await giaiApi.danhSach()
      }),
    dangXuat: () => {
      luuToken(null)
      gh.buoc = 'dang-nhap'
      gh.giai = null
      gh.loi = null
      showGiai()
    },
    chonGiai: (id) => void giaiViec(() => taiGiai(id)),
    thiOnline: () => {
      giaiTran = null
      netOnline = onlineBackend({ base: giaiApi.base, token: giaiApi.token, direct: { only: epDuong() } })
      lanChoose.rooms = []
      lanChoose.addr = ''
      lanChoose.note = null
      lanRoomsAt = 0
      void go('lan')
    },
    veDanhSach: () =>
      void giaiViec(async () => {
        gh.giai = null
        gh.ds = await giaiApi.danhSach()
        gh.buoc = 'chon'
      }),
    chonBang: (id) => {
      gh.bangId = id
      const g = gh.giai
      // Bảng chưa máy nào nhận: chọn là nhận luôn (mỗi máy Host một bảng). Bảng máy khác giữ: màn hiện nút Nhận về máy này.
      if (g && !gh.nhan[id]) void giaiViec(async () => {
        await giaiApi.nhanBang(g.id, id)
        await taiGiai(g.id)
      })
      else showGiai()
    },
    nhanBang: () =>
      void giaiViec(async () => {
        const g = gh.giai
        if (!g || !gh.bangId) return
        await giaiApi.nhanBang(g.id, gh.bangId, true)
        await taiGiai(g.id)
      }),
    xepLich: (perTeam) =>
      void giaiViec(async () => {
        const g = gh.giai
        const b = g?.bang.find((x) => x.id === gh.bangId)
        if (!g || !b) return
        await giaiApi.datLich(g.id, b.id, lichBang(b.doi.map((d) => d.id), perTeam, Date.now() & 0x7fffffff))
        await taiGiai(g.id)
      }),
    thi: (t) => {
      const g = gh.giai
      const b = g?.bang.find((x) => x.id === gh.bangId)
      if (!g || !b) return
      const ten = gheDoi(t).map((id) => b.doi.find((d) => d.id === id)?.ten ?? id)
      // ten theo ghế [Đỏ0, Xanh0, Đỏ1, Xanh1]
      giaiTran = { giaiId: g.id, bangId: b.id, tran: t, ten: ten as [string, string, string, string], lanThi: (b.ketQua[t.id]?.lanThi ?? 0) + 1 }
      nbTran = null
      void go('lan').then(() => lanCreate())
    },
    guiLai: () => void giaiViec(async () => {
      await dayHangCho()
      if (gh.giai) await taiGiai(gh.giai.id)
    }),
    taiLai: () => void moGiai(),
    home: () => void go('home'),
  })
  /**
   * Hết trận online ở máy chủ phòng: gửi điểm hai đội cho Bảng xếp hạng (xem bảng chỉ ở bản server, nhưng app desktop
   * làm chủ phòng cũng gửi để đội bạn được tính). Máy có hai bạn lái thì lấy điểm robot bị phạt nhiều hơn.
   */
  const ghiXepHang = (m: GameSession['match']): Promise<string> | undefined => {
    const L = lan
    if (!L?.net.online || !(L.room instanceof HostRoom)) return undefined
    const t = m.result().teams
    const diem = (ben: 0 | 1, info: TeamInfo | null) => Math.min(t[ben].score, info?.players === 2 ? t[ben + 2].score : Infinity)
    return guiKetQuaOnline({ base: giaiApi.base, token: giaiApi.token }, { ma: L.addrs[0], tran: L.room.seed, diem: [diem(0, L.host), diem(1, L.guest)] })
  }
  /** Hết trận LAN của giải ở máy Host: trọng tài xác nhận (đẩy lên) hoặc cho thi lại. */
  const giaiXacNhan = (m: GameSession['match']) => {
    const g = giaiTran
    if (!g) return
    const r = m.result()
    const ghe = r.teams.map((t, k) => ({ score: t.score, penalty: penaltyPoints(m.pens[k], r.score.total) }))
    giaiHostScreen.xacNhan(
      {
        tranId: g.tran.id,
        doi: ghe.map((x, k) => ({ ten: g.ten[k], ben: k % 2 === 0 ? 'do' : 'xanh', diem: x.score, phat: x.penalty })),
        diemTran: r.score.total,
        heSo: r.score.multPct,
        lanThi: g.lanThi,
      },
      {
        xacNhan: (ghiChu) => {
          const maGui = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
          hangCho.them({ giaiId: g.giaiId, bangId: g.bangId, tranId: g.tran.id, kq: ketQuaTuTran(g.tran, ghe, r.score.total, r.score.multPct, ghiChu, maGui), luc: Date.now() })
          giaiTran = null
          giaiHostScreen.dongXacNhan()
          closeLan(null)
          void go('giaiHost')
        },
        thiLai: () => {
          giaiHostScreen.dongXacNhan()
          lanAgain()
        },
      },
    )
  }
  // ---------- Giải nội bộ (spec 2026-12-25-tifa-giai-noi-bo-design.md) ----------
  // Nhóm tự tổ chức; giải lưu trên máy này (khoNB, localStorage `tifa.noiBo.v1`). Màn ui/noi-bo.ts chỉ gọi hành động;
  // phần này lo lưu máy, mở trận (chạy tại chỗ ở màn 'nbmatch', hoặc qua phòng LAN như giaiTran của Giải đấu ảo), ghi kết
  // quả và «Lưu thành tích» (GiaiApi, chung token / khung đăng nhập với Giải đấu ảo). Ghế thật của trận LAN theo quy ước
  // LAN [Đỏ0, Xanh0, Đỏ1, Xanh1] (máy một bạn lái ô đầu của liên minh) — `viTriGhe` (ui/noi-bo.ts) nối ghế thật với ghế của lịch.
  const NB_LUU_HONG = 'Không lưu được giải — tắt app sẽ mất trận này'
  /** Kho trên máy + bản trong bộ nhớ của giải chưa ghi được (lần ghi lỗi): danh sách / mở lại ưu tiên bản trong bộ nhớ. */
  const khoNB = taoKhoGiuChuaGhi(taoKhoNoiBo(giaiKV))
  const NB_MAY_CHU_MOI_HON = 'Máy chủ đang giữ bản mới hơn của giải này'
  /** Giải đang mở (bản trong bộ nhớ: vẫn dùng tiếp được khi ghi máy lỗi); null = màn danh sách. */
  let nbGiai: GiaiNoiBo | null = null
  /** Lời báo đỏ trên màn giải. */
  let nbLoi: string | null = null
  let nbTrangThai: string | undefined
  /** Lời báo trung tính (không đỏ) của một giải, vd. máy chủ đang giữ bản mới hơn. */
  let nbGhiChu: { id: string; text: string } | null = null
  /** Địa chỉ web của giải hiện để chép (app desktop chưa được mở link này). */
  let nbLienKet: string | null = null
  let nbLuuBan = false
  /** Bấm «Lưu thành tích» khi chưa đăng nhập: id giải chờ gửi sau khi đăng nhập ở màn Giải đấu ảo. */
  let nbChoDangNhap: string | null = null
  /** Trận của giải đang thi; `tren`: 'mot-may' / 'host' = chạy tại chỗ ('nbmatch'), 'lan' = phòng LAN (máy này là Host). */
  let nbTran: { giaiId: string; tranId: string; coMat: number[]; tren: 'mot-may' | 'host' | 'lan'; rotMang: string | null } | null = null
  /** Kết quả trận vừa hết giờ, chờ trọng tài Lưu kết quả / Đá lại. */
  let nbKq: { tranId: string; kq: Omit<KetQuaTran, 'lanThi'> } | null = null
  /** Giờ trận lúc máy trạm mất kết nối (null: đang nối). */
  let nbRotLuc: number | null = null
  /** Đang ở bước Thử phím (màn Thử phím của Giải đấu) trước trận đầu có hai bạn trên máy. */
  let nbThuPhim = false
  const nbDaThuPhim = new Set<string>()
  const nbHienTai = (): { g: GiaiNoiBo; t: TranNoiBo; coMat: number[] } | null => {
    const g = nbGiai
    const x = nbTran
    if (!g || !x || g.id !== x.giaiId) return null
    const t = g.lich.find((y) => y.id === x.tranId)
    return t ? { g, t, coMat: x.coMat } : null
  }
  const coMatO = (t: TranNoiBo, coMat: number[], k: number) => {
    const x = t.ghe[k]
    return 'nguoi' in x && coMat.includes(x.nguoi)
  }
  // Ghế thật / kết quả theo lịch: hàm thuần ở ui/noi-bo.ts (test ở noi-bo.test.ts).
  const nbGheChay = gheChay
  const nbTenGhe = tenGheThat
  const nbSeed = (g: GiaiNoiBo, t: TranNoiBo) => (g.seed * 31 + g.lich.indexOf(t) * 7919) % 2147483647
  /** Ghế của bạn p ở trận tại chỗ ('nbmatch'); −1: bạn đó không lái. */
  const nbGheCua = (p: Player): number => {
    const nb = nbHienTai()
    return nb ? nbGheChay(nb.t, nb.coMat, 'mot-may').findIndex((x) => x.kind === 'nguoi' && x.p === p) : -1
  }
  /** Màn giữ số bạn của trận giải (không theo ⚙ › Hai bạn chơi): trận tại chỗ, và phòng LAN / trận LAN của giải. */
  const nbGiuSoBan = (s: Screen) => s === 'nbmatch' || ((s === 'lan' || s === 'lanmatch') && nbTran?.tren === 'lan')
  const nbTenPhong = (): string | null => {
    const nb = nbTran?.tren === 'lan' ? nbHienTai() : null
    return nb ? tenPhongNoiBo(nb.g.ten, nb.g.lich.indexOf(nb.t) + 1) : null
  }
  /** Lời nhắc khi số bạn hai máy lệch với trận LAN của giải (null: khớp / không phải giải nội bộ). */
  const nbChanSoBan = (r: HostRoom): string | null => {
    const nb = nbTran?.tren === 'lan' ? nbHienTai() : null
    return nb ? kiemSoBan(nb.g, nb.t, nb.coMat, r.info.players, r.guest?.players ?? null) : null
  }
  /** Lệch số bạn mà Host đã Sẵn sàng (máy trạm vào sau) ⇒ thôi Sẵn sàng, trận không bắt đầu được. */
  const nbGoSanSang = (r: HostRoom) => {
    if (r.stage === 'lobby' && r.ready[0] && nbChanSoBan(r)) r.setReady(false)
  }
  const phutGiay = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
  /** Mỗi khung ở trận LAN của giải: máy trạm rớt quá REJOIN_MS ⇒ ghi lúc rớt (giờ trận) để trọng tài thấy ở khung Kết quả. */
  const nbTheoDoiRot = (r: HostRoom) => {
    const x = nbTran
    if (!x || x.tren !== 'lan' || (r.stage !== 'playing' && r.stage !== 'countdown')) return
    if (r.guestOnline) return void (nbRotLuc = null)
    if (nbRotLuc === null) nbRotLuc = Math.max(0, game.match.t)
    if (r.guestGone && !x.rotMang) x.rotMang = `máy trạm rớt mạng lúc ${phutGiay(nbRotLuc)}`
  }
  const nbState = (): NoiBoState => ({
    ds: khoNB.ds(),
    ...(nbGiai ? { giai: nbGiai } : {}),
    ...(nbLoi ? { loi: nbLoi } : {}),
    ...(nbTrangThai ? { trangThaiLuu: nbTrangThai } : {}),
    ...(nbGiai && nbGhiChu?.id === nbGiai.id ? { ghiChu: nbGhiChu.text } : {}),
    ...(nbGiai && nbLienKet?.endsWith(`/${nbGiai.id}`) ? { lienKet: nbLienKet } : {}),
  })
  /** Vẽ màn Giải nội bộ: màn giải nếu đang mở một giải, không thì danh sách. */
  const nbHien = () => {
    if (screen === 'noiBo' && !nbThuPhim) nbScreen.show(nbGiai ? 'giai' : 'ds', nbState())
  }
  /** Ghi giải (bản mới) xuống máy; lỗi ⇒ báo đỏ, bản trong bộ nhớ vẫn dùng tiếp. */
  const nbLuu = (g: GiaiNoiBo) => {
    nbGiai = g
    nbLoi = khoNB.luu(g) ? null : NB_LUU_HONG
  }
  const nbTimTrongKho = (id: string): GiaiNoiBo | null => khoNB.tim(id)
  /** Lời báo đỏ khi mở lại một giải: còn chưa ghi xuống máy (lần ghi trước lỗi) ⇒ vẫn nhắc. */
  const nbLoiKhiMo = (id: string): string | null => (khoNB.chuaGhi(id) ? NB_LUU_HONG : null)
  /** Sau điểm danh: vắng cả trận ⇒ ghi 0; còn lại mở trận tại chỗ (Thử phím trước nếu cần) hoặc phòng LAN. */
  const nbThi = (tranId: string, coMat: number[]) => {
    const g = nbGiai
    const t = g?.lich.find((x) => x.id === tranId)
    if (!g || !t || g.ketThuc !== null) return
    if (!coMat.length) {
      nbLuu(ghiVangCa(g, tranId, Date.now()))
      return nbHien()
    }
    nbLoi = null
    const tren = g.cach === 'mot-may' ? 'mot-may' : chayTrenHost(g, t, coMat) ? 'host' : 'lan'
    nbTran = { giaiId: g.id, tranId, coMat: [...coMat], tren, rotMang: null }
    nbKq = null
    nbRotLuc = null
    giaiTran = null
    if (tren === 'lan') {
      // Host đặt sẵn số bạn theo trận (không cần vào ⚙); máy trạm tự đặt, phòng chờ nhắc nếu lệch.
      setPlayersCount(coMatO(t, coMat, 0) && coMatO(t, coMat, 2) ? 2 : 1)
      return void go('lan').then(() => lanCreate(nbTenPhong() ?? undefined))
    }
    const ghe = nbGheChay(t, coMat, 'mot-may')
    const ten = ([0, 1] as const).map((p) => {
      const i = ghe.findIndex((x) => x.kind === 'nguoi' && x.p === p)
      return i < 0 ? names[p] : nbTenGhe(g, t, coMat, i)
    }) as [string, string]
    const n = ghe.filter((x) => x.kind === 'nguoi').length
    setPlayersCount(n === 2 ? 2 : 1)
    if (n === 2 && !nbDaThuPhim.has(g.id)) {
      // Trận đầu có hai bạn trên máy của giải (trong lần mở app này): Thử phím như màn Giải đấu.
      nbThuPhim = true
      nbScreen.hide()
      const st = seats.read().status
      tScreen.keytest(ten, [padText(st[0], 1), padText(st[1], 2)], 'Vào trận')
      return
    }
    void go('nbmatch')
  }
  const nbSauThuPhim = () => {
    nbThuPhim = false
    if (nbTran) nbDaThuPhim.add(nbTran.giaiId)
    tScreen.hide()
    void go('nbmatch')
  }
  /** Hết giờ trận của giải (tại chỗ, hoặc LAN ở máy Host): điểm theo ghế của lịch, như giaiXacNhan; hiện khung Kết quả. */
  const nbHetTran = (m: GameSession['match']) => {
    const nb = nbHienTai()
    const x = nbTran
    if (!nb || !x || game === replacing || m !== game.match) return
    const r = m.result()
    const gheThat = r.teams.map((t, i) => ({ diem: t.score, phat: penaltyPoints(m.pens[i], r.score.total) }))
    nbKq = { tranId: nb.t.id, kq: ketQuaTheoLich(nb.t, nb.coMat, x.tren === 'lan' ? 'lan' : 'mot-may', gheThat, r.score.total, r.score.multPct, Date.now()) }
    nbHienKq()
  }
  const nbHienKq = () => {
    const nb = nbHienTai()
    const k = nbKq
    if (!nb || !k) return
    nbScreen.show('ket-qua', {
      giai: nb.g,
      tranId: k.tranId,
      ketQua: { kq: { ...k.kq, lanThi: (nb.g.ketQua[k.tranId]?.lanThi ?? 0) + 1 }, ...(nbTran?.rotMang ? { rotMang: nbTran.rotMang } : {}) },
      ...(nbLoi ? { loi: nbLoi } : {}),
    })
  }
  const nbLuuKetQua = () => {
    const nb = nbHienTai()
    const k = nbKq
    if (!nb || !k) return
    nbLuu(ghiKetQua(nb.g, k.tranId, nbTran?.rotMang ? { ...k.kq, ghiChu: nbTran.rotMang } : k.kq))
    nbKq = null
    nbTran = null
    if (lan) closeLan(null)
    void go('noiBo')
  }
  /** Đá lại ngay: LAN ⇒ về phòng chờ (hai bên Sẵn sàng lại, như lanAgain); tại chỗ ⇒ dựng lại trận cùng sân. */
  const nbDaLai = () => {
    const x = nbTran
    if (!x) return
    nbKq = null
    nbRotLuc = null
    x.rotMang = null
    nbScreen.hide()
    if (x.tren === 'lan') lanAgain()
    else void restart()
  }
  const nbLuuThanhTich = async () => {
    const g = nbGiai
    if (!g || nbLuuBan) return
    if (!giaiApi.token && giaiApi.base !== location.origin) {
      // Chưa đăng nhập: khung đăng nhập của Giải đấu ảo, xong thì quay lại đây gửi tiếp (nbSauDangNhap).
      nbChoDangNhap = g.id
      return void go('giaiHost')
    }
    nbLuuBan = true
    nbLoi = null
    nbTrangThai = 'Đang lưu…'
    nbGhiChu = null
    nbHien()
    try {
      const r = await giaiApi.luuNoiBo(g, tauriConf.version)
      if (typeof r?.phienBan === 'number' && r.phienBan > g.phienBan) {
        // Máy chủ giữ bản mới hơn (lưu từ máy khác / lần mở app khác): KHÔNG coi bản này là đã lưu, daLuu giữ nguyên.
        nbGhiChu = { id: g.id, text: NB_MAY_CHU_MOI_HON }
        if (nbGiai?.id === g.id) nbLoi = nbLoiKhiMo(g.id)
        return
      }
      const luc = typeof r?.luc === 'number' ? r.luc : Date.now()
      const cu = (nbGiai?.id === g.id ? nbGiai : nbTimTrongKho(g.id)) ?? g
      const moi: GiaiNoiBo = { ...cu, daLuu: { phienBan: Math.max(g.phienBan, cu.daLuu?.phienBan ?? -1), luc } }
      const ok = khoNB.luu(moi)
      if (nbGiai?.id === g.id) {
        nbGiai = moi
        nbLoi = ok ? null : NB_LUU_HONG
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (e instanceof LoiApi && e.status === 401) {
        luuToken(null)
        nbLoi = `${msg} — bấm Lưu thành tích để đăng nhập lại`
      } else nbLoi = msg
    } finally {
      nbLuuBan = false
      nbTrangThai = undefined
      nbHien()
    }
  }
  const nbSauDangNhap = (id: string) => {
    if (nbGiai?.id !== id) {
      nbGiai = nbTimTrongKho(id)
      nbLoi = nbLoiKhiMo(id)
    }
    nbHien()
    void nbLuuThanhTich()
  }
  /** Xem trên web: trình duyệt mở tab mới; app desktop chỉ mở được link trong EXTERNAL_URLS ⇒ hiện địa chỉ để chép. */
  const nbXemWeb = () => {
    const g = nbGiai
    if (!g) return
    const url = `${mayChu()}/giai/#noi-bo/${g.id}`
    const invoke = tauriInvoke()
    const how = linkAction(!!invoke, url, EXTERNAL_URLS)
    if (how === 'browser') window.open(url, '_blank', 'noopener')
    else if (how === 'opener' && invoke) void invoke('plugin:opener|open_url', { url }).catch(() => {})
    else {
      nbLienKet = url
      nbHien()
    }
  }
  const nbScreen = createNoiBoScreen(overlay, {
    veDs: () => {
      nbGiai = null
      nbLoi = null
      nbHien()
    },
    taoGiai: (g) => {
      if (khoNB.daDay()) {
        nbGiai = null
        nbLoi = 'Máy đã có 20 giải — xoá bớt giải cũ rồi tạo giải mới'
        return nbHien()
      }
      nbLuu(g)
      nbHien()
    },
    moGiai: (id) => {
      // Cùng giải đang mở ⇒ giữ bản trong bộ nhớ (có thể mới hơn bản trên máy nếu lần ghi trước lỗi).
      if (nbGiai?.id !== id) {
        nbGiai = nbTimTrongKho(id)
        nbLoi = nbLoiKhiMo(id)
      }
      nbHien()
    },
    xoaGiai: (id) => {
      const ok = khoNB.xoa(id)
      if (nbGiai?.id === id) nbGiai = null
      nbLoi = ok || !khoNB.ds().some((m) => m.id === id) ? null : 'Không xoá được giải này'
      nbHien()
    },
    ve: () => void go('home'),
    thi: nbThi,
    luuKetQua: nbLuuKetQua,
    daLai: nbDaLai,
    ketThuc: () => {
      const g = nbGiai
      if (!g || g.ketThuc !== null) return
      nbLuu(ketThucGiai(g, Date.now()))
      nbHien()
    },
    luuThanhTich: () => void nbLuuThanhTich(),
    xemWeb: nbXemWeb,
  })
  // ---------- Thi nhiệm vụ ----------
  // Máy trạm của đội (spec 2026-12-21-tifa-thi-nhiem-vu-online-design.md §5.4–5.8): mentor đăng nhập (chung phiên với
  // Giải đấu ảo), chọn lượt thi + đội, nhận đội về máy này; nhịp 5 s giữ đồng hồ theo giờ máy chủ, tải đề khi Ban tổ chức
  // bấm Bắt đầu, đẩy hàng chờ kết quả (một lần đẩy một lúc). Nhiệm vụ của đề mở ở màn 'mission' (danh sách bên là đề, không
  // lưu tiến độ học); lượt lái khóa thẻ khối 0 bằng TeleOp mẫu, giữ chương trình của em để trả lại sau lượt.
  const NHIP_MS = 5000
  const thiApi = new ThiApi(giaiApi.base, giaiApi.token)
  const thiHang = new HangChoThi(giaiKV)
  let thi: {
    api: ThiApi; luotId: string; doiId: string; luot: LuotCongKhai; de: DeDaDung | null; ds: Mission[]; dongHo: DongHo; phien: PhienThi | null; hang: HangChoThi
  } | null = null
  const th: TrangThaiThi = { buoc: 'dang-nhap', loi: null, busy: false, ds: [], doiCuaToi: {}, luot: null, doiId: null, de: null, the: 'lap-trinh', totMay: [], laiDaDung: 0, cho: 0 }
  /** Dòng báo mạng / gửi (tách khỏi th.loi để nhịp tốt thì tự xoá). */
  let thiMang: string | null = null
  let thiGuiLoi: string | null = null
  /** Sao tốt nhất mỗi nhiệm vụ của đề ở máy này (màn sao). */
  let thiSao: Record<string, number> = {}
  /** Lượt lái đang chạy (null: không lái). `t` = giây mô phỏng kể từ lúc robot bắt đầu chạy. */
  let thiLai: {
    k: number; mission: Mission; luot: LuotLai; truocKhoa: object | null; run: MissionRun | null; t: number; batDauMay: number; chupLuc: number; ket: boolean; hoiXong: number
  } | null = null
  /** Tay PS2 ảo của bạn 1 ở khung gần nhất (bản ghi thao tác lượt lái). */
  let thiPad: Record<string, number> = PS2_NEUTRAL
  /** Giờ máy chủ lúc bấm ▶ của lần chạy nhiệm vụ đang chạy (ruling: giay = lúc ▶ − batDau). */
  let thiBamLuc = 0
  let thiNhipTimer = 0
  let thiNhipBan = false
  let thiDang: Promise<void> | null = null
  /** Nhiệm vụ của đề mà thẻ khối 0 đang giữ chương trình (lưu theo nhiệm vụ đó). */
  let thiCtId: string | null = null
  let thiCtTimer = 0
  let thiVeLuc = 0
  let thiVeHet = false
  /** Lần tải lại phòng gần nhất (bảng điểm của đội): mỗi 30 s khi đang thi và sau mỗi lần đẩy được kết quả. */
  let thiVaoLuc = 0
  const THI_TAI_BANG_MS = 30_000
  /** Có kết quả trong hàng chưa ghi được vào bộ nhớ máy (mất nếu tắt máy trước khi gửi) — hết khi đã lưu hoặc đã gửi. */
  const thiLuuHong = () => thiHang.conChuaLuu()
  const THI_LUU_HONG = 'Không lưu được kết quả trong máy — đừng tắt máy, báo BTC'
  const thiThem = (x: ChoThi) => void thiHang.them(x)
  const thiBayGio = () => thi?.dongHo.bayGio() ?? Date.now()
  const dongBoToken = () => void (thiApi.token = giaiApi.token)
  /** Nhiệm vụ `m` là của đề thi đang mở (lập trình hoặc lượt lái)? */
  const thiCua = (m: Mission | null): boolean => !!m && !!thi && (thi.ds.includes(m) || thiLai?.mission === m)
  const thiTim = (id: string | undefined): Mission | null => (!thi || !id ? null : thiLai && id === thiLai.mission.id ? thiLai.mission : (thi.ds.find((m) => m.id === id) ?? null))
  const thiView = (): ThiView =>
    viewThi(
      {
        ...th,
        loi: [thiLuuHong() ? THI_LUU_HONG : null, th.loi, thiMang, thiGuiLoi].filter(Boolean).join(' · ') || null,
        luot: thi?.luot ?? null, doiId: thi?.doiId ?? null, de: thi?.de ?? null, laiDaDung: thi?.phien?.daDung ?? 0, cho: thiHang.ds().length,
      },
      thiBayGio(),
    )
  const showThi = () => {
    if (screen === 'thi') thiScreen.show(thiView())
  }
  /** Một việc gọi máy chủ: bận, lỗi lên màn; hết phiên (401) ⇒ về đăng nhập (đội đang mở vẫn giữ để vào lại). */
  const thiViec = async (f: () => Promise<void>) => {
    dongBoToken()
    th.busy = true
    th.loi = null
    showThi()
    try {
      await f()
    } catch (e) {
      if (e instanceof LoiApi && e.status === 401) {
        luuToken(null)
        dongBoToken()
        th.buoc = 'dang-nhap'
      }
      th.loi = e instanceof Error ? e.message : String(e)
    } finally {
      th.busy = false
      showThi()
    }
  }
  /** Đẩy hàng chờ kết quả: một lần đẩy một lúc (ruling Task 10); gọi lúc đang đẩy thì chờ chính lần đó. */
  const thiDay = (): Promise<void> => {
    if (thiDang) return thiDang
    thiDang = (async () => {
      if (!thiHang.ds().length) return void (thiGuiLoi = null)
      dongBoToken()
      const t = thi
      const r = await thiHang.day(thiApi, t ? { luotId: t.luotId, doiId: t.doiId } : null)
      thiGuiLoi = r.loi ? `Chưa gửi được kết quả: ${r.loi}` : null
      // Chỉ đội đang mở ở máy này bị máy khác nhận mới đổi màn (mục của đội khác còn trong hàng thì cứ giữ).
      if (r.mayKhac && thi && thi === t) th.buoc = 'may-khac'
      // Đẩy được kết quả ⇒ tải lại bảng để "Tốt nhất" theo máy chủ.
      if (r.daGui > 0 && thi?.de) await thiTaiPhong().catch((e) => void (thiMang = `Không tải lại được bảng: ${e instanceof Error ? e.message : String(e)}`))
    })()
      .catch((e) => void (thiGuiLoi = `Chưa gửi được kết quả: ${e instanceof Error ? e.message : String(e)}`))
      .finally(() => {
        thiDang = null
      })
    return thiDang
  }
  const thiCtKey = (id: string) => (thi ? `fanroc.v1.thi.ct.${thi.luotId}.${thi.doiId}.${id}` : '')
  const thiCt = (id: string): object | null => {
    try {
      const s = thi ? giaiKV?.getItem(thiCtKey(id)) : null
      return s ? (JSON.parse(s) as object) : null
    } catch {
      return null
    }
  }
  /** Lưu chương trình của nhiệm vụ đề đang giữ trong thẻ khối 0 (không vào tiến độ học). */
  const thiLuuCt = () => {
    clearTimeout(thiCtTimer)
    thiCtTimer = 0
    if (!thiCtId || !thi || editors.locked(0)) return
    try {
      giaiKV?.setItem(thiCtKey(thiCtId), JSON.stringify(editors.program(0)))
    } catch { /* đầy / bị chặn: chương trình vẫn còn trên vùng khối */ }
  }
  editors.onChange(() => {
    if (!thiCtId || screen !== 'mission') return
    clearTimeout(thiCtTimer)
    thiCtTimer = window.setTimeout(thiLuuCt, 500)
  })
  /** Lượt dở từ lần mở app trước (app bị tắt giữa lượt): gửi các việc đã lưu, không chạy lại. */
  const thiGuiDangDo = () => {
    const t = thi
    const d = t?.phien?.dangDo()
    if (!t || !d || thiLai) return
    const x: LuotLaiGui = { maLuot: maNgauNhien(), k: d.k, batDauGiay: d.batDauGiay, viec: d.xong.map((v) => ({ ...v })), banGhi: { dt: PHYSICS_DT, phim: [], anh: [] } }
    thiThem({ luotId: t.luotId, doiId: t.doiId, loai: 'lai', x })
    t.phien?.ketLai()
    th.loi = `Lượt ${d.k} đã kết thúc vì ứng dụng bị tắt — đã gửi các việc đã xong trong lượt đó.`
    th.the = 'lai-tay'
  }
  /** Giờ kết thúc mới (BTC Cộng giờ) khi đang lái: lượt lái đang chạy được kéo dài theo (tối đa phutLuot phút). */
  const thiKetThucMoi = (ketThuc: number | undefined, batDau: number | undefined) => {
    if (thiLai && ketThuc !== undefined && batDau !== undefined) thiLai.luot.capNhatKetThuc((ketThuc - batDau) / 1000 - thiLai.luot.batDauGiay)
  }
  /** Dữ liệu vào phòng (nhận đội / tải lại): đồng hồ, lượt thi; có đề (đã Bắt đầu) thì dựng nhiệm vụ + phiên lái. */
  const apVao = (v: VaoThi, gui: number, nhan: number) => {
    const t = thi
    if (!t) return
    t.dongHo.dat(v.gioMayChu, gui, nhan)
    t.luot = v.luot
    thiKetThucMoi(v.luot.ketThuc, v.luot.batDau)
    thiVaoLuc = Date.now()
    if (v.de && v.luot.trangThai !== 'cho' && !t.de) {
      t.ds = v.de.lapTrinh.map((nv) => dungNhiemVu(nv))
      t.de = v.de
      t.phien = new PhienThi(giaiKV, t.luotId, t.doiId, v.de.laiTay.soLuot)
      thiGuiDangDo()
    }
    // Số lượt lái đã dùng theo máy chủ (đổi máy / xoá bộ nhớ): không đánh số lại từ 1.
    t.phien?.dongBo(v.luot.bang.find((r) => r.doiId === t.doiId)?.lai?.daDung ?? 0)
    if (v.luot.trangThai === 'congBo') thiXoaCt(t.luotId)
  }
  /** Tải lại phòng (lượt thi + bảng của đội). */
  const thiTaiPhong = async () => {
    const t = thi
    if (!t) return
    const g = Date.now()
    const v = await thiApi.vao(t.luotId, t.doiId)
    if (thi === t) apVao(v, g, Date.now())
  }
  /** Lượt thi đã công bố: xoá chương trình các nhiệm vụ đề đã giữ trong máy cho lượt đó. */
  const thiXoaCt = (luotId: string) => {
    const kv = giaiKV
    if (!kv) return
    const dau = `fanroc.v1.thi.ct.${luotId}.`
    try {
      for (let i = kv.length - 1; i >= 0; i--) {
        const k = kv.key(i)
        if (k?.startsWith(dau)) kv.removeItem(k)
      }
    } catch { /* bị chặn */ }
  }
  const thiNhan = async (ep: boolean) => {
    const t = thi
    if (!t) return
    const gui = Date.now()
    try {
      const v = await thiApi.nhan(t.luotId, t.doiId, ep)
      if (thi !== t) return
      apVao(v, gui, Date.now())
      th.buoc = 'phong'
      batNhip()
    } catch (e) {
      if (e instanceof LoiApi && e.status === 409 && e.why === 'may-khac') return void (th.buoc = 'may-khac')
      throw e
    }
  }
  const thiTrangThai = (): { tt: TrangThaiDoi; k?: number } => {
    const t = thi
    if (thiLai) return { tt: 'dang-lai', k: thiLai.k }
    if (!t || t.luot.trangThai === 'cho' || !t.de) return { tt: 'cho' }
    if (t.luot.trangThai !== 'dangThi' || thiBayGio() >= (t.luot.ketThuc ?? Infinity)) return { tt: 'xong' }
    if (screen === 'mission' && mrun && !mrun.done && thiCua(mission)) return { tt: 'dang-chay' }
    return { tt: 'lap-trinh' }
  }
  /** Nhịp 5 s: báo trạng thái đội, đo lệch giờ; lượt đổi trạng thái (Bắt đầu…) ⇒ tải lại phòng (lấy đề). Rồi đẩy hàng chờ. */
  const thiNhip = async () => {
    const t = thi
    if (!t || th.buoc !== 'phong' || thiNhipBan) return
    thiNhipBan = true
    dongBoToken()
    try {
      const { tt, k } = thiTrangThai()
      const gui = Date.now()
      const r = await thiApi.nhip(t.luotId, t.doiId, tt, k)
      if (thi !== t) return
      t.dongHo.dat(r.gioMayChu, gui, Date.now())
      thiMang = null
      // Lượt đổi trạng thái (Bắt đầu…) / chưa có đề / Cộng giờ / bảng cũ quá 30 s khi đang thi ⇒ tải lại phòng.
      const taiLai = canTaiPhong(r, t.luot, !!t.de, thiVaoLuc, Date.now(), THI_TAI_BANG_MS)
      // Cộng giờ: áp ngay (lượt lái đang chạy không bị cắt ở giờ kết thúc cũ trong lúc chờ tải lại phòng).
      if (r.ketThuc !== undefined && t.luot.ketThuc !== undefined && r.ketThuc > t.luot.ketThuc) {
        t.luot = { ...t.luot, ketThuc: r.ketThuc }
        thiKetThucMoi(r.ketThuc, t.luot.batDau)
      }
      if (taiLai) await thiTaiPhong()
    } catch (e) {
      if (thi !== t) return
      const s = e instanceof LoiApi ? e.status : 0
      const why = e instanceof LoiApi ? e.why : undefined
      if (s === 409 && why === 'may-khac') th.buoc = 'may-khac'
      else if (s === 409 && why === 'chua-nhan') await thiNhan(false).catch((e2) => void (thiMang = `Không nhận lại được đội: ${e2 instanceof Error ? e2.message : String(e2)}`))
      else if (s === 401) {
        luuToken(null)
        dongBoToken()
        th.buoc = 'dang-nhap'
        th.loi = 'Phiên đăng nhập đã hết — đăng nhập lại để gửi tiếp. Kết quả vẫn giữ trong máy.'
      } else thiMang = `Mất kết nối máy chủ (${e instanceof Error ? e.message : String(e)}). Cứ thi tiếp — kết quả giữ trong máy, có mạng sẽ tự gửi.`
    } finally {
      thiNhipBan = false
    }
    await thiDay()
    showThi()
  }
  function batNhip() {
    if (!thiNhipTimer) thiNhipTimer = window.setInterval(() => void thiNhip(), NHIP_MS)
    void thiNhip()
  }
  const tatNhip = () => {
    clearInterval(thiNhipTimer)
    thiNhipTimer = 0
  }
  const taiDsThi = async () => {
    const r = await thiApi.ds()
    th.ds = r.luot
    th.doiCuaToi = r.doiCuaToi
    for (const l of r.luot) if (l.trangThai === 'congBo') thiXoaCt(l.id)
    th.buoc = 'chon'
    void thiDay()
  }
  const moThi = async () => {
    thiVeHet = false
    dongBoToken()
    if (thi && th.buoc !== 'chon' && th.buoc !== 'dang-nhap') {
      showThi()
      return void thiNhip()
    }
    if (!thiApi.token && thiApi.base !== location.origin) {
      th.buoc = 'dang-nhap'
      return showThi()
    }
    if (thi && th.buoc === 'dang-nhap') return showThi()
    await thiViec(taiDsThi)
    // Bản web chưa có phiên: về đăng nhập, không báo lỗi.
    if (th.buoc === 'dang-nhap' && !thiApi.token) {
      th.loi = null
      showThi()
    }
  }
  /** ▶ ở nhiệm vụ của đề: đang lái ⇒ không; hết giờ (theo giờ máy chủ) ⇒ không chạy. Ghi lúc bấm. */
  const thiChoChay = (m: Mission): boolean => {
    if (thiLai) return false
    const bay = thiBayGio()
    // Máy chủ đã báo hết giờ / công bố (nhịp) thì tin máy chủ, kể cả khi ước lượng giờ ở máy còn trễ (đồng hồ máy vừa
    // nhảy giữa hai nhịp: DongHo chỉ bỏ mẫu cũ ở nhịp sau).
    if (!thi || thi.luot.trangThai !== 'dangThi' || bay >= (thi.luot.ketThuc ?? Infinity)) {
      missionHud.goals(pendingGoals(m), 'Hết giờ thi — không chạy được nữa.')
      return false
    }
    thiBamLuc = bay
    return true
  }
  /** Vào nhiệm vụ của đề ở màn ②: chương trình của em cho nhiệm vụ đó; lượt lái thì khóa thẻ 0 bằng TeleOp mẫu. */
  const thiNap = (m: Mission): { program: object | null; stars: number } => {
    thiLuuCt()
    if (thiLai && m === thiLai.mission) {
      thiCtId = null
      thiLai.truocKhoa = editors.program(0)
      editors.lock(0, m.starter ?? sample(m.robot, 'teleop'))
      return { program: null, stars: 0 }
    }
    thiCtId = m.id
    return { program: thiCt(m.id), stars: thiSao[m.id] ?? 0 }
  }
  /** Rời màn / đổi nhiệm vụ: lưu chương trình đang làm; rời lượt lái giữa chừng ⇒ lượt kết thúc (không huỷ được). */
  const thiRoi = (next: Screen) => {
    thiLuuCt()
    thiCtId = null
    const noteEl = stage.querySelector<HTMLElement>('.mi .mi-note')
    if (noteEl) noteEl.style.color = '' // cảnh báo đỏ chỉ của màn thi
    if (thiLai && (next !== 'mission' || mission !== thiLai.mission)) thiKetLai(false)
  }
  const thiSide = () => {
    const t = thi
    if (!t) return
    const v = thiView()
    const tot = v.buoc === 'thi' ? v.tot : []
    renderThiSide(shell.side.missions, t.ds.map((m, i) => ({ id: m.id, ten: `${i + 1}. ${m.title}`, tot: tot[i] ?? null })), mission?.id ?? null, thiLai ? null : (id) => void go('mission', { id }))
  }
  /** Chấm xong một lần chạy nhiệm vụ của đề: xếp vào hàng gửi (không lưu tiến độ học), hiện màn sao. */
  const thiKetQua = (m: Mission, r: ReturnType<typeof grade>) => {
    const t = thi
    const i = t ? t.ds.indexOf(m) : -1
    if (!t?.de || i < 0) return
    const sao = (r.done ? r.stars : 0) as 0 | 1 | 2 | 3
    const program = mrun?.record?.program ?? editors.program(0)
    const giay = Math.max(0, (thiBamLuc - (t.luot.batDau ?? thiBamLuc)) / 1000)
    thiThem({ luotId: t.luotId, doiId: t.doiId, loai: 'lan', x: { maLan: maNgauNhien(), nv: i + 1, sao, giay, program } })
    const diem = diemLan(t.de.lapTrinh[i].diem, sao)
    th.totMay[i] = Math.max(th.totMay[i] ?? 0, diem)
    thiSao[m.id] = Math.max(thiSao[m.id] ?? 0, sao)
    if (r.done) sound.ting()
    const next = t.ds[i + 1]
    missionHud.result(r, thiSao[m.id], { ok: true, text: `${diem} điểm · đã xếp vào hàng gửi máy chủ` }, {
      retry: () => void startMission(),
      list: () => void go('thi'),
      next: next ? () => void go('mission', { id: next.id }) : undefined,
    })
    void thiDay()
  }
  const thiNutCham = (text: string) => {
    const b = stage.querySelector<HTMLButtonElement>('.mi [data-role="grade"]')
    if (b) b.textContent = text
  }
  /** Bắt đầu lượt lái (đã xác nhận "Không huỷ được"): tính lượt ngay, mở màn ② với robot + TeleOp mẫu của đề. */
  const thiBatDauLai = () => {
    const t = thi
    if (!t?.de || !t.phien || thiLai) return
    const bay = thiBayGio()
    const kt = t.luot.ketThuc ?? 0
    if (t.luot.trangThai !== 'dangThi' || bay >= kt - 1000) {
      th.loi = 'Hết giờ thi'
      return showThi()
    }
    const batDauGiay = Math.max(0, (bay - (t.luot.batDau ?? bay)) / 1000)
    let k: number
    try {
      k = t.phien.batDauLai(batDauGiay)
    } catch (e) {
      th.loi = e instanceof Error ? e.message : String(e)
      return showThi()
    }
    const m = dungLaiTay(t.de.laiTay)
    thiLai = { k, mission: m, luot: new LuotLai(t.de.laiTay, k, batDauGiay, (kt - bay) / 1000), truocKhoa: null, run: null, t: 0, batDauMay: 0, chupLuc: 0, ket: false, hoiXong: -Infinity }
    th.loi = null
    void thiNhip()
    void go('mission', { id: m.id }).then(thiChayLai)
  }
  /** Phiên lượt lái đã dựng (go → restart): robot bắt đầu chạy TeleOp, đồng hồ lượt chạy. */
  const thiChayLai = () => {
    const l = thiLai
    if (!l) return
    if (screen !== 'mission' || mission !== l.mission || !missionView) return thiKetLai(true)
    l.run = new MissionRun({ ...l.mission, kind: 'match', maxTime: Infinity }, null, missionView)
    l.batDauMay = performance.now()
    l.luot.chup(0, game.robots[0].pose, thiXanh(game))
    thiNutCham('Xong lượt')
    missionHud.hideResult()
    editors.run(0)
  }
  /** Bóng xanh trong Khu Chữa Cháy (chỉ khi lượt có bóng; đếm bóng tốn nên chỉ gọi mỗi giây). */
  const thiXanh = (g: GameSession): number | undefined => (thiLai?.mission.balls ? g.match.tally().fire.g : undefined)
  /** Mỗi bước vật lý của lượt lái: vệt, bản ghi phím, kiểm việc; mỗi giây chụp trạng thái + lưu tiến độ. */
  const thiLaiStep = (g: GameSession) => {
    const l = thiLai
    const v = missionView
    if (!l || l.ket || !l.run || g !== game || !v) return
    const run = l.run
    l.t += PHYSICS_DT
    run.step(v, PHYSICS_DT)
    l.luot.buoc(l.t, () => run.snapshot(v), thiPad)
    if (l.t >= l.chupLuc + 1 - 1e-9) {
      l.chupLuc = Math.floor(l.t + 1e-9)
      l.luot.chup(l.t, g.robots[0].pose, thiXanh(g))
      thi?.phien?.luuTienDo(l.luot.xong)
    }
    if (l.luot.het) thiKetLai(true)
  }
  /** "Xong lượt" (nút Chấm / Dừng / Danh sách khi đang lái): bấm hai lần trong 3 s mới kết thúc. */
  const thiXong = () => {
    const l = thiLai
    if (!l) return
    const now = performance.now()
    if (now - l.hoiXong > 3000) return void (l.hoiXong = now)
    thiKetLai(true)
  }
  /** Kết thúc lượt lái: chấm việc cuối lượt, xếp gói vào hàng gửi, mở khóa thẻ 0 và trả chương trình của em. */
  function thiKetLai(diHuong: boolean): void {
    const l = thiLai
    if (!l || l.ket) return
    l.ket = true
    editors.stop(0)
    const v = screen === 'mission' && missionView ? missionView : viewOf(game)
    const rec: RunRecord = (l.run ?? new MissionRun({ ...l.mission, kind: 'match', maxTime: Infinity }, null, v)).snapshot(v)
    const goi = l.luot.ket(l.t, rec)
    const t = thi
    if (t) {
      thiThem({ luotId: t.luotId, doiId: t.doiId, loai: 'lai', x: goi })
      t.phien?.ketLai()
    }
    th.loi = `Lượt lái ${l.k}: ${l.luot.diem} điểm — đã xếp vào hàng gửi máy chủ.`
    th.the = 'lai-tay'
    thiLai = null
    editors.lock(0, null)
    if (l.truocKhoa) editors.load(0, l.truocKhoa)
    thiNutCham('Chấm')
    void thiNhip()
    if (diHuong) void go('thi')
  }
  /** Mỗi khung: thẻ việc + cắt lượt lái theo đồng hồ thật; mỗi nửa giây đồng hồ thi trên màn. */
  const thiKhung = (now: number) => {
    const t = thi
    if (!t) return
    const l = thiLai
    if (l && screen === 'mission' && mission === l.mission) {
      scene.trail(l.run ? l.run.trail.segments : [], undefined)
      const xong = new Set(l.luot.xong.map((x) => x.id))
      const hoi = now - l.hoiXong <= 3000
      missionHud.goals(
        t.de?.laiTay.viec.map((x) => ({ text: `${x.ten} · ${x.diem} điểm`, ok: xong.has(x.id) })) ?? [],
        hoi ? 'Bấm Xong lượt lần nữa để kết thúc lượt (không làm lại được).' : `Lượt ${l.k}: lái bằng bàn phím hoặc tay cầm. ${l.luot.diem} điểm.`,
      )
      // Lượt 3 phút liên tục: tính cả theo đồng hồ thật (máy chậm / tạm dừng không kéo dài lượt) và cắt ở ketThuc.
      if (l.run && !l.ket && ((now - l.batDauMay) / 1000 >= l.luot.gioiHan || thiBayGio() >= (t.luot.ketThuc ?? Infinity))) thiKetLai(true)
    }
    if (now - thiVeLuc < 500) return
    thiVeLuc = now
    if (screen === 'thi') {
      const v = thiView()
      if (v.buoc === 'cho' || v.buoc === 'thi' || v.buoc === 'het') thiScreen.show(v)
    } else if (screen === 'mission' && thiCua(mission)) {
      const con = (t.luot.ketThuc ?? 0) - thiBayGio()
      const cho = thiHang.ds().length
      const lai = thiLai
      const loiGui = thiLuuHong() ? THI_LUU_HONG : thiGuiLoi
      missionHud.note(`${lai ? `Lượt lái ${lai.k} · còn ${dongHoText((lai.luot.gioiHan - lai.t) * 1000)}` : `⏱ Còn ${dongHoText(con)}${cho ? ` · chờ gửi ${cho}` : ''}`}${loiGui ? ` · ${loiGui}` : ''}`)
      const noteEl = stage.querySelector<HTMLElement>('.mi .mi-note')
      if (noteEl) noteEl.style.color = loiGui ? '#ff8a7a' : ''
      // Hết giờ thi: lần chạy đã bấm trước đó chạy trọn, xong thì về màn hết giờ.
      if (con <= 0 && !lai && !(mrun && !mrun.done) && !missionHud.resultShown && !thiVeHet) {
        thiVeHet = true
        void go('thi')
      }
    }
  }
  const thiScreen = createThi(overlay, {
    dangNhap: (u, p) =>
      void thiViec(async () => {
        const r = await thiApi.dangNhap(u.trim(), p, maMay(giaiKV))
        luuToken(r.token)
        gh.ten = r.username
        if (thi) {
          th.buoc = 'chon'
          await thiNhan(false)
        } else await taiDsThi()
      }),
    dangXuat: () => {
      tatNhip()
      thi = null
      luuToken(null)
      dongBoToken()
      th.buoc = 'dang-nhap'
      th.loi = null
      showThi()
    },
    taiLai: () =>
      void thiViec(async () => {
        if (!thi) return taiDsThi()
        await thiDay()
        await thiTaiPhong()
      }),
    chonDoi: (luotId, doiId) =>
      void thiViec(async () => {
        const l = th.ds.find((x) => x.id === luotId)
        if (!l) return
        thi = { api: thiApi, luotId, doiId, luot: l, de: null, ds: [], dongHo: new DongHo(), phien: null, hang: thiHang }
        th.totMay = []
        thiSao = {}
        th.the = 'lap-trinh'
        try {
          await thiNhan(false)
        } catch (e) {
          thi = null
          throw e
        }
      }),
    nhanVe: () => void thiViec(() => thiNhan(true)),
    roiPhong: () => {
      tatNhip()
      thi = null
      thiMang = null
      void thiViec(taiDsThi)
    },
    doiThe: (t) => {
      th.the = t
      th.loi = null
      showThi()
    },
    lamNv: (i) => {
      const m = thi?.ds[i]
      if (m) void go('mission', { id: m.id })
    },
    batDauLai: thiBatDauLai,
    home: () => void go('home'),
  })
  /** Chấm mạng / đếm ngược / lời báo rớt mạng góc trên sân trong trận hai máy. */
  const lanBadge = document.createElement('div')
  lanBadge.className = 'ln-badge'
  lanBadge.setAttribute('role', 'status')
  lanBadge.style.cssText =
    'position:absolute;left:50%;top:64px;transform:translateX(-50%);z-index:6;padding:4px 12px;border-radius:12px;background:#000a;color:#eef2fa;font:700 13px var(--font);pointer-events:none;white-space:nowrap'
  lanBadge.hidden = true
  stage.append(lanBadge)
  /** Cổng robot bạn p của máy này (máy khách gửi lên mỗi khung). */
  const localPorts = (p: Player) => (lan && localSeat(lan.role, p, players()) >= 0 ? editors.link(p).ports() : NEUTRAL)
  /** Mỗi khung: phòng tick; máy chủ chạy sân + gửi ảnh chụp; máy khách áp ảnh chụp + gửi cổng; phòng đóng ⇒ về màn chọn. */
  const lanFrame = (dt: number, now: number) => {
    if (!lan) {
      const net = lanNet()
      if (screen === 'lan' && net.desktop && now - lanRoomsAt >= (net.online ? 3000 : 1000)) {
        lanRoomsAt = now
        void net.rooms().then((r) => {
          if (net !== lanNet()) return
          lanChoose.rooms = r
          showLan()
        }, () => {})
      }
      return
    }
    const L = lan
    const r = L.room
    r.tick()
    if (r.stage === 'closed') {
      const note = (r instanceof GuestRoom ? r.rejected : null) ?? r.note ?? 'Phòng đã đóng'
      const nb = nbTran?.tren === 'lan' && r instanceof HostRoom
      closeLan(note)
      if (nb) {
        // Phòng trận Giải nội bộ đóng giữa chừng ⇒ về màn giải, trận chưa thi.
        nbLoi = `${note} — trận chưa ghi, bấm Thi lại`
        return void go('noiBo')
      }
      if (screen !== 'lan') void go('lan')
      else showLan()
      return
    }
    const ours = screen === 'lanmatch' && game.seed === r.seed && game !== replacing
    if (r instanceof HostRoom) {
      if (ours) nbTheoDoiRot(r)
      if (ours && r.stage === 'playing') {
        const steps = game.advance(dt, 1, { steps: MAX_STEPS, ms: STEP_BUDGET_MS })
        // Qua máy chủ: máy khách biết làm mượt thì 30 lần/s là đủ (nửa dữ liệu); LAN gửi đủ 60 lần/s cho trễ ít nhất.
        const ready = r.canSnapshot
        const buf = L.sender.next(game, steps, { every: L.net.online && r.guest?.muot ? 2 : 1, ready, resync: ready && r.resync, acked: r.acked })
        if (ready) r.resync = false
        if (buf) r.snapshot(buf, game.match.phase === 'end')
        if (game.match.phase === 'end') r.end()
      }
    } else if (ours) {
      const snap = L.smooth.take(performance.now() / 1000)
      if (snap) applySnapshot(game, snap)
      game.startLoaded() // phiên gương không advance: mở bo ảo khi ảnh chụp báo hết 10 s xả bóng
      const mine = [localPorts(0), localPorts(1)]
      r.input(mine, { fr: L.unpack.frame, ev: L.unpack.events })
      for (const p of PLAYERS) {
        const seat = seatOfPlayer(p)
        if (seat >= 0) game.ports[seat] = mine[p]
      }
    }
    if (screen === 'lanmatch') {
      const cd = r.countdown()
      const rtt = r instanceof HostRoom ? (r.guestOnline ? r.rtt : null) : r.rtt
      const stalled = r instanceof GuestRoom && r.hostStalled ? 'Máy chủ phòng đang đứng — nhắc bạn mở lại cửa sổ TiFa' : null
      const note = r.note ?? stalled
      if (ours && r.stage === 'playing') {
        const now = performance.now()
        const vai = L.role === 'host' ? 'chu' : 'khach'
        if (nhatKy?.seed !== r.seed || nhatKy.vai !== vai) nhatKy = { k: new NhatKyMang(vai, now), vai, seed: r.seed, luu: '' }
        const k = nhatKy.k
        k.nhip(now, { t: game.match.t, an: document.hidden, ping: rtt, duong: L.net.online ? r.route ?? 'tram' : 'lan', bao: note, ...(vai === 'khach' ? { cho: L.smooth.waiting, tre: L.smooth.delay() } : {}) })
        const invoke = tauriInvoke()
        if (invoke && now - mayAt > 2000) {
          mayAt = now
          void invoke('may_tai', {}).then((m) => k.docMay(m as May), () => {}) // thiếu CPU / RAM thì nhật ký vẫn dùng được
        }
      }
      lanBadge.textContent = note ?? (cd > 0 ? `Bắt đầu sau ${Math.ceil(cd)}…` : r.stage === 'loading' ? 'Đang chờ máy bạn dựng sân…' : `${r.route === 'thang' ? 'Nối thẳng' : r.route === 'turn' ? 'Qua Cloudflare' : L.net.online ? 'Qua máy chủ' : 'Mạng LAN'} · ${rtt === null ? '—' : `${Math.round(rtt)} ms`}`)
      lanBadge.dataset.warn = String(note !== null)
      lanBadge.style.color = note ? '#ffcf5a' : '#eef2fa'
    }
  }

  // ---------- Bàn phím ----------
  const driving = () =>
    isMatch() || screen === 'tmatch' || screen === 'nbmatch' || screen === 'lanmatch' || screen === 'workshop' || screen === 'mission' || ((screen === 'tournament' || nbThuPhim) && tScreen.view === 'keytest')
  document.addEventListener('keydown', (e) => {
    // Esc khi ⚙ đang mở: settings.ts (đăng ký trước) đóng ⚙ và chặn sự kiện bằng stopImmediatePropagation (R128).
    if (popover.shown) return
    if (home.shown) {
      if (home.key(e)) e.preventDefault()
      return
    }
    // Luật chơi / Robot mẫu: Esc về màn chính (không lái robot nền).
    if (screen === 'rules' || screen === 'robots' || screen === 'coCau') {
      // Esc trong ô gõ (khung hỏi Cú) không rời Workshop: còn đang gõ / bỏ gợi ý bộ gõ tiếng Việt.
      if (e.key === 'Escape' && !typing(e.target)) void go('home')
      return
    }
    // Phím tắt (Ctrl / ⌘ / Alt + phím) không lái robot: Ctrl+S, ⌘+W… không được thành "chạy tới".
    if (!driving() || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
    let used = false
    for (const k of keypads) used = k.down(e.code) || used
    if (used) e.preventDefault()
  })
  // Nhả phím luôn được nhận (kể cả khi đang gõ): không phím nào kẹt.
  document.addEventListener('keyup', (e) => keypads.forEach((k) => k.up(e.code)))
  const releaseAll = () => keypads.forEach((k) => k.releaseAll())
  window.addEventListener('blur', releaseAll)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseAll()
  })

  hud.onSelect = (i) => {
    if (cam !== 'field' && cam !== 'orbit') scene.camera(cam, i)
  }

  // ---------- Mỗi khung ----------
  /** Tay PS2 ảo của bạn p ở khung này: tay thật (khi có tín hiệu) thắng bàn phím. */
  const padOf = (p: Player, real: (Record<string, number> | null)[]) =>
    mergePad(real[p] ?? null, keypads[p]?.state((screen === 'mission' && mission ? mission.robot : cfgOf(p)).drive) ?? PS2_NEUTRAL)
  const inputOf = (p: Player, status: SeatStatus[]): 'Bàn phím' | 'Tay PS2' => (padUsable(status[p]) && !keypads[p]?.active() ? 'Tay PS2' : 'Bàn phím')

  /** Thanh chạy + thanh trạng thái + tô khối, theo thẻ đang mở. */
  let fps = 60
  const showRun = (status: SeatStatus[]) => {
    const p = editors.active as Player
    const state: LinkState = editors.state(p)
    const canStep = game.robots.some((_, k) => game.driver(k).kind === 'program')
    shell.runbar(handlers, state, { busy: game.stepping, paused: game.paused, canStep })
    for (const k of PLAYERS) {
      const s = editors.state(k)
      editors.highlight(k, s === 'running' || s === 'paused' ? editors.link(k).block : undefined)
    }
    const seat = seatOfPlayer(p)
    const input: InputKind = seat < 0 ? 'Máy' : inputOf(p, status)
    shell.status({
      robot: `${names[p]} · ${robotName(cfgOf(p))}`,
      input,
      // 0.9.1 (anh Tuấn 13/11: thông số động cơ thừa): số M1–M4 chỉ hiện ở Chế độ giáo viên.
      ports: settings.teacher ? (seat >= 0 ? (game.ports[seat] ?? NEUTRAL) : NEUTRAL) : null,
      block: state === 'running' || state === 'paused' ? editors.describe(p, editors.link(p).block) : null,
      fps,
    })
  }

  const showCards = (status: SeatStatus[]) => {
    if (!(isMatch() || screen === 'workshop' || screen === 'tmatch' || screen === 'lanmatch' || screen === 'nbmatch')) return
    const list: CardInfo[] = []
    for (const p of PLAYERS) {
      const seat = seatOfPlayer(p)
      if (seat < 0) continue
      const r = game.robots[seat]
      list.push({
        player: names[p],
        robot: robotName(cfgOf(p)),
        program: screen === 'workshop' ? 'đang sửa ở Xưởng' : screen === 'tmatch' ? tourLabel(p) : label(p),
        input: inputOf(p, status),
        ...(players() === 2 ? { keys: p === 0 ? 'W A S D' : '↑ ← ↓ →' } : {}),
        pad: { n: p + 1, status: status[p] },
        held: r ? r.stored.length : 0,
        storage: r ? r.def.storage : 0,
        warnings: holds[p].update(performance.now(), deadZoneLines(game.ports[seat])),
      })
    }
    cards.update(list, scene.splitSeats !== null)
  }

  // Bảng điểm: dòng điểm ≤ SCORE_HZ lần/giây; đếm ngược 3 s cuối xả bóng; còi; màn kết quả khi hết giờ.
  let boardMatch = game.match
  let prevT = game.match.t
  let resultShown = false
  let feedEvents = game.match.events.length
  const showBoard = (now: number) => {
    const m = game.match
    if (m !== boardMatch) {
      boardMatch = m
      prevT = m.t
      resultShown = false
      feedEvents = 0
      feed.clear()
    }
    // Màn không có bảng điểm (màn chính, Xưởng, nhiệm vụ): không tính điểm, không "ting". Phiên đang bị thay (Về chỗ
    // cũ / đổi màn đang dựng phiên mới): không xét — kết quả của nó đã bỏ (R126).
    if (!chrome(screen).scoreboard || game.mode === 'mission' || game === replacing) return
    const out = ticker.tick(now, m, game.robots, programs(), teamNames)
    if (out) {
      // Không hiện chữ báo điểm nổi giữa màn (anh Tuấn 10/11: gây nhiễu) — vẫn kêu "ting" khi được điểm.
      board.update(out.line, [])
      if (out.pops.some((p) => p.startsWith('+'))) sound.ting()
      // Thay vào đó: góc dưới phải trôi lần lượt từng mục cộng / trừ điểm (anh Tuấn 10/11). Hệ số nhân đổi thì dòng leo
      // xà có tên đội (bên dưới) đã nói rõ ai chạm / treo, nên bỏ dòng "+0,05 · Hệ số nhân" khỏi góc này.
      feed.push(out.pops.filter((p) => !p.endsWith(MULT_POP)).map(scoreItem))
    }
    // Lỗi trọng tài ghi (kèm lý do) và robot chạm / treo / rời xà cũng trôi ở góc dưới phải.
    for (; feedEvents < m.events.length; feedEvents++) {
      const it = foulItem(m.events[feedEvents], teamNames) ?? climbItem(m.events[feedEvents], teamNames)
      if (it) feed.push([it])
    }
    feedView.render(feed.tick(now))
    if (!m.practice) {
      const cue = countdownCue(prevT, m.t)
      if (cue !== null) {
        board.countdown(cue)
        if (cue === 0) sound.whistle()
        else sound.beep()
      }
      if (m.phase === 'end' && !resultShown) {
        resultShown = true
        sound.whistle(true)
        const view = resultView(m, game.robots, programs(), teamNames)
        if (screen === 'tmatch') {
          finishTourMatch(m)
          board.result(view, { home: () => void go('home'), next: () => void go('tournament') })
        } else if (screen === 'treplay') board.result(view, { home: () => void go('home'), next: () => void go('tournament'), nextLabel: 'Về Pit' })
        else if (screen === 'nbmatch' || (screen === 'lanmatch' && nbTran?.tren === 'lan' && lan?.role === 'host')) nbHetTran(m)
        else if (screen === 'lanmatch' && giaiTran && lan?.role === 'host') giaiXacNhan(m)
        else if (screen === 'lanmatch') board.result(view, { home: () => void go('home'), next: () => lanAgain(), nextLabel: 'Về phòng chờ', bao: ghiXepHang(m), extra: { label: 'Lưu nhật ký mạng', run: (b) => void luuNhatKy().then((t) => void (b.textContent = t)) } })
        else
          board.result(view, {
            again: () => void restart(),
            home: () => void go('home'),
          })
        if (matchMission && screen === 'match') finishMatchMission(matchMission)
      }
    }
    prevT = m.t
  }

  let last = performance.now()
  let lastPreview = 0
  let lastIdleDraw = 0
  let padSig = ''
  /** Cài nút: đưa tư thế tay thật của ghế đang cài vào trình cài mỗi khung; xong thì lưu theo id tay. */
  function padSetupTick(): void {
    const su = seats.setup
    if (!su) return
    const raw = seats.raw(su.seat)
    if (!raw) return
    const before = su.wizard.index
    su.wizard.update(raw)
    if (finishPadSetup()) reopen()
    else if (su.wizard.index !== before && popover.shown) reopen()
  }
  /** Cài xong (hay bỏ qua tới bước cuối): lưu bố cục theo id tay (bỏ qua hết thì không lưu gì). */
  function finishPadSetup(): boolean {
    const su = seats.setup
    if (!su?.wizard.done) return false
    const raw = seats.raw(su.seat)
    if (raw && Object.keys(su.wizard.mapping).length) seats.store.set(raw.id, su.wizard.mapping)
    seats.setup = null
    return true
  }
  /** Đang ở phòng thi mạng mà vòng vẽ đứng (thu nhỏ, sang tab khác): chạy phòng + sân + gửi nhận, không vẽ (R219). */
  let lastDraw = performance.now()
  const pulse = createPulse(() => {
    const now = performance.now()
    if (!starved(document.hidden, now, lastDraw)) return
    // Cửa sổ ẩn: tay cầm có thể giữ số cũ ⇒ coi như buông tay; chương trình của robot vẫn chạy.
    const pads = document.hidden ? [] : seats.read().pads
    for (const p of PLAYERS) editors.input(p, document.hidden ? PS2_NEUTRAL : padOf(p, pads))
    editors.release()
    const dt = Math.min(100, Math.max(0, now - last)) / 1000
    last = now
    lanFrame(dt, now)
  })
  const frame = (now: number) => {
    lastDraw = performance.now()
    if (lan && screen === 'lanmatch') nhatKy?.k.veXong(lastDraw)
    pulse.set(lan !== null) // cả ở phòng chờ: máy khách im 2 s là bị coi như rời phòng
    padSetupTick()
    const { pads, status, ids } = seats.read()
    // Cắm / rút tay lúc ⚙ đang mở: vẽ lại để dòng "Tay cầm" luôn đúng.
    const sig = `${status.join()}|${ids.join()}`
    if (sig !== padSig) {
      if (padSig && popover.shown) reopen()
      padSig = sig
    }
    for (const p of PLAYERS) {
      const pd = padOf(p, pads)
      editors.input(p, pd)
      if (p === 0) thiPad = pd // bản ghi thao tác lượt lái thi
    }
    if ((screen === 'tournament' || nbThuPhim) && tScreen.view === 'keytest') {
      const live = (p: Player) => keypads[p]?.active() || (!!pads[p] && mergePad(pads[p], PS2_NEUTRAL) === pads[p])
      tScreen.lit([live(0), live(1)], [padText(status[0], 1), padText(status[1], 2)])
    }
    editors.release()
    const speed = speedNow()
    const dt = Math.min(100, Math.max(0, now - last)) / 1000 // nhịp nền vừa chạy có thể mới hơn mốc của khung này
    if (now > last) fps += (1000 / (now - last) - fps) * 0.05
    last = now
    // Trận máy đang chạy ngầm (màn giải đấu): sân nền đứng yên để nhường máy cho trận ngầm.
    const live = chrome(screen).live
    if (live && screen !== 'lanmatch' && !(screen === 'tournament' && machineRun)) game.advance(dt, speed, { steps: MAX_STEPS * Math.max(1, speed), ms: STEP_BUDGET_MS })
    lanFrame(dt, now)
    if (screen === 'mission' && mission) {
      // Vệt + đường gợi ý, ô số đo, thẻ thử thách tự tích ✓ (chấm thử ≤ PREVIEW_HZ lần/giây).
      const tr = mrun?.trail
      scene.trail(tr ? tr.segments : [], mission.path)
      missionHud.measure(tr ? { distance: tr.distance, turned: tr.turned, time: tr.time } : { distance: 0, turned: 0, time: 0 })
      if (mrun && !mrun.done && missionView && now - lastPreview >= 1000 / PREVIEW_HZ) {
        lastPreview = now
        missionHud.goals(mrun.preview(missionView).goals, null)
      }
    }
    thiKhung(now)
    // Sân nền đứng yên (Luật chơi, Robot mẫu): vẽ lại thưa (2 lần/giây) để đổi cỡ cửa sổ không để sân trống.
    scene.split(screen === 'lanmatch' ? (players() === 2 ? [seatOfPlayer(0), seatOfPlayer(1)] : null) : splitSeats(players(), isMatch(), modes))
    if (live || now - lastIdleDraw >= IDLE_DRAW_MS) {
      lastIdleDraw = now
      scene.sync(game.world, game.robots, game.match, game.ports)
    }
    hud.update(game.match, game.robots, game.cfgs, game.ports)
    showBoard(now)
    showRun(status)
    showSerial()
    showCards(status)
    popover.update()
    requestAnimationFrame(frame)
  }

  // Mở trang ⇒ màn chính (phiên nền đã dựng ở trên).
  enter('home')
  expose()
  shown('home')
  requestAnimationFrame(frame)
}

const loading = document.createElement('div')
loading.className = 'sh-loading'
loading.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;gap:18px;align-items:center;justify-content:center;color:#ccc;font-size:15px'
const loadingText = Object.assign(document.createElement('div'), { textContent: 'Sân đang tải…' })
loading.append(brandStrip(64), loadingText)
stage.append(loading)
start().catch((e) => {
  loadingText.textContent = `Không khởi tạo được sân: ${e instanceof Error ? e.message : String(e)}`
})
