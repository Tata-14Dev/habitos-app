/** Plan helpers that are NOT part of the scheduling exercise. */
import { addDays, type ISODate } from './dates'
import { countAvailableDays, nthAvailableDay, type ScheduleConfig, type ScheduleItem } from './schedule'
import { isHeaderRow, nameCells, tableToItems } from './tables'

export interface ParsedItem {
  title: string
  section?: string
  /** The number the list gives it ("34. Hydra" → 34), used to match "Room 34" when renaming. */
  number?: number
}

/** "34. Hydra" → { number: 34, title: 'Hydra' }. */
function takeNumber(title: string): { title: string; number?: number } {
  const m = /^(\d{1,3})[.)]\s+(.+)$/u.exec(title)
  return m ? { number: Number(m[1]), title: m[2] } : { title }
}

/** An item with its section and the list's number, if any. Extra spaces go. */
function item(title: string, section: string | undefined, number?: number): ParsedItem {
  const t = takeNumber(title.replace(/\s{2,}/g, ' ').trim())
  const n = number ?? t.number
  return { ...(section ? { section } : {}), title: t.title, ...(n !== undefined ? { number: n } : {}) }
}

/** Bullets and numbering at the start of a line: "-", "•", "2.", "3)", "1.2". */
const BULLET_RE = /^(?:[-–—•*·▪●○◦►✓]|\d{1,3}(?:\.\d{1,3})*[.)]|\d{1,3}(?:\.\d{1,3})+)\s+/u
/** A heading on its own line: "# Linux", "Linux Fundamentals:", "Módulo 3 – Redes". */
const MD_HEADING_RE = /^#{1,6}\s+(.+)$/u
const COLON_HEADING_RE = /^([^:]{1,80}):$/u
const KEYWORD_HEADING_RE = /^(?:m[óo]dulo|module|unidad|unit|secci[óo]n|section|cap[íi]tulo|chapter|bloque)\b/iu
/** "Módulo: ítem" on one line (a colon followed by a space; "10:30" isn't one). */
const INLINE_RE = /^([^:]{1,80}):\s+(.+)$/u
/** "Módulo<TAB>ítem", "Módulo > ítem", "Módulo | ítem" (spreadsheets and copied tables). */
const SPLIT_RE = /^(.{1,80}?)(?:\t+|\s+[>|›»]\s+)(.+)$/u
/** What gets copied from course sites around the names: difficulty, minutes, %, "Completed"… */
const NOISE_WORD = String.raw`(?:easy|medium|hard|insane|info|free|premium|subscribers?(?:\s+only)?|completed?|in\s+progress|not\s+started|join(?:\s+room)?|start(?:\s+module)?|continue|walkthrough|challenge|f[áa]cil|media|dif[íi]cil|gratis|completad[oa]|\d+(?:[.,]\d+)?\s*(?:%|min|mins|minutes|minutos|h|hr|hrs|hs|hours?|horas?|rooms?|tasks?)?)`
const NOISE_RE = new RegExp(String.raw`^${NOISE_WORD}(?:[\s·•|,/()\-–]+${NOISE_WORD})*[\s·•|,/()\-–]*$`, 'iu')
/** A description, not a name: a sentence ending in "." or a long line. */
const isSentence = (s: string) => /\.$/.test(s) || s.length > 90
/** "=====", "-----": separators. */
const RULE_RE = /^[=\-_*~·•.]{3,}$/u

interface Line {
  text: string
  indent: number
  bullet: boolean
  /** "34." at the start. */
  number?: number
}

/**
 * Item list for a plan, one item per line, with the module or section of each one when the list
 * says it. Understands:
 * - "Módulo: ítem" on each line (also with a tab, " > " or " | " in between);
 * - a heading line and the items under it: "# Módulo", "Módulo:", "Módulo 3 – Redes", or a line
 *   followed by indented or bulleted lines (how course pages like TryHackMe copy);
 * - nothing else: each line is an item without a section.
 * Bullets and numbering are dropped. So are lines that only say difficulty, minutes or "Completed",
 * and, under headings, descriptions (sentences ending in ".").
 * @example parseItemList('Linux Fundamentals\n- Part 1\n- Part 2') → [{ section: 'Linux Fundamentals', title: 'Part 1' }, …]
 */
export function parseItemList(text: string): ParsedItem[] {
  // Cells pasted from Excel or Google Sheets: every line has tabs and some have two filled cells.
  // (A list indented with tabs has its module lines without any.)
  const raw = text.split(/\r?\n/).filter((l) => l.trim())
  if (raw.length >= 2 && raw.every((l) => l.includes('\t')) && raw.filter((l) => /\S\t+\S/.test(l)).length >= 2) {
    return tableToItems(raw.map((l) => l.split('\t')))
  }
  const lines: Line[] = text
    .split(/\r?\n/)
    .map((raw) => {
      const lead = /^[\t ]*/.exec(raw)![0]
      const trimmed = raw.trim()
      const bullet = BULLET_RE.exec(trimmed)
      const num = bullet && /^(\d{1,3})[.)]\s/.exec(bullet[0])
      return {
        text: (bullet ? trimmed.slice(bullet[0].length) : trimmed).trim(),
        indent: lead.replace(/\t/g, '    ').length,
        bullet: !!bullet,
        ...(num ? { number: Number(num[1]) } : {}),
      }
    })
    .filter((l) => l.text && !NOISE_RE.test(l.text) && !RULE_RE.test(l.text))

  const isKeywordLine = (l: Line | undefined) => !!l && !l.bullet && KEYWORD_HEADING_RE.test(l.text) && !isSentence(l.text)
  const heading = (l: Line, i: number): string | null => {
    if (l.bullet) return null
    const md = MD_HEADING_RE.exec(l.text)
    if (md) return md[1].trim()
    const colon = COLON_HEADING_RE.exec(l.text)
    if (colon) return colon[1].trim()
    // "Módulo 3 – Redes" / "Module 2: Web" are headings only with a plain name right under them:
    // "Unidad 1 – A" lines in a row, or "Unidad 1: tema" lines, are the items themselves.
    if (!isKeywordLine(l)) return null
    const next = lines[i + 1]
    // A bulleted line under it is a name even with a colon ("18. Wireshark: The Basics").
    const plainName = !!next && !isKeywordLine(next) && (next.bullet || (!INLINE_RE.test(next.text) && !SPLIT_RE.test(next.text)))
    return plainName ? l.text.replace(/\s*:\s+/, ' – ') : null
  }
  // The next line that isn't a description.
  const nextName = (i: number) => lines.slice(i + 1).find((l) => !isSentence(l.text))
  const isParent = (l: Line, i: number) => {
    const next = nextName(i)
    return !l.bullet && !!next && (next.bullet || next.indent > l.indent)
  }
  // Nested lists: lines with bullets or indented lines under them. One stray indented line (a
  // sloppy paste) isn't enough: it takes two parents, or one with at least two children.
  const parents = lines.flatMap((l, i) => (!isSentence(l.text) && isParent(l, i) ? [i] : []))
  const children = (i: number) => {
    let n = 0
    for (const l of lines.slice(i + 1)) {
      if (isSentence(l.text) && !l.bullet) continue
      if (!(l.bullet || l.indent > lines[i].indent)) break
      n++
    }
    return n
  }
  const nested = parents.length >= 2 || (parents.length === 1 && children(parents[0]) >= 2)
  const structured = nested || lines.some((l, i) => heading(l, i) !== null)

  const out: ParsedItem[] = []
  let section: string | undefined
  let seenSection = false
  lines.forEach((l, i) => {
    const h = heading(l, i)
    if (h !== null) {
      section = h
      seenSection = true
      return
    }
    // Under headings, a sentence without a bullet is the module's description.
    if (structured && !l.bullet && isSentence(l.text)) return
    if (nested && !isSentence(l.text) && isParent(l, i)) {
      section = l.text
      seenSection = true
      return
    }
    // Before the first module, lines without a bullet are the list's title and notes.
    if (structured && !seenSection && !l.bullet) return
    // A table row inside other text (a PDF table): drop the cells that aren't names first. A
    // bulleted row is one name ("57. Napping [extra]" split by the PDF into two pieces).
    if (l.text.includes('\t')) {
      if (isHeaderRow(l.text.split('\t'))) return
      const cells = nameCells(l.text.split('\t'))
      if (l.bullet || cells.length === 1) out.push(item(cells.join(' '), section, l.number))
      else if (cells.length > 1) out.push(item(cells[1], cells[0], l.number))
      return
    }
    const split = SPLIT_RE.exec(l.text)
    if (split) {
      out.push(item(split[2], split[1].trim(), l.number))
      return
    }
    // "Módulo: ítem" only in flat lists: under a module, a colon is part of the name ("Nmap: The Basics").
    const inline = !structured && INLINE_RE.exec(l.text)
    if (inline) out.push(item(inline[2], inline[1].trim(), l.number))
    else out.push(item(l.text, section, l.number))
  })
  return out
}

/** Consecutive items of the same section, for showing a list grouped by module. */
export function groupBySection<T extends { section?: string }>(items: readonly T[]): { section?: string; items: T[] }[] {
  const groups: { section?: string; items: T[] }[] = []
  for (const it of items) {
    const last = groups.at(-1)
    if (last && last.section === it.section) last.items.push(it)
    else groups.push({ section: it.section, items: [it] })
  }
  return groups
}

export interface PlanLike {
  startDate: ISODate
  deadline: ISODate
  pace: number
  restWeekdays: number[]
  blockedDates: ISODate[]
}

export function toScheduleConfig(p: PlanLike): ScheduleConfig {
  return {
    startDate: p.startDate,
    deadline: p.deadline,
    pace: p.pace,
    restWeekdays: p.restWeekdays,
    blockedDates: p.blockedDates,
  }
}

/**
 * Items sorted by `order`, reduced to what the algorithm needs.
 * Items done BEFORE the plan (`prior`, e.g. rooms 1–31 when you start at 32) are left out:
 * they are part of the total but never scheduled, never "should have done" and never late.
 */
export function toScheduleItems(
  items: readonly { id: string; order: number; done: boolean; doneDate?: ISODate; prior?: boolean }[],
): ScheduleItem[] {
  return [...items]
    .filter((i) => !i.prior)
    .sort((a, b) => a.order - b.order)
    .map((i) => (i.done ? { id: i.id, done: true, doneDate: i.doneDate } : { id: i.id, done: false }))
}

/** First pending item in plan order ("Vas por: Room 32"), or undefined when everything is done. */
export function currentItem<T extends { order: number; done: boolean }>(items: readonly T[]): T | undefined {
  return [...items].sort((a, b) => a.order - b.order).find((i) => !i.done)
}

/**
 * Guesses how an item list is numbered so more can be appended: "Room 34" → { prefix: "Room", last: 34 }.
 * Takes the last item that ends in a number; `null` if none does.
 */
export function numberingOf(titles: readonly string[]): { prefix: string; last: number } | null {
  for (let i = titles.length - 1; i >= 0; i--) {
    const m = /^(.*?)\s*(\d+)\s*$/.exec(titles[i])
    if (m) return { prefix: m[1].trim(), last: Number(m[2]) }
  }
  return null
}

/** "✅ Al día (+2)" / "⚠️ Atrasado 3". */
export function situationLabel(diff: number): string {
  return diff >= 0 ? `✅ Al día${diff > 0 ? ` (+${diff})` : ''}` : `⚠️ Atrasado ${-diff}`
}

/** "✅ Te sobran 4 días" / "✅ Te sobra 1 día" / "✅ Justo a tiempo" / "⚠️ Te pasás 2 días". */
export function marginLabel(days: number): string {
  if (days === 0) return '✅ Justo a tiempo'
  const n = Math.abs(days)
  const d = n === 1 ? 'día' : 'días'
  if (days > 0) return `✅ Te ${n === 1 ? 'sobra' : 'sobran'} ${n} ${d}`
  return `⚠️ Te pasás ${n} ${d}`
}

/**
 * Day the plan ends if every available day from `startDate` does `pace` units:
 * the ceil(total / pace)-th available day. `null` if there's nothing to plan or no day is
 * available (e.g. all 7 weekdays marked as rest).
 * @example suggestedDeadline(34, { startDate: '2026-11-16', pace: 1, restWeekdays: [], blockedDates: [] }) → '2026-12-19'
 */
export function suggestedDeadline(total: number, config: Omit<ScheduleConfig, 'deadline'>): ISODate | null {
  if (!(total > 0) || !(config.pace > 0)) return null
  const days = Math.max(1, Math.ceil(total / config.pace - 1e-9))
  try {
    return nthAvailableDay(config.startDate, days, { ...config, deadline: config.startDate })
  } catch {
    return null
  }
}

/** "Room" × 3 → three lines "Room 1", "Room 2", "Room 3" (ready for addItems). `startAt` continues a list. */
export function numberedItems(prefix: string, count: number, startAt = 1): string {
  const name = prefix.trim() || 'Ítem'
  return Array.from({ length: Math.max(0, Math.floor(count)) }, (_, i) => `${name} ${startAt + i}`).join('\n')
}

/**
 * Pace needed to finish `total` by `config.deadline`, rounded to something you can follow:
 * - items: a whole number per day, or "one every k days" (1/k) when there are more days than items;
 * - amounts: rounded up to 0.1 (to a whole number from 10 per day on).
 * Always rounded UP, so the plan ends on or before the deadline. `null` if there's nothing to do
 * or no available day between the start and the deadline.
 * @example paceForDeadline(34, { startDate: '2026-11-16', deadline: '2026-12-05', … }, 'items') → 2 (20 days)
 */
export function paceForDeadline(total: number, config: ScheduleConfig, kind: 'items' | 'amount'): number | null {
  if (!(total > 0)) return null
  const days = countAvailableDays(config.startDate, config.deadline, config)
  if (days < 1) return null
  const raw = total / days
  if (kind === 'items') return raw <= 1 ? 1 / Math.floor(days / total) : Math.ceil(raw - 1e-9)
  return raw >= 10 ? Math.ceil(raw - 1e-9) : Math.ceil(raw * 10 - 1e-9) / 10
}

/**
 * Available days between the end date and the deadline: positive = days to spare, negative = days late.
 * @example deadlineMargin('2026-12-03', '2026-12-05', cfg) → 2
 */
export function deadlineMargin(end: ISODate, deadline: ISODate, config: Omit<ScheduleConfig, 'deadline'>): number {
  const cfg = { ...config, deadline }
  return end <= deadline ? countAvailableDays(addDays(end, 1), deadline, cfg) : -countAvailableDays(addDays(deadline, 1), end, cfg)
}

export interface RenamePlan {
  /** How items and names were paired: by the number in both ("Room 34" ↔ "34. Hydra") or by position. */
  by: 'number' | 'position'
  /** Existing items that get a new name or section, in plan order. */
  renamed: { id: string; from: string; title: string; section?: string }[]
  /** Names with no item to go to: added at the end. */
  added: ParsedItem[]
  /** Plan items no name went to: they keep their names. */
  kept: number
}

/** Trailing number of an item's title: "Room 34" → 34. */
const trailingNumber = (title: string) => {
  const m = /(\d{1,3})\s*$/.exec(title)
  return m ? Number(m[1]) : undefined
}
/** Most values are present and none repeats. */
const usable = (nums: (number | undefined)[]) => {
  const present = nums.filter((n): n is number => n !== undefined)
  return nums.length > 0 && present.length >= nums.length * 0.8 && new Set(present).size === present.length
}

/**
 * Gives a plan's items the names of a list. Only the name and section change, so what's done (and
 * when), what was done before the plan and every date stay as they were. `items` must be in plan order.
 * - When the list is numbered and the items end in a number ("Room 34"), they're paired by number:
 *   "Room 34" takes "34. Hydra" even if the list puts "57. Napping" earlier, inside its module.
 * - Otherwise, by position: item 1 takes line 1, and so on.
 * @example renameByPosition([{ id: 'a', title: 'Room 1' }], [{ section: 'Linux', title: 'Linux Part 1' }])
 * // → { by: 'position', renamed: [{ id: 'a', from: 'Room 1', title: 'Linux Part 1', section: 'Linux' }], added: [], kept: 0 }
 */
export function renameByPosition(
  items: readonly { id: string; title: string; section?: string }[],
  names: readonly ParsedItem[],
): RenamePlan {
  const itemNums = items.map((i) => trailingNumber(i.title))
  const byNumber = usable(names.map((n) => n.number)) && usable(itemNums)
  let pairs: [number, ParsedItem | undefined][]
  let added: ParsedItem[]
  if (byNumber) {
    const byNum = new Map(names.flatMap((n) => (n.number !== undefined ? [[n.number, n] as const] : [])))
    pairs = items.map((_, i) => [i, itemNums[i] !== undefined ? byNum.get(itemNums[i]!) : undefined])
    const used = new Set(itemNums)
    added = names.filter((n) => n.number === undefined || !used.has(n.number))
  } else {
    pairs = items.map((_, i) => [i, names[i]])
    added = names.slice(items.length)
  }
  const renamed = pairs.flatMap(([i, n]) => {
    const it = items[i]
    if (!n || (n.title === it.title && n.section === it.section)) return []
    return [{ id: it.id, from: it.title, title: n.title, section: n.section }]
  })
  const kept = pairs.filter(([, n]) => !n).length
  return { by: byNumber ? 'number' : 'position', renamed, added, kept }
}
