/**
 * Tables (CSV, Excel, Word or PDF tables, cells pasted from a spreadsheet) turned into an item list:
 * which column is the module and which the item, without asking.
 *
 * - A header row ("Módulo | Room | Dificultad") is recognized and says which column is which.
 * - Without one, columns that are only numbers, minutes, difficulty… are skipped; of the rest, the
 *   one whose values repeat (or are blank under the first one, as with merged cells) is the module.
 * - A blank module cell takes the one above (merged cells in Excel, grouped rows).
 */
import type { ParsedItem } from './plans'

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

const MODULE_HEADERS = new Set(['modulo', 'modulos', 'module', 'modules', 'seccion', 'section', 'unidad', 'unit', 'bloque', 'capitulo', 'chapter', 'path', 'curso', 'course', 'categoria', 'category'])
const ITEM_HEADERS = new Set(['room', 'rooms', 'item', 'items', 'nombre', 'name', 'title', 'titulo', 'leccion', 'lesson', 'tema', 'topic', 'clase', 'class', 'actividad', 'activity', 'tarea', 'task', 'ejercicio', 'exercise'])
/** Cells that aren't names: numbers, minutes, %, difficulty, status, yes/no. */
const NOT_A_NAME =
  /^(?:\d+(?:[.,]\d+)?\s*(?:%|min|mins|minutos|minutes|h|hs|hr|hrs|horas?|hours?)?|easy|medium|hard|insane|info|f[áa]cil|media|dif[íi]cil|free|premium|completed?|completad[oa]|hecho|done|pending|pendiente|s[íi]|no|yes|true|false|verdadero|falso|x|✓|✔)$/iu

const hasName = (rows: string[][], c: number) => rows.some((r) => (r[c] ?? '').trim() && !NOT_A_NAME.test((r[c] ?? '').trim()))
/** Values repeat, or there are blanks under a value (merged cells): a grouping column. */
function groups(rows: string[][], c: number): boolean {
  const vals = rows.map((r) => (r[c] ?? '').trim())
  const filled = vals.filter(Boolean)
  const blanksUnder = vals.some((v, i) => !v && vals.slice(0, i).some(Boolean))
  return filled.length > 1 && (new Set(filled).size < filled.length || blanksUnder)
}

/**
 * @example tableToItems([['Módulo', 'Room', 'Dificultad'], ['Linux', 'Part 1', 'Easy'], ['', 'Part 2', 'Easy']])
 * // → [{ section: 'Linux', title: 'Part 1' }, { section: 'Linux', title: 'Part 2' }]
 */
export function tableToItems(table: readonly (readonly string[])[]): ParsedItem[] {
  let rows = table.map((r) => r.map((c) => c.replace(/\s+/g, ' ').trim())).filter((r) => r.some(Boolean))
  if (!rows.length) return []

  let moduleCol = -1
  let itemCol = -1
  const head = rows[0].map(fold)
  const hm = head.findIndex((h) => MODULE_HEADERS.has(h))
  const hi = head.findIndex((h) => ITEM_HEADERS.has(h))
  if (hm >= 0 || hi >= 0) {
    rows = rows.slice(1)
    moduleCol = hm
    itemCol = hi >= 0 ? hi : head.findIndex((_, c) => c !== hm && hasName(rows, c))
  } else {
    const named = [...Array(Math.max(...rows.map((r) => r.length))).keys()].filter((c) => hasName(rows, c))
    const [a, b] = named
    if (b !== undefined && groups(rows, a)) [moduleCol, itemCol] = [a, b]
    else if (b !== undefined && groups(rows, b)) [moduleCol, itemCol] = [b, a]
    else itemCol = a ?? -1
  }
  if (itemCol < 0) return []

  // The item's own number ("room_num", "N°", or a column of unique whole numbers), not the module's.
  const isInt = (v: string) => /^\d{1,3}$/.test(v)
  const numCol = (() => {
    if (hm >= 0 || hi >= 0) {
      const isNumHeader = (h: string) => /(?:^|[_\s])(?:num|numero|number|nro)$|^(?:#|n°|nº|n|nro|numero|number)$/.test(h)
      const isModule = (h: string) => [...MODULE_HEADERS].some((m) => h.includes(m))
      const own = head.findIndex((h) => isNumHeader(h) && [...ITEM_HEADERS].some((w) => h.includes(w)))
      return own >= 0 ? own : head.findIndex((h) => isNumHeader(h) && !isModule(h))
    }
    const cols = Math.max(...rows.map((r) => r.length))
    return [...Array(cols).keys()].find((c) => {
      const vals = rows.map((r) => r[c] ?? '').filter(Boolean)
      return vals.length === rows.length && vals.every(isInt) && new Set(vals).size === vals.length
    }) ?? -1
  })()

  const out: ParsedItem[] = []
  let section: string | undefined
  for (const r of rows) {
    if (moduleCol >= 0 && r[moduleCol]) section = r[moduleCol]
    const title = r[itemCol]
    if (!title || NOT_A_NAME.test(title)) continue
    const n = numCol >= 0 && isInt(r[numCol] ?? '') ? Number(r[numCol]) : undefined
    out.push({ ...(section ? { section } : {}), title, ...(n !== undefined ? { number: n } : {}) })
  }
  return out
}

/** "Linux > 4. Part 1" lines (what the item list reads back), one per item. */
export const itemsToText = (items: readonly ParsedItem[]) =>
  items
    .map((i) => {
      const title = i.number !== undefined ? `${i.number}. ${i.title}` : i.title
      return i.section ? `${i.section} > ${title}` : title
    })
    .join('\n')

/**
 * CSV / TSV, with the separator guessed (";" from a Spanish Excel, "," or tab) and quoted cells
 * ("Linux, part 1") handled.
 */
export function parseDelimited(text: string): string[][] {
  const src = text.replace(/^﻿/, '')
  const sample = src.split(/\r?\n/).filter(Boolean).slice(0, 20)
  const count = (line: string, sep: string) => line.replace(/"[^"]*"/g, '').split(sep).length - 1
  const sep = ['\t', ';', ','].map((s) => ({ s, n: sample.reduce((a, l) => a + Math.min(count(l, s), 1), 0) })).sort((a, b) => b.n - a.n)[0]
  // No separator anywhere: one column (a character that can't be in the text).
  const delimiter = sep.n > 0 ? sep.s : '\u0000'

  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"' && !cell) quoted = true
    else if (ch === delimiter) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

/** The cells of a row that are names (not numbers, minutes, difficulty…), trimmed. */
export const nameCells = (cells: readonly string[]) => cells.map((c) => c.trim()).filter((c) => c && !NOT_A_NAME.test(c))

/** "Módulo | Room | Dificultad": a header row, not an item. */
export const isHeaderRow = (cells: readonly string[]) => {
  const named = nameCells(cells).map(fold)
  return named.length > 0 && named.every((c) => MODULE_HEADERS.has(c) || ITEM_HEADERS.has(c) || HEADER_EXTRAS.has(c))
}
const HEADER_EXTRAS = new Set(['dificultad', 'difficulty', 'tiempo', 'time', 'duracion', 'duration', 'estado', 'status', 'n°', 'nº', 'n', 'nro', 'numero', '#', 'minutos', 'minutes'])
