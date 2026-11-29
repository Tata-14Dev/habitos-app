import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { docxText, fileText } from './fileText'

/** A minimal .zip with one entry (method 0 = stored, 8 = deflated). */
function zip(name: string, content: string, method: 0 | 8): ArrayBuffer {
  const enc = new TextEncoder()
  const raw = enc.encode(content)
  const data = method === 8 ? new Uint8Array(deflateRawSync(raw)) : raw
  const n = enc.encode(name)
  const local = new DataView(new ArrayBuffer(30))
  local.setUint32(0, 0x04034b50, true)
  local.setUint16(8, method, true)
  local.setUint32(18, data.length, true)
  local.setUint32(22, raw.length, true)
  local.setUint16(26, n.length, true)
  const central = new DataView(new ArrayBuffer(46))
  central.setUint32(0, 0x02014b50, true)
  central.setUint16(10, method, true)
  central.setUint32(20, data.length, true)
  central.setUint32(24, raw.length, true)
  central.setUint16(28, n.length, true)
  central.setUint32(42, 0, true)
  const cdOffset = 30 + n.length + data.length
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, 1, true)
  end.setUint16(10, 1, true)
  end.setUint32(12, 46 + n.length, true)
  end.setUint32(16, cdOffset, true)
  const parts = [new Uint8Array(local.buffer), n, data, new Uint8Array(central.buffer), n, new Uint8Array(end.buffer)]
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out.buffer
}

const DOC = `<?xml version="1.0"?><w:document><w:body>
<w:p><w:r><w:t>UNIDAD 1: </w:t></w:r><w:r><w:t xml:space="preserve">Conjuntos &amp; lógica</w:t></w:r></w:p>
<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr><w:r><w:t>Proposiciones</w:t></w:r></w:p>
<w:p></w:p>
<w:p><w:r><w:t>Unidad 2</w:t><w:tab/><w:t>Funciones</w:t></w:r></w:p>
</w:body></w:document>`

describe('docxText', () => {
  it.each([0, 8] as const)('reads paragraphs, Word bullets and entities (method %i)', async (method) => {
    expect(await docxText(zip('word/document.xml', DOC, method))).toBe(
      'UNIDAD 1: Conjuntos & lógica\n• Proposiciones\nUnidad 2 Funciones',
    )
  })

  it('null when it is not a Word file', async () => {
    expect(await docxText(zip('other.txt', 'hola', 0))).toBeNull()
    expect(await docxText(new TextEncoder().encode('not a zip').buffer)).toBeNull()
  })
})

describe('fileText', () => {
  it('plain text, unsupported types and empty files', async () => {
    expect(await fileText(new File(['Unidad 1'], 'programa.txt', { type: 'text/plain' }))).toEqual({ text: 'Unidad 1' })
    expect(await fileText(new File(['x'], 'foto.jpg', { type: 'image/jpeg' }))).toEqual({ error: 'unsupported' })
    expect(await fileText(new File(['  '], 'vacio.md'))).toEqual({ error: 'empty' })
  })
})
