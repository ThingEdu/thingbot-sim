// Đọc danh sách đội từ tệp Excel (.xlsx) và ghi tệp Excel đơn giản cho trang Ban tổ chức. Không dùng DOMParser để chạy được
// cả trong node --test. Chỉ cần giá trị ô: định dạng, công thức (lấy giá trị đã lưu), ngày tháng không quan trọng.
import JSZip from 'jszip'

export interface DoiExcel { ten: string; truong: string; tinh: string; mentor: string }

const giaiMa = (s: string) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, h, d, t) =>
  h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(Number(d)) : ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[t.toLowerCase() as 'amp']!)
const thuocTinh = (the: string, ten: string) => giaiMa(new RegExp(`(?:^|\\s)${ten}\\s*=\\s*"([^"]*)"`).exec(the)?.[1] ?? '')
/** Chữ trong <si> / <is>: nối các <t>, bỏ phiên âm <rPh>. */
const chuTrong = (x: string) => [...x.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => giaiMa(m[1]!)).join('')
/** «AB12» ⇒ 27 (cột tính từ 0). */
const soCot = (r: string) => [...(/^[A-Z]+/.exec(r)?.[0] ?? '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1

/** Các trang tính theo thứ tự trong tệp, mỗi trang là mảng dòng, mỗi dòng là mảng chữ. */
export async function docXlsx(buf: ArrayBuffer | Uint8Array): Promise<string[][][]> {
  let zip: JSZip
  try { zip = await JSZip.loadAsync(buf) } catch { throw new Error('Không đọc được tệp. Hãy lưu dạng Excel .xlsx (không phải .xls cũ, không đặt mật khẩu).') }
  // Bỏ tiền tố không gian tên (<x:row>) mà vài phần mềm ghi ra.
  const doc = async (p: string) => (await zip.file(p)?.async('string'))?.replace(/<(\/?)[A-Za-z0-9]+:/g, '<$1') ?? ''
  const wb = await doc('xl/workbook.xml')
  if (!wb) throw new Error('Tệp này không phải tệp Excel .xlsx.')
  const lienKet = new Map([...(await doc('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\b([^>]*)>/g)].map((m) => [thuocTinh(m[1]!, 'Id'), thuocTinh(m[1]!, 'Target')]))
  const chung = [...(await doc('xl/sharedStrings.xml')).matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => chuTrong(m[1] ?? ''))
  const trang: string[][][] = []
  for (const s of wb.matchAll(/<sheet\b([^>]*)>/g)) {
    const dich = lienKet.get(thuocTinh(s[1]!, 'r:id')) ?? ''
    const xml = dich && await doc(dich.startsWith('/') ? dich.slice(1) : `xl/${dich}`)
    if (!xml) continue
    const dong: string[][] = []
    for (const r of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const o: string[] = []
      for (const c of (r[1] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const loai = thuocTinh(c[1]!, 't')
        const v = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(c[2] ?? '')?.[1] ?? ''
        const i = soCot(thuocTinh(c[1]!, 'r'))
        o[i < 0 ? o.length : i] = loai === 'e' ? '' : loai === 's' ? chung[Number(v)] ?? '' : loai === 'inlineStr' ? chuTrong(c[2] ?? '') : giaiMa(v)
      }
      dong.push(Array.from(o, (x) => (x ?? '').replace(/\s+/g, ' ').trim()))
    }
    trang.push(dong)
  }
  return trang
}

const khongDau = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const COT: Record<keyof DoiExcel, RegExp> = {
  ten: /^(ten )?doi( thi)?$/, truong: /^(ten )?truong( hoc)?$/, tinh: /^tinh( thanh( pho)?| tp)?$/,
  mentor: /^(tai khoan|email|tk)( cua)?( mentor| thay co)?( neu co)?$/,
}

/**
 * Danh sách đội trong sổ: trang đầu tiên có dòng tiêu đề chứa cả cột «Tên đội» và «Trường» (mẫu của trang này, hoặc trang
 * «Đăng ký» của sổ khu vực). Dòng không có tên đội bị bỏ qua; dòng có trường mà thiếu tên đội thì báo lỗi.
 */
export function doiTuTrang(trang: string[][][]): DoiExcel[] {
  for (const dong of trang) {
    for (let h = 0; h < Math.min(dong.length, 30); h++) {
      const td = dong[h]!.map(khongDau)
      const cot = Object.fromEntries(Object.entries(COT).map(([k, re]) => [k, td.findIndex((x) => re.test(x))])) as Record<keyof DoiExcel, number>
      if (cot.ten < 0 || cot.truong < 0) continue
      const ds: DoiExcel[] = []
      const thieu: string[] = []
      for (const o of dong.slice(h + 1)) {
        // Dấu «;» ngăn cột trong ô danh sách của trang ⇒ thay bằng dấu phẩy.
        const lay = (k: keyof DoiExcel) => (cot[k] < 0 ? '' : o[cot[k]] ?? '').replace(/\s*;\s*/g, ', ')
        const d = { ten: lay('ten'), truong: lay('truong'), tinh: lay('tinh'), mentor: lay('mentor') }
        if (d.ten) ds.push(d)
        else if (d.truong) thieu.push(d.truong)
      }
      if (thieu.length) throw new Error(`Có ${thieu.length} dòng có trường nhưng thiếu tên đội (${thieu.slice(0, 3).join(', ')}${thieu.length > 3 ? '…' : ''}). Điền tên đội rồi tải lại.`)
      if (!ds.length) throw new Error('Tệp chưa có đội nào: điền ít nhất một dòng dưới tiêu đề «Tên đội».')
      const thay = new Set<string>()
      for (const d of ds) {
        const k = `${d.ten}|${d.truong}`.toLowerCase()
        if (thay.has(k)) throw new Error(`Đội «${d.ten}» (${d.truong || 'chưa ghi trường'}) bị ghi hai lần. Đặt tên khác nhau để thẻ không lẫn.`)
        thay.add(k)
      }
      return ds
    }
  }
  throw new Error('Không thấy dòng tiêu đề có cột «Tên đội» và «Trường». Dùng tệp mẫu ở nút «Tải tệp mẫu».')
}

export const dongDoi = (d: DoiExcel) => [d.ten, d.truong, d.tinh, d.mentor].join('; ').replace(/(; )+$/, '')

const maHoa = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const tenCot = (i: number): string => (i >= 26 ? tenCot(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))

/** Ghi tệp .xlsx: mỗi trang có dòng đầu in đậm; mọi ô là chữ (PIN «012345» giữ số 0 đầu). */
export async function ghiXlsx(trang: { ten: string; rong: number[]; dong: string[][] }[]): Promise<Uint8Array> {
  const zip = new JSZip()
  const dau = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
  const M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const P = 'http://schemas.openxmlformats.org/package/2006'
  const CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
  zip.file('[Content_Types].xml', `${dau}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}.styles+xml"/>${trang.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CT}.worksheet+xml"/>`).join('')}</Types>`)
  zip.file('_rels/.rels', `${dau}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`)
  zip.file('xl/workbook.xml', `${dau}<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${trang.map((t, i) => `<sheet name="${maHoa(t.ten)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`)
  zip.file('xl/_rels/workbook.xml.rels', `${dau}<Relationships xmlns="${P}/relationships">${trang.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${trang.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`)
  zip.file('xl/styles.xml', `${dau}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="12"/><name val="Arial"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1D3A7A"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf numFmtId="49" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="2" borderId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`)
  trang.forEach((t, i) => {
    const o = (v: string, r: number, c: number) => `<c r="${tenCot(c)}${r + 1}" s="${r ? 0 : 1}" t="inlineStr"><is><t xml:space="preserve">${maHoa(v)}</t></is></c>`
    zip.file(`xl/worksheets/sheet${i + 1}.xml`, `${dau}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${t.rong.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" style="0" customWidth="1"/>`).join('')}</cols><sheetData>${t.dong.map((d, r) => `<row r="${r + 1}">${d.map((v, c) => o(v, r, c)).join('')}</row>`).join('')}</sheetData></worksheet>`)
  })
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}

const TIEU_DE = ['Tên đội', 'Trường', 'Tỉnh', 'Email mentor (nếu có)']
/** Tệp mẫu: trang «Đội» để điền, trang «Ví dụ» để xem (không được đọc vì trang «Đội» đứng trước). */
export const tepMau = () => ghiXlsx([
  { ten: 'Đội', rong: [28, 36, 20, 34], dong: [TIEU_DE] },
  {
    ten: 'Ví dụ', rong: [28, 36, 20, 34], dong: [TIEU_DE,
      ['Rồng Lửa', 'Trường mẫu A', 'Hà Nội', ''], ['Sao Băng', 'Trường mẫu A', 'Hà Nội', ''], ['Tre Xanh', 'Trường mẫu B', 'Đà Nẵng', ''], [],
      ['Mỗi dòng một đội. Điền vào trang «Đội», không điền ở trang này.'],
      ['Để trống cột email: TiFa cấp mã đội và PIN cho đội đó.'],
      ['Có email mentor Thing Notebook thì đội đăng nhập bằng tài khoản đó, không có mã.']],
  },
])
