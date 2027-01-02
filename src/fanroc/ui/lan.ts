// Màn Thi qua mạng LAN (spec 2026-11-18-fanroc-lan-design.md): chọn Tạo phòng / Vào phòng (danh sách phòng nghe được +
// ô nhập IP), rồi phòng chờ hai cột Đỏ (máy chủ) | Xanh (máy khách) với nút Sẵn sàng. Phần thuần (lanSeats, localSeat,
// teamInfo) chạy được trong Node (lan.test.ts); createLanScreen dựng DOM, phủ sân như màn giải đấu.
import { ROBOTS, type RobotConfig, type RobotType } from '../robots.ts'
import type { Skill } from '../agent.ts'
import type { LanRoom } from '../net/backend.ts'
import { PROTO, type Stage, type TeamInfo } from '../net/room.ts'
import { injectCss, robotCard, robotName } from './home.ts'

export type Role = 'host' | 'guest'

/**
 * Ghế của trận hai máy, thứ tự [Đỏ 0, Xanh 0, Đỏ 1, Xanh 1]: máy chủ = Đỏ (bạn 1 ô 0, bạn 2 hoặc máy ô 2), máy khách =
 * Xanh (ô 1, ô 3). `who` nói ai lái: bạn p của máy nào, hay robot máy (chạy trên máy chủ) theo mức của liên minh đó.
 */
export type SeatWho = { side: Role; player: 0 | 1 } | { side: Role; agent: Skill }
export function lanSeats(host: TeamInfo, guest: TeamInfo): { cfgs: RobotConfig[]; teams: string[]; who: SeatWho[] } {
  const second = (side: Role, t: TeamInfo): SeatWho => (t.players === 2 ? { side, player: 1 } : { side, agent: t.skill })
  return {
    cfgs: [host.robots[0], guest.robots[0], host.robots[1], guest.robots[1]],
    teams: [host.team, guest.team, host.team2, guest.team2],
    who: [{ side: 'host', player: 0 }, { side: 'guest', player: 0 }, second('host', host), second('guest', guest)],
  }
}

/** Ghế của bạn p trên máy này (−1: máy chỉ một bạn mà hỏi bạn 2). */
export function localSeat(role: Role, p: 0 | 1, players: 1 | 2): number {
  if (p === 1 && players !== 2) return -1
  return (role === 'host' ? 0 : 1) + (p === 1 ? 2 : 0)
}

/** Thông tin đội gửi cho máy kia: tên, số bạn, hai robot, mức máy cho ghế trống. */
export function teamInfo(o: { names: readonly [string, string]; players: 1 | 2; robots: [RobotConfig, RobotConfig]; skill: Skill; machine: string; app: string }): TeamInfo {
  return {
    team: o.names[0].trim() || 'Bạn 1',
    team2: o.players === 2 ? o.names[1].trim() || 'Bạn 2' : o.machine,
    players: o.players,
    robots: o.robots,
    skill: o.skill,
    app: o.app,
  }
}

export type LanView =
  | { kind: 'choose'; desktop: boolean; rooms: LanRoom[]; addr: string; note: string | null; busy: boolean; online?: boolean; nhatKy?: string | null }
  | {
      kind: 'lobby'
      role: Role
      stage: Stage
      host: TeamInfo | null
      guest: TeamInfo | null
      ready: [boolean, boolean]
      addrs: string[]
      note: string | null
      rtt: number | null
      online?: boolean
      /** Trận Giải nội bộ: số bạn hai máy lệch với trận ⇒ không cho bấm Sẵn sàng (lời nhắc ở `note`). */
      khoa?: boolean
      /** Có nhật ký mạng của trận vừa rồi: lời báo sau khi lưu ('' = chưa lưu). Không có thì ẩn nút. */
      nhatKy?: string | null
    }

export interface LanActions {
  create(): void
  join(addr: string): void
  setAddr(addr: string): void
  ready(on: boolean): void
  /** Đổi robot của bạn p máy này ở phòng chờ. */
  setRobot(p: 0 | 1, cfg: RobotConfig): void
  /** Chương trình robot đó sẽ chạy: «Của em v3» / «Mặc định». */
  program(p: 0 | 1, cfg: RobotConfig): string
  leave(): void
  home(): void
  /** Lưu nhật ký mạng của trận vừa rồi ra tệp. */
  luuNhatKy(): void
  /** Màn Giải nội bộ (cùng màn với ô của màn chính). */
  noiBo(): void
}

export interface LanScreen {
  readonly shown: boolean
  show(v: LanView): void
  hide(): void
}

const CSS = `
.ln-in { max-width: 900px; }
.ln-in h1 { font-size: clamp(18px, 3vw, 26px) !important; margin: 0; }
.ln-box { background: #0007; border: 1px solid #fff2; border-radius: 12px; padding: 12px 14px; display: grid; gap: 10px; min-width: 0; }
.ln-box h3 { margin: 0; font-size: 14px; color: #ffcf5a; letter-spacing: .4px; }
.ln-two { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
.ln-side { border-radius: 12px; padding: 12px 14px; display: grid; align-content: start; gap: 6px; border: 2px solid #fff3; }
.ln-side[data-side="host"] { background: linear-gradient(150deg, #e2384d55, #9d153055); }
.ln-side[data-side="guest"] { background: linear-gradient(150deg, #2463eb55, #142f8a55); }
.ln-side h3 { margin: 0; font-size: 16px; }
.ln-side .who { font-size: 13px; color: #dfe6f5; line-height: 1.5; }
.ln-side .rd { font-weight: 800; font-size: 13px; }
.ln-side .rd[data-on="true"] { color: #7be3a6; }
.ln-side .rd[data-on="false"] { color: #ffcf5a; }
.ln-rooms { display: grid; gap: 6px; }
.ln-rooms button { text-align: left; font: 700 14px var(--font); padding: 8px 12px; border-radius: 8px; border: 1px solid #fff3; background: #ffffff12; color: #eef2fa; cursor: pointer; }
.ln-rooms button small { font-weight: 400; color: #aab3c7; margin-left: 8px; }
.ln-doi { justify-self: start; font: 800 13px var(--font); color: #eef2fa; background: #0006; border: 1px solid #fff6; border-radius: 8px; padding: 7px 14px; cursor: pointer; }
.ln-doi[aria-expanded="true"] { background: #ffcf5a; color: #221; border-color: #ffcf5a; }
.ln-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.ln-row button { display: inline-flex; gap: 6px; align-items: center; font: 800 15px var(--font); border-radius: 10px; padding: 8px 18px; cursor: pointer; border: 1px solid #1fa860; background: #1fa860; color: #fff; }
.ln-row button:disabled { opacity: .45; cursor: default; }
.ln-row input { font: 700 15px var(--font); padding: 7px 9px; border-radius: 6px; border: 1px solid #fff4; background: #fff; color: #222; width: 220px; max-width: 100%; box-sizing: border-box; }
.ln-cap { font-size: 12.5px; color: #aab3c7; line-height: 1.5; }
.ln-ip { font: 800 22px var(--font); letter-spacing: .5px; color: #fff; }
.ln-note { font-size: 13px; font-weight: 700; color: #ff8a7a; }
.ln-net { font-size: 12.5px; color: #aab3c7; }
`

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text !== undefined) e.textContent = text
  return e
}
const btn = (text: string, onClick: () => void, cls?: string, key?: string): HTMLButtonElement => {
  const b = el('button', cls, text)
  b.type = 'button'
  b.onclick = onClick
  if (key) b.dataset.key = key
  return b
}

function side(role: Role, t: TeamInfo | null, ready: boolean, mine: boolean): HTMLElement {
  const box = el('div', 'ln-side')
  box.dataset.side = role
  box.append(el('h3', undefined, `${role === 'host' ? 'Liên minh Đỏ · máy chủ' : 'Liên minh Xanh · máy khách'}${mine ? ' (máy này)' : ''}`))
  if (!t) {
    box.append(el('div', 'who', role === 'guest' ? 'Đang chờ máy bạn vào phòng…' : '…'))
    return box
  }
  const who = el('div', 'who')
  who.append(`${t.team} · ${robotName(t.robots[0])}`, el('br'), `${t.team2} · ${robotName(t.robots[1])}${t.players === 2 ? '' : ' (robot máy)'}`)
  const rd = el('div', 'rd', ready ? 'Đã sẵn sàng' : 'Chưa sẵn sàng')
  rd.dataset.on = String(ready)
  box.append(who, rd)
  return box
}

/** Robot máy này còn đổi được không: ở phòng chờ và chưa bấm Sẵn sàng. */
export const doiDuoc = (v: Extract<LanView, { kind: 'lobby' }>): boolean =>
  (v.stage === 'lobby' || (v.role === 'host' && v.stage === 'waiting')) && !v.ready[v.role === 'host' ? 0 : 1]

const mang = (rtt: number) => `Mạng: ${Math.round(rtt)} ms`

export function createLanScreen(root: HTMLElement, act: LanActions): LanScreen {
  injectCss()
  if (!document.getElementById('ln-css')) {
    const s = el('style')
    s.id = 'ln-css'
    s.textContent = CSS
    document.head.append(s)
  }
  const box = el('section', 'hm')
  box.dataset.screen = 'lan'
  box.setAttribute('aria-label', 'Thi qua mạng LAN')
  box.hidden = true
  const inner = el('div', 'hm-in ln-in')
  box.append(inner)
  root.append(box)
  const acts = (...b: HTMLButtonElement[]) => {
    const a = el('div', 'pk-acts')
    a.append(...b)
    return a
  }
  let sig = ''
  let last: LanView | null = null
  /** Bảng chọn robot đang mở cho bạn nào của máy này (null: đóng). */
  let doi: 0 | 1 | null = null
  const moDoi = (p: 0 | 1 | null) => {
    doi = p
    sig = ''
    if (last) api.show(last)
  }

  const choose = (v: Extract<LanView, { kind: 'choose' }>): HTMLElement[] => {
    const make = el('div', 'ln-box')
    make.append(
      el('h3', undefined, v.online ? 'Tạo phòng — máy này là chủ phòng (liên minh Đỏ)' : 'Tạo phòng — máy này là máy chủ (liên minh Đỏ)'),
      el('div', 'ln-cap', v.online ? 'Chủ phòng chạy sân, đồng hồ và trọng tài. Gửi mã phòng 6 ký tự cho đội bạn; máy vào phòng là liên minh Xanh.' : 'Máy chủ chạy sân, đồng hồ và trọng tài. Máy bạn vào phòng sẽ là liên minh Xanh.'),
      acts(btn('Tạo phòng', act.create, 'main', 'create')),
    )
    const join = el('div', 'ln-box')
    join.append(el('h3', undefined, v.online ? 'Vào phòng — máy này là liên minh Xanh' : 'Vào phòng — máy này là máy khách (liên minh Xanh)'))
    if (v.desktop) {
      const list = el('div', 'ln-rooms')
      if (!v.rooms.length) list.append(el('div', 'ln-cap', v.online ? 'Chưa có phòng nào đang chờ — nhập mã phòng đội bạn gửi ở dưới.' : 'Đang tìm phòng trong mạng… (Wi-Fi chặn tìm phòng thì nhập IP máy chủ ở dưới)'))
      for (const r of v.rooms) {
        const b = btn('', () => act.join(r.addr), undefined, `room-${r.addr}`)
        b.append(r.name, el('small', undefined, r.proto === PROTO ? r.addr : `${r.addr} · khác phiên bản`))
        b.disabled = v.busy || r.proto !== PROTO
        list.append(b)
      }
      join.append(list)
    }
    const row = el('div', 'ln-row')
    const input = el('input')
    input.type = 'text'
    input.placeholder = v.online ? 'Mã phòng, vd. QWE234' : v.desktop ? 'IP máy chủ, vd. 192.168.1.23' : 'Hub trên máy này (trình duyệt)'
    input.value = v.addr
    input.setAttribute('aria-label', v.online ? 'Mã phòng' : 'Địa chỉ IP máy chủ')
    input.oninput = () => act.setAddr(input.value)
    input.onkeydown = (e) => {
      if (e.key === 'Enter') act.join(input.value)
    }
    const go = btn('Vào phòng', () => act.join(input.value), 'main', 'join')
    go.disabled = v.busy || (v.desktop && !input.value.trim())
    input.addEventListener('input', () => (go.disabled = v.busy || (v.desktop && !input.value.trim())))
    row.append(input, go)
    join.append(row)
    const out: HTMLElement[] = v.online
      ? [el('h1', undefined, 'Thi online'), el('div', 'ln-cap', 'Hai máy ở bất cứ đâu có Internet, cùng phiên bản TiFa, mỗi máy đăng nhập một tài khoản Thing Notebook. Mỗi máy một liên minh, một hoặc hai bạn (⚙ › Hai bạn chơi). Kết quả thi online không tính vào giải.')]
      : [el('h1', undefined, 'Thi qua mạng LAN'), el('div', 'ln-cap', 'Hai máy cùng một mạng Wi-Fi / LAN, cùng phiên bản TiFa. Mỗi máy một liên minh, một hoặc hai bạn (⚙ › Hai bạn chơi).')]
    if (v.note) out.push(el('div', 'ln-note', v.note))
    out.push(el('div', 'ln-two'), acts(btn('Về màn chính', act.home, undefined, 'home'), ...(v.online ? [] : [btn('Giải nội bộ', act.noiBo, undefined, 'noi-bo')])))
    out[out.length - 2].append(make, join)
    return out
  }

  const lobby = (v: Extract<LanView, { kind: 'lobby' }>): HTMLElement[] => {
    const out: HTMLElement[] = [el('h1', undefined, v.role === 'host' ? 'Phòng của máy này' : 'Đã vào phòng')]
    if (v.role === 'host') {
      const ip = el('div', 'ln-box')
      ip.append(
        el('h3', undefined, v.online ? 'Mã phòng — gửi cho đội bạn' : 'Máy bạn nhập địa chỉ này nếu không thấy phòng'),
        el('div', 'ln-ip', v.addrs.join(' · ') || '(không thấy card mạng)'),
      )
      ip.dataset.key = 'ma-phong'
      if (!v.online && !v.guest)
        ip.append(el('div', 'ln-cap', 'Máy bạn báo không tới được máy này? Tường lửa máy này phải cho TiFa nhận kết nối — Mac: Cài đặt hệ thống › Mạng › Tường lửa; Windows: lần đầu Tạo phòng bấm Cho phép (Allow) cho mạng Private.'))
      out.push(ip)
    }
    const two = el('div', 'ln-two')
    two.append(side('host', v.host, v.ready[0], v.role === 'host'), side('guest', v.guest, v.ready[1], v.role === 'guest'))
    out.push(two)
    const me = v.role === 'host' ? v.host : v.guest
    const mySide = two.children[v.role === 'host' ? 0 : 1]
    if (me && doiDuoc(v))
      for (const p of me.players === 2 ? ([0, 1] as const) : ([0] as const)) {
        const b = btn(doi === p ? 'Xong' : me.players === 2 ? `Đổi robot của ${p ? me.team2 : me.team}` : 'Đổi robot', () => moDoi(doi === p ? null : p), 'ln-doi', `doi-robot-${p}`)
        b.setAttribute('aria-expanded', String(doi === p))
        mySide.append(b)
      }
    if (v.note) out.push(el('div', 'ln-note', v.note))
    if (v.rtt !== null) out.push(el('div', 'ln-net', mang(v.rtt)))
    const mine = v.ready[v.role === 'host' ? 0 : 1]
    const ready = btn(mine ? 'Bỏ sẵn sàng' : 'Sẵn sàng', () => act.ready(!mine), mine ? undefined : 'main', 'ready')
    ready.disabled = v.stage !== 'lobby' || (!!v.khoa && !mine)
    out.push(acts(ready, btn('Rời phòng', act.leave, undefined, 'leave')))
    if (v.stage === 'loading') out.push(el('div', 'ln-cap', 'Đang dựng sân…'))
    if (me && doi !== null) {
      const p = doi
      const bang = el('div', 'ln-box')
      bang.dataset.key = 'chon-robot'
      const cards = el('div', 'pk-cards')
      cards.setAttribute('role', 'group')
      cards.setAttribute('aria-label', 'Chọn robot')
      for (const t of Object.keys(ROBOTS) as RobotType[]) {
        const c = robotCard(t, me.robots[p], (cfg) => act.setRobot(p, cfg), (cfg) => act.program(p, cfg))
        c.dataset.key = `robot-${t}`
        cards.append(c)
      }
      bang.append(el('h3', undefined, me.players === 2 ? `Chọn robot cho ${p ? me.team2 : me.team}` : 'Chọn robot của em'), cards)
      out.push(bang)
    }
    return out
  }

  const api: LanScreen = {
    get shown() {
      return !box.hidden
    },
    show(v) {
      last = v
      if (v.kind !== 'lobby' || !doiDuoc(v)) doi = null
      // Vẽ lại chỉ khi đổi (danh sách phòng hỏi mỗi giây): không mất chữ đang gõ / tiêu điểm. Độ trễ mạng đổi mỗi giây
      // thì chỉ thay chữ, không dựng lại nút đang bấm dở hay ô chọn đế đang mở.
      const s = JSON.stringify(v.kind === 'lobby' ? { ...v, rtt: v.rtt !== null } : v)
      const net = inner.querySelector('.ln-net')
      if (net && v.kind === 'lobby' && v.rtt !== null) net.textContent = mang(v.rtt)
      if (s === sig && !box.hidden) return
      const focusKey = (document.activeElement as HTMLElement | null)?.dataset?.key
      const typing = document.activeElement instanceof HTMLInputElement && box.contains(document.activeElement)
      sig = s
      box.dataset.view = v.kind
      if (typing && v.kind === 'choose' && inner.dataset.kind === 'choose') {
        // Đang gõ IP: chỉ thay phần danh sách phòng / lời báo, giữ ô nhập.
        const fresh = choose(v)
        const old = inner.querySelector('.ln-rooms')
        const neu = fresh.flatMap((n) => [...n.querySelectorAll('.ln-rooms')])[0]
        if (old && neu) old.replaceWith(neu)
      } else {
        inner.replaceChildren(...(v.kind === 'choose' ? choose(v) : lobby(v)))
        if (typeof v.nhatKy === 'string') {
          const k = el('div', 'ln-row')
          k.append(btn('Lưu nhật ký mạng trận vừa rồi', act.luuNhatKy, undefined, 'nhat-ky'), el('span', 'ln-cap', v.nhatKy || 'Trận bị giật thì lưu tệp này ở cả hai máy rồi gửi cho ThingEdu.'))
          inner.append(k)
        }
        inner.dataset.kind = v.kind
        if (focusKey) inner.querySelector<HTMLElement>(`[data-key="${focusKey}"]`)?.focus({ preventScroll: true })
      }
      box.hidden = false
    },
    hide() {
      box.hidden = true
      sig = ''
    },
  }
  return api
}
