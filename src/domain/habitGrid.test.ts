import { describe, expect, it } from 'vitest'
import type { HabitLike } from './habits'
import { dayLevel, monthStarts, yearGrid } from './habitGrid'

const TODAY = '2026-06-10' // a Wednesday
const done = (dates: string[]) => (_: string, d: string) => dates.includes(d)
const amounts = (m: Record<string, number>) => (_: string, d: string) => m[d] ?? 0
const none = amounts({})
const base = { id: 'h', startDate: '2026-01-01' }

describe('dayLevel', () => {
  const fixed: HabitLike = { ...base, kind: 'fixed' }

  it('done, missed, future, before it started and paused', () => {
    expect(dayLevel(fixed, '2026-06-01', TODAY, done(['2026-06-01']), none).level).toBe('done')
    expect(dayLevel(fixed, '2026-06-02', TODAY, done([]), none).level).toBe('missed')
    expect(dayLevel(fixed, '2026-06-11', TODAY, done([]), none).level).toBe('future')
    expect(dayLevel({ ...fixed, startDate: '2026-03-01' }, '2026-02-01', TODAY, done([]), none).level).toBe('off')
    expect(dayLevel({ ...fixed, pauses: [{ from: '2026-05-01', to: '2026-05-10' }] }, '2026-05-05', TODAY, done([]), none).level).toBe('off')
  })

  it('scheduled habits: the other days are off', () => {
    const swim: HabitLike = { ...base, kind: 'scheduled', weekdays: [1] } // Mondays
    expect(dayLevel(swim, '2026-06-08', TODAY, done([]), none).level).toBe('missed')
    expect(dayLevel(swim, '2026-06-09', TODAY, done([]), none).level).toBe('off')
  })

  it('a daily amount: partial with its share', () => {
    const read: HabitLike = { ...base, kind: 'progress', goal: { type: 'amount', period: 'day', target: 20, unit: 'páginas' } }
    expect(dayLevel(read, '2026-06-01', TODAY, done([]), amounts({ '2026-06-01': 5 }))).toEqual({ level: 'partial', value: 0.25 })
    expect(dayLevel(read, '2026-06-01', TODAY, done([]), amounts({ '2026-06-01': 30 }))).toEqual({ level: 'done', value: 1 })
    expect(dayLevel(read, '2026-06-01', TODAY, done([]), none)).toEqual({ level: 'missed', value: 0 })
  })

  it('weekly goals: each day by its share of the week', () => {
    const pages: HabitLike = { ...base, kind: 'progress', goal: { type: 'amount', period: 'week', target: 140, unit: 'páginas' } }
    expect(dayLevel(pages, '2026-06-01', TODAY, done([]), amounts({ '2026-06-01': 10 }))).toEqual({ level: 'partial', value: 0.5 })
    expect(dayLevel(pages, '2026-06-01', TODAY, done([]), amounts({ '2026-06-01': 25 })).level).toBe('done')
    const gym: HabitLike = { ...base, kind: 'progress', goal: { type: 'times', target: 3 } }
    expect(dayLevel(gym, '2026-06-01', TODAY, done(['2026-06-01']), none).level).toBe('done')
    expect(dayLevel(gym, '2026-06-02', TODAY, done([]), none).level).toBe('missed')
  })
})

describe('yearGrid', () => {
  const fixed: HabitLike = { ...base, kind: 'fixed' }

  it('one column per week, 7 days each, padding outside the year', () => {
    const weeks = yearGrid(fixed, 2026, TODAY, done([]), none, true)
    // 2026-01-01 is a Thursday: the first Monday-first week starts on 2025-12-29.
    expect(weeks[0].map((c) => [c.date, c.level])).toEqual([
      ['2025-12-29', 'none'],
      ['2025-12-30', 'none'],
      ['2025-12-31', 'none'],
      ['2026-01-01', 'missed'],
      ['2026-01-02', 'missed'],
      ['2026-01-03', 'missed'],
      ['2026-01-04', 'missed'],
    ])
    expect(weeks).toHaveLength(53)
    expect(weeks.at(-1)!.at(-1)).toMatchObject({ date: '2027-01-03', level: 'none' })
    expect(weeks.flat().filter((c) => c.level !== 'none')).toHaveLength(365)
  })

  it('Sunday-first weeks start on Sunday', () => {
    expect(yearGrid(fixed, 2026, TODAY, done([]), none, false)[0][0].date).toBe('2025-12-28')
  })

  it('month labels go on the week where each month starts', () => {
    const starts = monthStarts(yearGrid(fixed, 2026, TODAY, done([]), none, true))
    expect(starts).toHaveLength(12)
    expect(starts[0]).toEqual({ month: 1, column: 0 })
    expect(starts[1]).toEqual({ month: 2, column: 4 }) // 2026-02-01 is a Sunday: last day of the 5th week
  })
})
