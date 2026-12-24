// Mô hình giải đấu ảo TiFa: giải (một khu vực) → bảng (một cụm sân, một máy Host) → lịch, kết quả.
// Hàm thuần: trả bản sao mới, không sửa đầu vào. Lỗi = LoiGiai mang mã HTTP.
// Luật anh Tuấn chốt 19/12/2026: bảng 8–30 đội, giải ≤ 100 đội; chỉ Host của bảng ghi lịch/kết quả
// (admin cũng không sửa điểm); chỉ kết quả trọng tài đã xác nhận được gửi; gửi lại cùng trận = thi lại.
import { randomBytes } from 'node:crypto'

export const GIOI_HAN = {
  ten: 120, bang: 12, doiMin: 8, doiMax: 30, doiGiai: 100, tran: 400,
  diem: 5000, heSoMin: 100, heSoMax: 300, maGui: 64, ghiChu: 500,
}

export class LoiGiai extends Error {
  constructor(http, message) { super(message); this.http = http }
}

const chu = (v) => (typeof v === 'string' ? v.trim() : '')
const sai = (msg) => { throw new LoiGiai(400, msg) }

function taoId() {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789'
  return Array.from(randomBytes(10), (b) => abc[b % abc.length]).join('')
}

export function taoGiai(input, tao, now) {
  const ten = chu(input?.ten)
  if (!ten || ten.length > GIOI_HAN.ten) sai('Tên giải phải có, tối đa 120 ký tự.')
  const bangVao = Array.isArray(input.bang) ? input.bang : []
  if (bangVao.length < 1 || bangVao.length > GIOI_HAN.bang) sai(`Giải cần 1–${GIOI_HAN.bang} bảng.`)
  let soDoi = 0
  const bang = bangVao.map((b, i) => {
    const tenBang = chu(b?.ten)
    if (!tenBang || tenBang.length > GIOI_HAN.ten) sai(`Bảng ${i + 1} thiếu tên sân.`)
    const host = chu(b.host).toLowerCase()
    if (!host) sai(`${tenBang}: chưa có tài khoản Host.`)
    const doiVao = Array.isArray(b.doi) ? b.doi : []
    if (doiVao.length < GIOI_HAN.doiMin || doiVao.length > GIOI_HAN.doiMax) {
      sai(`${tenBang}: mỗi bảng ${GIOI_HAN.doiMin}–${GIOI_HAN.doiMax} đội (đang có ${doiVao.length}).`)
    }
    const doi = doiVao.map((d) => {
      const tenDoi = chu(d?.ten)
      if (!tenDoi || tenDoi.length > GIOI_HAN.ten) sai(`${tenBang}: có đội chưa có tên.`)
      soDoi++
      return { id: `d${soDoi}`, ten: tenDoi, truong: chu(d.truong), tinh: chu(d.tinh) }
    })
    return { id: `b${i + 1}`, ten: tenBang, host, doi, tranDau: [], ketQua: {}, capNhat: now }
  })
  if (soDoi > GIOI_HAN.doiGiai) sai(`Một giải (khu vực) tối đa ${GIOI_HAN.doiGiai} đội (đang có ${soDoi}).`)
  return {
    id: taoId(), ten, vung: chu(input.vung), ngay: chu(input.ngay),
    trangThai: 'chuan-bi', tao, taoLuc: now, bang,
  }
}

// Bản sao giải + bảng cần sửa; kiểm tra quyền Host.
function layBang(g, bangId, user) {
  const i = g.bang.findIndex((b) => b.id === bangId)
  if (i < 0) throw new LoiGiai(404, 'Không có bảng này.')
  if (chu(user?.username).toLowerCase() !== g.bang[i].host) {
    throw new LoiGiai(403, 'Chỉ tài khoản Host của bảng mới được cập nhật bảng này.')
  }
  const moi = structuredClone(g)
  return { moi, b: moi.bang[i] }
}

const cungTran = (a, b) => a.luot === b.luot
  && a.do[0] === b.do[0] && a.do[1] === b.do[1] && a.xanh[0] === b.xanh[0] && a.xanh[1] === b.xanh[1]

export function datLich(g, bangId, user, tranDau, now) {
  const { moi, b } = layBang(g, bangId, user)
  if (!Array.isArray(tranDau) || tranDau.length > GIOI_HAN.tran) sai(`Lịch phải là danh sách tối đa ${GIOI_HAN.tran} trận.`)
  const doiBang = new Set(b.doi.map((d) => d.id))
  const ids = new Set()
  const lich = tranDau.map((t) => {
    const id = chu(t?.id)
    if (!id || id.length > 32 || ids.has(id)) sai('Mã trận thiếu hoặc trùng.')
    ids.add(id)
    if (!Number.isInteger(t.luot) || t.luot < 1) sai(`Trận ${id}: lượt phải là số nguyên ≥ 1.`)
    const hai = (x) => Array.isArray(x) && x.length === 2 && x.every((v) => typeof v === 'string')
    if (!hai(t.do) || !hai(t.xanh)) sai(`Trận ${id}: mỗi liên minh đúng 2 đội.`)
    const bon = [...t.do, ...t.xanh]
    if (new Set(bon).size !== 4) sai(`Trận ${id}: 4 đội phải khác nhau.`)
    if (!bon.every((d) => doiBang.has(d))) sai(`Trận ${id}: có đội không thuộc bảng.`)
    return { id, luot: t.luot, do: [t.do[0], t.do[1]], xanh: [t.xanh[0], t.xanh[1]] }
  })
  for (const tranId of Object.keys(b.ketQua)) {
    const cu = b.tranDau.find((t) => t.id === tranId)
    const moiT = lich.find((t) => t.id === tranId)
    if (!moiT || (cu && !cungTran(cu, moiT))) {
      throw new LoiGiai(409, `Trận ${tranId} đã có kết quả, không được đổi hay xoá.`)
    }
  }
  b.tranDau = lich
  b.capNhat = now
  return moi
}

const soHopLe = (v, max) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max

export function ghiKetQua(g, bangId, tranId, user, kq, now) {
  const { moi, b } = layBang(g, bangId, user)
  const tran = b.tranDau.find((t) => t.id === tranId)
  if (!tran) throw new LoiGiai(404, 'Không có trận này trong lịch.')
  const maGui = chu(kq?.maGui)
  if (!maGui || maGui.length > GIOI_HAN.maGui) sai('Thiếu mã gửi.')
  const cu = b.ketQua[tranId]
  if (cu && cu.maGui === maGui) return moi // gửi lại cùng lần thi (mất mạng) — không phải thi lại
  const bon = [...tran.do, ...tran.xanh]
  const doiVao = kq.doi && typeof kq.doi === 'object' ? kq.doi : {}
  const khoa = Object.keys(doiVao)
  if (khoa.length !== 4 || !bon.every((d) => khoa.includes(d))) sai('Kết quả phải có đúng 4 đội của trận.')
  const doi = {}
  for (const d of bon) {
    const x = doiVao[d]
    if (!soHopLe(x?.diem, GIOI_HAN.diem) || !soHopLe(x?.phat, GIOI_HAN.diem)) sai(`Điểm đội ${d} không hợp lệ.`)
    doi[d] = { diem: x.diem, phat: x.phat }
  }
  // Điểm trận có thể âm (bóng sai màu trừ điểm, scoring.ts); điểm từng đội thì không (đã chặn 0 khi tính).
  if (!(typeof kq.diemTran === 'number' && Number.isFinite(kq.diemTran) && Math.abs(kq.diemTran) <= GIOI_HAN.diem)) sai('Điểm trận không hợp lệ.')
  if (!(typeof kq.heSo === 'number' && kq.heSo >= GIOI_HAN.heSoMin && kq.heSo <= GIOI_HAN.heSoMax)) {
    sai(`Hệ số nhân phải trong ${GIOI_HAN.heSoMin}–${GIOI_HAN.heSoMax} %.`)
  }
  const ghiChu = chu(kq.ghiChu).slice(0, GIOI_HAN.ghiChu)
  const lichSu = cu ? [...cu.lichSu, (({ lichSu: _, ...r }) => r)(cu)] : []
  b.ketQua[tranId] = {
    maGui, doi, diemTran: kq.diemTran, heSo: kq.heSo, ghiChu,
    boi: chu(user.username).toLowerCase(), luc: now, lanThi: cu ? cu.lanThi + 1 : 1, lichSu,
  }
  b.capNhat = now
  if (moi.trangThai === 'chuan-bi') moi.trangThai = 'dang-thi'
  return moi
}

// Bản cho người xem (đã đăng nhập): không lộ tài khoản Host, người tạo, người ghi.
export function congKhai(g) {
  const c = structuredClone(g)
  delete c.tao
  for (const b of c.bang) {
    b.coHost = !!b.host
    delete b.host
    for (const r of Object.values(b.ketQua)) {
      delete r.boi
      for (const l of r.lichSu) delete l.boi
    }
  }
  return c
}
