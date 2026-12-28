/**
 * Yearly overview: % per month (chart) and, habit by habit, its year as a grid of days
 * ("year in review" style, see charts/HabitYearGrid).
 */
import { useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AreaTrend } from '../../charts/AreaTrend'
import { yearMonth } from '../../domain/dates'
import { HabitGridLegend, HabitYearGrid } from '../../charts/HabitYearGrid'
import { HABIT_COLORS, habitColor } from '../habitColors'
import { habitYearRatio, yearGrid } from '../../domain/habitGrid'
import { buildAmountLookup, buildDoneLookup, formatPct, isOneOff, monthStats, rangeRatio } from '../../domain/habits'
import { Card, Empty, SectionTitle } from '../components'
import { monthLabel } from '../format'
import { habitSpan, habitSummary } from '../habitText'
import { useHabitLogs, useHabits, useLinkedHabitDays, useSettings, useToday } from '../hooks'
import { t } from '../i18n'

export function YearScreen() {
  const today = useToday()
  const params = useParams()
  const year = Number(params.year) || yearMonth(today).year
  const from = `${year}-01-01`
  const to = `${year}-12-31`
  const habits = useHabits()
  const logs = useHabitLogs(from, to)
  const linkedDays = useLinkedHabitDays()
  const { weekStartsMonday } = useSettings()
  const amountOf = useMemo(() => buildAmountLookup(logs ?? []), [logs])

  const isDone = useMemo(() => buildDoneLookup(logs ?? [], linkedDays ?? {}, habits ?? []), [logs, linkedDays, habits])
  const months = useMemo(
    () => Array.from({ length: 12 }, (_, i) => monthStats(habits ?? [], year, i + 1, isDone, today)),
    [habits, year, isDone, today],
  )
  const total = useMemo(() => rangeRatio(habits ?? [], from, to, isDone, today), [habits, from, to, isDone, today])
  // Habits that existed at some point of the year (one-off ones are a single day: no grid).
  const inYear = (habits ?? []).filter((h) => !isOneOff(h) && h.startDate <= to && (!h.endDate || h.endDate >= from))
  const trend = months.map((m) => ({ label: monthLabel(year, m.month).slice(0, 3), value: m.total.pct }))

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between pt-2">
        <Link to={`/habitos/anio/${year - 1}`} className="grid size-11 place-items-center rounded-xl bg-white text-xl dark:bg-neutral-800" aria-label={t('Año anterior')}>
          ‹
        </Link>
        <div className="text-center">
          <h1 className="text-xl font-semibold text-brand">{year}</h1>
          <p className="text-sm text-ink-soft dark:text-neutral-400">{t('Año: {pct}', { pct: formatPct(total) })}</p>
        </div>
        <Link to={`/habitos/anio/${year + 1}`} className="grid size-11 place-items-center rounded-xl bg-white text-xl dark:bg-neutral-800" aria-label={t('Año siguiente')}>
          ›
        </Link>
      </header>

      <Card>
        <SectionTitle>{t('Por mes')}</SectionTitle>
        <AreaTrend data={trend} kind="primary" max={1} format={(v) => `${Math.round(v * 100)}%`} />
      </Card>

      <section className="space-y-3">
        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-soft dark:text-neutral-400">{t('Hábito por hábito')}</h2>
          <HabitGridLegend color={HABIT_COLORS[0]} />
        </div>
        {inYear.length === 0 ? (
          <Card>
            <Empty>{t('No hubo hábitos este año.')}</Empty>
          </Card>
        ) : (
          inYear.map((h) => (
            <HabitYearGrid
              key={h.id}
              name={h.emoji ? `${h.name} ${h.emoji}` : h.name}
              summary={`${habitSummary(h)} · ${habitSpan(h)}`}
              pct={formatPct(habitYearRatio(h, year, today, isDone, logs ?? [], weekStartsMonday))}
              weeks={yearGrid(h, year, today, isDone, amountOf, weekStartsMonday)}
              color={habitColor(h, habits ?? [])}
              today={today}
              year={year}
              to={`/habitos/h/${h.id}`}
            />
          ))
        )}
      </section>
    </div>
  )
}
