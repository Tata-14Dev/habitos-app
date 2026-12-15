import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { parseMovements } from '../domain/money'
import { db } from './db'
import { addMovements, addToGoal, applyRecurring, deleteMovement, deleteRecurring, saveRecurring, saveSavingsGoal, stopRecurring } from './repo'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 15, 12))
})

const TODAY = '2026-12-15'
const live = async () => (await db.movements.toArray()).filter((m) => !m.deletedAt).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))

describe('money in the database', () => {
  it('typed movements are logged; dollars keep the rate of the day', async () => {
    expect(await addMovements(parseMovements('café 2500, netflix usd 10, súper', TODAY), 1200)).toBe(2)
    const ms = await live()
    expect(ms.map((m) => [m.note, m.amount, m.currency, m.rate ?? null])).toEqual(
      expect.arrayContaining([
        ['Café', 2500, 'ARS', null],
        ['Netflix', 10, 'USD', 1200],
      ]),
    )
    // Every write is queued for sync.
    expect(await db.outbox.where('collection').equals('movements').count()).toBe(2)
  })

  it('a purchase in installments becomes a plan: this month now, the rest month by month', async () => {
    await addMovements(parseMovements('el 10/12 zapatillas 120.000 en 6 cuotas', TODAY), undefined)
    const [plan] = await db.recurringMoney.toArray()
    expect(plan).toMatchObject({ label: 'Zapatillas', amount: 20000, installments: 6, start: '2026-12', day: 10 })
    expect((await live()).map((m) => [m.date, m.amount, m.installment])).toEqual([['2026-12-10', 20000, { n: 1, of: 6 }]])

    // Next months: one each, never twice.
    expect(await applyRecurring('2027-02-10')).toBe(2)
    expect(await applyRecurring('2027-02-10')).toBe(0)
    expect((await live()).map((m) => m.installment?.n)).toEqual([1, 2, 3])
  })

  it('a movement deleted by hand is not created again; stopping and deleting fixed expenses', async () => {
    const rent = await saveRecurring({ kind: 'expense', label: 'Alquiler', amount: 300000, currency: 'ARS', category: 'vivienda', day: 1, start: '2026-10' })
    await applyRecurring(TODAY)
    expect(await live()).toHaveLength(3)
    await deleteMovement(`${rent.id}|2026-11`)
    await applyRecurring(TODAY)
    expect((await live()).map((m) => m.date)).toEqual(['2026-10-01', '2026-12-01'])

    // "Ya no lo pago" from December: November and before stay, December goes.
    await stopRecurring(rent.id, '2026-12')
    expect((await live()).map((m) => m.date)).toEqual(['2026-10-01'])
    expect(await applyRecurring('2027-03-01')).toBe(0)

    await deleteRecurring(rent.id)
    expect(await live()).toEqual([])
  })

  it('savings: money in and out of a goal', async () => {
    const goal = await saveSavingsGoal({ name: 'Viaje', target: 1000, currency: 'USD', deadline: '2027-06-30' })
    await addToGoal(goal, 100, TODAY, 1200)
    await addToGoal(goal, -20, TODAY, 1200)
    const ms = (await live()).sort((a, b) => b.amount - a.amount)
    expect(ms.map((m) => [m.kind, m.amount, m.currency, m.goalId === goal.id, m.rate])).toEqual([
      ['saving', 100, 'USD', true, 1200],
      ['saving', -20, 'USD', true, 1200],
    ])
  })
})
