/**
 * Turns the text of a syllabus (the "programa" of a subject, a course or a school year) into units
 * and topics, without AI: it looks for how the program is organized.
 *
 * 1. Units: lines like "Unidad 3: Derivadas", "UNIDAD III – LÍMITES", "Módulo N° 2. Redes",
 *    "Capítulo 4". The word used for the top level is the first one that repeats (so "Tema 1.2"
 *    inside "Unidad 1" stays a topic). Without those words, top-level numbering ("1. Intro").
 * 2. Topics: the lines inside a unit, split at ";" and at ". " (programs often write
 *    "Conjuntos. Operaciones. Relaciones."). Lines cut by the PDF are joined back.
 * 3. Noise: what's before the first unit (fundamentación, objetivos…) and sections like
 *    Bibliografía, Evaluación or Metodología are skipped.
 * 4. Dates: exams and deliveries with a date ("1er parcial: 15/10") to use as the deadline.
 */
import { compareISO, diffDays, isISODate, type ISODate } from './dates'
import { MONTHS } from './tasks'

export interface SyllabusUnit {
  /** "Unidad 1 – Lógica y conjuntos" (empty when the program has no units). */
  title: string
  topics: string[]
}
export interface SyllabusDate {
  label: string
  date: ISODate
}
export interface Syllabus {
  /** From a "Materia: …" / "Asignatura: …" line. */
  name?: string
  units: SyllabusUnit[]
  dates: SyllabusDate[]
}

const UNIT_WORD = String.raw`unidad|tema|m[óo]dulo|cap[íi]tulo|bloque|eje|parte|lecci[óo]n|clase|semana|unit|chapter|module|lesson|week`
const NUM = String.raw`\d{1,3}|[IVXLC]{1,6}`
/** "Unidad 3: Derivadas", "UNIDAD N° III – Límites". Not "Tema 1.2" (decimal) nor "Tema Integrales". */
const UNIT_RE = new RegExp(
  String.raw`^(${UNIT_WORD})\s*(?:n(?:[°º]|ro\.?|\.)\s*)?(${NUM})(?![\p{L}\d]|[.,]\d)\s*[.:\-–—)]*\s*(.*)$`,
  'iu',
)
/** Top-level numbering when there are no unit words: "1. Introducción", "II) Mercados". */
const TOP_RE = /^(\d{1,2}|[IVXLC]{1,6})\s*[.)\-–]\s+(\S.*)$/u
/** Bullets and sub-numbering at the start of a line: "-", "•", "1.1", "a)". */
const BULLET_RE = /^(?:[-–—•*·▪●○◦►✓]|\d{1,2}(?:\.\d{1,2})+\.?|\d{1,2}[.)]|[a-zñ][.)])\s+/iu
/** Sections that aren't topics to study. */
const NOISE_RE =
  /^(?:bibliograf[íi]a|lecturas|referencias|evaluaci[óo]n|metodolog[íi]a|objetivos?|fundamentaci[óo]n|cronograma|correlativ|carga horaria|docentes?|equipo docente|r[ée]gimen|condiciones|modalidad|criterios|requisitos|horarios?|actividades|trabajos? pr[áa]cticos?|bibliography|references|readings|assessment|grading|objectives|schedule)(?![\p{L}])/iu
const NAME_RE = /^(?:materia|asignatura|espacio curricular|curso|c[áa]tedra|course|subject)\s*:\s*(.{2,80})$/iu
const EXAM_RE =
  /(?:parcial|examen|final|recuperatorio|coloquio|entrega|integrador|evaluaci[óo]n|exam|midterm|quiz)(?![\p{L}])/iu
const MONTH_NAMES = Object.keys(MONTHS).join('|')

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const isAllCaps = (s: string) => /\p{Lu}/u.test(s) && !/\p{Ll}/u.test(s)

/** "LÓGICA Y CONJUNTOS" → "Lógica y conjuntos"; "derivadas" → "Derivadas". Trailing punctuation goes. */
function tidy(s: string): string {
  let out = s.replace(/\s+/g, ' ').replace(/^[\s.,;:\-–—]+|[\s.,;:\-–—]+$/gu, '')
  // Whole titles in capitals; a single short word is probably an acronym (HTML, SQL).
  if (isAllCaps(out) && (out.includes(' ') || out.length > 4)) out = out.toLocaleLowerCase('es-AR')
  return out.charAt(0).toLocaleUpperCase('es-AR') + out.slice(1)
}

/** Splits "Conjuntos. Operaciones; relaciones" into topics. */
function splitTopics(paragraph: string): string[] {
  return paragraph
    .split(/;\s*|\.\s+(?=[\p{Lu}¿¡\d])/u)
    .map(tidy)
    .filter((t) => t.length >= 3 && !/^\d+$/.test(t) && !/^p[áa]g(?:ina)?\.?\s*\d+/iu.test(t))
}

const unitWord = (s: string) => fold(s).replace(/[^a-z]/g, '')

/** The word the program uses for its top level: the first one that shows up at least twice. */
function topLevelWord(lines: readonly string[]): string | undefined {
  const seen = new Map<string, number>()
  const order: string[] = []
  for (const l of lines) {
    const m = UNIT_RE.exec(l)
    if (!m) continue
    const w = unitWord(m[1])
    if (!seen.has(w)) order.push(w)
    seen.set(w, (seen.get(w) ?? 0) + 1)
  }
  return order.find((w) => (seen.get(w) ?? 0) >= 2)
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Exam/delivery dates. A date without a year is this year; past dates are left out. */
function findDates(lines: readonly string[], today: ISODate): SyllabusDate[] {
  const year = Number(today.slice(0, 4))
  const out: SyllabusDate[] = []
  const numeric = /\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/gu
  const named = new RegExp(String.raw`\b(\d{1,2})\s+de\s+(${MONTH_NAMES})(?:\s+(?:de\s+)?(\d{4}))?`, 'giu')
  // Sentence by sentence, so "Primer parcial: 15/04. Segundo parcial: 10/06" gives two labels.
  const sentences = lines.flatMap((l) => l.split(/\.\s+|;\s*/u))
  for (const line of sentences) {
    if (!EXAM_RE.test(line)) continue
    const found: { iso: string; text: string }[] = []
    // Without a year: this year's, or next year's if this year's passed more than half a year ago
    // (in December, "04/01" is next January; in March, "01/02" is last month and already past).
    const withYear = (y: number | undefined, mo: number, d: number) => {
      if (y !== undefined) return `${y < 100 ? y + 2000 : y}-${pad(mo)}-${pad(d)}`
      const iso = `${year}-${pad(mo)}-${pad(d)}`
      return isISODate(iso) && diffDays(today, iso) > 182 ? `${year + 1}-${pad(mo)}-${pad(d)}` : iso
    }
    for (const m of line.matchAll(numeric)) {
      found.push({ iso: withYear(m[3] ? Number(m[3]) : undefined, Number(m[2]), Number(m[1])), text: m[0] })
    }
    for (const m of line.matchAll(named)) {
      found.push({ iso: withYear(m[3] ? Number(m[3]) : undefined, MONTHS[m[2].toLowerCase()], Number(m[1])), text: m[0] })
    }
    for (const f of found) {
      if (!isISODate(f.iso) || compareISO(f.iso, today) < 0) continue
      const label = tidy(line.replace(f.text, ' ').replace(/\s*\(\s*\)\s*/g, ' ')).slice(0, 60)
      if (!out.some((d) => d.date === f.iso && d.label === label)) out.push({ label, date: f.iso })
    }
  }
  return out.sort((a, b) => compareISO(a.date, b.date))
}

/**
 * Reads a syllabus. `today` is used to keep only upcoming exam dates.
 * @example parseSyllabus('Unidad 1: Conjuntos\nOperaciones. Relaciones.\nUnidad 2: Funciones', '2026-03-01')
 * // → { units: [{ title: 'Unidad 1 – Conjuntos', topics: ['Operaciones', 'Relaciones'] },
 * //             { title: 'Unidad 2 – Funciones', topics: [] }], dates: [] }
 */
export function parseSyllabus(text: string, today: ISODate): Syllabus {
  const lines = text
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.replace(/[\t ]+/g, ' ').trim())
    .filter(Boolean)
  const name = lines.map((l) => NAME_RE.exec(l)?.[1]).find(Boolean)
  const dates = findDates(lines, today)

  const word = topLevelWord(lines)
  const topCount = lines.filter((l) => TOP_RE.test(l)).length
  /** Returns [title, rest-of-line] when `line` starts a unit. */
  const unitStart = (line: string): [string, string] | null => {
    if (word) {
      const m = UNIT_RE.exec(line)
      if (!m || unitWord(m[1]) !== word) return null
      return [`${tidy(m[1])} ${m[2].toUpperCase()}`, m[3]]
    }
    if (topCount < 2) return null
    const m = TOP_RE.exec(line)
    return m ? [m[1].toUpperCase(), m[2]] : null
  }

  const units: SyllabusUnit[] = []
  let cur: (SyllabusUnit & { label: string; needsTitle: boolean; paras: string[] }) | null = null
  let skipping = false
  const flush = () => {
    if (!cur) return
    for (const p of cur.paras) for (const t of splitTopics(p)) if (cur.topics.at(-1) !== t) cur.topics.push(t)
    cur.paras = []
  }
  const flat: SyllabusUnit & { label: string; needsTitle: boolean; paras: string[] } = {
    title: '',
    label: '',
    topics: [],
    needsTitle: false,
    paras: [],
  }
  const structured = !!word || topCount >= 2
  if (!structured) cur = flat

  for (const raw of lines) {
    if (NAME_RE.test(raw)) continue
    const start = unitStart(raw)
    if (start) {
      flush()
      const [label, rest] = start
      // "Unidad 1: Conjuntos. Operaciones. Relaciones." → title + topics on the same line.
      const parts = rest.split(/\.\s+(?=[\p{Lu}¿¡])|;\s*/u)
      const title = parts.length >= 2 ? tidy(parts[0]) : tidy(rest)
      cur = { label, title: '', topics: [], needsTitle: !title, paras: parts.length >= 2 ? [parts.slice(1).join('. ')] : [] }
      cur.title = title ? `${label} – ${title}` : label
      units.push(cur)
      skipping = false
      continue
    }
    if (NOISE_RE.test(raw)) {
      flush()
      skipping = true
      continue
    }
    if (!cur || skipping) continue
    let line = raw.replace(/^contenidos?(?:\s+m[íi]nimos)?\s*:?\s*/iu, '')
    if (!line) continue
    // "UNIDAD 2" on one line and its name on the next.
    if (cur.needsTitle && !BULLET_RE.test(line) && line.length <= 80 && !line.includes('. ')) {
      cur.title = `${cur.label} – ${tidy(line)}`
      cur.needsTitle = false
      continue
    }
    cur.needsTitle = false
    const bullet = BULLET_RE.exec(line)
    if (bullet) line = line.slice(bullet[0].length)
    const last = cur.paras.at(-1)
    // A line the PDF cut in two: the previous one doesn't end a sentence and this one starts in lowercase.
    if (!bullet && last !== undefined && !/[.;:!?]$/.test(last) && /^\p{Ll}/u.test(line)) cur.paras[cur.paras.length - 1] = `${last} ${line}`
    else cur.paras.push(line)
  }
  flush()
  if (!structured && flat.topics.length) units.push(flat)
  const clean = units.map(({ title, topics }) => ({ title, topics }))
  return name ? { name: tidy(name), units: clean, dates } : { units: clean, dates }
}

export const topicCount = (s: Syllabus) => s.units.reduce((n, u) => n + Math.max(1, u.topics.length), 0)

/**
 * A task per topic, or one per unit when there are too many topics (more than 150) or almost no
 * unit has topics.
 */
export function suggestedGranularity(s: Syllabus): 'topic' | 'unit' {
  const withTopics = s.units.filter((u) => u.topics.length).length
  if (s.units.length >= 2 && withTopics < s.units.length / 2) return 'unit'
  return topicCount(s) > 150 && s.units.length >= 2 ? 'unit' : 'topic'
}

/**
 * The plan's item list ("Sección: ítem" per line, like the "Pegar la lista" box).
 * `topic`: one item per topic, grouped by unit. `unit`: one item per unit.
 */
export function syllabusToItems(s: Syllabus, by: 'topic' | 'unit'): string {
  const out: string[] = []
  for (const u of s.units) {
    // A ":" in the unit name would be read as the section separator.
    const section = u.title.replace(/\s*:\s*/g, ' – ')
    if (section && (by === 'unit' || !u.topics.length)) out.push(section)
    else for (const t of u.topics) out.push(section ? `${section}: ${t}` : t)
  }
  return out.join('\n')
}
