import { describe, expect, it } from 'vitest'
import { habitParts, partsDoneOn, partsFromDraft, togglePart, type HabitPart } from './habits'

const training: HabitPart[] = [
  { id: 'a', name: 'Aeróbico' },
  { id: 'm', name: 'Musculación' },
]

describe('togglePart', () => {
  it('the habit is done only when every part is done', () => {
    const one = togglePart(training, undefined, 'a', true)
    expect(one).toEqual({ partsDone: ['a'], done: false })
    const both = togglePart(training, one.partsDone, 'm', true)
    expect(both).toEqual({ partsDone: ['a', 'm'], done: true })
  })

  it('unmarking a part unmarks the habit', () => {
    expect(togglePart(training, ['a', 'm'], 'a', false)).toEqual({ partsDone: ['m'], done: false })
  })

  it('drops ids of parts that were removed', () => {
    expect(togglePart(training, ['a', 'viejo'], 'm', true)).toEqual({ partsDone: ['a', 'm'], done: true })
  })

  it('keeps the order of the parts, not the order they were done', () => {
    expect(togglePart(training, ['m'], 'a', true).partsDone).toEqual(['a', 'm'])
  })
})

describe('partsDoneOn', () => {
  it('no log: nothing done', () => {
    expect(partsDoneOn(training, undefined)).toEqual([])
  })
  it('a day marked done as a whole counts every part', () => {
    expect(partsDoneOn(training, { done: true })).toEqual(['a', 'm'])
  })
  it('uses the parts stored for the day', () => {
    expect(partsDoneOn(training, { done: false, partsDone: ['m'] })).toEqual(['m'])
  })
})

describe('partsFromDraft', () => {
  let n = 0
  const makeId = () => `new${++n}`

  it('needs at least two parts', () => {
    expect(partsFromDraft([{ name: 'Aeróbico' }, { name: ' ' }], makeId)).toBeUndefined()
  })

  it("keeps each part's id (also after removing one in the middle) and trims names", () => {
    expect(partsFromDraft([{ id: 'm', name: ' Musculación ' }, { name: 'Elongar' }], makeId)).toEqual([
      { id: 'm', name: 'Musculación' },
      { id: 'new1', name: 'Elongar' },
    ])
  })
})

describe('habitParts', () => {
  it('progress habits never have parts', () => {
    expect(habitParts({ kind: 'progress', parts: training })).toEqual([])
    expect(habitParts({ kind: 'fixed', parts: training })).toEqual(training)
    expect(habitParts({})).toEqual([])
  })
})
