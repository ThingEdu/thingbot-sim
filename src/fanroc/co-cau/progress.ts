// Tiến độ Workshop cơ cấu: nhiệm vụ đã đạt, lưu trong trình duyệt của máy đang dùng (không lên máy chủ).
export const KEY = 'tifa.coCau.v1';

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

/** Đọc tiến độ; chưa có / JSON hỏng / sai dạng / kho lỗi ⇒ rỗng. */
export function docTienDo(kv: KV): { daDat: string[] } {
  try {
    const raw = kv.getItem(KEY);
    if (!raw) return { daDat: [] };
    const o = JSON.parse(raw) as { daDat?: unknown } | null;
    const ds = o && Array.isArray(o.daDat) ? o.daDat : [];
    return { daDat: ds.filter((x): x is string => typeof x === 'string') };
  } catch {
    return { daDat: [] };
  }
}

/** Ghi một nhiệm vụ đã đạt (trùng thì bỏ qua). Kho lỗi (chế độ riêng tư, đầy) ⇒ im lặng. */
export function ghiDat(kv: KV, nhiemVuId: string): void {
  const t = docTienDo(kv);
  if (t.daDat.includes(nhiemVuId)) return;
  try {
    kv.setItem(KEY, JSON.stringify({ daDat: [...t.daDat, nhiemVuId] }));
  } catch {
    /* bỏ qua */
  }
}
