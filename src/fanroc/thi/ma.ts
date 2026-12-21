// Mã do máy trạm sinh cho mỗi lần chạy / lượt lái (maLan, maLuot): [a-z0-9]{16}, khớp /^[a-z0-9]{8,30}$/ của máy chủ.
export function maNgauNhien(): string {
  const b = new Uint8Array(16)
  globalThis.crypto.getRandomValues(b)
  return Array.from(b, (x) => (x % 36).toString(36)).join('')
}
