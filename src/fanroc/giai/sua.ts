// Khung sửa giải (admin): ô đội là chữ "Tên; Trường; Tỉnh; tài khoản mentor" nên phải ghép lại từng dòng với mã đội cũ — giữ mã thì
// lịch và kết quả không lệch. Thuần, chạy được trong Node (sua.test.ts).

export interface DoiNhap {
  ten: string
  truong: string
  tinh: string
  /** Tài khoản mentor (Thing Notebook) của đội: để điểm vào Bảng xếp hạng; chỉ admin thấy. */
  mentor?: string
}
export interface DoiCo extends DoiNhap {
  id: string
}

/**
 * Ghép dòng mới với đội cũ: (1) dòng trùng đúng tên đội cũ giữ mã đó (đổi thứ tự không lệch đội); (2) dòng còn lại
 * lấy lần lượt các mã cũ chưa dùng theo thứ tự — đó là đổi tên; (3) dư dòng thì là đội mới (không mã).
 * Mã cũ không được ghép là đội bị bỏ.
 */
export function ghepDoi(cu: readonly DoiCo[], dong: readonly DoiNhap[]): (DoiNhap & { id?: string })[] {
  const theoTen = new Map<string, string[]>()
  for (const d of cu) theoTen.set(d.ten, [...(theoTen.get(d.ten) ?? []), d.id])
  const dung = new Set<string>()
  const ra: (DoiNhap & { id?: string })[] = dong.map((d) => {
    const ids = theoTen.get(d.ten)
    const id = ids?.find((x) => !dung.has(x))
    if (id) dung.add(id)
    return id ? { id, ...d } : { ...d }
  })
  const conLai = cu.map((d) => d.id).filter((id) => !dung.has(id))
  for (const d of ra) {
    if (d.id || !conLai.length) continue
    d.id = conLai.shift()!
  }
  return ra
}

/** Đội → dòng chữ cho ô nhập. */
export function dongDoi(ds: readonly DoiNhap[]): string {
  return ds
    .map((d) => {
      const o = [d.ten, d.truong, d.tinh, d.mentor ?? '']
      while (o.length > 1 && !o[o.length - 1]) o.pop() // chỉ bỏ ô trống ở cuối, giữ vị trí cột
      return o.join('; ')
    })
    .join('\n')
}
