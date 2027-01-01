import { useEffect } from 'react'
import { planFinishedOn } from '../domain/achievements'
import { completionChange } from '../domain/completion'
import { notifyHere } from '../data/push'
import { applyPlanCompletion } from '../data/repo'
import { useAllPlanItems, useAllPlanLogs, useHabits, usePlans, useSettings, useSyncState, useToday } from './hooks'
import { t } from './i18n'

/**
 * Keeps plans' "completed" mark in step with their progress: a plan that reaches 100% moves to
 * "Completados" and its linked habit ends that day; unchecking an item reopens it.
 * Renders nothing; mounted once in App.
 */
export function PlanCompletion() {
  const today = useToday()
  const plans = usePlans()
  const planItems = useAllPlanItems()
  const planLogs = useAllPlanLogs()
  const habits = useHabits()
  // A first sync arrives in pages: wait until it's done so a plan never looks emptier than it is.
  const syncing = useSyncState().status === 'syncing'
  const { celebrations } = useSettings()

  useEffect(() => {
    if (syncing || !plans || !planItems || !planLogs || !habits) return
    for (const plan of plans) {
      const finished = planFinishedOn({ planItems, planLogs }, plan)
      const hasData = plan.kind === 'amount' ? planLogs.some((l) => l.planId === plan.id) : planItems.some((i) => i.planId === plan.id)
      // Never reopen a plan whose items or logs haven't arrived (yet): that's missing data, not undone work.
      if (plan.completedOn && !hasData) continue
      const habit = habits.find((h) => h.id === plan.linkedHabitId)
      const change = completionChange(plan, finished, today, habit)
      if (!change) continue
      void applyPlanCompletion(plan.id, change)
      // Finished just now (not an old plan noticed late): celebrate. Only the device that marks it
      // completed gets here; the others receive it already completed.
      if (!plan.completedOn && change.plan.completedOn === today && celebrations !== false) {
        void notifyHere(t('🏆 ¡Terminaste {name}!', { name: plan.name }), t('El plan pasó a Completados. ¡Bien ahí!'), `plan-${plan.id}`, `/planes/${plan.id}`)
      }
    }
  }, [syncing, plans, planItems, planLogs, habits, today, celebrations])

  return null
}
