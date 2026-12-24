// Kho tệp giải đấu: mỗi giải một tệp JSON, ghi nguyên tử (tmp + rename), sao lưu 20 bản, nhật ký jsonl.
import { mkdir, readFile, writeFile, rename, copyFile, readdir, unlink, appendFile } from 'node:fs/promises'
import { join } from 'node:path'

const ID = /^[a-z0-9]{10}$/
const GIU_BAK = 20

export function makeKho(dir) {
  const bakDir = join(dir, 'bak')
  const hang = new Map() // id → Promise của lần ghi gần nhất (ghi tuần tự từng giải)
  let soBak = 0

  async function doc(id) {
    if (typeof id !== 'string' || !ID.test(id)) return null
    try { return JSON.parse(await readFile(join(dir, `${id}.json`), 'utf8')) } catch { return null }
  }

  async function ghiNgay(g, nhatKy) {
    await mkdir(bakDir, { recursive: true })
    const tep = join(dir, `${g.id}.json`)
    const luc = Date.now()
    try {
      await copyFile(tep, join(bakDir, `${g.id}-${luc}-${String(soBak++).padStart(6, '0')}.json`))
    } catch (e) { if (e.code !== 'ENOENT') throw e }
    const tmp = `${tep}.tmp`
    await writeFile(tmp, JSON.stringify(g))
    await rename(tmp, tep)
    await appendFile(join(dir, 'nhat-ky.jsonl'), JSON.stringify({ t: luc, id: g.id, ...nhatKy }) + '\n')
    const cu = (await readdir(bakDir)).filter((f) => f.startsWith(`${g.id}-`)).sort()
    for (const f of cu.slice(0, Math.max(0, cu.length - GIU_BAK))) await unlink(join(bakDir, f)).catch(() => {})
  }

  function ghi(g, nhatKy) {
    if (!g || typeof g.id !== 'string' || !ID.test(g.id)) return Promise.reject(new Error('id giải không hợp lệ'))
    const truoc = hang.get(g.id) || Promise.resolve()
    const lan = truoc.catch(() => {}).then(() => ghiNgay(g, nhatKy))
    hang.set(g.id, lan)
    lan.finally(() => { if (hang.get(g.id) === lan) hang.delete(g.id) }).catch(() => {})
    return lan
  }

  async function danhSach() {
    let tep = []
    try { tep = await readdir(dir) } catch { return [] }
    const ds = []
    for (const f of tep) {
      const m = /^([a-z0-9]{10})\.json$/.exec(f)
      if (!m) continue
      const g = await doc(m[1])
      if (g) ds.push({ id: g.id, ten: g.ten, vung: g.vung, ngay: g.ngay, trangThai: g.trangThai })
    }
    return ds.sort((a, b) => (b.ngay || '').localeCompare(a.ngay || '') || a.ten.localeCompare(b.ten))
  }

  return { doc, ghi, danhSach }
}
