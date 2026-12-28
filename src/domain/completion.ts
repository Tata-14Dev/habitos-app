/**
 * Finished plans: when a plan reaches 100% it is marked completed on the day it got there, and its
 * linked habit ("Estudiar …") ends that same day, so it stops showing up as pending afterwards.
 * Unchecking an item reopens the plan and gives the habit back its previous end date.
 */
import { compareISO, diffDays, minISO, type ISODate } from './dates'

export interface CompletionPlan {
  completedOn?: ISODate
  /** The linked habit's end date before the plan closed it (to restore it if the plan reopens). */
  habitEndBefore?: ISODate
}

export interface CompletionHabit {
  id: string
  endDate?: ISODate
}

export interface CompletionChange {
  plan: { completedOn?: ISODate; habitEndBefore?: ISODate }
  habit?: { id: string; endDate?: ISODate }
}

/**
 * What to change so the plan's completion matches its progress (null = nothing).
 * `finished` comes from `planFinishedOn`: `on` is null when every item was done before the plan
 * started; then the plan counts as finished the day it is noticed (and that date sticks).
 */
export function completionChange(
  plan: CompletionPlan,
  finished: { on: ISODate | null; progress: number },
  today: ISODate,
  habit?: CompletionHabit,
): CompletionChange | null {
  const finishedOn = finished.progress >= 1 ? (finished.on ?? plan.completedOn ?? today) : null
  const was = plan.completedOn
  if ((finishedOn ?? undefined) === was) return null

  if (finishedOn && !was) {
    const closes = habit && (!habit.endDate || compareISO(habit.endDate, finishedOn) > 0)
    return {
      plan: { completedOn: finishedOn, habitEndBefore: habit?.endDate },
      ...(closes ? { habit: { id: habit.id, endDate: finishedOn } } : {}),
    }
  }

  // The habit only follows the plan if nobody changed its end date by hand in between.
  const followsPlan = habit && habit.endDate === was
  if (!finishedOn) {
    return {
      plan: { completedOn: undefined, habitEndBefore: undefined },
      ...(followsPlan ? { habit: { id: habit.id, endDate: plan.habitEndBefore } } : {}),
    }
  }
  return {
    plan: { completedOn: finishedOn, habitEndBefore: plan.habitEndBefore },
    ...(followsPlan ? { habit: { id: habit.id, endDate: plan.habitEndBefore ? minISO(finishedOn, plan.habitEndBefore) : finishedOn } } : {}),
  }
}

/**
 * The habit a plan created ("Estudiar …") goes away with the plan: once the plan is completed it no
 * longer shows in Hoy, Hábitos or the shortcuts (its history stays in the stats).
 */
export function withoutCompletedPlanHabits<H extends { id: string }>(
  habits: readonly H[],
  plans: readonly { linkedHabitId?: string; completedOn?: ISODate }[],
): H[] {
  const hidden = new Set(plans.filter((p) => p.completedOn && p.linkedHabitId).map((p) => p.linkedHabitId))
  return habits.filter((h) => !hidden.has(h.id))
}

/** Days between finishing and the deadline: positive = early, negative = late. */
export function daysBeforeDeadline(completedOn: ISODate, deadline: ISODate): number {
  return diffDays(deadline, completedOn)
}
