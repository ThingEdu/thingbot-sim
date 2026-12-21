// Đồng hồ theo giờ máy chủ: đồng hồ máy học sinh có thể lệch hàng phút; đo lệch từ mỗi lần gọi API (kiểu NTP đơn giản).
type Mau = { lech: number; rtt: number }

export class DongHo {
  private mau: Mau[] = []
  /** Ghi một mẫu: máy chủ trả `gioMayChu`; gửi lúc `guiLuc`, nhận lúc `nhanLuc` (giờ máy, ms). */
  dat(gioMayChu: number, guiLuc: number, nhanLuc: number): void {
    this.mau.push({ lech: gioMayChu - (guiLuc + nhanLuc) / 2, rtt: nhanLuc - guiLuc })
    if (this.mau.length > 8) this.mau.shift()
  }
  /** Giờ máy chủ ước tính (ms) — dùng mẫu có vòng đi-về nhỏ nhất, vì sai số ≤ rtt/2. */
  bayGio(may: number = Date.now()): number {
    let tot: Mau | null = null
    for (const m of this.mau) if (!tot || m.rtt < tot.rtt) tot = m
    return may + (tot?.lech ?? 0)
  }
}
