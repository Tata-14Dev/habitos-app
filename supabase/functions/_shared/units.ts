/**
 * Singular of the units people type ("horas", "rooms", "lecciones"), so 1 reads "1 hora" and not
 * "1 horas". No dependencies: the app uses it through `src/domain/units.ts` and the Edge Function
 * imports it directly, so both always agree.
 *
 * Units are free text in Spanish or English, so this is a set of ending rules plus a list of
 * exceptions. When no rule applies the word is left as it is.
 */

/** Plurals the ending rules would get wrong. A word mapped to itself never changes. */
const EXCEPTIONS: Record<string, string> = {
  // Spanish
  veces: 'vez', luces: 'luz', voces: 'voz', raíces: 'raíz', raices: 'raiz', matrices: 'matriz', lápices: 'lápiz', lapices: 'lapiz',
  exámenes: 'examen', examenes: 'examen', resúmenes: 'resumen', resumenes: 'resumen', imágenes: 'imagen', imagenes: 'imagen',
  volúmenes: 'volumen', volumenes: 'volumen', órdenes: 'orden', ordenes: 'orden',
  planes: 'plan', boletines: 'boletín', meses: 'mes', países: 'país', paises: 'pais', redes: 'red', relojes: 'reloj', leyes: 'ley',
  guiones: 'guion', menus: 'menu', mes: 'mes', gas: 'gas', más: 'más', mas: 'mas', bíceps: 'bíceps', tríceps: 'tríceps',
  // English
  files: 'file', profiles: 'profile', miles: 'mile', modules: 'module', rules: 'rule', tiles: 'tile',
  scores: 'score', chores: 'chore', cores: 'core', stores: 'store', milestones: 'milestone', zones: 'zone', phones: 'phone',
  stories: 'story', activities: 'activity', entries: 'entry', queries: 'query', categories: 'category', studies: 'study',
  quizzes: 'quiz', abs: 'abs', news: 'news',
}

/** Tried in order; the first ending that matches wins. */
const RULES: [RegExp, string][] = [
  [/(?:ss|us|is)$/, '$&'], // análisis, campus, press: same in singular
  [/iones$/, 'ión'], // lecciones → lección
  [/ones$/, 'ón'], // renglones → renglón
  [/(dad|tud)es$/, '$1'], // unidades → unidad
  [/([aeiouáéíóú]l)es$/, '$1'], // niveles → nivel, parciales → parcial
  [/([aeioáéíóú]r)es$/, '$1'], // talleres → taller (but lectures → lecture)
  [/(ss|sh|tch|x)es$/, '$1'], // classes → class, boxes → box
  [/s$/, ''], // horas → hora, clases → clase, rooms → room, hs → h
]

/** Only the noun and its adjectives change: "clases de inglés" → "clase de inglés". */
const STOP = new Set(['de', 'del', 'con', 'para', 'por', 'en', 'sin', 'a', 'al', 'of', 'for', 'per', 'with', 'in'])

function singularWord(word: string): string {
  // Anything with symbols ("km/h", "hora(s)") and short acronyms ("CSS") stay as they are.
  if (!/^\p{L}{2,}$/u.test(word) || (word.length <= 4 && word === word.toUpperCase())) return word
  const lower = word.toLowerCase()
  let out = Object.hasOwn(EXCEPTIONS, lower) ? EXCEPTIONS[lower] : undefined
  if (out === undefined) {
    const rule = RULES.find(([re]) => re.test(lower))
    out = rule ? lower.replace(rule[0], rule[1]) : lower
  }
  // Keep the user's capitals: "PDFs" → "PDF", "Lecciones" → "Lección", "HORAS" → "HORA".
  if (lower.startsWith(out)) return word.slice(0, out.length)
  if (word === word.toUpperCase()) return out.toUpperCase()
  return word[0] === lower[0] ? out : out[0].toUpperCase() + out.slice(1)
}

/** @example singularUnit('horas') → 'hora'; singularUnit('lecciones grabadas') → 'lección grabada' */
export function singularUnit(unit: string): string {
  let stopped = false
  return unit
    .split(' ')
    .map((w) => {
      if (STOP.has(w.toLowerCase())) stopped = true
      return stopped ? w : singularWord(w)
    })
    .join(' ')
}

/**
 * The unit as it reads next to `n`: singular only for exactly 1 ("0,5 horas", "1 hora", "1,5 horas").
 * Pass `n` already rounded the way it's shown.
 */
export function unitFor(n: number, unit: string): string {
  return n === 1 ? singularUnit(unit) : unit
}
