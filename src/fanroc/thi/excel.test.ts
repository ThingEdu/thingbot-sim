import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import { docXlsx, doiTuTrang, dongDoi, ghiXlsx, tepMau } from './excel.ts'

describe('excel', () => {
  it('ghi rồi đọc lại: dấu tiếng Việt, ký tự đặc biệt, số 0 đầu', async () => {
    const dong = [['Tên đội', 'Trường'], ['Rồng & <Lửa>', 'THCS "A"'], ['012345', '']]
    assert.deepEqual(await docXlsx(await ghiXlsx([{ ten: 'Đội', rong: [10, 10], dong }])), [dong])
  })
  it('đọc shared string có định dạng, ô trống tự đóng, công thức, ô thiếu', async () => {
    const z = new JSZip()
    z.file('xl/workbook.xml', '<workbook><sheets><sheet name="A" sheetId="1" r:id="rId9"/></sheets></workbook>')
    z.file('xl/_rels/workbook.xml.rels', '<Relationships><Relationship Target="/xl/worksheets/s.xml" Id="rId9"/></Relationships>')
    z.file('xl/sharedStrings.xml', '<sst><si><r><rPr><b/></rPr><t>Tên </t></r><r><t>đội</t></r></si><si/><si><t>Trường</t></si></sst>')
    z.file('xl/worksheets/s.xml', '<worksheet><sheetData><row r="1"/><row r="2"><c r="B2" t="s"><v>0</v></c><c r="C2" s="4"/><c r="D2" t="s"><v>2</v></c></row><row r="3"><c r="B3" t="str"><f>X</f><v>S&#225;o</v></c><c r="D3"><v>7</v></c><c r="E3" t="e"><v>#N/A</v></c></row></sheetData></worksheet>')
    const t = await docXlsx(await z.generateAsync({ type: 'uint8array' }))
    assert.deepEqual(t, [[[], ['', 'Tên đội', '', 'Trường'], ['', 'Sáo', '', '7', '']]])
    assert.deepEqual(doiTuTrang(t), [{ ten: 'Sáo', truong: '7', tinh: '', mentor: '' }])
  })
  it('tìm tiêu đề ở trang có cột đội + trường (sổ khu vực), bỏ dòng trống, thay dấu ;', () => {
    const ds = doiTuTrang([[['Hướng dẫn']], [['Đăng ký'], [], ['STT', 'Tên đội', 'Trường', 'Tỉnh', 'Người phụ trách', 'Bảng'], ['1', 'Sao; Băng', 'T1', 'HN', 'Cô B', '2'], ['2', '', '', '']]])
    assert.deepEqual(ds, [{ ten: 'Sao, Băng', truong: 'T1', tinh: 'HN', mentor: '' }])
    assert.equal(dongDoi(ds[0]!), 'Sao, Băng; T1; HN')
  })
  it('lỗi nói rõ: không phải xlsx, thiếu tiêu đề, thiếu tên đội, trùng đội, tệp mẫu chưa điền', async () => {
    await assert.rejects(docXlsx(new Uint8Array([1, 2, 3])), /\.xlsx/)
    assert.throws(() => doiTuTrang([[['a']]]), /Tên đội/)
    assert.throws(() => doiTuTrang([[['Tên đội', 'Trường'], ['', 'T1']]]), /thiếu tên đội/)
    assert.throws(() => doiTuTrang([[['Tên đội', 'Trường'], ['A', 'T1'], ['a', 't1']]]), /hai lần/)
    assert.throws(() => doiTuTrang([[['Tên đội', 'Trường']]]), /chưa có đội/)
    const mau = await docXlsx(await tepMau())
    assert.throws(() => doiTuTrang(mau), /chưa có đội/)
    mau[0]!.push(['A', 'T', 'H', 'co@x.vn'])
    assert.equal(dongDoi(doiTuTrang(mau)[0]!), 'A; T; H; co@x.vn')
  })
})
