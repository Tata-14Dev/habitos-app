import { describe, expect, it } from 'vitest'
import { completionChange, daysBeforeDeadline, withoutCompletedPlanHabits } from './completion'

const today = '2026-12-28'
const done = (on: string | null) => ({ on, progress: 1 })
const half = { on: null, progress: 0.5 }

describe('completionChange', () => {
  it('does nothing while the plan is in progress', () => {
    expect(completionChange({}, half, today)).toBeNull()
    expect(completionChange({}, half, today, { id: 'h' })).toBeNull()
  })

  it('completes the plan on the day it reached 100% and ends the linked habit that day', () => {
    expect(completionChange({}, done('2026-12-10'), today, { id: 'h' })).toEqual({
      plan: { completedOn: '2026-12-10', habitEndBefore: undefined },
      habit: { id: 'h', endDate: '2026-12-10' },
    })
  })

  it('completes plans without a habit', () => {
    expect(completionChange({}, done('2026-12-10'), today)).toEqual({ plan: { completedOn: '2026-12-10', habitEndBefore: undefined } })
  })

  it('leaves a habit that already ended earlier alone, but remembers its date', () => {
    expect(completionChange({}, done('2026-12-10'), today, { id: 'h', endDate: '2026-12-01' })).toEqual({
      plan: { completedOn: '2026-12-10', habitEndBefore: '2026-12-01' },
    })
  })

  it('moves a later habit end date up to the completion day', () => {
    expect(completionChange({}, done('2026-12-10'), today, { id: 'h', endDate: '2027-03-01' })).toEqual({
      plan: { completedOn: '2026-12-10', habitEndBefore: '2027-03-01' },
      habit: { id: 'h', endDate: '2026-12-10' },
    })
  })

  it('is stable once completed', () => {
    expect(completionChange({ completedOn: '2026-12-10' }, done('2026-12-10'), today, { id: 'h', endDate: '2026-12-10' })).toBeNull()
  })

  it('uses today when every item was done before the plan, and keeps that date afterwards', () => {
    expect(completionChange({}, done(null), today)?.plan.completedOn).toBe(today)
    expect(completionChange({ completedOn: '2026-12-20' }, done(null), today)).toBeNull()
  })

  it('reopens the plan and gives the habit back its previous end date', () => {
    expect(completionChange({ completedOn: '2026-12-10' }, half, today, { id: 'h', endDate: '2026-12-10' })).toEqual({
      plan: { completedOn: undefined, habitEndBefore: undefined },
      habit: { id: 'h', endDate: undefined },
    })
    expect(
      completionChange({ completedOn: '2026-12-10', habitEndBefore: '2027-03-01' }, half, today, { id: 'h', endDate: '2026-12-10' })?.habit,
    ).toEqual({ id: 'h', endDate: '2027-03-01' })
  })

  it('does not touch a habit whose end date was changed by hand after completing', () => {
    expect(completionChange({ completedOn: '2026-12-10' }, half, today, { id: 'h', endDate: '2026-12-15' })).toEqual({
      plan: { completedOn: undefined, habitEndBefore: undefined },
    })
  })

  it('follows a new completion date (an item re-done on another day)', () => {
    expect(completionChange({ completedOn: '2026-12-10' }, done('2026-12-12'), today, { id: 'h', endDate: '2026-12-10' })).toEqual({
      plan: { completedOn: '2026-12-12', habitEndBefore: undefined },
      habit: { id: 'h', endDate: '2026-12-12' },
    })
  })
})

describe('withoutCompletedPlanHabits', () => {
  it('hides only the habits of completed plans', () => {
    const habits = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    const plans = [{ linkedHabitId: 'a', completedOn: '2026-12-28' }, { linkedHabitId: 'b' }, { completedOn: '2026-12-01' }]
    expect(withoutCompletedPlanHabits(habits, plans).map((h) => h.id)).toEqual(['b', 'c'])
  })
})

describe('daysBeforeDeadline', () => {
  it('counts calendar days, positive when early', () => {
    expect(daysBeforeDeadline('2026-12-10', '2026-12-20')).toBe(10)
    expect(daysBeforeDeadline('2026-12-20', '2026-12-20')).toBe(0)
    expect(daysBeforeDeadline('2026-12-22', '2026-12-20')).toBe(-2)
  })
})
