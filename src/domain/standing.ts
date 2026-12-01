/**
 * Where you really are in a plan today, against its original schedule. It has nothing to do with
 * the deadline: you can be 3 days behind and still have days to spare (that's the "margin").
 *
 * Today isn't over yet, so today's work is never "behind":
 * - behind: something due up to YESTERDAY is still not done;
 * - ahead: you did more than what's due up to and including TODAY;
 * - on track: anything in between.
 *
 * `days` are study days (rest and blocked days don't count).
 */
import { addDays, type ISODate } from './dates'
import { countAvailableDays, nthAvailableDay, type DateMap, type ScheduleConfig, type ScheduleItem } from './schedule'

export type Standing =
  | { kind: 'finished' }
  | { kind: 'onTrack' }
  /** `amount`: items, hours, pages… `days` can be 0 when you're ahead by less than a full day. */
  | { kind: 'behind' | 'ahead'; amount: number; days: number }

const EPS = 1e-9
const round2 = (n: number) => Math.round(n * 100) / 100

/**
 * Item plans. Counts items instead of matching them one by one, so the order you do them in
 * doesn't matter. `null` without items or while the baseline is incomplete.
 * @example pace 1, started 16/11, today 20/11, 1 done → { kind: 'behind', amount: 3, days: 3 } (17, 18 and 19)
 */
export function itemStanding(
  items: readonly ScheduleItem[],
  baseline: DateMap,
  config: ScheduleConfig,
  today: ISODate,
): Standing | null {
  if (!items.length || items.some((i) => !baseline[i.id])) return null
  const dates = items.map((i) => baseline[i.id]).sort()
  const done = items.filter((i) => i.done).length
  if (done >= dates.length) return { kind: 'finished' }
  const dueBefore = dates.filter((d) => d < today).length
  const dueToday = dates.filter((d) => d <= today).length
  // dates[done] is the day the next pending item was due.
  if (done < dueBefore) {
    const days = countAvailableDays(dates[done], addDays(today, -1), config)
    return { kind: 'behind', amount: dueBefore - done, days: Math.max(1, days) }
  }
  if (done > dueToday) {
    return { kind: 'ahead', amount: done - dueToday, days: countAvailableDays(dates[dueToday], addDays(dates[done], -1), config) }
  }
  return { kind: 'onTrack' }
}

/**
 * Amount plans (hours, pages…): `pace` is due on every available day, also past the deadline
 * until the target is reached. `null` without a target.
 * @example pace 2, started 16/11, today 18/11, 1 done → { kind: 'behind', amount: 3, days: 2 }
 */
export function amountStanding(target: number, done: number, config: ScheduleConfig, today: ISODate): Standing | null {
  if (!(target > 0) || !(config.pace > 0)) return null
  if (done >= target - EPS) return { kind: 'finished' }
  const { pace, startDate } = config
  const yesterday = addDays(today, -1)
  const due = (to: ISODate) => Math.min(target, pace * countAvailableDays(startDate, to, config))
  const dueBefore = due(yesterday)
  const dueToday = due(today)
  if (done < dueBefore - EPS) {
    const firstOwed = nthAvailableDay(startDate, Math.floor(done / pace + EPS) + 1, config)
    return { kind: 'behind', amount: round2(dueBefore - done), days: countAvailableDays(firstOwed, yesterday, config) }
  }
  if (done > dueToday + EPS) {
    return { kind: 'ahead', amount: round2(done - dueToday), days: Math.floor((done - dueToday) / pace + EPS) }
  }
  return { kind: 'onTrack' }
}
