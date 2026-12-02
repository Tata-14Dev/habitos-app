import { describe, expect, it } from 'vitest'
import { currentItem, deadlineMargin, groupBySection, renameByPosition, paceForDeadline, marginLabel, numberedItems, numberingOf, parseItemList, situationLabel, suggestedDeadline, toScheduleConfig, toScheduleItems } from './plans'
import { buildBaseline, computePlanMetrics, projectSchedule } from './schedule'

describe('parseItemList', () => {
  it('un ítem por línea, con "Módulo: ítem" opcional', () => {
    expect(parseItemList('Intro: Room 1\nRoom 2\n\n  SIEM: Splunk Basics  ')).toEqual([
      { section: 'Intro', title: 'Room 1' },
      { title: 'Room 2' },
      { section: 'SIEM', title: 'Splunk Basics' },
    ])
  })
  it('saca viñetas y numeración, y guarda el número de la lista', () => {
    expect(parseItemList('- A\n2. B\n3) C\n• D')).toEqual([{ title: 'A' }, { title: 'B', number: 2 }, { title: 'C', number: 3 }, { title: 'D' }])
  })
  it('un "dos puntos" sin espacio no es sección (ej. horas)', () => {
    expect(parseItemList('Clase 10:30')).toEqual([{ title: 'Clase 10:30' }])
  })
})

describe('parseItemList: módulos y rooms', () => {
  const THM = (items: { section?: string; title: string }[]) => items.map((i) => (i.section ? i.section + ' > ' + i.title : i.title))

  it('a module line with its rooms bulleted under it', () => {
    const text = 'Linux Fundamentals\n- Linux Fundamentals Part 1\n- Linux Fundamentals Part 2\n- Linux Fundamentals Part 3\nWindows and AD Fundamentals\n- Windows Basics\n- Active Directory Basics'
    expect(THM(parseItemList(text))).toEqual([
      'Linux Fundamentals > Linux Fundamentals Part 1',
      'Linux Fundamentals > Linux Fundamentals Part 2',
      'Linux Fundamentals > Linux Fundamentals Part 3',
      'Windows and AD Fundamentals > Windows Basics',
      'Windows and AD Fundamentals > Active Directory Basics',
    ])
  })

  it('rooms indented under the module (tabs or spaces), skipping descriptions and site noise', () => {
    const text = [
      'Start Your Cyber Security Journey',
      'Learn about the different careers in cyber security and how to get started.',
      '\tOffensive Security Intro',
      '\tEasy · 10 min',
      '\tDefensive Security Intro',
      '\tCompleted',
      'Command Line',
      '    Windows PowerShell',
      '    100%',
      '    Linux Shells',
    ].join('\n')
    expect(THM(parseItemList(text))).toEqual([
      'Start Your Cyber Security Journey > Offensive Security Intro',
      'Start Your Cyber Security Journey > Defensive Security Intro',
      'Command Line > Windows PowerShell',
      'Command Line > Linux Shells',
    ])
  })

  it('headings: "# Módulo", "Módulo:" alone, or starting with Módulo/Module/Unidad', () => {
    expect(THM(parseItemList('# Networking\nNetworking Concepts\nDNS in Detail\nCryptography:\nHashing Basics'))).toEqual([
      'Networking > Networking Concepts',
      'Networking > DNS in Detail',
      'Cryptography > Hashing Basics',
    ])
    expect(THM(parseItemList('Módulo 1 – Redes\nModelo OSI\nModule 2: Web\nHTTP in Detail'))).toEqual([
      'Módulo 1 – Redes > Modelo OSI',
      'Module 2 – Web > HTTP in Detail',
    ])
  })

  it('a table copied from a spreadsheet (tab) or "Módulo > room"', () => {
    expect(THM(parseItemList('Linux\tLinux Part 1\nWeb > Burp Suite Basics\nWeb | OWASP Top 10'))).toEqual([
      'Linux > Linux Part 1',
      'Web > Burp Suite Basics',
      'Web > OWASP Top 10',
    ])
  })

  it('a plain list stays flat, and one stray indented line is not a module', () => {
    expect(THM(parseItemList('Room A\nRoom B\nRoom C'))).toEqual(['Room A', 'Room B', 'Room C'])
    expect(THM(parseItemList('Room A\n  Room B\nRoom C'))).toEqual(['Room A', 'Room B', 'Room C'])
  })

  it('groupBySection keeps the order', () => {
    const g = groupBySection([{ section: 'A', t: 1 }, { section: 'A', t: 2 }, { t: 3 }, { section: 'A', t: 4 }])
    expect(g.map((x) => [x.section, x.items.length])).toEqual([['A', 2], [undefined, 1], ['A', 1]])
  })
})

describe('toScheduleItems', () => {
  it('ordena por order', () => {
    const r = toScheduleItems([
      { id: 'b', order: 2, done: false },
      { id: 'a', order: 1, done: true, doneDate: '2026-11-16' },
    ])
    expect(r).toEqual([{ id: 'a', done: true, doneDate: '2026-11-16' }, { id: 'b', done: false }])
  })
})

describe('labels', () => {
  it('situación', () => {
    expect(situationLabel(2)).toBe('✅ Al día (+2)')
    expect(situationLabel(0)).toBe('✅ Al día')
    expect(situationLabel(-3)).toBe('⚠️ Atrasado 3')
  })
  it('margen con singular y plural', () => {
    expect(marginLabel(4)).toBe('✅ Te sobran 4 días')
    expect(marginLabel(1)).toBe('✅ Te sobra 1 día')
    expect(marginLabel(0)).toBe('✅ Justo a tiempo')
    expect(marginLabel(-2)).toBe('⚠️ Te pasás 2 días')
  })
})

describe('suggestedDeadline', () => {
  const base = { startDate: '2026-11-16', pace: 1, restWeekdays: [] as number[], blockedDates: [] as string[] }
  it('34 items at 1 per day from 16/11 → 19/12 (same as the baseline)', () => {
    expect(suggestedDeadline(34, base)).toBe('2026-12-19')
  })
  it('respects rest days and blocked dates', () => {
    expect(suggestedDeadline(6, { ...base, restWeekdays: [0] })).toBe('2026-11-21') // Mon–Sat
    expect(suggestedDeadline(7, { ...base, restWeekdays: [0] })).toBe('2026-11-23') // skips Sunday
    expect(suggestedDeadline(2, { ...base, blockedDates: ['2026-11-17'] })).toBe('2026-11-18')
  })
  it('fractional pace and amounts: 60 h at 2 h/day → 30 days', () => {
    expect(suggestedDeadline(60, { ...base, pace: 2 })).toBe('2026-12-15')
    expect(suggestedDeadline(3, { ...base, pace: 0.5 })).toBe('2026-11-21') // 6 days
  })
  it('nothing to plan or no available day → null', () => {
    expect(suggestedDeadline(0, base)).toBeNull()
    expect(suggestedDeadline(5, { ...base, pace: 0 })).toBeNull()
    expect(suggestedDeadline(5, { ...base, restWeekdays: [0, 1, 2, 3, 4, 5, 6] })).toBeNull()
  })
})

describe('numberedItems', () => {
  it('numbers a prefix, or "Ítem" by default', () => {
    expect(numberedItems('Room', 3)).toBe('Room 1\nRoom 2\nRoom 3')
    expect(numberedItems('  ', 2)).toBe('Ítem 1\nÍtem 2')
    expect(numberedItems('Room', 0)).toBe('')
  })
})

describe('items done before the plan (prior)', () => {
  // SOC-like: 62 rooms, already at room 32 → rooms 1–31 are prior.
  const items = Array.from({ length: 62 }, (_, i) => ({
    id: `r${i + 1}`,
    title: `Room ${i + 1}`,
    order: i,
    done: i < 31,
    prior: i < 31,
  }))
  const plan = { startDate: '2026-11-21', deadline: '2026-12-31', pace: 1, restWeekdays: [], blockedDates: [] }

  it('toScheduleItems leaves prior items out', () => {
    const s = toScheduleItems(items)
    expect(s).toHaveLength(31)
    expect(s[0]).toEqual({ id: 'r32', done: false })
  })
  it('the schedule starts at room 32 and only counts what is left', () => {
    const s = toScheduleItems(items)
    const config = toScheduleConfig(plan)
    const baseline = buildBaseline(s, config)
    expect(baseline.r32).toBe('2026-11-21')
    expect(baseline.r1).toBeUndefined()
    const m = computePlanMetrics(s, baseline, projectSchedule(s, config, '2026-11-21'), config, '2026-11-21')
    expect(m.total).toBe(31)
    expect(m.shouldHaveDone).toBe(1) // only today's room, not the 31 done before
    expect(m.todayItemIds).toEqual(['r32'])
    expect(m.estimatedEnd).toBe('2026-12-21')
  })
  it('currentItem is the first pending one', () => {
    expect(currentItem(items)?.title).toBe('Room 32')
    expect(currentItem(items.map((i) => ({ ...i, done: true })))).toBeUndefined()
  })
})

describe('numbering', () => {
  it('detects "Room 34" and continues it', () => {
    expect(numberingOf(['Intro', 'Room 33', 'Room 34'])).toEqual({ prefix: 'Room', last: 34 })
    expect(numberingOf(['Splunk basics'])).toBeNull()
    expect(numberedItems('Room', 3, 35)).toBe('Room 35\nRoom 36\nRoom 37')
  })
})

describe('paceForDeadline', () => {
  // 2026-11-16 is a Monday; 16/11 → 05/12 is 20 days.
  const cfg = { startDate: '2026-11-16', deadline: '2026-12-05', pace: 1, restWeekdays: [] as number[], blockedDates: [] as string[] }

  it('items: whole number per day, rounded up so it ends by the deadline', () => {
    expect(paceForDeadline(34, cfg, 'items')).toBe(2)
    expect(suggestedDeadline(34, { ...cfg, pace: 2 })! <= cfg.deadline).toBe(true)
    expect(paceForDeadline(20, cfg, 'items')).toBe(1)
  })

  it('items: one every k days when there are more days than items', () => {
    expect(paceForDeadline(6, cfg, 'items')).toBeCloseTo(1 / 3)
    expect(suggestedDeadline(6, { ...cfg, pace: 1 / 3 })! <= cfg.deadline).toBe(true)
  })

  it('amounts: rounded up to 0.1, whole numbers from 10 per day', () => {
    expect(paceForDeadline(30, cfg, 'amount')).toBe(1.5)
    expect(paceForDeadline(31, cfg, 'amount')).toBe(1.6)
    expect(paceForDeadline(301, cfg, 'amount')).toBe(16)
  })

  it('counts only available days (rest weekdays, blocked dates)', () => {
    // Without Sundays: 17 available days → 34 / 17 = 2; without weekends: 14 → 3.
    expect(paceForDeadline(34, { ...cfg, restWeekdays: [0] }, 'items')).toBe(2)
    expect(paceForDeadline(34, { ...cfg, restWeekdays: [6, 0] }, 'items')).toBe(3)
  })

  it('null when there is nothing to do or no day before the deadline', () => {
    expect(paceForDeadline(0, cfg, 'items')).toBeNull()
    expect(paceForDeadline(10, { ...cfg, deadline: '2026-11-15' }, 'items')).toBeNull()
  })
})

describe('deadlineMargin', () => {
  const cfg = { startDate: '2026-11-16', pace: 1, restWeekdays: [0], blockedDates: [] as string[] }
  it('available days to spare (positive) or late (negative)', () => {
    expect(deadlineMargin('2026-12-03', '2026-12-05', cfg)).toBe(2)
    expect(deadlineMargin('2026-12-05', '2026-12-05', cfg)).toBe(0)
    // 06/12 is a Sunday: late by 2 available days (07 and 08).
    expect(deadlineMargin('2026-12-08', '2026-12-05', cfg)).toBe(-2)
  })
})

describe('renameByPosition', () => {
  const items = [
    { id: 'a', title: 'Room 1' },
    { id: 'b', title: 'Room 2' },
    { id: 'c', title: 'Room 3', section: 'Linux' },
  ]
  it('item N takes line N; unchanged ones are left out', () => {
    const r = renameByPosition(items, [{ section: 'Intro', title: 'Offensive Security Intro' }, { title: 'Room 2' }, { section: 'Linux', title: 'Room 3' }])
    expect(r).toEqual({ by: 'position', renamed: [{ id: 'a', from: 'Room 1', title: 'Offensive Security Intro', section: 'Intro' }], added: [], kept: 0 })
  })
  it('a longer list adds the rest; a shorter one keeps the last names', () => {
    expect(renameByPosition(items.slice(0, 1), [{ title: 'A' }, { title: 'B' }]).added).toEqual([{ title: 'B' }])
    const short = renameByPosition(items, [{ title: 'A' }])
    expect(short.kept).toBe(2)
    expect(short.renamed.map((r) => r.id)).toEqual(['a'])
  })
})

describe('renameByPosition: by number', () => {
  // Like Cyber Security 101: rooms 57 and 58 are listed inside module 8, right after 33.
  const list = parseItemList(['Módulo 8 — Web Hacking', '  33. Burp Suite: The Basics', '  57. Napping  [práctica extra]', 'Módulo 9 — Offensive Security Tooling', '  34. Hydra'].join('\n'))
  const rooms = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ id: `r${from + i}`, title: `Room ${from + i}` }))

  it('"Room 34" takes "34. Hydra", not the 34th line', () => {
    const r = renameByPosition(rooms(33, 34), list)
    expect(r.by).toBe('number')
    expect(r.renamed.map((x) => [x.from, x.title, x.section])).toEqual([
      ['Room 33', 'Burp Suite: The Basics', 'Módulo 8 — Web Hacking'],
      ['Room 34', 'Hydra', 'Módulo 9 — Offensive Security Tooling'],
    ])
    // 57 has no "Room 57" in this plan: it's added at the end.
    expect(r.added.map((x) => x.title)).toEqual(['Napping [práctica extra]'])
    expect(r.kept).toBe(0)
  })

  it('items without numbers, or a list without numbers: by position', () => {
    expect(renameByPosition([{ id: 'a', title: 'Intro' }, { id: 'b', title: 'Otro' }], list).by).toBe('position')
    expect(renameByPosition(rooms(1, 2), [{ title: 'A' }, { title: 'B' }]).by).toBe('position')
  })
})
