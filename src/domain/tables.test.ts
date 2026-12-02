import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseItemList } from './plans'
import { itemsToText, parseDelimited, tableToItems } from './tables'

const pairs = (items: { section?: string; title: string }[]) => items.map((i) => (i.section ? `${i.section} > ${i.title}` : i.title))

describe('tableToItems', () => {
  it('a header says which column is the module and which the room; the rest is ignored', () => {
    const rows = [
      ['N°', 'Room', 'Módulo', 'Dificultad', 'Tiempo'],
      ['1', 'Offensive Security Intro', 'Start Your Journey', 'Easy', '10 min'],
      ['2', 'Defensive Security Intro', 'Start Your Journey', 'Easy', '10 min'],
      ['3', 'Linux Part 1', 'Linux Fundamentals', 'Info', '45 min'],
    ]
    expect(pairs(tableToItems(rows))).toEqual([
      'Start Your Journey > Offensive Security Intro',
      'Start Your Journey > Defensive Security Intro',
      'Linux Fundamentals > Linux Part 1',
    ])
  })

  it('merged module cells (blank under the first) are filled down', () => {
    const rows = [
      ['Linux Fundamentals', 'Part 1'],
      ['', 'Part 2'],
      ['', 'Part 3'],
      ['Networking', 'Networking Concepts'],
    ]
    expect(pairs(tableToItems(rows))).toEqual(['Linux Fundamentals > Part 1', 'Linux Fundamentals > Part 2', 'Linux Fundamentals > Part 3', 'Networking > Networking Concepts'])
  })

  it('without a header: the repeating column is the module, wherever it is', () => {
    const rows = [
      ['Part 1', 'Linux', '45 min'],
      ['Part 2', 'Linux', '30 min'],
      ['Burp Suite', 'Web', '60 min'],
    ]
    expect(pairs(tableToItems(rows))).toEqual(['Linux > Part 1', 'Linux > Part 2', 'Web > Burp Suite'])
  })

  it('one column of names, or names next to numbers and difficulty', () => {
    expect(pairs(tableToItems([['Room A'], ['Room B']]))).toEqual(['Room A', 'Room B'])
    expect(pairs(tableToItems([['1', 'Room A', 'Easy'], ['2', 'Room B', 'Hard']]))).toEqual(['Room A', 'Room B'])
    expect(tableToItems([])).toEqual([])
  })

  it('itemsToText writes what parseItemList reads back', () => {
    const items = [{ section: 'Linux', title: 'Part 1' }, { title: 'Suelto' }]
    expect(parseItemList(itemsToText(items))).toEqual(items)
  })
})

describe('parseDelimited', () => {
  it('Spanish Excel CSV: ";" separator, BOM and quoted cells', () => {
    expect(parseDelimited('﻿Módulo;Room\r\nLinux;"Part 1; intro"\r\nWeb;"Say ""hi"""\r\n')).toEqual([
      ['Módulo', 'Room'],
      ['Linux', 'Part 1; intro'],
      ['Web', 'Say "hi"'],
    ])
  })

  it('"," and tab separators, and a single column', () => {
    expect(parseDelimited('a,b\nc,"d, e"')).toEqual([['a', 'b'], ['c', 'd, e']])
    expect(parseDelimited('a\tb\nc\td')).toEqual([['a', 'b'], ['c', 'd']])
    expect(parseDelimited('Room A\nRoom B')).toEqual([['Room A'], ['Room B']])
  })
})

describe('cells pasted from Excel or Google Sheets', () => {
  it('are read as a table (header and merged cells included)', () => {
    const pasted = ['Módulo\tRoom\tDificultad', 'Linux\tPart 1\tEasy', '\tPart 2\tEasy', 'Web\tBurp Suite\tMedium'].join('\n')
    expect(pairs(parseItemList(pasted))).toEqual(['Linux > Part 1', 'Linux > Part 2', 'Web > Burp Suite'])
  })

  it('a table among other lines (as a PDF gives it): header skipped, non-name cells dropped', () => {
    const pdf = ['Cyber Security 101', 'Módulo\tRoom\tDificultad', 'Linux Fundamentals\tPart 1\tEasy', '1\tSuelto\t45 min'].join('\n')
    expect(pairs(parseItemList(pdf))).toEqual(['Cyber Security 101', 'Linux Fundamentals > Part 1', 'Suelto'])
  })

  it('a list indented with tabs is still a list, not a table', () => {
    expect(pairs(parseItemList(['Command Line', '\tWindows PowerShell', '\tLinux Shells'].join('\n')))).toEqual([
      'Command Line > Windows PowerShell',
      'Command Line > Linux Shells',
    ])
  })
})

describe('a real list: TryHackMe Cyber Security 101 (58 rooms in 14 modules)', () => {
  const dir = new URL('./__fixtures__/', import.meta.url)
  const check = (items: { section?: string; title: string; number?: number }[]) => {
    expect(new Set(items.map((i) => i.section)).size).toBe(14)
    expect(items).toHaveLength(58)
    // Every room keeps its number (57 and 58 are listed inside module 8), and names with ":" stay whole.
    expect(items.map((i) => i.number).sort((a, b) => a! - b!)).toEqual(Array.from({ length: 58 }, (_, i) => i + 1))
    expect(items.find((i) => i.number === 18)?.title).toBe('Wireshark: The Basics')
    expect(items.find((i) => i.number === 34)?.title).toBe('Hydra')
    expect(items.find((i) => i.number === 57)?.section).toMatch(/Web Hacking$/)
  }

  it('from the text (title, note and "====" are skipped)', () => {
    check(parseItemList(readFileSync(new URL('cybersecurity101.txt', dir), 'utf8')))
  })

  it('from the CSV (module, room and room_num columns; tipo and estado ignored)', () => {
    const items = tableToItems(parseDelimited(readFileSync(new URL('cybersecurity101.csv', dir), 'utf8')))
    check(items)
    // And what the file reader writes into the box reads back the same.
    expect(parseItemList(itemsToText(items))).toEqual(items)
  })
})
