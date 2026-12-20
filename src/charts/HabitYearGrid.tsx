/**
 * A habit's year, "year in review" style: a strip with the name, its goal and the %, and below it
 * one square per day (columns are weeks). Done days in the habit's color, partial ones in a
 * lighter shade, missed ones faint; days it wasn't due almost invisible, days to come in gray.
 */
import { Link } from 'react-router-dom'
import type { ISODate } from '../domain/dates'
import { monthStarts, type CellLevel, type GridCell } from '../domain/habitGrid'
import { cx } from '../ui/components'
import { fmtDate } from '../ui/format'
import { t } from '../ui/i18n'
import { shortMonth } from '../ui/moneyText'

/** "#5aa9f0" + 0.3 → "rgba(90, 169, 240, 0.3)". */
function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

const LEVEL_TEXT: Record<CellLevel, string> = {
  done: t('hecho'),
  partial: t('a medias'),
  missed: t('no'),
  off: t('no tocaba'),
  future: t('todavía no'),
  none: '',
}

/** Square of one day: the habit's color at its level, or the neutral gray of off/future days. */
function cellStyle(cell: Pick<GridCell, 'level' | 'value'>, color: string): { className?: string; style?: React.CSSProperties } {
  switch (cell.level) {
    case 'done':
      return { style: { background: color } }
    case 'partial':
      return { style: { background: withAlpha(color, 0.35 + 0.4 * cell.value) } }
    case 'missed':
      return { style: { background: withAlpha(color, 0.18) } }
    case 'off':
      return { className: 'bg-line/40 dark:bg-neutral-800' }
    case 'future':
      return { className: 'bg-line dark:bg-neutral-700/70' }
    default:
      return {}
  }
}

export function HabitYearGrid({
  name,
  summary,
  pct,
  weeks,
  color,
  today,
  year,
  to,
}: {
  name: string
  summary?: string
  /** "37%" */
  pct: string
  weeks: GridCell[][]
  color: string
  today: ISODate
  year: number
  /** Link of the header (the habit's page). */
  to?: string
}) {
  const months = monthStarts(weeks)
  const title = (
    <>
      <span className="font-medium">{name}</span>
      {summary && <span className="text-ink-soft dark:text-neutral-400"> · {summary}</span>}
    </>
  )
  return (
    <section className="-mx-4 overflow-hidden sm:mx-0 sm:rounded-2xl" aria-label={`${name}: ${pct}`}>
      <header className="flex items-baseline justify-between gap-3 bg-white px-4 py-2.5 dark:bg-neutral-800">
        {to ? (
          <Link to={to} className="min-w-0 truncate">
            {title}
          </Link>
        ) : (
          <span className="min-w-0 truncate">{title}</span>
        )}
        <span className="shrink-0 font-semibold" style={{ color }}>
          {pct}
        </span>
      </header>
      <div className="bg-white/60 px-2 pb-2.5 pt-1.5 dark:bg-neutral-900">
        <div className="grid gap-x-[2px]" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }} aria-hidden>
          {months.map((m) => (
            <span key={m.month} className="truncate text-[9px] leading-4 text-ink-soft dark:text-neutral-500" style={{ gridColumn: `${m.column + 1} / span 4` }}>
              {shortMonth(`${year}-${String(m.month).padStart(2, '0')}`)}
            </span>
          ))}
        </div>
        <div
          className="grid gap-[2px]"
          style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))`, gridTemplateRows: 'repeat(7, auto)', gridAutoFlow: 'column' }}
        >
          {weeks.flat().map((c) => {
            const s = cellStyle(c, color)
            return (
              <span
                key={c.date}
                title={c.level === 'none' ? undefined : `${fmtDate(c.date, false)}: ${LEVEL_TEXT[c.level]}`}
                className={cx('aspect-square rounded-[1px]', s.className, c.date === today && 'outline outline-1 outline-offset-[1px] outline-ink dark:outline-neutral-200')}
                style={s.style}
              />
            )
          })}
        </div>
      </div>
    </section>
  )
}

/** What each shade means, in a sample color. */
export function HabitGridLegend({ color }: { color: string }) {
  const items: [CellLevel, number][] = [
    ['done', 1],
    ['partial', 0.5],
    ['missed', 0],
    ['off', 0],
    ['future', 0],
  ]
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-soft dark:text-neutral-400">
      {items.map(([level, value]) => {
        const s = cellStyle({ level, value }, color)
        return (
          <span key={level} className="flex items-center gap-1">
            <span className={cx('size-2.5 rounded-[2px]', s.className)} style={s.style} />
            {LEVEL_TEXT[level]}
          </span>
        )
      })}
    </div>
  )
}
