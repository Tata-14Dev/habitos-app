import { describe, expect, it } from 'vitest'
import { formatAmount } from './progress'
import { singularUnit, unitFor } from './units'

describe('singularUnit', () => {
  it.each([
    // Spanish
    ['horas', 'hora'], ['páginas', 'página'], ['ejercicios', 'ejercicio'], ['ítems', 'ítem'], ['minutos', 'minuto'],
    ['clases', 'clase'], ['bloques', 'bloque'], ['apuntes', 'apunte'], ['detalles', 'detalle'], ['semestres', 'semestre'],
    ['lecciones', 'lección'], ['sesiones', 'sesión'], ['renglones', 'renglón'], ['unidades', 'unidad'], ['actividades', 'actividad'],
    ['niveles', 'nivel'], ['parciales', 'parcial'], ['talleres', 'taller'], ['exámenes', 'examen'], ['resúmenes', 'resumen'],
    ['veces', 'vez'], ['índices', 'índice'], ['planes', 'plan'], ['series', 'serie'], ['meses', 'mes'],
    // English
    ['rooms', 'room'], ['hours', 'hour'], ['pages', 'page'], ['exercises', 'exercise'], ['lectures', 'lecture'],
    ['modules', 'module'], ['courses', 'course'], ['classes', 'class'], ['units', 'unit'], ['stories', 'story'],
  ])('%s → %s', (plural, singular) => {
    expect(singularUnit(plural)).toBe(singular)
    expect(singularUnit(singular)).toBe(singular) // already singular: no change
  })

  it.each(['h', 'km', 'kg', 'min', 'análisis', 'campus', 'CSS', 'km/h', 'hora(s)', '', 'constructor'])('%s stays the same', (u) => {
    expect(singularUnit(u)).toBe(u)
  })

  it('abbreviations with "s", and the capitals you typed', () => {
    expect(singularUnit('hs')).toBe('h')
    expect(singularUnit('kms')).toBe('km')
    expect(singularUnit('PDFs')).toBe('PDF')
    expect(singularUnit('Lecciones')).toBe('Lección')
    expect(singularUnit('HORAS')).toBe('HORA')
  })

  it('several words: the noun and its adjectives, not what comes after "de"', () => {
    expect(singularUnit('clases grabadas')).toBe('clase grabada')
    expect(singularUnit('horas de clases')).toBe('hora de clases')
    expect(singularUnit('Ejercicios de matemáticas')).toBe('Ejercicio de matemáticas')
  })
})

describe('amounts with their unit', () => {
  it('singular only for exactly 1', () => {
    expect([0, 0.5, 1, 1.5, 2].map((n) => `${n} ${unitFor(n, 'horas')}`)).toEqual(['0 horas', '0.5 horas', '1 hora', '1.5 horas', '2 horas'])
  })

  it('formatAmount follows the number it shows', () => {
    expect(formatAmount(1, 'rooms')).toBe('1 room')
    expect(formatAmount(0.999999, 'horas')).toBe('1 hora')
    expect(formatAmount(1.5, 'horas')).toBe('1,5 horas')
    expect(formatAmount(1, 'km')).toBe('1 km')
  })
})
