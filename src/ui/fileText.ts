/**
 * The text of a file the user picks: plain text, Markdown, CSV/TSV, Excel (.xlsx), Word (.docx) or
 * PDF. Everything runs in the browser; nothing is uploaded. PDF.js is loaded only when a PDF is opened.
 *
 * Tables (CSV, Excel, tables inside Word) come out as one "Módulo > ítem" line per row, already
 * sorted out by `tableToItems` (which column is the module, headers, merged cells).
 */
import { itemsToText, parseDelimited, tableToItems } from '../domain/tables'

/** The files inside a .zip (.docx and .xlsx are zips). Supports stored and deflated entries. */
function zipEntries(buf: ArrayBuffer): Map<string, () => Promise<string | null>> {
  const out = new Map<string, () => Promise<string | null>>()
  const v = new DataView(buf)
  let eocd = -1
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65_557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) return out
  const entries = v.getUint16(eocd + 10, true)
  let p = v.getUint32(eocd + 16, true)
  const dec = new TextDecoder()
  for (let n = 0; n < entries && p + 46 <= buf.byteLength && v.getUint32(p, true) === 0x02014b50; n++) {
    const method = v.getUint16(p + 10, true)
    const size = v.getUint32(p + 20, true)
    const nameLen = v.getUint16(p + 28, true)
    const extraLen = v.getUint16(p + 30, true)
    const commentLen = v.getUint16(p + 32, true)
    const local = v.getUint32(p + 42, true)
    const name = dec.decode(new Uint8Array(buf, p + 46, nameLen))
    p += 46 + nameLen + extraLen + commentLen
    out.set(name, async () => {
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true)
      const data = new Uint8Array(buf, start, size)
      if (method === 0) return dec.decode(data)
      if (method !== 8) return null
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
      return new Response(stream).text()
    })
  }
  return out
}

const decodeXml = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&')

/** Text of the <w:t> runs inside a piece of Word XML. */
const wordText = (xml: string) =>
  decodeXml([...xml.replace(/<w:tab\/>/g, '<w:t> </w:t>').matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('')).trim()

/**
 * One line per Word paragraph; list paragraphs (Word's own bullets/numbering) start with "• ".
 * A table becomes one "Módulo > ítem" line per row.
 */
export async function docxText(buf: ArrayBuffer): Promise<string | null> {
  const xml = await zipEntries(buf).get('word/document.xml')?.()
  if (xml == null) return null
  const lines: string[] = []
  for (const m of xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:p[ >][\s\S]*?<\/w:p>/g)) {
    const block = m[0]
    if (block.startsWith('<w:tbl>')) {
      const rows = [...block.matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)].map((r) => [...r[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map((c) => wordText(c[0])))
      const text = itemsToText(tableToItems(rows))
      if (text) lines.push(text)
      continue
    }
    const text = wordText(block)
    if (text) lines.push(block.includes('<w:numPr>') ? `• ${text}` : text)
  }
  return lines.join('\n')
}

/** "B3" → 1 (zero-based column). */
const colIndex = (ref: string) => [...(/^[A-Z]+/.exec(ref)?.[0] ?? 'A')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1

/** Rows of the first sheet of an Excel workbook (.xlsx), with blank cells kept in place. */
export async function xlsxRows(buf: ArrayBuffer): Promise<string[][] | null> {
  const zip = zipEntries(buf)
  const sheets = [...zip.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a, b) => Number(/\d+/.exec(a)![0]) - Number(/\d+/.exec(b)![0]))
  if (!sheets.length) return null
  const sheet = await zip.get(sheets[0])!()
  if (sheet == null) return null
  const sst = (await zip.get('xl/sharedStrings.xml')?.()) ?? ''
  const strings = [...sst.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => decodeXml([...m[1].matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((t) => t[1]).join('')))
  return [...sheet.matchAll(/<row[ >][\s\S]*?<\/row>/g)].map((r) => {
    const row: string[] = []
    for (const c of r[0].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1]
      const inner = c[2] ?? ''
      const ref = /r="([A-Z]+)\d+"/.exec(attrs)?.[1]
      const type = /t="(\w+)"/.exec(attrs)?.[1]
      const v = /<v>([^<]*)<\/v>/.exec(inner)?.[1] ?? ''
      const value =
        type === 's' ? (strings[Number(v)] ?? '') : type === 'inlineStr' ? decodeXml([...inner.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((t) => t[1]).join('')) : decodeXml(v)
      row[ref ? colIndex(ref) : row.length] = value
    }
    return Array.from(row, (x) => x ?? '')
  })
}

/**
 * Text of a PDF, line by line (PDF.js gives positioned pieces; a new line starts where `y`
 * changes). A wide gap between two pieces of the same line becomes a tab: table columns.
 */
async function pdfText(buf: ArrayBuffer): Promise<string> {
  const pdfjs = await import('pdfjs-dist')
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = worker
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise
  const lines: string[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent()
    let line = ''
    let y: number | null = null
    let end: number | null = null
    const flush = () => {
      if (line.trim()) lines.push(line.replace(/ +$/, '').replace(/^ +/, ''))
      line = ''
      end = null
    }
    for (const item of content.items) {
      if (!('str' in item)) continue
      const [, , , , x, iy] = item.transform
      if (y !== null && Math.abs(iy - y) > 2) flush()
      if (end !== null && item.str.trim() && x - end > 15) line += '\t'
      line += item.str
      if (item.str.trim()) end = x + item.width
      y = iy
      if (item.hasEOL) flush()
    }
    flush()
  }
  return lines.join('\n')
}

export type FileTextError = 'unsupported' | 'empty' | 'old-format'

/** Text of `file`, or why it couldn't be read ('empty': e.g. a scanned PDF, which is only images). */
export async function fileText(file: File): Promise<{ text: string } | { error: FileTextError }> {
  const name = file.name.toLowerCase()
  let text: string | null
  if (/\.(xls|doc)$/.test(name)) return { error: 'old-format' }
  if (name.endsWith('.pdf') || file.type === 'application/pdf') text = await pdfText(await file.arrayBuffer())
  else if (name.endsWith('.docx')) text = await docxText(await file.arrayBuffer())
  else if (/\.(xlsx|xlsm)$/.test(name)) {
    const rows = await xlsxRows(await file.arrayBuffer())
    text = rows && itemsToText(tableToItems(rows))
  } else if (/\.(csv|tsv)$/.test(name) || file.type === 'text/csv') text = itemsToText(tableToItems(parseDelimited(await file.text())))
  else if (file.type.startsWith('text/') || /\.(txt|md)$/.test(name)) text = await file.text()
  else return { error: 'unsupported' }
  if (text === null) return { error: 'unsupported' }
  return text.trim() ? { text } : { error: 'empty' }
}

/** What the file picker offers. */
export const FILE_ACCEPT =
  '.pdf,.docx,.doc,.xlsx,.xlsm,.xls,.csv,.tsv,.txt,.md,application/pdf,text/plain,text/csv,' +
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
