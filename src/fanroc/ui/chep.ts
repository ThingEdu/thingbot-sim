// Chép chữ vào bộ nhớ tạm: Clipboard API nếu có, không thì (hoặc khi bị từ chối) gọi `duPhong` (thường là
// document.execCommand('copy') trên ô đã chọn). Không có navigator.clipboard (trang http, WebView cũ) vẫn chạy dự phòng.
type Clip = { writeText(s: string): Promise<void> } | undefined

export function chepChu(text: string, duPhong: () => void, clip: Clip = globalThis.navigator?.clipboard): void {
  if (clip) void clip.writeText(text).catch(() => duPhong())
  else duPhong()
}
