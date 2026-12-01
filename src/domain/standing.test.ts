import { describe, expect, it } from 'vitest'
import { buildBaseline, computePlanMetrics, projectSchedule, type ScheduleConfig, type ScheduleItem } from './schedule'
import { amountStanding, itemStanding } from './standing'

// 2026-11-16 is a Monday.
const cfg: ScheduleConfig = { startDate: '2026-11-16', deadline: '2026-12-20', pace: 1, restWeekdays: [], blockedDates: [] }
const items = (total: number, done: number): ScheduleItem[] =>
  Array.from({ length: total }, (_, i) => (i < done ? { id: `i${i}`, done: true, doneDate: '2026-11-16' } : { id: `i${i}`, done: false }))
const standing = (total: number, done: number, today: string, over: Partial<ScheduleConfig> = {}) => {
  const c = { ...cfg, ...over }
  const list = items(total, done)
  return itemStanding(list, buildBaseline(list, c), c, today)
}

describe('itemStanding', () => {
  it('behind even when the deadline still leaves days to spare (the reported bug)', () => {
    const list = items(10, 1)
    const baseline = buildBaseline(list, cfg)
    const m = computePlanMetrics(list, baseline, projectSchedule(list, cfg, '2026-11-20'), cfg, '2026-11-20')
    expect(m.marginDays).toBeGreaterThan(0)
    expect(itemStanding(list, baseline, cfg, '2026-11-20')).toEqual({ kind: 'behind', amount: 3, days: 3 })
  })

  it("today's item isn't behind until the day is over", () => {
    expect(standing(10, 0, '2026-11-16')).toEqual({ kind: 'onTrack' })
    expect(standing(10, 1, '2026-11-16')).toEqual({ kind: 'onTrack' })
    expect(standing(10, 0, '2026-11-17')).toEqual({ kind: 'behind', amount: 1, days: 1 })
  })

  it('ahead counts what you did beyond today', () => {
    expect(standing(10, 3, '2026-11-16')).toEqual({ kind: 'ahead', amount: 2, days: 2 })
  })

  it('several per day: 4 items are 2 days; one extra is less than a day', () => {
    expect(standing(20, 0, '2026-11-18', { pace: 2 })).toEqual({ kind: 'behind', amount: 4, days: 2 })
    expect(standing(20, 3, '2026-11-16', { pace: 2 })).toEqual({ kind: 'ahead', amount: 1, days: 0 })
  })

  it('one every two days', () => {
    expect(standing(10, 0, '2026-11-17', { pace: 0.5 })).toEqual({ kind: 'behind', amount: 1, days: 1 })
    expect(standing(10, 2, '2026-11-16', { pace: 0.5 })).toEqual({ kind: 'ahead', amount: 1, days: 2 })
  })

  it('rest days never add to the delay', () => {
    // Monday to Friday done; Sat and Sun off: on track on Monday, 1 behind on Tuesday.
    expect(standing(10, 5, '2026-11-23', { restWeekdays: [0, 6] })).toEqual({ kind: 'onTrack' })
    expect(standing(10, 5, '2026-11-24', { restWeekdays: [0, 6] })).toEqual({ kind: 'behind', amount: 1, days: 1 })
  })

  it('order does not matter, and it handles not started, finished and empty plans', () => {
    const list = items(3, 0).map((i, n): ScheduleItem => (n === 2 ? { ...i, done: true, doneDate: '2026-11-16' } : i))
    expect(itemStanding(list, buildBaseline(list, cfg), cfg, '2026-11-17')).toEqual({ kind: 'onTrack' })
    expect(standing(10, 0, '2026-11-10')).toEqual({ kind: 'onTrack' })
    expect(standing(3, 3, '2026-12-30')).toEqual({ kind: 'finished' })
    expect(itemStanding([], {}, cfg, '2026-11-16')).toBeNull()
    expect(itemStanding(items(2, 0), {}, cfg, '2026-11-16')).toBeNull()
  })
})

describe('amountStanding', () => {
  const c = { ...cfg, pace: 2 }

  it('behind, on track (today is not over) and ahead', () => {
    expect(amountStanding(60, 0, c, '2026-11-16')).toEqual({ kind: 'onTrack' })
    expect(amountStanding(60, 1, c, '2026-11-18')).toEqual({ kind: 'behind', amount: 3, days: 2 })
    expect(amountStanding(60, 4, c, '2026-11-18')).toEqual({ kind: 'onTrack' })
    expect(amountStanding(60, 9, c, '2026-11-18')).toEqual({ kind: 'ahead', amount: 3, days: 1 })
    expect(amountStanding(60, 2.5, c, '2026-11-16')).toEqual({ kind: 'ahead', amount: 0.5, days: 0 })
  })

  it('decimals without float noise', () => {
    expect(amountStanding(10, 0.1 + 0.2, { ...cfg, pace: 0.1 }, '2026-11-18')).toEqual({ kind: 'onTrack' })
  })

  it('keeps counting after the deadline; finished and no target', () => {
    // 10 at 2 per day was due by 20/11; 8 done → behind since the 20th (20, 21 and 22).
    expect(amountStanding(10, 8, { ...c, deadline: '2026-11-19' }, '2026-11-23')).toEqual({ kind: 'behind', amount: 2, days: 3 })
    expect(amountStanding(10, 10, c, '2026-11-18')).toEqual({ kind: 'finished' })
    expect(amountStanding(0, 0, c, '2026-11-18')).toBeNull()
  })
})
