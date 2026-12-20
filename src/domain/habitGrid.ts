/**
 * A habit's year as a grid (one column per week, one row per weekday), "year in review" style.
 * Each day gets a level; the UI paints it in the habit's color (full, half or faint) or gray.
 */
import { addDays, compareISO, minISO, weekStart, type ISODate } from './dates'
import {
  dailyAmountGoal,
  habitRangeRatio,
  isHabitActive,
  isHabitPaused,
  isHabitScheduled,
  isWeeklyGoal,
  type DoneLookup,
  type HabitLike,
  type HabitLogLike,
  type Ratio,
} from './habits'
import { weeksRatio } from './stats'

/**
 * - done: met · partial: some of an amount goal · missed: due and not done
 * - off: not due that day (not one of its days, before it started, after it ended, paused)
 * - future: still to come · none: outside the year (padding of the first and last week)
 */
export type CellLevel = 'done' | 'partial' | 'missed' | 'off' | 'future' | 'none'

export interface GridCell {
  date: ISODate
  level: CellLevel
  /** 0–1: how much of the day's goal was done (for the partial shade). */
  value: number
}

/** Level of one day. Weekly goals: each day counts its share (done once = done; amounts by target/7). */
export function dayLevel(
  habit: HabitLike,
  date: ISODate,
  today: ISODate,
  isDone: DoneLookup,
  amountOf: (habitId: string, date: ISODate) => number,
): Omit<GridCell, 'date'> {
  if (compareISO(date, today) > 0) return { level: 'future', value: 0 }
  if (!isHabitActive(habit, date) || isHabitPaused(habit, date)) return { level: 'off', value: 0 }
  const goal = habit.kind === 'progress' ? habit.goal : undefined
  if (isWeeklyGoal(habit)) {
    if (goal?.type === 'amount') {
      const value = Math.min(1, amountOf(habit.id, date) / (goal.target / 7))
      return { level: value >= 1 ? 'done' : value > 0 ? 'partial' : 'missed', value }
    }
    return isDone(habit.id, date) ? { level: 'done', value: 1 } : { level: 'missed', value: 0 }
  }
  if (!isHabitScheduled(habit, date)) return { level: 'off', value: 0 }
  const daily = dailyAmountGoal(habit)
  if (daily) {
    const value = Math.min(1, amountOf(habit.id, date) / daily)
    return { level: value >= 1 || isDone(habit.id, date) ? 'done' : value > 0 ? 'partial' : 'missed', value: isDone(habit.id, date) ? 1 : value }
  }
  return isDone(habit.id, date) ? { level: 'done', value: 1 } : { level: 'missed', value: 0 }
}

/**
 * The year's weeks (columns), each with 7 days in the week's order (Monday or Sunday first).
 * Days of the first and last week that fall in another year are `none`.
 */
export function yearGrid(
  habit: HabitLike,
  year: number,
  today: ISODate,
  isDone: DoneLookup,
  amountOf: (habitId: string, date: ISODate) => number,
  mondayFirst: boolean,
): GridCell[][] {
  const first = `${year}-01-01`
  const last = `${year}-12-31`
  const weeks: GridCell[][] = []
  for (let start = weekStart(first, mondayFirst); compareISO(start, last) <= 0; start = addDays(start, 7)) {
    weeks.push(
      Array.from({ length: 7 }, (_, i) => {
        const date = addDays(start, i)
        if (date.slice(0, 4) !== String(year)) return { date, level: 'none' as const, value: 0 }
        return { date, ...dayLevel(habit, date, today, isDone, amountOf) }
      }),
    )
  }
  return weeks
}

/** Weekday of each row (0 = Sunday), for labels. */
export const rowWeekdays = (mondayFirst: boolean) => (mondayFirst ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6])

/** Week (column) where each month starts, for the month labels above the grid. */
export function monthStarts(weeks: readonly GridCell[][]): { month: number; column: number }[] {
  const out: { month: number; column: number }[] = []
  weeks.forEach((w, column) => {
    const firstOfMonth = w.find((c) => c.level !== 'none' && c.date.endsWith('-01'))
    if (firstOfMonth) out.push({ month: Number(firstOfMonth.date.slice(5, 7)), column })
  })
  return out
}


/** The habit's % for the year so far: days done of the days due, or weeks met for weekly goals. */
export function habitYearRatio(
  habit: HabitLike,
  year: number,
  today: ISODate,
  isDone: DoneLookup,
  logs: readonly HabitLogLike[],
  mondayFirst: boolean,
): Ratio {
  const from = `${year}-01-01`
  const to = `${year}-12-31`
  if (compareISO(from, today) > 0) return habitRangeRatio(habit, from, to, isDone, today)
  return isWeeklyGoal(habit) ? weeksRatio(habit, logs, from, minISO(to, today), today, mondayFirst) : habitRangeRatio(habit, from, to, isDone, today)
}
