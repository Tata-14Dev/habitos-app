import { describe, expect, it } from 'vitest'
import { parseItemList } from '../domain/plans'
import { zipMany } from '../test/zip'
import { docxText, fileText, xlsxRows } from './fileText'

const DOC = `<?xml version="1.0"?><w:document><w:body>
<w:p><w:r><w:t>UNIDAD 1: </w:t></w:r><w:r><w:t xml:space="preserve">Conjuntos &amp; lógica</w:t></w:r></w:p>
<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr><w:r><w:t>Proposiciones</w:t></w:r></w:p>
<w:p></w:p>
<w:p><w:r><w:t>Unidad 2</w:t><w:tab/><w:t>Funciones</w:t></w:r></w:p>
</w:body></w:document>`

const cell = (s: string) => `<w:tc><w:p><w:r><w:t>${s}</w:t></w:r></w:p></w:tc>`
const DOC_TABLE = `<w:document><w:body>
<w:p><w:r><w:t>Cyber Security 101</w:t></w:r></w:p>
<w:tbl>
<w:tr>${cell('Módulo')}${cell('Room')}${cell('Dificultad')}</w:tr>
<w:tr>${cell('Linux Fundamentals')}${cell('Part 1')}${cell('Easy')}</w:tr>
<w:tr>${cell('')}${cell('Part 2')}${cell('Easy')}</w:tr>
</w:tbl>
</w:body></w:document>`

/** A sheet with shared strings, an inline string, a number, a blank (merged) cell and a skipped column. */
const SHARED = `<sst><si><t>Módulo</t></si><si><t>Room</t></si><si><t>Linux Fundamentals</t></si><si><r><t>Part </t></r><r><t>1</t></r></si><si><t>Web &amp; Burp</t></si></sst>`
const SHEET = `<worksheet><sheetData>
<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>Minutos</t></is></c></row>
<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" t="s"><v>3</v></c><c r="C2"><v>45</v></c></row>
<row r="3"><c r="B3" t="inlineStr"><is><t>Part 2</t></is></c><c r="C3"><v>30</v></c></row>
<row r="4"><c r="A4" t="inlineStr"><is><t>Web</t></is></c><c r="B4" t="s"><v>4</v></c></row>
</sheetData></worksheet>`

describe('docxText', () => {
  it.each([0, 8] as const)('reads paragraphs, Word bullets and entities (method %i)', async (method) => {
    expect(await docxText(zipMany({ 'word/document.xml': DOC }, method))).toBe('UNIDAD 1: Conjuntos & lógica\n• Proposiciones\nUnidad 2 Funciones')
  })

  it('a table becomes one "Módulo > room" line per row', async () => {
    expect(await docxText(zipMany({ 'word/document.xml': DOC_TABLE }))).toBe('Cyber Security 101\nLinux Fundamentals > Part 1\nLinux Fundamentals > Part 2')
  })

  it('null when it is not a Word file', async () => {
    expect(await docxText(zipMany({ 'other.txt': 'hola' }))).toBeNull()
    expect(await docxText(new TextEncoder().encode('not a zip').buffer)).toBeNull()
  })
})

describe('xlsxRows', () => {
  it('first sheet, shared and inline strings, blank cells kept in their column', async () => {
    const rows = await xlsxRows(zipMany({ 'xl/sharedStrings.xml': SHARED, 'xl/worksheets/sheet2.xml': '<worksheet/>', 'xl/worksheets/sheet1.xml': SHEET }))
    expect(rows).toEqual([
      ['Módulo', 'Room', 'Minutos'],
      ['Linux Fundamentals', 'Part 1', '45'],
      ['', 'Part 2', '30'],
      ['Web', 'Web & Burp'],
    ])
  })

  it('null when there is no sheet', async () => {
    expect(await xlsxRows(zipMany({ 'word/document.xml': DOC }))).toBeNull()
  })
})

describe('fileText', () => {
  const xlsx = zipMany({ 'xl/sharedStrings.xml': SHARED, 'xl/worksheets/sheet1.xml': SHEET })

  it('Excel and CSV come out as a module list', async () => {
    const fromExcel = await fileText(new File([xlsx], 'path.xlsx'))
    expect(fromExcel).toEqual({ text: 'Linux Fundamentals > Part 1\nLinux Fundamentals > Part 2\nWeb > Web & Burp' })
    const csv = '﻿Módulo;Room;Dificultad\r\nLinux;"Part 1; intro";Easy\r\n;Part 2;Easy\r\n'
    const fromCsv = await fileText(new File([csv], 'path.csv', { type: 'text/csv' }))
    expect('text' in fromCsv && parseItemList(fromCsv.text)).toEqual([
      { section: 'Linux', title: 'Part 1; intro' },
      { section: 'Linux', title: 'Part 2' },
    ])
  })

  it('plain text, old Office formats, unsupported types and empty files', async () => {
    expect(await fileText(new File(['Unidad 1'], 'programa.txt', { type: 'text/plain' }))).toEqual({ text: 'Unidad 1' })
    expect(await fileText(new File(['x'], 'viejo.xls'))).toEqual({ error: 'old-format' })
    expect(await fileText(new File(['x'], 'viejo.doc'))).toEqual({ error: 'old-format' })
    expect(await fileText(new File(['x'], 'foto.jpg', { type: 'image/jpeg' }))).toEqual({ error: 'unsupported' })
    expect(await fileText(new File(['  '], 'vacio.md'))).toEqual({ error: 'empty' })
  })
})
