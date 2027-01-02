// Nhịp nền (pulse.ts): bộ đếm giờ trong Worker không bị trình duyệt hãm khi cửa sổ thu nhỏ / sang tab khác.
const post = (self as unknown as { postMessage(v: number): void }).postMessage.bind(self)
setInterval(() => post(0), 1000 / 60)
