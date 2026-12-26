import { describe, expect, it } from 'vitest'
import { PAGES } from '../../src/app/island.ts'
import { stepsOf } from '../../src/app/opened.ts'
import { howFar, nextOne, SIDES, sideOf, stepOf } from '../../src/app/steps.ts'

const step = (id: string) => SIDES.flatMap((s) => s.steps).find((s) => s.id === id)!

describe('the two sides of an island', () => {
  it('every page is in exactly one step, so no address leads nowhere', () => {
    for (const [page] of PAGES) expect(SIDES.flatMap((s) => s.steps).filter((s) => s.pages.includes(page)), page).toHaveLength(1)
    expect([sideOf('spots').name, stepOf('spots').id, stepOf('finish').id, sideOf('code').name]).toEqual(['Island', 'floor', 'floor', 'Minigame'])
  })
  it('a finished island only shows an idea and a drawing it has', () => {
    const steps = (...names: string[]) => stepsOf({ files: Object.fromEntries(names.map((n) => [n, { sha: n, url: n }])) } as never, SIDES[0]).map((q) => q.id)
    expect(steps()).toEqual(['idea', 'build', 'paint', 'floor', 'ocean'])
    expect(steps('map/scene.png')).toEqual(['paint', 'floor', 'ocean'])
    expect(steps('map/scene.png', 'plan.json')).toEqual(['build', 'paint', 'floor', 'ocean'])
    expect(steps('map/scene.png', 'idea.json')).toEqual(['idea', 'paint', 'floor', 'ocean'])
    expect(steps('map/scene.png', 'idea.json', 'plan.json')).toEqual(['idea', 'build', 'paint', 'floor', 'ocean'])
  })
  it('a step is done, somebody is at it, or it is new', () => {
    const line = (page: 'build' | 'spots' | 'finish', there: boolean, soon = false) => ({ page, there, soon })
    expect(howFar(step('build'), [line('build', true), line('build', true)]).how).toBe('done')
    expect(howFar(step('floor'), [line('finish', true), line('spots', false)])).toEqual({ how: 'doing', done: 1, all: 2 })
    expect(howFar(step('build'), [line('build', false), line('finish', true)]).how).toBe('new')
    expect(howFar(step('floor'), [line('finish', false, true)]).how).toBe('doing')
    expect(howFar(step('paint'), []).how).toBe('new')
    expect(howFar(step('paint'), [], true).how).toBe('done')
  })
  it('what comes next is on this page first, then in this step, and then the first thing on the way into the game', () => {
    const all = [{ page: 'idea' as const, there: true }, { page: 'build' as const, there: false }, { page: 'spots' as const, there: false }, { page: 'game' as const, there: false }]
    expect(nextOne(all, 'spots')?.page).toBe('spots')
    expect(nextOne(all, 'finish')?.page).toBe('spots')
    expect(nextOne(all, 'idea')?.page).toBe('build')
    expect(nextOne(all, 'code')?.page).toBe('build')
    expect(nextOne(all.map((l) => ({ ...l, there: true })), 'idea')).toBeUndefined()
    // nobody pays for a painting before the gray minigame is fun
    const gray = [{ page: 'build' as const, there: true }, { page: 'paint' as const, there: false }, { page: 'game' as const, there: false }, { page: 'code' as const, there: false }]
    expect(nextOne(gray, 'build')?.page).toBe('game')
    expect(nextOne(gray.map((l) => ({ ...l, there: l.there || l.page === 'game' })), 'game')?.page).toBe('code')
    expect(nextOne(gray.map((l) => ({ ...l, there: l.page !== 'paint' })), 'code')?.page).toBe('paint')
    // the game on somebody's computer only gets the gray island once it has a floor
    expect(nextOne([{ page: 'paint' as const, there: false }, { page: 'finish' as const, there: false, before: 'code' as const }, { page: 'finish' as const, there: false }, { page: 'code' as const, there: false }], 'build')).toMatchObject({ page: 'finish', before: 'code' })
    // somebody else is at it, so there's nothing to do about it right now
    expect(nextOne([{ page: 'idea' as const, there: false, soon: true }, { page: 'build' as const, there: false }], 'idea')?.page).toBe('build')
  })
})
