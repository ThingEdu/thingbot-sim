// Màn chính kiểu game (spec §6.0, bản phác v4b) và màn "Trước trận" (chọn robot như chọn đội) của ThingBot FanRoc
// Game. Màn chính phủ lên sân 3D đang quay chậm (camera `orbit`): tên game, tên mùa, dòng "robot của em · chương
// trình: Mặc định / Của em vN", 4 ô chế độ — Giải đấu (to nhất, chọn sẵn, Enter vào), Trận lẻ · Đấu tập, Nhiệm vụ
// (x/12), Xưởng lập trình; dưới 4 ô là hàng mục nhỏ Luật chơi · Robot mẫu (Task 17). Phím mũi tên đổi ô.
// Phần thuần (TILES, tileMove, programText, robotStats) chạy được trong Node (home.test.ts); create* dựng DOM.
import type { Skill } from '../agent.ts'
import type { Alliance } from '../layout.ts'
import { V_MAX } from '../robot.ts'
import { armOverhang, driveName, ROBOTS, swingTip, type Drive, type RobotConfig, type RobotType } from '../robots.ts'
import { icon } from './icons.ts'
import { STATUS_H } from './shell.ts'
import { brandStrip } from './brand.ts'

export type TileId = 'tournament' | 'match' | 'missions' | 'workshop' | 'lan' | 'online' | 'thi' | 'noibo' | 'thietke' | 'xephang'
/** Thứ tự ô (cũng là thứ tự Tab): Giải đấu trước, chọn sẵn. Ô Thiết kế (mentor) không nằm đây: chỉ dựng khi có điều kiện. */
export const TILES: readonly TileId[] = ['tournament', 'match', 'missions', 'workshop', 'lan', 'online', 'thi', 'noibo']
/** Hàng riêng dưới lưới, chỉ có khi mentor đăng nhập ở bản web máy chủ TiFa (R223): Bảng xếp hạng, Thiết kế (Workshop cơ cấu). */
const O_MAY_CHU: readonly TileId[] = ['xephang', 'thietke']
/** Hai mục nhỏ dưới 4 ô (làm quen đề thi, spec §6.7): Luật chơi, Robot mẫu. */
export type HomeLink = 'rules' | 'robots'
export const LINKS: readonly HomeLink[] = ['rules', 'robots']
/** Một chỗ chọn được trên màn chính: ô chế độ hoặc mục nhỏ. */
export type HomeItem = TileId | HomeLink

/**
 * Lưới ô của màn chính (máy tính), 3 cột: Giải đấu chiếm cột trái hai hàng; hàng trên Trận lẻ · Đấu tập rồi Nhiệm vụ;
 * hàng giữa Xưởng lập trình rồi Thi qua mạng LAN; hàng cuối Giải đấu ảo · Thi online, Thi nhiệm vụ, Giải nội bộ; dưới
 * cùng hàng mục nhỏ Luật chơi · Robot mẫu. Phím mũi tên đi theo lưới đó; đi ra ngoài lưới thì đứng yên.
 */
/** Khi có hai ô của bản máy chủ (hàng riêng) nằm giữa lưới ô và hàng mục nhỏ: ghi đè các hướng đi qua nó. */
const MOVES_THIETKE: Partial<Record<HomeItem, Partial<Record<'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight', HomeItem>>>> = {
  online: { ArrowDown: 'xephang' },
  thi: { ArrowDown: 'thietke' },
  noibo: { ArrowDown: 'thietke' },
  xephang: { ArrowUp: 'online', ArrowRight: 'thietke', ArrowDown: 'rules' },
  thietke: { ArrowUp: 'thi', ArrowLeft: 'xephang', ArrowDown: 'robots' },
  rules: { ArrowUp: 'xephang' },
  robots: { ArrowUp: 'thietke' },
}

const MOVES: Record<HomeItem, Partial<Record<'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight', HomeItem>>> = {
  tournament: { ArrowRight: 'match', ArrowDown: 'online' },
  match: { ArrowLeft: 'tournament', ArrowRight: 'missions', ArrowDown: 'workshop' },
  missions: { ArrowLeft: 'match', ArrowDown: 'lan' },
  workshop: { ArrowUp: 'match', ArrowLeft: 'tournament', ArrowRight: 'lan', ArrowDown: 'thi' },
  lan: { ArrowUp: 'missions', ArrowLeft: 'workshop', ArrowDown: 'noibo' },
  online: { ArrowUp: 'tournament', ArrowRight: 'thi', ArrowDown: 'rules' },
  thi: { ArrowUp: 'workshop', ArrowLeft: 'online', ArrowRight: 'noibo', ArrowDown: 'robots' },
  // Giải nội bộ (spec 2026-12-25 §6.1): ô cuối hàng cuối, dưới Thi qua mạng LAN.
  noibo: { ArrowUp: 'lan', ArrowLeft: 'thi', ArrowDown: 'robots' },
  // Hàng mục nhỏ nằm dưới cả lưới ô.
  rules: { ArrowUp: 'online', ArrowRight: 'robots' },
  robots: { ArrowUp: 'thi', ArrowLeft: 'rules' },
  // Chỉ tới được khi có ô (MOVES_THIETKE).
  thietke: {},
  xephang: {},
}

/** Chỗ kế tiếp khi bấm phím `key` ở `from` (phím khác ⇒ giữ nguyên). */
export function tileMove(from: HomeItem, key: string, thietKe = false): HomeItem {
  const k = key as keyof (typeof MOVES)[HomeItem]
  if (thietKe) {
    const hit = MOVES_THIETKE[from]?.[k]
    if (hit) return hit
  }
  return MOVES[from][k] ?? from
}

/** Nhãn chương trình của robot em: có bản lưu ở Xưởng và chọn chạy bản đó ⇒ "Của em vN", không thì "Mặc định". */
export function programText(saved: { version: number } | null, useMine = true): string {
  return saved && useMine ? `Của em v${saved.version}` : 'Mặc định'
}

/** Thang của thanh Tốc độ, m/s. */
const SPEED_SCALE = 0.6
/** Thang của thanh Chứa bóng (spec: `storage` / 10). */
const STORAGE_SCALE = 10
/** Tay vươn dài nhất của các robot mẫu (điểm kẹp cờ ra khỏi mũi khi duỗi hết, R166), m (Xe Cắm Cờ): thanh Cắm cờ đầy. */
const REACH_SCALE = 0.19

export interface RobotStats {
  speed: number
  storage: number
  flag: number
  speedText: string
  storageText: string
  flagText: string
}

const cm = (m: number) => `${Math.round(m * 100)} cm`
const num = (v: number) => String(v).replace('.', ',')

/** Tên robot kèm đế: "Mẫu Maker · 2 bánh". */
export function robotName(cfg: RobotConfig): string {
  return `${ROBOTS[cfg.type].name} · ${driveName(cfg.type, cfg.drive)}`
}

/**
 * Ba thanh của thẻ robot (0…1) lấy từ thông số thật: Tốc độ = V_MAX mặt bánh (mọi đế cùng động cơ TT; đế 4 bánh đi
 * ngang được), Chứa bóng = `storage` / 10 (kẹp 1), Cắm cờ = có kẹp cờ (nửa thanh) + tầm vươn khỏi mũi (`armOverhang`).
 */
export function robotStats(cfg: RobotConfig): RobotStats {
  const def = ROBOTS[cfg.type]
  // Tay vươn = điểm kẹp cờ ra khỏi mũi khung khi duỗi hết (R166: lúc thu điểm kẹp nằm trong thân).
  const reach = def.swing ? swingTip(def.swing, 1).z - def.size.l / 2 : armOverhang(def, 1)
  return {
    speed: Math.min(1, V_MAX / SPEED_SCALE),
    storage: Math.min(1, def.storage / STORAGE_SCALE),
    flag: def.flag ? Math.min(1, 0.5 + (0.5 * reach) / REACH_SCALE) : 0,
    speedText: `${num(V_MAX)} m/s${cfg.drive === 'diff2' ? '' : ' · đi ngang được'}`,
    storageText: cfg.type === 'sort' ? `${def.storage} bóng (hai ngăn)` : `${def.storage} bóng`,
    flagText: !def.flag ? 'Không cắm cờ' : reach > 0 ? `Kẹp cờ · tay vươn ${cm(reach)}` : 'Kẹp cờ',
  }
}

// ---------- DOM ----------
// Các màn phủ (.hm) chừa thanh trạng thái ở đáy: link "Mã nguồn (AGPL)" luôn thấy và bấm được (AGPL), kể cả ở màn chính.
const CSS = `
.hm { position: fixed; inset: 0 0 var(--sh-status, ${STATUS_H}px) 0; z-index: 40; overflow: auto; color: #eef2fa; font-family: var(--font); background: linear-gradient(160deg, #0b1440e6 0%, #18246ad0 45%, #3a1460b8 100%); }
.hm[hidden] { display: none; }
.hm-in { min-height: 100%; box-sizing: border-box; padding: 22px 26px 26px; display: flex; flex-direction: column; gap: 14px; }
.hm-top { display: flex; gap: 12px; align-items: flex-start; flex-wrap: wrap; }
.hm-brand { flex: 1; min-width: 0; }
.hm-brand h1 { margin: 0; font-size: clamp(22px, 4vw, 34px); font-weight: 900; letter-spacing: 1px; }
.hm-brand h1 b { color: #ff7a1a; }
.hm-sub { margin-top: 4px; color: #c2cbea; font-size: 13.5px; line-height: 1.5; }
.hm-sub b { color: #ffcf5a; }
.hm-chip { display: flex; gap: 8px; align-items: center; background: #0007; border-radius: 30px; padding: 6px 14px 6px 6px; font-size: 13px; }
.hm-chip i { width: 30px; height: 30px; border-radius: 50%; background: #ff7a1a; display: grid; place-items: center; font-style: normal; font-weight: 800; }
.hm-chip svg { color: #ffcf5a; }
.hm-gear { width: 40px; height: 40px; border-radius: 50%; border: 1px solid #fff3; background: #0006; color: #eef2fa; display: grid; place-items: center; cursor: pointer; padding: 0; }
.hm-gear:hover, .hm-gear:focus-visible { background: #fff2; }
.hm-sp { flex: 1; }
.hm-tiles { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1fr); grid-template-rows: 150px 150px auto; gap: 12px; max-width: 800px; }
.hm-tile { position: relative; overflow: hidden; text-align: left; border-radius: 12px; padding: 14px; color: #fff; border: 2px solid #fff2; box-shadow: 0 6px 18px #0007; cursor: pointer; font: inherit; }
.hm-tile h3 { margin: 0; font-size: 19px; font-weight: 900; text-transform: uppercase; letter-spacing: .5px; }
.hm-tile p { margin: 4px 0 0; font-size: 12.5px; color: #fffd; line-height: 1.4; }
.hm-tile p svg { vertical-align: -3px; }
.hm-tile[data-tile="tournament"] { grid-row: span 2; display: flex; flex-direction: column; justify-content: flex-end; background: linear-gradient(150deg, #e2384d, #9d1530); border-color: #fff8; }
.hm-tile[data-tile="tournament"] h3 { font-size: 26px; }
.hm-tile[data-tile="match"] { background: linear-gradient(150deg, #2463eb, #142f8a); }
.hm-tile[data-tile="missions"] { background: linear-gradient(150deg, #1fa860, #0d5e35); }
.hm-tile[data-tile="workshop"] { background: linear-gradient(150deg, #f2a516, #a35f00); }
.hm-tile[data-tile="lan"] { background: linear-gradient(150deg, #8a4fe0, #4a1d8f); }
.hm-tile[data-tile="online"] { background: linear-gradient(110deg, #0b7f8f, #123a7a); }
.hm-tile[data-tile="thi"] { background: linear-gradient(150deg, #e2a018, #8a3d0c); }
.hm-tile[data-tile="noibo"] { background: linear-gradient(150deg, #2f9e8f, #155a52); }
.hm-tile[data-tile="thietke"] { grid-column: 2 / -1; background: linear-gradient(110deg, #c2367a, #5a1a6e); padding: 10px 14px; }
.hm-tile[data-tile="xephang"] { background: linear-gradient(110deg, #e0620a, #7d2a06); padding: 10px 14px; }
.hm-tile[aria-current="true"] { outline: 3px solid #ffcf5a; outline-offset: 2px; }
.hm-tile:hover { filter: brightness(1.08); }
.hm-tile .k { position: absolute; right: 12px; top: 10px; font-size: 11px; background: #0005; padding: 2px 8px; border-radius: 10px; }
.hm-tile:not([aria-current="true"]) .k { display: none; }
.hm-hint { color: #aab3c7; font-size: 12.5px; }
.hm-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; max-width: 800px; }
.hm-links { display: flex; flex-wrap: wrap; gap: 10px; max-width: 800px; }
.hm-link { display: inline-flex; gap: 8px; align-items: center; font: 800 14px var(--font); color: #eef2fa; background: #0007; border: 1px solid #fff3; border-radius: 10px; padding: 9px 16px; cursor: pointer; }
.hm-link small { font-weight: 500; color: #c2cbea; font-size: 12px; }
.hm-link:hover { background: #fff2; }
.hm-link[aria-current="true"] { outline: 3px solid #ffcf5a; outline-offset: 2px; }
@media (max-width: 700px) {
  .hm-in { padding: 16px; }
  .hm-tiles { grid-template-columns: minmax(0, 1fr); grid-template-rows: none; }
  .hm-tile[data-tile="tournament"] { grid-row: auto; grid-column: auto; }
  .hm-tile[data-tile="tournament"] { min-height: 120px; }
  .hm-tile[data-tile="online"], .hm-tile[data-tile="thietke"] { grid-column: auto; }
}
/* Trước trận: chọn robot như chọn đội. */
.pk-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.pk-row > b { min-width: 110px; font-size: 12.5px; color: #c2cbea; }
.pk-seg button { font: 700 13px var(--font); color: #eef2fa; background: #0006; border: 1px solid #fff3; border-radius: 8px; padding: 7px 12px; cursor: pointer; }
.pk-seg button[aria-pressed="true"] { background: #ffcf5a; color: #221; border-color: #ffcf5a; }
.pk-cards { display: flex; flex-wrap: wrap; gap: 10px; }
.pk-card { flex: 1 1 160px; max-width: 210px; box-sizing: border-box; text-align: left; background: #0008; color: #eef2fa; border-radius: 12px; padding: 12px; border: 2px solid #fff2; cursor: pointer; font: inherit; }
.pk-card[aria-pressed="true"] { border-color: #ffcf5a; box-shadow: 0 0 0 2px #ffcf5a55; }
.pk-card h4 { margin: 0 0 6px; font-size: 14px; }
.pk-bar { font-size: 11.5px; color: #ccd; margin: 5px 0; }
.pk-bar > span { display: block; height: 6px; border-radius: 3px; background: #333a55; margin-top: 3px; }
.pk-bar > span > i { display: block; height: 100%; border-radius: 3px; background: #ffcf5a; }
.pk-bar small { color: #aab3c7; }
.prog { display: inline-block; font-size: 11px; padding: 2px 8px; border-radius: 10px; background: #556; color: #dde; font-weight: 700; margin-top: 6px; }
.prog[data-mine="true"] { background: #f2a516; color: #221; }
.pk-card select { font: 12px var(--font); margin-top: 6px; max-width: 100%; }
.pk-acts { display: flex; gap: 10px; flex-wrap: wrap; }
.pk-acts button { display: inline-flex; gap: 6px; align-items: center; font: 800 15px var(--font); border-radius: 10px; padding: 10px 18px; cursor: pointer; border: 1px solid #fff4; background: #0006; color: #eef2fa; }
.pk-acts button.main { background: #1fa860; border-color: #1fa860; color: #fff; }
.pk-note { font-size: 12.5px; color: #aab3c7; }
.pk-draft { background: #f2a51626; border: 1px solid #f2a51677; border-radius: 8px; padding: 6px 10px; }
.pk-draft .pk-note { color: #ffcf5a; font-weight: 700; }
.pk-draft button { font: 700 12.5px var(--font); color: #eef2fa; background: #0006; border: 1px solid #fff4; border-radius: 6px; padding: 4px 10px; cursor: pointer; }
.pk-note[data-ok="false"] { color: #ff8a7a; }
`

/** CSS chung của các màn phủ sân (.hm, .pk-*): màn Luật chơi / Robot mẫu dùng lại. */
export function injectCss(): void {
  if (document.getElementById('hm-css')) return
  const s = document.createElement('style')
  s.id = 'hm-css'
  s.textContent = CSS
  document.head.append(s)
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text !== undefined) e.textContent = text
  return e
}
const btn = (text: string, onClick: () => void, cls?: string): HTMLButtonElement => {
  const b = el('button', cls, text)
  b.type = 'button'
  b.onclick = onClick
  return b
}

/** Hàng nút chọn một (aria-pressed). */
function segment<T extends string>(items: [T, string][], value: T, onPick: (v: T) => void): HTMLElement {
  const box = el('span', 'pk-seg pk-row')
  for (const [v, text] of items) {
    const b = btn(text, () => onPick(v))
    b.setAttribute('aria-pressed', String(v === value))
    b.dataset.value = v
    box.append(b)
  }
  return box
}

const row = (title: string, ...items: HTMLElement[]) => {
  const r = el('div', 'pk-row')
  r.append(el('b', undefined, title), ...items)
  return r
}

export interface HomeInfo {
  season: string
  robot: string
  program: string
  player: string
  stars: number
  missions: { done: number; total: number }
  /** Giải đang dở / đã xong ("Đấu tiếp · trận x/y"), hay giải lưu bị hỏng; null = chưa có giải. */
  tournament?: { text: string; corrupt: boolean } | null
}

export interface Home {
  readonly shown: boolean
  show(info: HomeInfo): void
  hide(): void
  /** Phím ở màn chính (mũi tên đổi ô, Enter vào ô đang chọn); true nếu đã dùng phím. */
  key(e: KeyboardEvent): boolean
  /** Bật / tắt hai ô của bản máy chủ (Bảng xếp hạng, Thiết kế) sau khi dựng (dò mentor xong mới có). */
  setThietKe(on: boolean): void
}

const TILE_TEXT: Record<TileId, { title: string; text: (i: HomeInfo) => (string | Node)[] }> = {
  tournament: {
    title: 'Giải đấu',
    text: (i) =>
      i.tournament
        ? [Object.assign(document.createElement('b'), { textContent: i.tournament.text }), i.tournament.corrupt ? ' · bấm để mở Giải mới' : '']
        : ['Đúng luật FANROC · 8 đội · 1–2 bạn'],
  },
  match: { title: 'Trận lẻ · Đấu tập', text: () => ['Một trận 3 phút, hoặc sân tự do · một hoặc hai bạn'] },
  missions: { title: 'Nhiệm vụ', text: (i) => [`Con rùa robot · ${i.missions.done}/${i.missions.total} `, icon('check', 14)] },
  workshop: {
    title: 'Xưởng lập trình',
    text: () => ['Lập trình robot của em bằng khối'],
  },
  lan: { title: 'Thi qua mạng LAN', text: () => ['Hai máy, hai liên minh · cùng Wi-Fi'] },
  online: { title: 'Giải đấu ảo · Thi online', text: () => ['Đăng nhập Thing Notebook · đấu với đội ở xa qua Internet · máy Host của giải đấu ảo'] },
  thi: { title: 'Thi nhiệm vụ', text: () => ['Lượt thi online của Ban tổ chức · lập trình + lái tay · mentor đăng nhập'] },
  thietke: { title: 'Thiết kế', text: () => ['Workshop cơ cấu · tháo, lắp, quay thử 10 module · mentor'] },
  xephang: { title: 'Bảng xếp hạng', text: () => ['FanRoc Việt Nam và từng khu vực'] },
  noibo: { title: 'Giải nội bộ', text: () => ['Nhóm tự tổ chức · một máy hoặc hai máy LAN · không cần mạng'] },
}

const LINK_TEXT: Record<HomeLink, { title: string; text: string; icon: 'book' | 'robot' }> = {
  rules: { title: 'Luật chơi', text: '', icon: 'book' },
  robots: { title: 'Robot mẫu', text: '', icon: 'robot' },
}

export function createHome(root: HTMLElement, on: { open(item: HomeItem): void; settings(): void }, opts: { thietKe?: boolean } = {}): Home {
  injectCss()
  const box = el('section', 'hm')
  box.dataset.screen = 'home'
  box.setAttribute('aria-label', 'Màn chính')
  box.hidden = true
  const inner = el('div', 'hm-in')
  box.append(inner)
  root.append(box)

  let current: HomeItem = 'tournament'
  let thietKe = !!opts.thietKe
  let lastInfo: HomeInfo | null = null
  const tiles = {} as Record<HomeItem, HTMLButtonElement>
  const select = (t: HomeItem, focus: boolean) => {
    current = t
    for (const k of [...TILES, ...O_MAY_CHU, ...LINKS]) tiles[k]?.setAttribute('aria-current', String(k === t))
    if (focus) tiles[t]?.focus()
  }

  const render = (info: HomeInfo) => {
    lastInfo = info
    if (!thietKe && (O_MAY_CHU as readonly string[]).includes(current)) current = 'tournament'
    const brand = el('div', 'hm-brand')
    const h1 = el('h1')
    // Tên đầy đủ: ThingBot FanRoc Challenge; tên ngắn của bộ cài: TiFa (anh Tuấn chốt 10/11).
    h1.append('THINGBOT ', el('b', undefined, 'FANROC'), ' CHALLENGE')
    const sub = el('div', 'hm-sub')
    sub.dataset.role = 'robot-line'
    sub.append(`${info.season} · robot của em: ${info.robot} · chương trình: `, el('b', undefined, info.program))
    brand.append(h1, sub)
    const chip = el('div', 'hm-chip')
    chip.append(el('i', undefined, info.player.trim().charAt(0).toUpperCase() || 'B'), `${info.player} · `, icon('star', 14), String(info.stars))
    const gear = el('button', 'hm-gear')
    gear.type = 'button'
    gear.title = 'Cài đặt'
    gear.setAttribute('aria-label', 'Cài đặt')
    gear.append(icon('settings'))
    gear.onclick = (e) => {
      e.stopPropagation() // khung ⚙ đóng khi bấm ra ngoài: cú bấm mở không tính
      on.settings()
    }
    const top = el('div', 'hm-top')
    top.append(brand, chip, gear)

    const grid = el('div', 'hm-tiles')
    grid.setAttribute('role', 'group')
    grid.setAttribute('aria-label', 'Chế độ chơi')
    for (const t of thietKe ? [...TILES, ...O_MAY_CHU] : TILES) {
      const b = el('button', 'hm-tile')
      b.type = 'button'
      b.dataset.tile = t
      const p = el('p')
      p.append(...TILE_TEXT[t].text(info))
      b.append(el('h3', undefined, TILE_TEXT[t].title), p)
      if (t === 'tournament') b.append(el('span', 'k', 'Enter'))
      b.onclick = () => {
        select(t, false)
        on.open(t)
      }
      b.onfocus = () => select(t, false)
      tiles[t] = b
      grid.append(b)
    }
    const links = el('div', 'hm-links')
    links.setAttribute('role', 'group')
    links.setAttribute('aria-label', 'Làm quen đề thi')
    for (const l of LINKS) {
      const b = el('button', 'hm-link')
      b.type = 'button'
      b.dataset.link = l
      b.append(icon(LINK_TEXT[l].icon, 18), LINK_TEXT[l].title, ...(LINK_TEXT[l].text ? [el('small', undefined, LINK_TEXT[l].text)] : []))
      b.onclick = () => {
        select(l, false)
        on.open(l)
      }
      b.onfocus = () => select(l, false)
      tiles[l] = b
      links.append(b)
    }
    const foot = el('div', 'hm-foot')
    foot.append(el('div', 'hm-hint', 'Mũi tên chọn · Enter vào'), brandStrip(46))
    inner.replaceChildren(top, el('div', 'hm-sp'), grid, links, foot)
    select(current, false)
  }

  return {
    get shown() {
      return !box.hidden
    },
    show(info) {
      current = 'tournament'
      render(info)
      box.hidden = false
      tiles[current].focus()
    },
    hide() {
      box.hidden = true
    },
    setThietKe(v) {
      if (v === thietKe) return
      thietKe = v
      if (!box.hidden && lastInfo) {
        const had = document.activeElement
        render(lastInfo)
        if (had instanceof HTMLElement && had.dataset.tile && tiles[had.dataset.tile as HomeItem]) tiles[had.dataset.tile as HomeItem].focus()
      }
    },
    key(e) {
      if (box.hidden) return false
      if (e.key.startsWith('Arrow')) {
        select(tileMove(current, e.key, thietKe), true)
        return true
      }
      // Enter khi tiêu điểm ở ô: nút tự bấm (không mở hai lần); ngoài ô thì vào ô đang chọn.
      if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        on.open(current)
        return true
      }
      return false
    },
  }
}

// ---------- Trước trận ----------
export interface PickState {
  practice: boolean
  players: 1 | 2
  /** Bạn đang chọn robot (0 / 1). */
  player: 0 | 1
  names: [string, string]
  cfg(p: 0 | 1): RobotConfig
  /** Phiên bản chương trình bạn p đã lưu ở Xưởng cho robot cfg (null = chưa lưu). */
  saved(p: 0 | 1, cfg: RobotConfig): number | null
  alliance: Alliance
  skill: Skill
  runMine: boolean
  /** Có bản nháp chưa lưu ở Xưởng cho (bạn p, robot cfg) không (R94). */
  draft(p: 0 | 1, cfg: RobotConfig): boolean
  /** Dòng báo sau khi bấm Lưu bản nháp (null = không có). */
  draftMsg: { text: string; ok: boolean } | null
  /** Cảnh báo cho chương trình đã lưu của bạn p với robot cfg (vd. lưu theo luật cũ); null = không có. */
  warn?(p: 0 | 1, cfg: RobotConfig): string | null
  /** Số tay cầm đang nhận đúng bố cục (đủ 2 mà đang Một bạn ⇒ gợi ý chơi chia đôi màn hình). */
  pads?: number
}

export interface PickActions {
  saveDraft(p: 0 | 1, cfg: RobotConfig): void
  dropDraft(p: 0 | 1, cfg: RobotConfig): void
  setPlayer(p: 0 | 1): void
  /** Một bạn / Hai bạn (0.9.1: hai bạn ⇒ chia đôi màn hình, mỗi bạn một liên minh cùng một robot máy). */
  setPlayers(n: 1 | 2): void
  setCfg(p: 0 | 1, cfg: RobotConfig): void
  setPractice(v: boolean): void
  setAlliance(a: Alliance): void
  setSkill(s: Skill): void
  setRunMine(v: boolean): void
  start(): void
  home(): void
}

export interface Pick {
  readonly shown: boolean
  show(): void
  hide(): void
  /** Vẽ lại theo trạng thái mới (sau mỗi lần chọn). */
  render(): void
}

const SKILLS: [Skill, string][] = [['easy', 'Dễ'], ['medium', 'Vừa'], ['hard', 'Khó']]

export function createPick(root: HTMLElement, get: () => PickState, act: PickActions): Pick {
  injectCss()
  const box = el('section', 'hm')
  box.dataset.screen = 'pick'
  box.setAttribute('aria-label', 'Trước trận: chọn robot')
  box.hidden = true
  const inner = el('div', 'hm-in')
  box.append(inner)
  root.append(box)

  const card = (p: 0 | 1, type: RobotType, chosen: RobotConfig) => {
    const def = ROBOTS[type]
    const on = chosen.type === type
    // Thẻ của robot đang chọn giữ đế đang chọn; thẻ khác: đế đầu tiên của robot đó (cơ cấu giữ nguyên).
    const cfg: RobotConfig = on ? chosen : { type, drive: def.drives[0], actuator: def.actuator ?? chosen.actuator }
    const st = robotStats(cfg)
    const c = el('button', 'pk-card')
    c.type = 'button'
    c.dataset.robot = type
    c.setAttribute('aria-pressed', String(on))
    c.onclick = () => act.setCfg(p, cfg)
    const bar = (name: string, v: number, text: string) => {
      const b = el('div', 'pk-bar')
      const track = el('span')
      const fill = el('i')
      fill.style.width = `${Math.round(v * 100)}%`
      track.append(fill)
      b.append(`${name} `, el('small', undefined, text), track)
      return b
    }
    const v = get().saved(p, cfg)
    const label = programText(v === null ? null : { version: v }, get().runMine)
    const prog = el('span', 'prog', label)
    prog.dataset.mine = String(label !== 'Mặc định')
    c.append(el('h4', undefined, def.name), bar('Tốc độ', st.speed, st.speedText), bar('Chứa bóng', st.storage, st.storageText), bar('Cắm cờ', st.flag, st.flagText), prog)
    if (on && def.drives.length > 1) {
      const s = el('select')
      s.setAttribute('aria-label', `Đế của ${def.name}`)
      for (const d of def.drives) s.append(Object.assign(el('option', undefined, driveName(type, d)), { value: d }))
      s.value = cfg.drive
      s.onclick = (e) => e.stopPropagation()
      s.onchange = () => act.setCfg(p, { ...cfg, drive: s.value as Drive })
      c.append(s)
    }
    return c
  }

  const render = () => {
    const s = get()
    const p = s.player
    const chosen = s.cfg(p)
    const head = el('div', 'hm-brand')
    const h1 = el('h1')
    h1.style.fontSize = 'clamp(18px, 3vw, 24px)'
    h1.append(`CHỌN ROBOT · LIÊN MINH `, el('b', undefined, s.alliance === 'red' ? 'ĐỎ' : 'XANH'))
    h1.querySelector('b')!.style.color = s.alliance === 'red' ? '#ff6b7d' : '#7aa6ff'
    head.append(h1)
    const rows: HTMLElement[] = [
      row('Chế độ', segment([['match', 'Trận lẻ · 10 s + 3 phút'], ['practice', 'Đấu tập · không tính giờ']], s.practice ? 'practice' : 'match', (v) => act.setPractice(v === 'practice'))),
      row('Số bạn', segment([['1', 'Một bạn'], ['2', 'Hai bạn · chia đôi màn hình']], String(s.players) as '1' | '2', (v) => act.setPlayers(v === '2' ? 2 : 1))),
    ]
    if (s.players === 2) {
      const n = el('div', 'pk-note', `${s.names[0]} lái nửa trái (W A S D), ${s.names[1]} lái nửa phải (↑ ← ↓ →) — hoặc mỗi bạn một tay PS2. Mỗi bạn một liên minh, cùng một robot máy.`)
      n.dataset.role = 'two-note'
      rows.push(n)
    } else if ((s.pads ?? 0) >= 2) {
      const n = el('div', 'pk-note', 'Đã nhận 2 tay cầm — chọn Hai bạn để chơi chia đôi màn hình.')
      n.dataset.role = 'pads-note'
      rows.push(n)
    }
    if (s.players === 2) rows.push(row('Chọn robot cho', segment([['0', s.names[0]], ['1', s.names[1]]], String(p), (v) => act.setPlayer(Number(v) as 0 | 1))))
    const cards = el('div', 'pk-cards')
    cards.setAttribute('aria-label', 'Robot của em')
    for (const t of Object.keys(ROBOTS) as RobotType[]) cards.append(card(p, t, chosen))
    rows.push(cards)
    rows.push(row('Liên minh của em', segment([['red', 'Đỏ'], ['blue', 'Xanh']], s.alliance, (v) => act.setAlliance(v))))
    rows.push(row('Mức máy', segment(SKILLS, s.skill, (v) => act.setSkill(v))))
    const v = s.saved(p, chosen)
    if (v !== null) {
      rows.push(row('Robot của em chạy', segment([['mine', `Của em v${v}`], ['default', 'Mặc định']], s.runMine ? 'mine' : 'default', (m) => act.setRunMine(m === 'mine'))))
    } else rows.push(el('div', 'pk-note', 'Robot của em chạy chương trình mặc định. Vào Xưởng lập trình để sửa và lưu chương trình của em.'))
    const warn = s.warn?.(p, chosen)
    if (warn) {
      const w = el('div', 'pk-note', warn)
      w.dataset.role = 'old-program'
      w.dataset.ok = 'false'
      rows.push(w)
    }
    if (s.draft(p, chosen)) {
      // Trận chạy bản đã lưu (hoặc Mặc định); bản đang sửa ở Xưởng chỉ vào trận khi em lưu.
      const note = el('div', 'pk-row pk-draft')
      note.dataset.role = 'draft'
      note.append(el('span', 'pk-note', 'Chương trình đang sửa ở Xưởng chưa lưu'), btn('Lưu', () => act.saveDraft(p, chosen)), btn('Bỏ', () => act.dropDraft(p, chosen)))
      rows.push(note)
    }
    if (s.draftMsg) {
      const m = el('div', 'pk-note', s.draftMsg.text)
      m.dataset.role = 'draft-msg'
      m.dataset.ok = String(s.draftMsg.ok)
      m.setAttribute('role', 'status')
      rows.push(m)
    }
    const acts = el('div', 'pk-acts')
    const go = btn('', act.start, 'main')
    go.append(icon('play', 18), s.practice ? 'Vào đấu tập' : 'Vào trận')
    const back = btn('', act.home)
    back.append(icon('home', 18), 'Về màn chính')
    acts.append(go, back)
    inner.replaceChildren(head, ...rows, acts)
  }

  return {
    get shown() {
      return !box.hidden
    },
    show() {
      render()
      box.hidden = false
      box.querySelector<HTMLButtonElement>('.pk-acts .main')?.focus()
    },
    hide() {
      box.hidden = true
    },
    render() {
      if (!box.hidden) render()
    },
  }
}
