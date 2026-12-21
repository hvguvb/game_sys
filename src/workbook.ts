import { strToU8, zipSync } from 'fflate'

type Cell = string | number | Date | { minutes: number }
export type Sheet = { name: string; columns: string[]; widths: number[]; rows: Cell[][] }

const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.'
// XML excludes C0 controls except tabs and line breaks.
// oxlint-disable-next-line no-control-regex
const xml = (value: string) => value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

// Numeric dates and durations stay sortable in Excel. User text is always a literal string.
function cell(value: Cell, header: boolean) {
  if (typeof value === 'string')
    return `<c t="inlineStr" s="${header ? 1 : 0}"><is><t xml:space="preserve">${xml(value)}</t></is></c>`
  if (value instanceof Date) {
    const serial = (value.getTime() - value.getTimezoneOffset() * 60000) / 86400000 + 25569
    return `<c s="3"><v>${serial}</v></c>`
  }
  if (typeof value === 'number') return `<c s="2"><v>${value}</v></c>`
  return `<c s="4"><v>${value.minutes / 1440}</v></c>`
}

function worksheet({ columns, widths, rows }: Sheet) {
  const end = String.fromCharCode(64 + columns.length) + (rows.length + 1)
  return `<worksheet xmlns="${ns}">
    <sheetViews><sheetView workbookViewId="0" rightToLeft="1">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView></sheetViews>
    <cols>${widths.map((width, i) => `<col min="${i+1}" max="${i+1}" width="${width}" customWidth="1"/>`).join('')}</cols>
    <sheetData>${[columns, ...rows].map((row, i) =>
      `<row r="${i+1}" ht="${i ? 21 : 28}" customHeight="1">${row.map(v => cell(v, !i)).join('')}</row>`).join('')}</sheetData>
    ${rows.length ? `<autoFilter ref="A1:${end}"/>` : ''}
  </worksheet>`
}

const styles = `<styleSheet xmlns="${ns}">
  <numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy-mm-dd hh:mm:ss"/><numFmt numFmtId="165" formatCode="[h]:mm:ss"/></numFmts>
  <fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts>
  <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF214936"/></patternFill></fill></fills>
  <borders count="1"><border/></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="5">${[0,0,3,164,165].map((fmt,i) =>
    `<xf xfId="0" fontId="${i===1?1:0}" fillId="${i===1?2:0}" borderId="0" numFmtId="${fmt}" applyNumberFormat="1" applyAlignment="1" applyFont="1" applyFill="1"><alignment vertical="center" horizontal="${i ? 'center' : 'right'}"/></xf>`).join('')}</cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`

// A standalone XLSX is a ZIP of worksheets, styles and their relationships.
export function workbook(sheets: Sheet[]) {
  const parts: Record<string, Uint8Array> = {}
  const add = (path: string, content: string) => { parts[path] = strToU8(content) }
  const paths = sheets.map((_, i) => 'worksheets/sheet' + (i+1) + '.xml')
  const relationships = (items: string[][]) =>
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([type, path],i) =>
      `<Relationship Id="rId${i+1}" Type="${rel}/${type}" Target="${path}"/>`).join('')}</Relationships>`
  add('_rels/.rels', relationships([['officeDocument','xl/workbook.xml']]))
  add('xl/_rels/workbook.xml.rels', relationships([...paths.map(path => ['worksheet',path]), ['styles','styles.xml']]))
  add('[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/xl/workbook.xml" ContentType="${mime}sheet.main+xml"/>
    <Override PartName="/xl/styles.xml" ContentType="${mime}styles+xml"/>
    ${paths.map(path => `<Override PartName="/xl/${path}" ContentType="${mime}worksheet+xml"/>`).join('')}</Types>`)
  add('xl/styles.xml', styles)
  add('xl/workbook.xml', `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${sheets.map(({ name },i) =>
    `<sheet name="${xml(name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`)
  sheets.forEach((sheet,i) => add('xl/' + paths[i], worksheet(sheet)))
  return zipSync(parts)
}
