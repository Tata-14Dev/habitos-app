import { describe, expect, it } from 'vitest'
import {
  addMonths,
  budgetLines,
  byDay,
  committedByMonth,
  dayInMonth,
  dueRecurring,
  formatMoney,
  formatMoneyShort,
  goalProgress,
  guessCategory,
  inPesos,
  installmentStatus,
  monthlyExpenses,
  monthSummary,
  parseAmount,
  parseMovement,
  parseMovements,
  recurringMovementId,
  spentOn,
  type Movement,
  type Recurring,
} from './money'

const TODAY = '2026-12-15'
const mv = (over: Partial<Movement> & Pick<Movement, 'amount'>): Movement => ({
  id: Math.random().toString(36).slice(2),
  date: TODAY,
  kind: 'expense',
  currency: 'ARS',
  category: 'otros',
  ...over,
})

describe('parseAmount', () => {
  it.each([
    ['2500', 2500],
    ['2.500', 2500],
    ['18.000', 18000],
    ['1.234.567', 1234567],
    ['1.234,50', 1234.5],
    ['2,5', 2.5],
    ['9.99', 9.99],
    ['$ 3000', 3000],
    ['$3.000', 3000],
    ['2,5k', 2500],
    ['18 mil', 18000],
    ['3 lucas', 3000],
    ['1,2 millones', 1200000],
    ['1,234.50', 1234.5],
  ])('%s → %d', (s, n) => expect(parseAmount(s)).toBe(n))

  it.each(['', 'abc', '0', '-5'])('%s → null', (s) => expect(parseAmount(s)).toBeNull())
})

describe('formatMoney', () => {
  it('pesos and dollars, decimals only when there are any', () => {
    expect(formatMoney(18000)).toBe('$ 18.000')
    expect(formatMoney(1234.5)).toBe('$ 1.234,5')
    expect(formatMoney(10, 'USD')).toBe('US$ 10')
    expect(formatMoney(-500)).toBe('−$ 500')
  })

  it('short, for chart axes', () => {
    expect([800, 350000, 1200000, 12_500_000].map(formatMoneyShort)).toEqual(['$800', '$350k', '$1,2M', '$12,5M'])
  })
})

describe('guessCategory', () => {
  it.each([
    ['Súper', 'super'],
    ['Uber al centro', 'transporte'],
    ['Pedidos ya', 'otros'],
    ['Pedidosya', 'comida'],
    ['Netflix', 'suscripciones'],
    ['Farmacia', 'salud'],
    ['Cuota facu', 'educacion'],
    ['Algo raro', 'otros'],
  ])('%s → %s', (text, cat) => expect(guessCategory(text, 'expense')).toBe(cat))

  it('income has its own categories', () => {
    expect(guessCategory('Sueldo', 'income')).toBe('sueldo')
    expect(guessCategory('Cliente web', 'income')).toBe('freelance')
    expect(guessCategory('Algo', 'income')).toBe('otros-ingresos')
  })
})

describe('parseMovement', () => {
  const p = (s: string) => {
    const r = parseMovement(s, TODAY)
    return { kind: r.kind, amount: r.amount, currency: r.currency, category: r.category, label: r.label, date: r.date, installments: r.installments, error: r.error }
  }

  it('an expense: label, amount and category', () => {
    expect(p('café 2500')).toMatchObject({ kind: 'expense', amount: 2500, currency: 'ARS', category: 'comida', label: 'Café', date: TODAY })
    expect(p('súper 18.000 con débito')).toMatchObject({ amount: 18000, category: 'super', label: 'Súper' })
    expect(p('gasté 4.300 en uber')).toMatchObject({ amount: 4300, category: 'transporte', label: 'Uber' })
  })

  it('the amount is the marked or the biggest number, not one in the name', () => {
    expect(p('zapatillas air max 90 120000')).toMatchObject({ amount: 120000, label: 'Zapatillas air max 90', category: 'ropa' })
    expect(p('2 cafés 5000')).toMatchObject({ amount: 5000 })
    expect(p('windows 11 $ 50')).toMatchObject({ amount: 50 })
  })

  it('income: "cobré", "sueldo", "+"', () => {
    expect(p('cobré el sueldo 850 mil')).toMatchObject({ kind: 'income', amount: 850000, category: 'sueldo' })
    expect(p('+30000 cliente web')).toMatchObject({ kind: 'income', amount: 30000, category: 'freelance' })
    expect(p('me transfirieron 5000')).toMatchObject({ kind: 'income', amount: 5000 })
  })

  it('dollars', () => {
    expect(p('netflix usd 10')).toMatchObject({ currency: 'USD', amount: 10, category: 'suscripciones', label: 'Netflix' })
    expect(p('hosting 5 dólares')).toMatchObject({ currency: 'USD', amount: 5 })
    expect(p('chatgpt u$s 20')).toMatchObject({ currency: 'USD', amount: 20 })
    expect(p('regalo 10000 pesos')).toMatchObject({ currency: 'ARS', amount: 10000 })
  })

  it('installments: total in N, or N of an amount', () => {
    expect(p('zapatillas 120.000 en 6 cuotas')).toMatchObject({ amount: 120000, installments: 6, label: 'Zapatillas' })
    expect(p('notebook 12 cuotas de 50 mil')).toMatchObject({ amount: 600000, installments: 12, label: 'Notebook', category: 'tecnologia' })
    expect(p('remera 1 cuota 9000').installments).toBeUndefined()
  })

  it('past days: ayer, anteayer, dd/mm', () => {
    expect(p('ayer pizza 12000').date).toBe('2026-12-14')
    expect(p('anteayer nafta 30000').date).toBe('2026-12-13')
    expect(p('luz 25000 el 10/12').date).toBe('2026-12-10')
    // Without a year, a date after today is last year's.
    expect(p('regalo 5000 20/12').date).toBe('2025-12-20')
  })

  it('without an amount it says so', () => {
    expect(p('súper')).toMatchObject({ error: 'no-amount', category: 'super' })
  })
})

describe('parseMovements', () => {
  it('splits at commas, "y", ";" and lines, but not at a decimal comma', () => {
    const r = parseMovements('café 2500, súper 1.234,50 y uber 4.300\nnetflix usd 10', TODAY)
    expect(r.map((x) => [x.label, x.amount, x.currency])).toEqual([
      ['Café', 2500, 'ARS'],
      ['Súper', 1234.5, 'ARS'],
      ['Uber', 4300, 'ARS'],
      ['Netflix', 10, 'USD'],
    ])
  })

  it('"y" inside a name stays ("pan y facturas 3000")', () => {
    expect(parseMovements('pan y facturas 3000', TODAY).map((x) => x.label)).toEqual(['Pan y facturas'])
  })
})

describe('months', () => {
  it('addMonths and dayInMonth', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(dayInMonth('2027-02', 31)).toBe('2027-02-28')
    expect(dayInMonth('2028-02', 30)).toBe('2028-02-29')
  })
})

describe('fixed expenses and installments', () => {
  const rent: Recurring = { id: 'rent', kind: 'expense', label: 'Alquiler', amount: 300000, currency: 'ARS', category: 'vivienda', day: 5, start: '2026-10' }
  const shoes: Recurring = { id: 'shoes', kind: 'expense', label: 'Zapatillas', amount: 20000, currency: 'ARS', category: 'ropa', day: 20, start: '2026-11', installments: 3 }

  it('one movement per month once its day arrives, with a stable id', () => {
    const due = dueRecurring([rent, shoes], new Set(), TODAY)
    expect(due.map((m) => [m.id, m.date, m.installment])).toEqual([
      ['rent|2026-10', '2026-10-05', undefined],
      ['rent|2026-11', '2026-11-05', undefined],
      ['rent|2026-12', '2026-12-05', undefined],
      ['shoes|2026-11', '2026-11-20', { n: 1, of: 3 }],
      // December's installment is on the 20th: not yet.
    ])
  })

  it('never twice, and a movement deleted by hand is not created again', () => {
    const existing = new Set([recurringMovementId('rent', '2026-10'), recurringMovementId('rent', '2026-11')])
    expect(dueRecurring([rent], existing, TODAY).map((m) => m.id)).toEqual(['rent|2026-12'])
  })

  it('installments end; a fixed expense can be stopped; deleted ones do nothing', () => {
    const done = dueRecurring([shoes], new Set(), '2027-06-30')
    expect(done.map((m) => m.installment)).toEqual([{ n: 1, of: 3 }, { n: 2, of: 3 }, { n: 3, of: 3 }])
    expect(dueRecurring([{ ...rent, end: '2026-11' }], new Set(), TODAY)).toHaveLength(2)
    expect(dueRecurring([{ ...rent, deletedAt: 'x' }], new Set(), TODAY)).toEqual([])
  })

  it('installment status and what is committed in the coming months', () => {
    expect(installmentStatus(shoes, '2026-12')).toEqual({ n: 2, of: 3, left: 1 })
    expect(installmentStatus(rent, '2026-12')).toBeNull()
    expect(committedByMonth([rent, shoes], '2027-01', 2, undefined)).toEqual([
      { month: '2027-01', total: 320000 },
      { month: '2027-02', total: 300000 },
    ])
  })
})

describe('summaries', () => {
  const ms: Movement[] = [
    mv({ amount: 850000, kind: 'income', category: 'sueldo', date: '2026-12-01' }),
    mv({ amount: 18000, category: 'super', date: '2026-12-02' }),
    mv({ amount: 2000, category: 'super', date: TODAY }),
    mv({ amount: 10, currency: 'USD', rate: 1200, category: 'suscripciones', date: '2026-12-03' }),
    mv({ amount: 5, currency: 'USD', category: 'suscripciones', date: '2026-12-04' }),
    mv({ amount: 100000, kind: 'saving', category: 'ahorro', goalId: 'g', date: '2026-12-05' }),
    mv({ amount: 99999, category: 'super', date: '2026-11-30' }),
    mv({ amount: 77777, category: 'super', date: '2026-12-06', deletedAt: 'x' }),
  ]

  it('income, expenses, savings and what is left, dollars at their own rate', () => {
    const s = monthSummary(ms, '2026-12', 1500)
    expect(s.income).toBe(850000)
    // 18000 + 2000 + 10 × 1200 (its own rate) + 5 × 1500 (current rate)
    expect(s.expenses).toBe(39500)
    expect(s.saved).toBe(100000)
    expect(s.left).toBe(710500)
    expect(s.byCategory).toEqual([
      { category: 'super', total: 20000 },
      { category: 'suscripciones', total: 19500 },
    ])
    expect(s.missingRate).toBe(0)
    expect(monthSummary(ms, '2026-12', undefined).missingRate).toBe(1)
  })

  it('inPesos, spentOn, monthlyExpenses and byDay', () => {
    expect(inPesos({ amount: 10, currency: 'USD' }, 1000)).toBe(10000)
    expect(inPesos({ amount: 10, currency: 'USD' }, undefined)).toBe(0)
    expect(spentOn(ms, TODAY, 1500)).toBe(2000)
    expect(monthlyExpenses(ms, '2026-12', 2, 1500)).toEqual([
      { month: '2026-11', total: 99999 },
      { month: '2026-12', total: 39500 },
    ])
    expect(byDay(ms, '2026-12').map((d) => d.date)).toEqual(['2026-12-15', '2026-12-05', '2026-12-04', '2026-12-03', '2026-12-02', '2026-12-01'])
  })

  it('budgets: ok, close (80% or ahead of an even pace) and over', () => {
    const s = monthSummary(ms, '2026-12', 1500)
    const lines = budgetLines({ super: 100000, suscripciones: 15000, salud: 50000, ropa: 0 }, s, '2026-12', TODAY)
    expect(lines.map((l) => [l.category, l.state])).toEqual([
      ['suscripciones', 'over'],
      ['super', 'ok'],
      ['salud', 'ok'],
    ])
    // Half the month gone, 60% of the budget spent: going too fast.
    const fast = budgetLines({ super: 33000 }, s, '2026-12', TODAY)
    expect(fast[0].state).toBe('close')
    // A past month: only the total counts.
    expect(budgetLines({ super: 30000 }, s, '2026-12', '2027-01-10')[0].state).toBe('ok')
  })
})

describe('savings goals', () => {
  const goal = { id: 'g', name: 'Viaje', target: 500000, currency: 'ARS' as const, deadline: '2027-03-09', createdAt: '' }

  it('saved, left and how much per week to make it', () => {
    const ms = [mv({ kind: 'saving', amount: 100000, goalId: 'g' }), mv({ kind: 'saving', amount: -20000, goalId: 'g' }), mv({ kind: 'saving', amount: 999, goalId: 'other' })]
    const p = goalProgress(goal, ms, TODAY, undefined)
    expect(p).toMatchObject({ saved: 80000, left: 420000, daysLeft: 84 })
    expect(p.perWeek).toBe(35000)
  })

  it('other currencies are converted; done means 0 per week; no deadline, no pace', () => {
    const usd = { ...goal, currency: 'USD' as const, target: 1000 }
    expect(goalProgress(usd, [mv({ kind: 'saving', amount: 120000, goalId: 'g', rate: 1200 })], TODAY, undefined).saved).toBe(100)
    expect(goalProgress({ ...goal, target: 1000 }, [mv({ kind: 'saving', amount: 1000, goalId: 'g' })], TODAY, undefined).perWeek).toBe(0)
    expect(goalProgress({ ...goal, deadline: undefined }, [], TODAY, undefined).perWeek).toBeNull()
  })
})
