import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { yearMonth } from '../../domain/dates'
import {
  buildDoneLookup,
  habitStreaks,
  isHabitActive,
  isHabitFinished,
  isHabitPaused,
  isOneOff,
  isWeeklyGoal,
  partsFromDraft,
  weeklyStreaks,
  type HabitGoal,
  type HabitKind,
  type TimeOfDay,
} from '../../domain/habits'
import { deleteHabit, reorderHabits, saveHabit } from '../../data/repo'
import { newId } from '../../data/store'
import type { Habit } from '../../data/types'
import { Button, Card, cx, Empty, Field, inputCls, MoreOptions, SectionTitle, Sheet } from '../components'
import { WEEKDAY_NAMES, fmtDate } from '../format'
import { habitSummary, TIME_OF_DAY } from '../habitText'
import { useAllHabitLogs, useCurrentHabits, useLinkedHabitDays, useSettings, useToday } from '../hooks'
import { SortableList } from '../Sortable'
import { fmtDecimal } from '../../domain/numberFormat'
import { t } from '../i18n'

export function HabitsScreen() {
  const today = useToday()
  const habits = useCurrentHabits()
  const logs = useAllHabitLogs()
  const { weekStartsMonday } = useSettings()
  const [editing, setEditing] = useState<Partial<Habit> | null>(null)
  const { year, month } = yearMonth(today)

  const linkedDays = useLinkedHabitDays()
  const isDone = useMemo(() => buildDoneLookup(logs ?? [], linkedDays ?? {}, habits ?? []), [logs, linkedDays, habits])
  const current = (habits ?? []).filter((h) => !isHabitFinished(h, today))
  // Most recently ended first.
  const finished = (habits ?? []).filter((h) => isHabitFinished(h, today)).sort((a, b) => b.endDate!.localeCompare(a.endDate!))

  return (
    <div className="space-y-5">
      <header className="space-y-3 pt-2">
        <h1 className="text-2xl font-semibold text-brand">{t('Hábitos')}</h1>
        <nav className="grid grid-cols-3 gap-2 text-sm" aria-label={t('Vistas de hábitos')}>
          <Link to="/habitos/estadisticas" className="flex min-h-11 items-center justify-center rounded-xl bg-primary/15 font-medium">
            {t('📊 Estadísticas')}
          </Link>
          <Link to={`/habitos/mes/${year}/${month}`} className="flex min-h-11 items-center justify-center rounded-xl bg-white shadow-sm dark:bg-neutral-800">
            {t('📅 Mes')}
          </Link>
          <Link to={`/habitos/anio/${year}`} className="flex min-h-11 items-center justify-center rounded-xl bg-white shadow-sm dark:bg-neutral-800">
            {t('🗓️ Año')}
          </Link>
        </nav>
      </header>

      <Card>
        <SectionTitle right={<Button variant="primary" onClick={() => setEditing({ startDate: today })}>{t('+ Nuevo')}</Button>}>
          {t('Mis hábitos')}
        </SectionTitle>
        {!current.length ? (
          <Empty>{finished.length ? t('No tenés hábitos en curso.') : t('Todavía no cargaste hábitos.')}</Empty>
        ) : (
          <SortableList
            items={current}
            onReorder={(ids) => void reorderHabits(ids)}
            className="divide-y divide-line dark:divide-neutral-700"
            render={(h, handle) => {
              const weekly = isWeeklyGoal(h)
              const s = weekly ? weeklyStreaks(h, logs ?? [], today, weekStartsMonday) : habitStreaks(h, isDone, today)
              const active = isHabitActive(h, today)
              const unit = weekly ? t('sem') : ''
              return (
                <div className="flex items-center gap-2 py-2">
                  {handle}
                  <Link to={`/habitos/h/${h.id}`} className="min-w-0 flex-1 text-left">
                    <span className="text-base">
                      {h.emoji && <span className="mr-1">{h.emoji}</span>}
                      {h.name}
                    </span>
                    <span className="block text-xs text-ink-soft dark:text-neutral-400">
                      {habitSummary(h)}
                      {!isOneOff(h) && ' · ' + t('desde {date}', { date: fmtDate(h.startDate, false) })}
                      {h.endDate ? ' ' + t('hasta {date}', { date: fmtDate(h.endDate, false) }) : ''}
                      {!active && ' · ' + t('fuera de vigencia')}
                      {active && isHabitPaused(h, today) && ' · ⏸️ ' + t('en pausa')}
                    </span>
                  </Link>
                  {!isOneOff(h) && (
                    <span className="text-right text-xs text-ink-soft dark:text-neutral-400">
                      🔥 {s.current}
                      {unit && ` ${unit}`}
                      <br />
                      {t('mejor {n}', { n: s.best })}
                    </span>
                  )}
                </div>
              )
            }}
          />
        )}
      </Card>

      {finished.length > 0 && (
        <Card>
          <SectionTitle right={<span className="text-sm">{finished.length}</span>}>{t('🏁 Terminados')}</SectionTitle>
          <ul className="divide-y divide-line dark:divide-neutral-700">
            {finished.map((h) => {
              const s = isWeeklyGoal(h) ? weeklyStreaks(h, logs ?? [], today, weekStartsMonday) : habitStreaks(h, isDone, today)
              return (
                <li key={h.id}>
                  <Link to={`/habitos/h/${h.id}`} className="flex items-center gap-2 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="text-base">
                        {h.emoji && <span className="mr-1">{h.emoji}</span>}
                        {h.name}
                      </span>
                      <span className="block text-xs text-ink-soft dark:text-neutral-400">
                        {t('Terminó el {date}', { date: fmtDate(h.endDate!) })}
                      </span>
                    </span>
                    {!isOneOff(h) && <span className="text-right text-xs text-ink-soft dark:text-neutral-400">{t('mejor {n}', { n: s.best })}</span>}
                  </Link>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? t('Editar hábito') : t('Nuevo hábito')}>
        {editing && <HabitForm habit={editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </div>
  )
}

const KINDS: [HabitKind, string, string][] = [
  ['fixed', t('🔁 Fijo'), t('Todos los días')],
  ['scheduled', t('📅 Del día'), t('Una fecha o algunos días')],
  ['progress', t('📈 Con progreso'), t('Horas, páginas o veces')],
]

const parseNum = (s: string) => Number(s.replace(',', '.'))
const numText = (n: number | undefined) => (n === undefined ? '' : fmtDecimal(n))

/** Pill-style option group (aria-pressed buttons). */
function Options<T extends string | undefined>({
  value,
  options,
  onChange,
  cols,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  cols?: number
}) {
  return (
    <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${cols ?? options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          type="button"
          key={o.label}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'min-h-10 rounded-lg px-2 text-sm',
            value === o.value ? 'bg-ink text-white dark:bg-neutral-200 dark:text-neutral-900' : 'bg-paper dark:bg-neutral-700',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function HabitForm({ habit, onDone }: { habit: Partial<Habit>; onDone: () => void }) {
  const [kind, setKind] = useState<HabitKind>(habit.kind ?? 'fixed')
  const [name, setName] = useState(habit.name ?? '')
  const [emoji, setEmoji] = useState(habit.emoji ?? '')
  const [startDate, setStart] = useState(habit.startDate ?? '')
  const [endDate, setEnd] = useState(habit.endDate ?? '')
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay | undefined>(habit.timeOfDay)
  // scheduled
  const [when, setWhen] = useState<'date' | 'weekdays'>(habit.onDate ? 'date' : 'weekdays')
  const [onDate, setOnDate] = useState(habit.onDate ?? habit.startDate ?? '')
  const [weekdays, setWeekdays] = useState<number[]>(habit.weekdays ?? [])
  // parts (fixed and scheduled): always at least two boxes to fill
  const [partDraft, setPartDraft] = useState<{ key: string; id?: string; name: string }[]>(() => {
    const list: { key: string; id?: string; name: string }[] = (habit.parts ?? []).map((p) => ({ key: p.id, id: p.id, name: p.name }))
    while (list.length < 2) list.push({ key: newId(), name: '' })
    return list
  })
  // progress
  const g = habit.goal
  const [goalType, setGoalType] = useState<'amount' | 'times'>(g?.type ?? 'amount')
  const [period, setPeriod] = useState<'day' | 'week'>(g?.type === 'amount' ? g.period : 'day')
  const [target, setTarget] = useState(numText(g?.target))
  const [unit, setUnit] = useState(g?.type === 'amount' ? g.unit : '')

  const targetNum = parseNum(target)
  const oneOff = kind === 'scheduled' && when === 'date'
  const goal: HabitGoal | undefined =
    kind !== 'progress'
      ? undefined
      : goalType === 'times'
        ? { type: 'times', target: Math.round(targetNum) }
        : { type: 'amount', period, target: targetNum, unit: unit.trim() }

  const valid =
    !!name.trim() &&
    (oneOff ? !!onDate : !!startDate && (!endDate || endDate >= startDate)) &&
    (kind !== 'scheduled' || when === 'date' || weekdays.length > 0) &&
    (kind !== 'progress' ||
      (goalType === 'times' ? Number.isInteger(targetNum) && targetNum >= 1 && targetNum <= 7 : targetNum > 0 && !!unit.trim()))

  const filledParts = partDraft.filter((p) => p.name.trim()).length

  const toggleDay = (d: number) => setWeekdays((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d]))

  const save = async () => {
    if (!valid) return
    await saveHabit({
      ...habit,
      name: name.trim(),
      emoji: emoji.trim() || undefined,
      kind,
      // A one-off habit is valid exactly on its date.
      startDate: oneOff ? onDate : startDate,
      endDate: oneOff ? onDate : endDate || undefined,
      timeOfDay: kind === 'progress' ? undefined : timeOfDay,
      onDate: oneOff ? onDate : undefined,
      weekdays: kind === 'scheduled' && !oneOff ? [...weekdays].sort() : undefined,
      goal,
      parts: kind === 'progress' ? undefined : partsFromDraft(partDraft, newId),
    })
    onDone()
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <div>
        <span className="mb-1 block text-sm text-ink-soft dark:text-neutral-400">{t('Tipo de hábito')}</span>
        <div className="grid grid-cols-3 gap-2">
          {KINDS.map(([k, label, hint]) => (
            <button
              type="button"
              key={k}
              onClick={() => setKind(k)}
              aria-pressed={kind === k}
              className={cx(
                'rounded-xl p-2 text-left',
                kind === k ? 'bg-ink text-white dark:bg-neutral-200 dark:text-neutral-900' : 'bg-paper dark:bg-neutral-700',
              )}
            >
              <span className="block text-sm font-medium">{label}</span>
              <span className="block text-[11px] leading-tight opacity-80">{hint}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-[4.5rem_1fr] gap-2">
        <Field label={t('Emoji')}>
          <input className={inputCls} value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={4} placeholder="💪" />
        </Field>
        <Field label={t('Nombre')}>
          <input
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
            placeholder={kind === 'fixed' ? t('Hacer la cama') : kind === 'scheduled' ? t('Natación') : t('Estudiar inglés')}
          />
        </Field>
      </div>

      {kind === 'scheduled' && (
        <div className="space-y-2">
          <Options
            value={when}
            onChange={setWhen}
            options={[
              { value: 'weekdays', label: t('Algunos días de la semana') },
              { value: 'date', label: t('Una sola fecha') },
            ]}
          />
          {when === 'date' ? (
            <Field label={t('Fecha')}>
              <input type="date" className={inputCls} value={onDate} onChange={(e) => setOnDate(e.target.value)} />
            </Field>
          ) : (
            <div className="grid grid-cols-7 gap-1" role="group" aria-label={t('Días de la semana')}>
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <button
                  type="button"
                  key={d}
                  onClick={() => toggleDay(d)}
                  aria-pressed={weekdays.includes(d)}
                  aria-label={WEEKDAY_NAMES[d]}
                  className={cx(
                    'h-10 rounded-lg text-sm',
                    weekdays.includes(d) ? 'bg-ink text-white dark:bg-neutral-200 dark:text-neutral-900' : 'bg-paper dark:bg-neutral-700',
                  )}
                >
                  {WEEKDAY_NAMES[d].slice(0, 2)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {kind === 'progress' && (
        <div className="space-y-2">
          <Options
            value={goalType}
            onChange={setGoalType}
            options={[
              { value: 'amount', label: t('Una cantidad') },
              { value: 'times', label: t('Veces por semana') },
            ]}
          />
          {goalType === 'amount' ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Field label={t('Meta')}>
                  <input inputMode="decimal" className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)} placeholder="1" />
                </Field>
                <Field label={t('Unidad')}>
                  <input className={inputCls} value={unit} onChange={(e) => setUnit(e.target.value)} placeholder={t('h, páginas, km')} />
                </Field>
              </div>
              <Options
                value={period}
                onChange={setPeriod}
                options={[
                  { value: 'day', label: t('Por día') },
                  { value: 'week', label: t('Por semana') },
                ]}
              />
            </>
          ) : (
            <Field label={t('Veces por semana')} hint={t('Cada día que lo hacés lo tildás; la semana se cumple al llegar a la meta.')}>
              <input inputMode="numeric" className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)} placeholder="3" />
            </Field>
          )}
        </div>
      )}

      {kind !== 'progress' && (
        <div>
          <span className="mb-1 block text-sm text-ink-soft dark:text-neutral-400">{t('Momento del día')}</span>
          <Options
            value={timeOfDay}
            onChange={setTimeOfDay}
            cols={4}
            options={TIME_OF_DAY.map((x) => ({ value: x.key, label: x.key ? x.label : t('Cualquiera') }))}
          />
        </div>
      )}

      {kind !== 'progress' && (
        <MoreOptions
          summary={t('En partes (opcional)')}
          hint={
            filledParts >= 2
              ? t('{n} partes: se tilda cuando hacés todas', { n: filledParts })
              : t('Para lo que hacés más de una vez al día')
          }
        >
          <p className="text-xs text-ink-soft dark:text-neutral-400">
            {t('Por ejemplo «Aeróbico» y «Musculación», o «Paseo mañana», «Paseo tarde» y «Paseo noche». En Hoy se despliegan para tildarlas una por una, y el hábito cuenta como hecho recién cuando están todas.')}
          </p>
          <ul className="space-y-2">
            {partDraft.map((part, i) => (
              <li key={part.key} className="flex gap-2">
                <input
                  className={inputCls}
                  value={part.name}
                  onChange={(e) => setPartDraft((list) => list.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                  placeholder={t('Parte {n}', { n: i + 1 })}
                  aria-label={t('Parte {n}', { n: i + 1 })}
                />
                {partDraft.length > 2 && (
                  <Button
                    type="button"
                    className="px-3"
                    onClick={() => setPartDraft((list) => list.filter((_, j) => j !== i))}
                    aria-label={t('Quitar parte {n}', { n: i + 1 })}
                  >
                    ✕
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <Button type="button" className="w-full text-sm" onClick={() => setPartDraft((list) => [...list, { key: newId(), name: '' }])}>
            {t('+ Agregar parte')}
          </Button>
        </MoreOptions>
      )}

      {!oneOff && (
        <MoreOptions
          summary={t('Vigencia')}
          hint={
            endDate
              ? t('Desde {from} hasta {to}', { from: startDate ? fmtDate(startDate) : '—', to: fmtDate(endDate) })
              : t('Desde {from}, sin fecha de fin', { from: startDate ? fmtDate(startDate) : '—' })
          }
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('Desde')}>
              <input type="date" className={inputCls} value={startDate} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label={t('Hasta (opcional)')}>
              <input type="date" className={inputCls} value={endDate} onChange={(e) => setEnd(e.target.value)} />
            </Field>
          </div>
          <p className="text-xs text-ink-soft dark:text-neutral-400">
            {t('Si dejás un hábito, poné la fecha "hasta" en vez de borrarlo: los meses anteriores conservan sus datos.')}
          </p>
        </MoreOptions>
      )}

      <div className="flex gap-2 pt-2">
        <Button type="submit" variant="primary" className="flex-1" disabled={!valid}>
          {t('Guardar')}
        </Button>
        {habit.id && (
          <Button
            type="button"
            variant="danger"
            onClick={() => {
              if (confirm(t('¿Borrar el hábito y su historial? Si solo lo dejaste, mejor ponele fecha "hasta".'))) {
                void deleteHabit(habit.id!).then(onDone)
              }
            }}
          >
            {t('Borrar')}
          </Button>
        )}
      </div>
    </form>
  )
}
