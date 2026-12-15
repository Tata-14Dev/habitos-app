import { describe, expect, it } from 'vitest'
import { parseItemList } from './plans'
import { parseSyllabus, suggestedGranularity, syllabusToItems, topicCount } from './syllabus'

const TODAY = '2026-03-01'

const ANALISIS = `UNIVERSIDAD NACIONAL
Asignatura: Análisis Matemático I
Fundamentación
La materia brinda herramientas para el estudio de funciones.
Objetivos
Que el alumno comprenda el concepto de límite.

CONTENIDOS
UNIDAD I: NÚMEROS REALES Y FUNCIONES
Números reales. Intervalos. Valor absoluto.
Funciones: dominio, imagen y gráfica; funciones elementales.
UNIDAD II – LÍMITE Y CONTINUIDAD
Límite de una función. Propiedades. Límites laterales e
infinitos. Continuidad.
UNIDAD III
Derivadas
- Definición e interpretación geométrica
- Reglas de derivación
- Regla de la cadena
Bibliografía
Stewart, J. Cálculo de una variable. Cengage.
Evaluación
Primer parcial: 15/04. Segundo parcial: 10 de junio.
Recuperatorio 01/02 (ya pasó en el calendario anterior)`

describe('parseSyllabus', () => {
  const s = parseSyllabus(ANALISIS, TODAY)

  it('finds the units and their names, in sentence case', () => {
    expect(s.units.map((u) => u.title)).toEqual([
      'Unidad I – Números reales y funciones',
      'Unidad II – Límite y continuidad',
      'Unidad III – Derivadas',
    ])
  })

  it('splits topics at ". " and ";", joins lines the PDF cut and reads bullets', () => {
    expect(s.units[0].topics).toEqual([
      'Números reales',
      'Intervalos',
      'Valor absoluto',
      'Funciones: dominio, imagen y gráfica',
      'Funciones elementales',
    ])
    expect(s.units[1].topics).toEqual(['Límite de una función', 'Propiedades', 'Límites laterales e infinitos', 'Continuidad'])
    expect(s.units[2].topics).toEqual(['Definición e interpretación geométrica', 'Reglas de derivación', 'Regla de la cadena'])
  })

  it('skips the preamble, the bibliography and the evaluation', () => {
    const all = s.units.flatMap((u) => u.topics).join(' ')
    expect(all).not.toMatch(/Stewart|herramientas|alumno|parcial/i)
  })

  it('reads the subject name and the upcoming exam dates', () => {
    expect(s.name).toBe('Análisis Matemático I')
    expect(s.dates).toEqual([
      { label: 'Primer parcial', date: '2026-04-15' },
      { label: 'Segundo parcial', date: '2026-06-10' },
    ])
  })

  it('a date without a year in early months, read in December, is next year', () => {
    const r = parseSyllabus('Unidad 1: A\nB\nUnidad 2: C\nD\nFinal: 04/01. Recuperatorio: 20 de febrero', '2026-12-15')
    expect(r.dates.map((d) => d.date)).toEqual(['2027-01-04', '2027-02-20'])
  })

  it('a word that only shows up inside units stays a topic', () => {
    const r = parseSyllabus('Unidad 1: Redes\nTema 1.1 Modelo OSI\nTema 1.2 TCP/IP\nUnidad 2: Seguridad\nFirewalls', TODAY)
    expect(r.units.map((u) => u.title)).toEqual(['Unidad 1 – Redes', 'Unidad 2 – Seguridad'])
    expect(r.units[0].topics).toEqual(['Tema 1.1 Modelo OSI', 'Tema 1.2 TCP/IP'])
  })

  it('"Tema" can be the top level too, and "Módulo N° 2" is understood', () => {
    expect(parseSyllabus('Tema 1. Célula\nTema 2. Tejidos', TODAY).units.map((u) => u.title)).toEqual([
      'Tema 1 – Célula',
      'Tema 2 – Tejidos',
    ])
    expect(parseSyllabus('Módulo N° 1: HTML\nMódulo N° 2: CSS', TODAY).units.map((u) => u.title)).toEqual([
      'Módulo 1 – HTML',
      'Módulo 2 – CSS',
    ])
  })

  it('without unit words, uses top-level numbering (1., 2.) and keeps 1.1 as topics', () => {
    const r = parseSyllabus('1. Introducción\n1.1 Qué es la economía\n1.2 Escasez\n2. Mercados\n2.1 Oferta y demanda', TODAY)
    expect(r.units).toEqual([
      { title: '1 – Introducción', topics: ['Qué es la economía', 'Escasez'] },
      { title: '2 – Mercados', topics: ['Oferta y demanda'] },
    ])
  })

  it('a plain list (no structure) becomes topics without units', () => {
    const r = parseSyllabus('Present simple\nPast simple\nFuture with will', TODAY)
    expect(r.units).toEqual([{ title: '', topics: ['Present simple', 'Past simple', 'Future with will'] }])
  })

  it('nothing to read → no units', () => {
    expect(parseSyllabus('   \n\n', TODAY).units).toEqual([])
  })
})

describe('syllabusToItems', () => {
  const s = parseSyllabus(ANALISIS, TODAY)

  it('one item per topic, with the unit as section', () => {
    const items = parseItemList(syllabusToItems(s, 'topic'))
    expect(items).toHaveLength(12)
    expect(items[0]).toEqual({ section: 'Unidad I – Números reales y funciones', title: 'Números reales' })
    // A topic with ":" keeps it (only the first ": " separates the section).
    expect(items[3]).toEqual({ section: 'Unidad I – Números reales y funciones', title: 'Funciones: dominio, imagen y gráfica' })
    expect(topicCount(s)).toBe(12)
  })

  it('one item per unit', () => {
    expect(parseItemList(syllabusToItems(s, 'unit'))).toEqual([
      { title: 'Unidad I – Números reales y funciones' },
      { title: 'Unidad II – Límite y continuidad' },
      { title: 'Unidad III – Derivadas' },
    ])
  })

  it('suggests topics, or units when almost none has topics', () => {
    expect(suggestedGranularity(s)).toBe('topic')
    expect(suggestedGranularity(parseSyllabus('Unidad 1: A\nUnidad 2: B\nUnidad 3: C\nalgo', TODAY))).toBe('unit')
  })
})
