/**
 * "Finanzas" (optional, turned on in Ajustes): expenses and income typed or with a form, pesos and
 * dollars, a month summary, budgets per category, fixed expenses and installments, savings goals.
 */
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { SimpleBars } from '../../charts/SimpleBars'
import type { ISODate } from '../../domain/dates'
import {
  addMonths,
  budgetLines,
  byDay,
  CATEGORIES,
  committedByMonth,
  dayInMonth,
  formatMoney,
  formatMoneyShort,
  goalProgress,
  installmentStatus,
  lastMonth,
  monthlyExpenses,
  monthOf,
  monthSummary,
  parseAmount,
  parseMovements,
  spentOn,
  type Currency,
} from '../../domain/money'
import {
  addMovements,
  addToGoal,
  applyRecurring,
  deleteMovement,
  deleteRecurring,
  deleteSavingsGoal,
  saveMovement,
  saveRecurring,
  saveSavingsGoal,
  stopRecurring,
  updateSettings,
} from '../../data/repo'
import type { Movement, RecurringMoney, SavingsGoal } from '../../data/types'
import { Button, Card, cx, Empty, Field, inputCls, ProgressBar, SectionTitle, Sheet } from '../components'
import { fmtDate, relativeDay } from '../format'
import { useMovements, useRecurringMoney, useSavingsGoals, useSettings, useToday } from '../hooks'
import { useApplyRecurring } from '../useApplyRecurring'
import { t, tn } from '../i18n'
import { categoryLabel, categoryName, monthLabel, shortMonth } from '../moneyText'
import { fmtDecimal } from '../../domain/numberFormat'

const money = (n: number, c: Currency = 'ARS') => formatMoney(n, c)

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-xl bg-paper p-3 dark:bg-neutral-900">
      <dt className="text-xs text-ink-soft dark:text-neutral-400">{label}</dt>
      <dd className={cx('font-semibold', tone === 'bad' && 'text-accent', tone === 'good' && 'text-primary')}>{value}</dd>
    </div>
  )
}

/** Two or three options side by side. */
function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="grid gap-1 rounded-xl bg-paper p-1 dark:bg-neutral-900" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(([v, l]) => (
        <button
          type="button"
          key={v}
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={cx('min-h-10 rounded-lg px-1 text-sm', value === v ? 'bg-white font-medium shadow-sm dark:bg-neutral-700' : 'text-ink-soft dark:text-neutral-400')}
        >
          {l}
        </button>
      ))}
    </div>
  )
}

const CURRENCIES: [Currency, string][] = [
  ['ARS', '$ ' + t('Pesos')],
  ['USD', 'US$ ' + t('Dólares')],
]

// ─── Typing movements ───────────────────────────────────────────────────────

function MoneyDictation({ today }: { today: ISODate }) {
  const { usdRate } = useSettings()
  const [text, setText] = useState('')
  const parsed = useMemo(() => parseMovements(text, today), [text, today])
  const ok = parsed.filter((p) => !p.error)
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (ok.length) void addMovements(parsed, usdRate).then(() => setText(''))
      }}
    >
      <textarea
        className={cx(inputCls, 'min-h-20')}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label={t('Escribí o dictá tus gastos')}
        placeholder={t('Ej.: café 2500, súper 18.000, uber 4.300, cobré el sueldo 850 mil, zapatillas 120.000 en 6 cuotas, netflix usd 10')}
      />
      {parsed.length > 0 && (
        <ul className="space-y-1 rounded-xl bg-paper p-3 text-sm dark:bg-neutral-900" aria-live="polite">
          {parsed.map((p, i) => (
            <li key={i} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0">
                {categoryLabel(p.category).split(' ')[0]} {p.label}
                <span className="text-ink-soft dark:text-neutral-400">
                  {p.date !== today && ` · ${relativeDay(p.date, today)}`}
                  {p.installments && ' · ' + t('{n} cuotas de {amount}', { n: p.installments, amount: money(p.amount / p.installments, p.currency) })}
                </span>
              </span>
              {p.error ? (
                <span className="shrink-0 text-amber-700 dark:text-amber-400">{t('⚠️ Falta el monto')}</span>
              ) : (
                <span className={cx('shrink-0 whitespace-nowrap font-medium', p.kind === 'income' && 'text-primary')}>
                  {p.kind === 'income' ? '+' : '−'}
                  {money(p.amount, p.currency)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {parsed.some((p) => p.currency === 'USD') && !usdRate && (
        <p className="text-sm text-amber-700 dark:text-amber-400">{t('⚠️ Cargá la cotización del dólar en «Dólar y presupuestos» para sumar los gastos en dólares al mes.')}</p>
      )}
      <Button type="submit" variant="primary" className="w-full" disabled={!ok.length}>
        {ok.length ? tn(ok.length, 'Agregar 1 movimiento', 'Agregar {n} movimientos') : t('Agregar')}
      </Button>
    </form>
  )
}

/** Form for one movement (new or editing). New expenses can be in installments. */
function MovementForm({ today, movement, onDone }: { today: ISODate; movement?: Movement; onDone: () => void }) {
  const { usdRate } = useSettings()
  const [kind, setKind] = useState<'expense' | 'income'>(movement?.kind === 'income' ? 'income' : 'expense')
  const [amount, setAmount] = useState(movement ? fmtDecimal(movement.amount) : '')
  const [currency, setCurrency] = useState<Currency>(movement?.currency ?? 'ARS')
  const [category, setCategory] = useState(movement?.category ?? 'super')
  const [date, setDate] = useState(movement?.date ?? today)
  const [note, setNote] = useState(movement?.note ?? '')
  const [installments, setInstallments] = useState('')
  const n = parseAmount(amount)
  const cuotas = Number(installments)
  const inCuotas = !movement && kind === 'expense' && Number.isInteger(cuotas) && cuotas >= 2
  const cats = CATEGORIES.filter((c) => c.kind === kind)
  const isSaving = movement?.kind === 'saving'
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!n) return
        const done = inCuotas
          ? saveRecurring({
              kind: 'expense',
              label: note.trim() || categoryName(category),
              amount: Math.round((n / cuotas) * 100) / 100,
              currency,
              category,
              day: Number(date.slice(8, 10)),
              start: monthOf(date),
              installments: cuotas,
            }).then(() => applyRecurring(today, usdRate))
          : saveMovement(
              // Money taken out of a goal stays negative.
              { ...movement, kind: isSaving ? 'saving' : kind, amount: isSaving && movement!.amount < 0 ? -n : n, currency, category, date, note: note.trim() || undefined },
              usdRate,
            )
        void done.then(onDone)
      }}
    >
      {!isSaving && (
        <Choice
          label={t('Tipo')}
          value={kind}
          onChange={(k) => {
            setKind(k)
            setCategory(k === 'income' ? 'sueldo' : 'super')
          }}
          options={[
            ['expense', t('💸 Gasto')],
            ['income', t('💰 Ingreso')],
          ]}
        />
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label={inCuotas ? t('Monto total') : t('Monto')}>
          <input inputMode="decimal" className={inputCls} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="18.000" autoFocus />
        </Field>
        <Field label={t('Fecha')}>
          <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      <Choice label={t('Moneda')} value={currency} onChange={setCurrency} options={CURRENCIES} />
      {!isSaving && (
        <Field label={t('Categoría')}>
          <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
            {cats.map((c) => (
              <option key={c.key} value={c.key}>
                {categoryLabel(c.key)}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label={t('Detalle (opcional)')}>
        <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Súper del mes')} />
      </Field>
      {!movement && kind === 'expense' && (
        <Field label={t('En cuotas (opcional)')} hint={inCuotas && n ? t('{n} cuotas de {amount}, una por mes desde {month}.', { n: cuotas, amount: money(n / cuotas, currency), month: monthLabel(monthOf(date)) }) : t('Se cargan solas cada mes.')}>
          <input inputMode="numeric" className={inputCls} value={installments} onChange={(e) => setInstallments(e.target.value)} placeholder="6" />
        </Field>
      )}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" className="flex-1" disabled={!n}>
          {movement ? t('Guardar cambios') : t('Guardar')}
        </Button>
        {movement && (
          <Button
            type="button"
            variant="danger"
            onClick={() => {
              if (confirm(t('¿Borrar este movimiento?'))) void deleteMovement(movement.id).then(onDone)
            }}
          >
            {t('Borrar')}
          </Button>
        )}
      </div>
    </form>
  )
}

// ─── Fixed expenses and installments ────────────────────────────────────────

function RecurringForm({ today, recurring, onDone }: { today: ISODate; recurring?: RecurringMoney; onDone: () => void }) {
  const { usdRate } = useSettings()
  type Kind = 'fixed' | 'income' | 'installments'
  const [kind, setKind] = useState<Kind>(recurring?.installments ? 'installments' : recurring?.kind === 'income' ? 'income' : 'fixed')
  const [label, setLabel] = useState(recurring?.label ?? '')
  const [amount, setAmount] = useState(recurring ? fmtDecimal(recurring.amount) : '')
  const [currency, setCurrency] = useState<Currency>(recurring?.currency ?? 'ARS')
  const [category, setCategory] = useState(recurring?.category ?? 'vivienda')
  const [day, setDay] = useState(String(recurring?.day ?? Number(today.slice(8, 10))))
  const [start, setStart] = useState(recurring?.start ?? monthOf(today))
  const [installments, setInstallments] = useState(recurring?.installments ? String(recurring.installments) : '')
  const n = parseAmount(amount)
  const d = Number(day)
  const cuotas = Number(installments)
  const income = kind === 'income'
  const valid = !!label.trim() && !!n && Number.isInteger(d) && d >= 1 && d <= 31 && /^\d{4}-\d{2}$/.test(start) && (kind !== 'installments' || (Number.isInteger(cuotas) && cuotas >= 2))
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        void saveRecurring({
          ...recurring,
          kind: income ? 'income' : 'expense',
          label: label.trim(),
          amount: n!,
          currency,
          category,
          day: d,
          start,
          installments: kind === 'installments' ? cuotas : undefined,
        })
          .then(() => applyRecurring(today, usdRate))
          .then(onDone)
      }}
    >
      <Choice
        label={t('Tipo')}
        value={kind}
        onChange={(k) => {
          setKind(k)
          setCategory(k === 'income' ? 'sueldo' : k === 'installments' ? 'tecnologia' : 'vivienda')
        }}
        options={[
          ['fixed', t('Gasto fijo')],
          ['installments', t('En cuotas')],
          ['income', t('Ingreso fijo')],
        ]}
      />
      <Field label={t('Nombre')}>
        <input className={inputCls} value={label} onChange={(e) => setLabel(e.target.value)} placeholder={income ? t('Sueldo') : kind === 'installments' ? t('Notebook') : t('Alquiler')} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={kind === 'installments' ? t('Monto de cada cuota') : t('Monto por mes')}>
          <input inputMode="decimal" className={inputCls} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="300.000" />
        </Field>
        <Field label={t('Día del mes')}>
          <input inputMode="numeric" className={inputCls} value={day} onChange={(e) => setDay(e.target.value)} placeholder="5" />
        </Field>
      </div>
      <Choice label={t('Moneda')} value={currency} onChange={setCurrency} options={CURRENCIES} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={kind === 'installments' ? t('Primera cuota') : t('Desde')}>
          <input type="month" className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        {kind === 'installments' ? (
          <Field label={t('Cantidad de cuotas')}>
            <input inputMode="numeric" className={inputCls} value={installments} onChange={(e) => setInstallments(e.target.value)} placeholder="6" />
          </Field>
        ) : (
          <Field label={t('Categoría')}>
            <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.filter((c) => c.kind === (income ? 'income' : 'expense')).map((c) => (
                <option key={c.key} value={c.key}>
                  {categoryLabel(c.key)}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      {kind === 'installments' && (
        <Field label={t('Categoría')}>
          <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.filter((c) => c.kind === 'expense').map((c) => (
              <option key={c.key} value={c.key}>
                {categoryLabel(c.key)}
              </option>
            ))}
          </select>
        </Field>
      )}
      <p className="text-sm text-ink-soft dark:text-neutral-400">{t('Se carga solo cada mes ese día, también en los meses que ya pasaron desde el inicio.')}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" className="flex-1" disabled={!valid}>
          {t('Guardar')}
        </Button>
        {recurring && !recurring.installments && !recurring.end && (
          <Button
            type="button"
            onClick={() => {
              if (confirm(t('¿Dejar de cargarlo desde este mes? Los meses anteriores quedan como están.'))) void stopRecurring(recurring.id, monthOf(today)).then(onDone)
            }}
          >
            {t('Ya no lo pago')}
          </Button>
        )}
        {recurring && (
          <Button
            type="button"
            variant="danger"
            onClick={() => {
              if (confirm(t('¿Borrarlo junto con todo lo que cargó en los meses anteriores?'))) void deleteRecurring(recurring.id).then(onDone)
            }}
          >
            {t('Borrar')}
          </Button>
        )}
      </div>
    </form>
  )
}

// ─── Savings goals ──────────────────────────────────────────────────────────

function GoalForm({ goal, onDone }: { goal?: SavingsGoal; onDone: () => void }) {
  const [name, setName] = useState(goal?.name ?? '')
  const [target, setTarget] = useState(goal ? fmtDecimal(goal.target) : '')
  const [currency, setCurrency] = useState<Currency>(goal?.currency ?? 'ARS')
  const [deadline, setDeadline] = useState(goal?.deadline ?? '')
  const n = parseAmount(target)
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim() && n) void saveSavingsGoal({ ...goal, name: name.trim(), target: n, currency, deadline: deadline || undefined }).then(onDone)
      }}
    >
      <Field label={t('¿Para qué?')}>
        <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Viaje, notebook, fondo de emergencia…')} autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('Meta')}>
          <input inputMode="decimal" className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)} placeholder="500.000" />
        </Field>
        <Field label={t('Para cuándo (opcional)')}>
          <input type="date" className={inputCls} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </Field>
      </div>
      <Choice label={t('Moneda')} value={currency} onChange={setCurrency} options={CURRENCIES} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" className="flex-1" disabled={!name.trim() || !n}>
          {t('Guardar')}
        </Button>
        {goal && (
          <Button
            type="button"
            variant="danger"
            onClick={() => {
              if (confirm(t('¿Borrar la meta? Lo que ya separaste sigue contando como ahorrado en cada mes.'))) void deleteSavingsGoal(goal.id).then(onDone)
            }}
          >
            {t('Borrar')}
          </Button>
        )}
      </div>
    </form>
  )
}

function GoalRow({ goal, movements, today, onEdit }: { goal: SavingsGoal; movements: Movement[]; today: ISODate; onEdit: () => void }) {
  const { usdRate } = useSettings()
  const [adding, setAdding] = useState<'in' | 'out' | null>(null)
  const [value, setValue] = useState('')
  const p = goalProgress(goal, movements, today, usdRate)
  const n = parseAmount(value)
  return (
    <li className="py-3">
      <button type="button" className="flex w-full items-baseline justify-between gap-3 text-left" onClick={onEdit}>
        <span className="font-medium">🐷 {goal.name}</span>
        <span className="shrink-0 text-sm">
          {money(p.saved, goal.currency)} / {money(goal.target, goal.currency)}
        </span>
      </button>
      <div className="mt-1">
        <ProgressBar value={p.ratio} />
      </div>
      <p className="mt-1 text-sm text-ink-soft dark:text-neutral-400">
        {p.left === 0
          ? t('🎉 ¡Llegaste!')
          : p.perWeek !== null && p.daysLeft !== null && p.daysLeft > 0
            ? t('Te faltan {left}: {perWeek} por semana hasta el {date}.', { left: money(p.left, goal.currency), perWeek: money(Math.ceil(p.perWeek), goal.currency), date: fmtDate(goal.deadline!) })
            : p.daysLeft !== null && p.daysLeft <= 0
              ? t('Te faltan {left} y la fecha ya pasó.', { left: money(p.left, goal.currency) })
              : t('Te faltan {left}.', { left: money(p.left, goal.currency) })}
      </p>
      {adding ? (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!n) return
            void addToGoal(goal, adding === 'in' ? n : -n, today, usdRate).then(() => {
              setAdding(null)
              setValue('')
            })
          }}
        >
          <input
            inputMode="decimal"
            className={cx(inputCls, 'flex-1')}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-label={adding === 'in' ? t('Cuánto sumás a {name}', { name: goal.name }) : t('Cuánto sacás de {name}', { name: goal.name })}
            placeholder={goal.currency === 'USD' ? 'US$' : '$'}
            autoFocus
          />
          <Button type="submit" variant="primary" disabled={!n}>
            {adding === 'in' ? t('Sumar') : t('Sacar')}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setAdding(null)}>
            ✕
          </Button>
        </form>
      ) : (
        <div className="mt-2 flex gap-2">
          <Button className="flex-1 text-sm" onClick={() => setAdding('in')}>
            {t('+ Sumar')}
          </Button>
          <Button className="text-sm" variant="ghost" onClick={() => setAdding('out')}>
            {t('Sacar')}
          </Button>
        </div>
      )}
    </li>
  )
}

// ─── Settings: dollar rate and budgets ──────────────────────────────────────

function FinanceSettingsForm({ onDone }: { onDone: () => void }) {
  const s = useSettings()
  const [rate, setRate] = useState(s.usdRate ? fmtDecimal(s.usdRate) : '')
  const [budgets, setBudgets] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(s.budgets ?? {}).map(([k, v]) => [k, String(v)])),
  )
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        const clean = Object.fromEntries(
          Object.entries(budgets)
            .map(([k, v]) => [k, parseAmount(v) ?? 0] as const)
            .filter(([, v]) => v > 0),
        )
        const r = parseAmount(rate)
        void updateSettings({ usdRate: r ?? undefined, budgets: clean }).then(onDone)
      }}
    >
      <Field label={t('Cotización del dólar (pesos por dólar)')} hint={t('Se usa para pasar a pesos lo que cargues en dólares. Cada gasto guarda la cotización del día en que lo cargaste.')}>
        <input inputMode="decimal" className={inputCls} value={rate} onChange={(e) => setRate(e.target.value)} placeholder="1.200" />
      </Field>
      <div>
        <p className="mb-1 font-medium">{t('Presupuesto por mes')}</p>
        <p className="mb-2 text-sm text-ink-soft dark:text-neutral-400">{t('Un tope en pesos por categoría. Dejá vacías las que no quieras controlar.')}</p>
        <div className="space-y-2">
          {CATEGORIES.filter((c) => c.kind === 'expense').map((c) => (
            <label key={c.key} className="grid grid-cols-[1fr_8rem] items-center gap-2">
              <span className="text-sm">{categoryLabel(c.key)}</span>
              <input
                inputMode="decimal"
                className={inputCls}
                value={budgets[c.key] ?? ''}
                onChange={(e) => setBudgets((b) => ({ ...b, [c.key]: e.target.value }))}
                aria-label={t('Presupuesto de {name}', { name: categoryName(c.key) })}
                placeholder="—"
              />
            </label>
          ))}
        </div>
      </div>
      <Button type="submit" variant="primary" className="w-full">
        {t('Guardar')}
      </Button>
    </form>
  )
}

// ─── Screen ─────────────────────────────────────────────────────────────────

export function FinanceScreen() {
  const today = useToday()
  const settings = useSettings()
  const rate = settings.usdRate
  const [month, setMonth] = useState(monthOf(today))
  const movements = useMovements(`${addMonths(month, -5)}-01`, dayInMonth(month, 31))
  const recurring = useRecurringMoney()
  const goals = useSavingsGoals()
  const [editing, setEditing] = useState<Movement | 'new' | null>(null)
  const [editingRecurring, setEditingRecurring] = useState<RecurringMoney | 'new' | null>(null)
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | 'new' | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  useApplyRecurring(today)

  const all = useMemo(() => movements ?? [], [movements])
  const s = useMemo(() => monthSummary(all, month, rate), [all, month, rate])
  const budgets = budgetLines(settings.budgets ?? {}, s, month, today)
  const trend = monthlyExpenses(all, month, 6, rate)
  const days = byDay(all, month)
  const isCurrent = month === monthOf(today)
  const coming = committedByMonth(recurring ?? [], addMonths(monthOf(today), 1), 3, rate).filter((c) => c.total > 0)

  return (
    <div className="space-y-5">
      <header className="flex items-end justify-between pt-2">
        <h1 className="text-2xl font-semibold text-brand">{t('Finanzas')}</h1>
        <Button onClick={() => setSettingsOpen(true)}>{t('Dólar y presupuestos')}</Button>
      </header>

      <div className="flex items-center justify-between">
        <Button variant="ghost" aria-label={t('Mes anterior')} onClick={() => setMonth(addMonths(month, -1))}>
          ‹
        </Button>
        <span className="font-medium">{monthLabel(month)}</span>
        <Button variant="ghost" aria-label={t('Mes siguiente')} disabled={isCurrent} onClick={() => setMonth(addMonths(month, 1))}>
          ›
        </Button>
      </div>

      <Card>
        <SectionTitle>{t('Resumen del mes')}</SectionTitle>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <Stat label={t('Ingresos')} value={money(s.income)} />
          <Stat label={t('Gastos')} value={money(s.expenses)} />
          <Stat label={t('Ahorrado')} value={money(s.saved)} />
          <Stat label={t('Te queda')} value={money(s.left)} tone={s.left < 0 ? 'bad' : 'good'} />
        </dl>
        {s.missingRate > 0 && (
          <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">
            {tn(s.missingRate, '⚠️ Hay 1 movimiento en dólares sin cotización: cargala en «Dólar y presupuestos».', '⚠️ Hay {n} movimientos en dólares sin cotización: cargala en «Dólar y presupuestos».')}
          </p>
        )}
      </Card>

      <Card>
        <SectionTitle right={<Button onClick={() => setEditing('new')}>{t('+ Con formulario')}</Button>}>{t('Cargar')}</SectionTitle>
        <MoneyDictation today={today} />
      </Card>

      {budgets.length > 0 && (
        <Card>
          <SectionTitle>{t('Presupuestos')}</SectionTitle>
          <ul className="space-y-3">
            {budgets.map((b) => (
              <li key={b.category}>
                <div className="mb-1 flex justify-between gap-3 text-sm">
                  <span>{categoryLabel(b.category)}</span>
                  <span className="shrink-0">
                    {money(b.spent)} / {money(b.budget)}
                  </span>
                </div>
                <ProgressBar value={b.ratio} color={b.state === 'over' ? 'bg-accent' : b.state === 'close' ? 'bg-amber-500' : 'bg-primary'} />
                <p className={cx('mt-1 text-xs', b.state === 'ok' ? 'text-ink-soft dark:text-neutral-400' : 'text-amber-700 dark:text-amber-400')}>
                  {b.state === 'over'
                    ? t('⚠️ Te pasaste {n}', { n: money(b.spent - b.budget) })
                    : b.state === 'close' && b.ratio >= 0.8
                      ? t('Ojo: te quedan {n}', { n: money(b.budget - b.spent) })
                      : b.state === 'close'
                        ? t('Vas más rápido que el mes: te quedan {n}', { n: money(b.budget - b.spent) })
                        : t('Te quedan {n}', { n: money(b.budget - b.spent) })}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <SectionTitle>{t('Gastos por categoría')}</SectionTitle>
        {s.byCategory.length === 0 ? (
          <Empty>{t('Sin gastos este mes.')}</Empty>
        ) : (
          <ul className="space-y-2">
            {s.byCategory.map((c) => (
              <li key={c.category}>
                <div className="mb-1 flex justify-between gap-3 text-sm">
                  <span>{categoryLabel(c.category)}</span>
                  <span className="shrink-0">
                    {money(c.total)} <span className="text-ink-soft dark:text-neutral-400">· {Math.round((c.total / s.expenses) * 100)}%</span>
                  </span>
                </div>
                <ProgressBar value={c.total / s.byCategory[0].total} color="bg-primary" />
              </li>
            ))}
          </ul>
        )}
        <p className="mb-1 mt-4 text-sm font-medium">{t('Gastos de los últimos 6 meses')}</p>
        <SimpleBars data={trend.map((x) => ({ label: shortMonth(x.month), value: x.total }))} format={(v) => money(v)} axisFormat={formatMoneyShort} height={140} />
      </Card>

      <Card>
        <SectionTitle>{t('Movimientos')}</SectionTitle>
        {days.length === 0 ? (
          <Empty>{t('Todavía no cargaste nada este mes.')}</Empty>
        ) : (
          <div className="space-y-3">
            {days.map((d) => (
              <div key={d.date}>
                <p className="text-xs font-medium uppercase tracking-wide text-ink-soft dark:text-neutral-400">{relativeDay(d.date, today)}</p>
                <ul className="divide-y divide-line dark:divide-neutral-700">
                  {d.items.map((m) => (
                    <li key={m.id}>
                      <button type="button" className="flex w-full items-center justify-between gap-3 py-2 text-left" onClick={() => setEditing(m)} aria-label={t('Editar {name}', { name: m.note ?? categoryName(m.category) })}>
                        <span className="min-w-0">
                          <span className="block truncate">
                            {categoryLabel(m.category).split(' ')[0]} {m.note ?? categoryName(m.category)}
                          </span>
                          <span className="block text-xs text-ink-soft dark:text-neutral-400">
                            {categoryName(m.category)}
                            {m.installment && ' · ' + t('cuota {n} de {of}', { n: m.installment.n, of: m.installment.of })}
                            {m.recurringId && !m.installment && ' · ' + t('🔁 fijo')}
                            {m.currency === 'USD' && m.rate ? ' · ' + t('a {rate}', { rate: money(m.rate) }) : ''}
                          </span>
                        </span>
                        <span className={cx('shrink-0 whitespace-nowrap font-medium', m.kind === 'income' && 'text-primary')}>
                          {m.kind === 'income' ? '+' : m.kind === 'saving' ? (m.amount < 0 ? '🐷 −' : '🐷 ') : '−'}
                          {money(Math.abs(m.amount), m.currency)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <SectionTitle right={<Button onClick={() => setEditingRecurring('new')}>{t('+ Fijo o cuotas')}</Button>}>{t('Fijos y cuotas')}</SectionTitle>
        {!recurring?.length ? (
          <Empty>{t('Alquiler, servicios, suscripciones o compras en cuotas: se cargan solos cada mes.')}</Empty>
        ) : (
          <ul className="divide-y divide-line dark:divide-neutral-700">
            {recurring.map((r) => {
              const st = installmentStatus(r, monthOf(today))
              const ended = (lastMonth(r) ?? '9999') < monthOf(today)
              return (
                <li key={r.id}>
                  <button type="button" className="flex w-full items-center justify-between gap-3 py-2 text-left" onClick={() => setEditingRecurring(r)}>
                    <span className="min-w-0">
                      <span className={cx('block truncate', ended && 'text-ink-soft line-through dark:text-neutral-400')}>
                        {categoryLabel(r.category).split(' ')[0]} {r.label}
                      </span>
                      <span className="block text-xs text-ink-soft dark:text-neutral-400">
                        {t('el {day} de cada mes', { day: r.day })}
                        {st && (st.left > 0 ? ' · ' + t('cuota {n} de {of}, faltan {left}', { n: st.n, of: st.of, left: st.left }) : ' · ' + t('✓ cuotas terminadas'))}
                        {!st && r.end && ' · ' + t('hasta {month}', { month: monthLabel(r.end) })}
                      </span>
                    </span>
                    <span className={cx('shrink-0 whitespace-nowrap', r.kind === 'income' && 'text-primary')}>
                      {r.kind === 'income' ? '+' : ''}
                      {money(r.amount, r.currency)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {coming.length > 0 && (
          <p className="mt-2 text-sm text-ink-soft dark:text-neutral-400">
            {t('Ya comprometido:')} {coming.map((c) => `${shortMonth(c.month)} ${money(c.total)}`).join(' · ')}
          </p>
        )}
      </Card>

      <Card>
        <SectionTitle right={<Button onClick={() => setEditingGoal('new')}>{t('+ Meta')}</Button>}>{t('Metas de ahorro')}</SectionTitle>
        {!goals?.length ? (
          <Empty>{t('Ahorrá para algo puntual y te digo cuánto separar por semana.')}</Empty>
        ) : (
          <ul className="divide-y divide-line dark:divide-neutral-700">
            {goals.map((g) => (
              <GoalRow key={g.id} goal={g} movements={all} today={today} onEdit={() => setEditingGoal(g)} />
            ))}
          </ul>
        )}
      </Card>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? t('Nuevo movimiento') : t('Editar movimiento')}>
        {editing && <MovementForm today={today} movement={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
      </Sheet>
      <Sheet open={!!editingRecurring} onClose={() => setEditingRecurring(null)} title={t('Fijo o cuotas')}>
        {editingRecurring && <RecurringForm today={today} recurring={editingRecurring === 'new' ? undefined : editingRecurring} onDone={() => setEditingRecurring(null)} />}
      </Sheet>
      <Sheet open={!!editingGoal} onClose={() => setEditingGoal(null)} title={t('Meta de ahorro')}>
        {editingGoal && <GoalForm goal={editingGoal === 'new' ? undefined : editingGoal} onDone={() => setEditingGoal(null)} />}
      </Sheet>
      <Sheet open={settingsOpen} onClose={() => setSettingsOpen(false)} title={t('Dólar y presupuestos')}>
        {settingsOpen && <FinanceSettingsForm onDone={() => setSettingsOpen(false)} />}
      </Sheet>
    </div>
  )
}

/** Card in "Hoy": spent today, what's left this month, and the box to type expenses. */
export function FinanceTodayCard({ today }: { today: ISODate }) {
  const { usdRate } = useSettings()
  const ym = monthOf(today)
  const movements = useMovements(`${ym}-01`, dayInMonth(ym, 31))
  useApplyRecurring(today)
  const all = movements ?? []
  const s = monthSummary(all, ym, usdRate)
  return (
    <Card>
      <SectionTitle
        right={
          <Link to="/finanzas" className="text-sm underline">
            {t('Ver finanzas')}
          </Link>
        }
      >
        {t('Finanzas')}
      </SectionTitle>
      <div className="mb-3 flex justify-between gap-3 text-sm">
        <span>💸 {t('Hoy: {n}', { n: money(spentOn(all, today, usdRate)) })}</span>
        <span className={cx(s.left < 0 && 'text-accent')}>{t('Te queda en el mes: {n}', { n: money(s.left) })}</span>
      </div>
      <MoneyDictation today={today} />
    </Card>
  )
}
