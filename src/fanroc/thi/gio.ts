// Đồng hồ theo giờ máy chủ: đồng hồ máy học sinh có thể lệch hàng phút; đo lệch từ mỗi lần gọi API (kiểu NTP đơn giản).
type Mau = { lech: number; rtt: number }
/** Mẫu mới lệch khỏi ước lượng hiện tại quá chừng này (ms, cộng nửa vòng đi-về của nó) ⇒ đồng hồ máy vừa nhảy. */
const NHAY_MS = 2000

export class DongHo {
  private mau: Mau[] = []
  /** Ghi một mẫu: máy chủ trả `gioMayChu`; gửi lúc `guiLuc`, nhận lúc `nhanLuc` (giờ máy, ms). */
  dat(gioMayChu: number, guiLuc: number, nhanLuc: number): void {
    const m = { lech: gioMayChu - (guiLuc + nhanLuc) / 2, rtt: nhanLuc - guiLuc }
    const tot = this.tot()
    // Đồng hồ máy vừa nhảy (chỉnh giờ, ngủ máy): mẫu cũ sai cả, bỏ hết để không theo giờ cũ tới 8 nhịp.
    if (tot && Math.abs(m.lech - tot.lech) > NHAY_MS + m.rtt / 2) this.mau = []
    this.mau.push(m)
    if (this.mau.length > 8) this.mau.shift()
  }
  /** Giờ máy chủ ước tính (ms) — dùng mẫu có vòng đi-về nhỏ nhất, vì sai số ≤ rtt/2. */
  bayGio(may: number = Date.now()): number {
    return may + (this.tot()?.lech ?? 0)
  }
  private tot(): Mau | null {
    let tot: Mau | null = null
    for (const m of this.mau) if (!tot || m.rtt < tot.rtt) tot = m
    return tot
  }
}
