// Thi qua mạng khi cửa sổ bị che (0.9.11, R219): vòng vẽ (requestAnimationFrame) dừng hẳn lúc thu nhỏ / sang tab khác,
// mà trận chạy trong vòng vẽ của máy chủ ⇒ cả hai máy đứng. Nhịp nền gọi `beat` ~60 lần/s từ một Worker để phòng, sân và
// đường truyền chạy tiếp; chỉ bật khi đang ở trong phòng.

/** Không có khung vẽ nào chừng này ms ⇒ coi như vòng vẽ đang đứng (cửa sổ bị che mà hệ máy không báo ẩn). */
export const STARVED_MS = 250

/** Nhịp nền có phải chạy thay vòng vẽ lúc này không. */
export const starved = (hidden: boolean, now: number, lastFrame: number): boolean => hidden || now - lastFrame > STARVED_MS

export function createPulse(beat: () => void, spawn: () => Worker = () => new Worker(new URL('./pulse-worker.ts', import.meta.url), { type: 'module' })) {
  let w: Worker | null = null
  return {
    set(on: boolean): void {
      if (on === (w !== null)) return
      if (on) {
        w = spawn()
        w.onmessage = beat
      } else {
        w?.terminate()
        w = null
      }
    },
  }
}
