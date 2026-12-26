// Gọi Cú Mentor (POST /api/cu) và đọc câu trả lời theo luồng. Phần thuần (không DOM) để kiểm thử bằng node.
// Máy chủ giữ khoá; client không có khoá nào.

export interface LuotCu {
  vai: 'hoi' | 'dap'
  noiDung: string
}
export interface CauHoiCu {
  cauHoi: string
  module: string
  chiTiet?: string
  lichSu: LuotCu[]
}
export type KetQuaCu = { ok: true; text: string; ngat: boolean } | { ok: false; status: number; loi: string }

export const MAX_CAU_HOI = 600
export const MAX_LICH_SU = 6
export const MAX_NOI_DUNG = 2000

const LOI_CHUNG = 'Cú chưa trả lời được, thử lại'

/** Chữ hiện theo mã trạng thái khi máy chủ không gửi `error` (401 luôn dùng chữ này). */
export function loiTheoMa(status: number): string {
  if (status === 401) return 'Phiên đăng nhập đã hết, đăng nhập lại'
  if (status === 403) return 'Tài khoản này chưa có quyền hỏi Cú'
  if (status === 404) return 'Cú chưa bật trên máy chủ này'
  if (status === 413) return 'Câu hỏi hoặc lịch sử quá dài, hãy hỏi ngắn hơn'
  if (status === 429) return 'Cú đang bận, thử lại sau ít giây'
  return LOI_CHUNG
}

/** Giữ 6 lượt gần nhất, mỗi lượt ≤ 2000 ký tự. */
export function catLichSu(ls: LuotCu[]): LuotCu[] {
  return ls.slice(-MAX_LICH_SU).map((l) => ({ vai: l.vai, noiDung: l.noiDung.slice(0, MAX_NOI_DUNG) }))
}

export function cauHoiHopLe(s: string): boolean {
  const n = s.trim().length
  return n >= 1 && n <= MAX_CAU_HOI
}

async function docLoi(res: Response): Promise<string> {
  if (res.status === 401) return loiTheoMa(401)
  try {
    const j = JSON.parse(await res.text()) as { error?: unknown }
    if (typeof j.error === 'string' && j.error.trim()) return j.error
  } catch {
    /* không phải JSON */
  }
  return loiTheoMa(res.status)
}

export async function hoiCu(
  fetchFn: typeof fetch,
  base: string,
  q: CauHoiCu,
  onChunk: (s: string) => void,
  signal?: AbortSignal,
): Promise<KetQuaCu> {
  const cauHoi = q.cauHoi.trim()
  if (!cauHoiHopLe(cauHoi)) return { ok: false, status: 0, loi: `Câu hỏi cần từ 1 đến ${MAX_CAU_HOI} ký tự` }
  const body = { module: q.module, cauHoi, ...(q.chiTiet ? { chiTiet: q.chiTiet } : {}), lichSu: catLichSu(q.lichSu) }
  let res: Response
  try {
    res = await fetchFn(`${base}/api/cu`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body),
      signal,
    })
  } catch {
    return { ok: false, status: 0, loi: signal?.aborted ? 'Đã dừng' : LOI_CHUNG }
  }
  if (!res.ok) return { ok: false, status: res.status, loi: await docLoi(res) }
  if (!res.body) return { ok: true, text: '', ngat: true }
  const rd = res.body.getReader()
  const dec = new TextDecoder()
  let text = ''
  let ngat = false
  try {
    for (;;) {
      const { done, value } = await rd.read()
      if (done) break
      const s = dec.decode(value, { stream: true })
      if (s) {
        text += s
        onChunk(s)
      }
      if (signal?.aborted) break
    }
    const rest = dec.decode()
    if (rest) {
      text += rest
      onChunk(rest)
    }
  } catch {
    ngat = true
  }
  if (signal?.aborted) {
    ngat = true
    rd.cancel().catch(() => {})
  }
  return { ok: true, text, ngat }
}

/** Dò máy chủ đã bật Cú chưa: POST `{}` ⇒ 400 (có khoá, thiếu câu hỏi) = bật, 404 = tắt. Mọi trường hợp khác ⇒ false. */
export async function coCu(fetchFn: typeof fetch, base: string): Promise<boolean> {
  try {
    const r = await fetchFn(`${base}/api/cu`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      body: '{}',
    })
    return r.status === 400
  } catch {
    return false
  }
}
