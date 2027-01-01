import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { addItems, addTasksFromText, carryOverTasks, createPlan, postponeTask, pauseHabit, renameItemsFromList, resumeHabit, saveHabit, saveWeight, setItemDone, setHabitDone, setHabitPartDone, markNextPart } from './repo'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

const today = '2026-11-27'

describe('tasks from dictation', () => {
  it('each task goes to the day it names, after the ones already there', async () => {
    await addTasksFromText('2026-11-28', 'algo ya cargado')
    await addTasksFromText(today, 'comprar yerba, mañana dentista a las 10, el lunes llamar a Juan')
    const all = (await db.tasks.toArray()).sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)
    expect(all.map((t) => [t.date, t.title, t.order])).toEqual([
      [today, 'Comprar yerba', 0],
      ['2026-11-28', 'Algo ya cargado', 0],
      ['2026-11-28', 'Dentista', 1],
      ['2026-11-30', 'Llamar a Juan', 0],
    ])
  })

  it('pending tasks of the last days move to today and remember where they came from', async () => {
    await addTasksFromText('2026-11-25', 'pagar la luz, regar')
    await addTasksFromText('2026-11-10', 'muy vieja')
    const regar = (await db.tasks.toArray()).find((t) => t.title === 'Regar')!
    await db.tasks.update(regar.id, { done: true })
    expect(await carryOverTasks(today)).toBe(1)
    expect(await carryOverTasks(today)).toBe(0) // idempotent
    const moved = (await db.tasks.toArray()).find((t) => t.title === 'Pagar la luz')!
    expect(moved).toMatchObject({ date: today, carriedFrom: '2026-11-25' })
    // Carried again the next day: it keeps the first day.
    await carryOverTasks('2026-11-28')
    expect(await db.tasks.get(moved.id)).toMatchObject({ date: '2026-11-28', carriedFrom: '2026-11-25' })
    expect((await db.tasks.toArray()).find((t) => t.title === 'Muy vieja')!.date).toBe('2026-11-10')
  })
})

describe('pasar a mañana', () => {
  it('moves the task to tomorrow, after the ones there, and remembers its first day', async () => {
    await addTasksFromText('2026-11-28', 'ya estaba')
    await addTasksFromText(today, 'llamar al banco')
    const t = (await db.tasks.toArray()).find((x) => x.title === 'Llamar al banco')!
    await postponeTask(t.id, today)
    expect(await db.tasks.get(t.id)).toMatchObject({ date: '2026-11-28', order: 1, carriedFrom: today })
    // Postponed again: it keeps the first day.
    await postponeTask(t.id, '2026-11-28')
    expect(await db.tasks.get(t.id)).toMatchObject({ date: '2026-11-29', carriedFrom: today })
  })
})

describe('pause / resume', () => {
  it('pausing and resuming leaves a closed pause', async () => {
    const h = await saveHabit({ name: 'Correr', startDate: '2026-11-01' })
    await pauseHabit(h.id, '2026-11-20')
    expect((await db.habits.get(h.id))!.pauses).toEqual([{ from: '2026-11-20' }])
    await resumeHabit(h.id, today)
    expect((await db.habits.get(h.id))!.pauses).toEqual([{ from: '2026-11-20', to: '2026-11-26' }])
  })
})

describe("real names for a plan's items", () => {
  it('renames by position and keeps what was done, when and the schedule', async () => {
    const plan = await createPlan({
      name: 'Cyber Security 101', kind: 'items', unit: 'rooms', startDate: '2026-11-16', deadline: '2026-12-20',
      pace: 1, restWeekdays: [], blockedDates: [], withHabit: false,
    })
    await addItems(plan.id, ['Room 1', 'Room 2', 'Room 3', 'Room 4'].join('\n'), 2)
    const before = (await db.planItems.toArray()).sort((a, b) => a.order - b.order)
    await setItemDone(before[2].id, true, '2026-11-17')
    const baseline = (await db.plans.get(plan.id))!.baseline

    const r = await renameItemsFromList(
      plan.id,
      [
        'Start Your Journey',
        '- Offensive Security Intro',
        '- Defensive Security Intro',
        'Linux Fundamentals',
        '- Linux Part 1',
        '- Linux Part 2',
        '- Linux Part 3',
      ].join('\n'),
    )
    expect(r).toEqual({ renamed: 4, added: 1 })
    const after = (await db.planItems.toArray()).sort((a, b) => a.order - b.order)
    expect(after.map((i) => [i.section, i.title, i.done, !!i.prior, i.doneDate])).toEqual([
      ['Start Your Journey', 'Offensive Security Intro', true, true, undefined],
      ['Start Your Journey', 'Defensive Security Intro', true, true, undefined],
      ['Linux Fundamentals', 'Linux Part 1', true, false, '2026-11-17'],
      ['Linux Fundamentals', 'Linux Part 2', false, false, undefined],
      ['Linux Fundamentals', 'Linux Part 3', false, false, undefined],
    ])
    expect(after.slice(0, 4).map((i) => i.id)).toEqual(before.map((i) => i.id))
    const newBaseline = (await db.plans.get(plan.id))!.baseline
    for (const [id, date] of Object.entries(baseline)) expect(newBaseline[id]).toBe(date)
    expect(newBaseline[after[4].id]).toBeDefined()
  })
})

describe('weigh-ins', () => {
  it('keep two decimals (90,25 stays 90,25)', async () => {
    await saveWeight('2026-12-20', 90.25)
    await saveWeight('2026-12-21', 90.256)
    expect((await db.bodyWeights.toArray()).map((w) => w.kg).sort()).toEqual([90.25, 90.26])
  })
})

describe('habits with parts', () => {
  const parts = [
    { id: 'a', name: 'Aeróbico' },
    { id: 'm', name: 'Musculación' },
  ]

  it('is done only when every part is marked', async () => {
    const h = await saveHabit({ name: 'Entrenar', startDate: '2026-11-01', parts })
    await setHabitPartDone(h.id, today, 'm', true)
    expect(await db.habitLogs.get(`${h.id}|${today}`)).toMatchObject({ done: false, partsDone: ['m'] })
    await setHabitPartDone(h.id, today, 'a', true)
    expect(await db.habitLogs.get(`${h.id}|${today}`)).toMatchObject({ done: true, partsDone: ['a', 'm'] })
    await setHabitPartDone(h.id, today, 'a', false)
    expect(await db.habitLogs.get(`${h.id}|${today}`)).toMatchObject({ done: false, partsDone: ['m'] })
  })

  it('marking the whole habit marks or clears every part', async () => {
    const h = await saveHabit({ name: 'Entrenar', startDate: '2026-11-01', parts })
    await setHabitDone(h.id, today, true)
    expect(await db.habitLogs.get(`${h.id}|${today}`)).toMatchObject({ done: true, partsDone: ['a', 'm'] })
    await setHabitDone(h.id, today, false)
    expect(await db.habitLogs.get(`${h.id}|${today}`)).toMatchObject({ done: false, partsDone: [] })
  })

  it('the shortcut marks the next part, then nothing', async () => {
    const h = await saveHabit({ name: 'Pasear al perro', startDate: '2026-11-01', parts })
    expect((await markNextPart(h.id, today))?.name).toBe('Aeróbico')
    expect((await markNextPart(h.id, today))?.name).toBe('Musculación')
    expect(await markNextPart(h.id, today)).toBeNull()
    expect((await db.habitLogs.get(`${h.id}|${today}`))?.done).toBe(true)
  })

  it('habits without parts work as before', async () => {
    const h = await saveHabit({ name: 'Hacer la cama', startDate: '2026-11-01' })
    await setHabitDone(h.id, today, true)
    const log = await db.habitLogs.get(`${h.id}|${today}`)
    expect(log?.done).toBe(true)
    expect(log?.partsDone).toBeUndefined()
  })
})
