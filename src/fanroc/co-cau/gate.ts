// Điều kiện hiện ô «Thiết kế» (Workshop cơ cấu): chỉ bản web chạy trên máy chủ TiFa (hoặc thử bằng ?workshop=1) và
// người đang đăng nhập là mentor / admin. Bản desktop (Tauri) không có.
export interface MoiTruong {
  tauri: boolean
  host: string
  search: string
}

const MAY_CHU_TIFA = 'tifa.thing.io.vn'

/** Ô Thiết kế có mở được không, theo môi trường trang và kết quả `/api/toi` (null = chưa đăng nhập / lỗi). */
export function coCauMoDuoc(env: MoiTruong, toi: { kind?: string } | null): boolean {
  if (env.tauri) return false
  const web = env.host === MAY_CHU_TIFA || new URLSearchParams(env.search).get('workshop') === '1'
  if (!web) return false
  return toi?.kind === 'mentor' || toi?.kind === 'admin'
}

/** Dò `${base}/api/toi`; mọi lỗi (mạng, không 200, JSON hỏng) ⇒ false. Sai môi trường ⇒ không gọi mạng. */
export async function kiemTraCoCau(fetchFn: typeof fetch, base: string, env: MoiTruong): Promise<boolean> {
  if (!coCauMoDuoc(env, { kind: 'mentor' })) return false
  try {
    const r = await fetchFn(`${base}/api/toi`, { credentials: 'same-origin' })
    if (r.status !== 200) return false
    return coCauMoDuoc(env, (await r.json()) as { kind?: string })
  } catch {
    return false
  }
}
