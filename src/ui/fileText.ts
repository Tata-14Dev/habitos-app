/**
 * The text of a file the user picks: plain text, Markdown, Word (.docx) or PDF. Everything runs
 * in the browser; nothing is uploaded. PDF.js is loaded only when a PDF is opened.
 */

/** Reads the files inside a .zip (a .docx is one). Supports stored and deflated entries. */
async function unzipEntry(buf: ArrayBuffer, name: string): Promise<string | null> {
  const v = new DataView(buf)
  let eocd = -1
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65_557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) return null
  const entries = v.getUint16(eocd + 10, true)
  let p = v.getUint32(eocd + 16, true)
  const dec = new TextDecoder()
  for (let n = 0; n < entries && v.getUint32(p, true) === 0x02014b50; n++) {
    const method = v.getUint16(p + 10, true)
    const size = v.getUint32(p + 20, true)
    const nameLen = v.getUint16(p + 28, true)
    const extraLen = v.getUint16(p + 30, true)
    const commentLen = v.getUint16(p + 32, true)
    const local = v.getUint32(p + 42, true)
    const entryName = dec.decode(new Uint8Array(buf, p + 46, nameLen))
    p += 46 + nameLen + extraLen + commentLen
    if (entryName !== name) continue
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true)
    const data = new Uint8Array(buf, start, size)
    if (method === 0) return dec.decode(data)
    if (method !== 8) return null
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    return new Response(stream).text()
  }
  return null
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

/** One line per Word paragraph; list paragraphs (Word's own bullets/numbering) start with "• ". */
export async function docxText(buf: ArrayBuffer): Promise<string | null> {
  const xml = await unzipEntry(buf, 'word/document.xml')
  if (xml === null) return null
  return xml
    .split(/<\/w:p>/)
    .map((p) => {
      const text = decodeXml(
        [...p.replace(/<w:tab\/>/g, '<w:t> </w:t>').matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(''),
      ).trim()
      return text && p.includes('<w:numPr>') ? `• ${text}` : text
    })
    .filter(Boolean)
    .join('\n')
}

/** Text of a PDF, line by line (PDF.js gives positioned pieces; a new line starts where `y` changes). */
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
    for (const item of content.items) {
      if (!('str' in item)) continue
      const iy = item.transform[5]
      if (y !== null && Math.abs(iy - y) > 2 && line.trim()) {
        lines.push(line.trim())
        line = ''
      }
      line += item.str
      y = iy
      if (item.hasEOL) {
        if (line.trim()) lines.push(line.trim())
        line = ''
      }
    }
    if (line.trim()) lines.push(line.trim())
  }
  return lines.join('\n')
}

export type FileTextError = 'unsupported' | 'empty'

/** Text of `file`, or why it couldn't be read ('empty': e.g. a scanned PDF, which is only images). */
export async function fileText(file: File): Promise<{ text: string } | { error: FileTextError }> {
  const name = file.name.toLowerCase()
  let text: string | null
  if (name.endsWith('.pdf') || file.type === 'application/pdf') text = await pdfText(await file.arrayBuffer())
  else if (name.endsWith('.docx')) text = await docxText(await file.arrayBuffer())
  else if (file.type.startsWith('text/') || /\.(txt|md|csv)$/.test(name)) text = await file.text()
  else return { error: 'unsupported' }
  if (text === null) return { error: 'unsupported' }
  return text.trim() ? { text } : { error: 'empty' }
}
