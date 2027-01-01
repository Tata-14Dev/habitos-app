/** Habit pieces for the Today screen: daily habits grouped by moment, weekly goals, amount logging. */
import { useState } from 'react'
import type { ISODate } from '../../domain/dates'
import {
  buildAmountLookup,
  habitParts,
  isHabitPaused,
  partsDoneOn,
  isHabitScheduled,
  isWeeklyGoal,
  weekProgress,
  type DoneLookup,
} from '../../domain/habits'
import { formatAmount } from '../../domain/progress'
import { addHabitAmount, setHabitAmount, setHabitDone, setHabitPartDone } from '../../data/repo'
import type { Habit, HabitLog, Plan } from '../../data/types'
import { Button, Check, cx, Field, inputCls, ProgressBar, Sheet } from '../components'
import { TIME_OF_DAY } from '../habitText'
import { fmtDecimal } from '../../domain/numberFormat'
import { t } from '../i18n'

const parseNum = (s: string) => Number(s.replace(',', '.'))

/** Quick step for amount goals: half an hour for small targets, 1 for bigger ones. */
export function stepFor(target: number): number {
  return target <= 2 ? 0.5 : 1
}

function HabitName({ h, sub }: { h: Habit; sub?: string }) {
  return (
    <span className="min-w-0 flex-1 text-base">
      {h.emoji && <span className="mr-1">{h.emoji}</span>}
      {h.name}
      {sub && <span className="block text-xs text-ink-soft dark:text-neutral-400">{sub}</span>}
    </span>
  )
}

/** Sheet to set the exact amount of a day. */
export function AmountSheet({ habit, date, current, onClose }: { habit: Habit; date: ISODate; current: number; onClose: () => void }) {
  const [value, setValue] = useState(current ? fmtDecimal(current) : '')
  const n = parseNum(value)
  const unit = habit.goal?.type === 'amount' ? habit.goal.unit : ''
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (!(n >= 0)) return
        void setHabitAmount(habit.id, date, n).then(onClose)
      }}
    >
      <Field label={t('Cuánto hiciste hoy ({unit})', { unit })} hint={t('Reemplaza lo registrado hoy. 0 lo borra.')}>
        <input inputMode="decimal" className={inputCls} value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
      </Field>
      <Button type="submit" variant="primary" className="w-full" disabled={!(n >= 0) || value.trim() === ''}>
        {t('Guardar')}
      </Button>
    </form>
  )
}

/** Row for a habit with an amount goal (per day or per week): progress + quick add. */
function AmountRow({
  habit,
  today,
  todayAmount,
  label,
  done,
  bar,
}: {
  habit: Habit
  today: ISODate
  todayAmount: number
  label: string
  done: boolean
  /** Weekly goals: progress of the week in [0, 1]. */
  bar?: number | null
}) {
  const [editing, setEditing] = useState(false)
  if (habit.goal?.type !== 'amount') return null
  const { target, unit, period } = habit.goal
  const step = stepFor(target)
  return (
    <li className="py-2">
      <div className="flex items-center gap-3">
        <Check
          checked={done}
          label={habit.name}
          onChange={(v) => void (period === 'day' ? setHabitAmount(habit.id, today, v ? target : 0) : setEditing(true))}
        />
        <HabitName h={habit} sub={label} />
        <Button className="px-3 text-sm" onClick={() => void addHabitAmount(habit.id, today, step)} aria-label={t('Sumar {amount} a {name}', { amount: formatAmount(step, unit), name: habit.name })}>
          +{formatAmount(step)}
        </Button>
        <Button className="px-3 text-sm" onClick={() => setEditing(true)} aria-label={t('Otra cantidad para {name}', { name: habit.name })}>
          ✎
        </Button>
      </div>
      {bar !== undefined && (
        <div className="mt-2">
          <ProgressBar value={bar} />
        </div>
      )}
      <Sheet open={editing} onClose={() => setEditing(false)} title={habit.name}>
        {editing && <AmountSheet habit={habit} date={today} current={todayAmount} onClose={() => setEditing(false)} />}
      </Sheet>
    </li>
  )
}

/**
 * Habit done in parts (aeróbico + musculación, paseo mañana/tarde/noche): the main box is ticked
 * only when every part is; the arrow opens the parts to tick them one by one. Ticking the main box
 * marks (or clears) all of them at once.
 */
function PartsRow({ habit, today, log, done }: { habit: Habit; today: ISODate; log: HabitLog | undefined; done: boolean }) {
  const parts = habitParts(habit)
  const partsDone = partsDoneOn(parts, log && !log.deletedAt ? log : undefined)
  const [open, setOpen] = useState(false)
  const listId = `parts-${habit.id}`
  return (
    <li className="py-2.5">
      <div className="flex items-center gap-3">
        <Check checked={done} label={habit.name} onChange={(v) => void setHabitDone(habit.id, today, v)} />
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={listId}
        >
          <HabitName h={habit} sub={t('{done} de {total} hechas', { done: partsDone.length, total: parts.length })} />
          <span aria-hidden className={cx('shrink-0 px-2 text-ink-soft transition-transform dark:text-neutral-400', open && 'rotate-180')}>
            ▾
          </span>
        </button>
      </div>
      {open && (
        <ul id={listId} className="mt-2 space-y-1 pl-14">
          {parts.map((p) => {
            const checked = partsDone.includes(p.id)
            return (
              <li key={p.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-lg py-1">
                  <input
                    type="checkbox"
                    className="size-6 shrink-0 accent-primary"
                    checked={checked}
                    onChange={(e) => void setHabitPartDone(habit.id, today, p.id, e.target.checked)}
                  />
                  <span className={cx('text-sm', checked && 'text-ink-soft line-through dark:text-neutral-400')}>{p.name}</span>
                </label>
              </li>
            )
          })}
        </ul>
      )}
    </li>
  )
}

/** Daily habits due today, grouped by moment of the day. */
export function TodayHabitList({
  habits,
  logs,
  isDone,
  today,
  plans,
}: {
  habits: Habit[]
  logs: HabitLog[]
  isDone: DoneLookup
  today: ISODate
  plans: Plan[]
}) {
  const amountOf = buildAmountLookup(logs)
  const due = habits.filter((h) => isHabitScheduled(h, today))
  const groups = TIME_OF_DAY.map((g) => ({ ...g, items: due.filter((h) => (h.kind === 'progress' ? undefined : h.timeOfDay) === g.key) })).filter(
    (g) => g.items.length > 0,
  )
  const showHeaders = groups.length > 1 || (groups[0] && groups[0].key !== undefined)
  return (
    <div className="mt-2 space-y-3">
      {groups.map((g) => (
        <div key={g.label}>
          {showHeaders && (
            <p className="text-xs font-medium uppercase tracking-wide text-ink-soft dark:text-neutral-400">
              {g.icon} {g.label}
            </p>
          )}
          <ul className="divide-y divide-line dark:divide-neutral-700">
            {g.items.map((h) => {
              const done = isDone(h.id, today)
              if (h.goal?.type === 'amount') {
                const a = amountOf(h.id, today)
                return (
                  <AmountRow key={h.id} habit={h} today={today} todayAmount={a} done={done} label={t('{done}/{target} hoy', { done: formatAmount(a), target: formatAmount(h.goal.target, h.goal.unit) })} />
                )
              }
              if (habitParts(h).length) {
                return <PartsRow key={h.id} habit={h} today={today} log={logs.find((l) => l.habitId === h.id && l.date === today)} done={done} />
              }
              const linked = plans.find((p) => p.linkedHabitId === h.id)
              return (
                <li key={h.id} className="flex items-center gap-3 py-2.5">
                  <Check checked={done} label={h.name} onChange={(v) => void setHabitDone(h.id, today, v)} />
                  <HabitName
                    h={h}
                    sub={
                      linked
                        ? linked.kind === 'amount'
                          ? t('Se marca solo al registrar avance en {name}', { name: linked.name })
                          : t('Se marca solo al hacer un ítem de {name}', { name: linked.name })
                        : undefined
                    }
                  />
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

/** Weekly goals ("5 h por semana", "3 veces por semana") with this week's progress. */
export function WeeklyGoalList({
  habits,
  logs,
  today,
  mondayFirst,
}: {
  habits: Habit[]
  logs: HabitLog[]
  today: ISODate
  mondayFirst: boolean
}) {
  const weekly = habits.filter((h) => isWeeklyGoal(h) && h.startDate <= today && (!h.endDate || today <= h.endDate) && !isHabitPaused(h, today))
  if (!weekly.length) return null
  const amountOf = buildAmountLookup(logs)
  const doneToday = new Set(logs.filter((l) => l.date === today && l.done && !l.deletedAt).map((l) => l.habitId))
  return (
    <ul className="divide-y divide-line dark:divide-neutral-700">
      {weekly.map((h) => {
        const p = weekProgress(h, logs, today, mondayFirst)
        const unit = h.goal?.type === 'amount' ? h.goal.unit : undefined
        const label = t('{done}/{target} esta semana', { done: formatAmount(p.done), target: formatAmount(p.target, unit) }) + (p.met ? ' ✅' : '')
        return h.goal?.type === 'amount' ? (
          <AmountRow
            key={h.id}
            habit={h}
            today={today}
            todayAmount={amountOf(h.id, today)}
            done={p.met}
            label={label}
            bar={p.target ? p.done / p.target : null}
          />
        ) : (
          <li key={h.id} className="py-2">
            <div className="flex items-center gap-3">
              <Check checked={doneToday.has(h.id)} label={t('{name} hoy', { name: h.name })} onChange={(v) => void setHabitDone(h.id, today, v)} />
              <HabitName h={h} sub={label} />
            </div>
            <div className="mt-2">
              <ProgressBar value={p.target ? p.done / p.target : null} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
