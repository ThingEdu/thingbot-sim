// PRNG mulberry32 tách riêng khỏi world.ts để trang không có vật lý (trang xem giải) dùng được mà không kéo Rapier.

/** PRNG mulberry32: cùng seed thì cùng chuỗi số (dùng chung cho thế giới và agent). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
