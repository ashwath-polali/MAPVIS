import { describe, expect, it } from 'vitest'
import type { Block, Plan } from '../src/blocks/plan.ts'
import type { Seen, Was } from '../src/page/first.ts'
import { STEPS } from '../src/page/first.ts'

const LAND: Block[] = [{ kind: 'land', h: 7 }, { kind: 'hill', h: 9 }, { kind: 'stairs' }, { kind: 'dock', from: [10, 2], to: [17, 2] }]
const plan = (...blocks: Block[]) => ({ blocks } as Plan)
const seen = (p: Plan, tool = 'move', more: { chosen?: number[]; thing?: string; thor?: [number, number] } = {}): Seen => ({ hands: { plan: p, chosen: more.chosen ?? [] }, picked: { tool, thing: more.thing ? { id: more.thing } : null }, view: { thor: more.thor ? { at: more.thor } : null } })
const was = (p: Plan, more: Partial<Was> = {}): Was => ({ plan: p, thor: null, half: null, ...more })
const [land, hill, dock, path, thing, walk] = STEPS

describe('the first walk through the build page', () => {
  it('has six steps, and every one starts with a tool if he has another one in his hand', () => {
    expect(STEPS).toHaveLength(6)
    const s = seen(plan(...LAND), 'brush'), w = was(plan(...LAND))
    expect(STEPS.map((q) => q.now(s, w))).toEqual([['Click Land.', 'land'], ['Click Hill.', 'hill'], ['Click Move.', 'move'], ['Click Path.', 'path'], ['Click Things.', 'things'], ['Click Walk.', 'walk']])
  })

  it('knows when he drew land, and a hill only counts when he pulled it up', () => {
    expect(land.did(seen(plan()), was(plan()))).toBe(false)
    expect(land.did(seen(plan(...LAND)), was(plan()))).toBe(true)
    const old = plan(...LAND), drawn = plan(...LAND, { kind: 'hill', h: 11 }), up = plan(...LAND, { kind: 'hill', h: 13 })
    expect(hill.half!(seen(old), was(old))).toBe(false)
    expect(hill.half!(seen(drawn), was(old))).toBe(true)
    expect(hill.did(seen(drawn), was(old))).toBe(false)
    expect(hill.now(seen(drawn, 'hill', { chosen: [4] }), was(old, { half: drawn }))[1]).toBe('the knob')
    expect(hill.now(seen(drawn, 'move'), was(old, { half: drawn }))[1]).toBe('the hill')
    expect(hill.did(seen(up), was(old, { half: drawn }))).toBe(true)
  })

  it('takes a dock that moved or a new one, but not one that is gone', () => {
    const old = plan(...LAND), moved = plan(...LAND.slice(0, 3), { kind: 'dock', from: [4, 12], to: [4, 19] })
    expect(dock.did(seen(old), was(old))).toBe(false)
    expect(dock.did(seen(moved), was(old))).toBe(true)
    expect(dock.did(seen(plan(...LAND.slice(0, 3))), was(old))).toBe(false)
    // out in the water it doesn't count yet, because Thor couldn't get off it
    const away = seen(moved)
    away.hands.drawing = { problems: [{ who: 3 }] }
    expect(dock.did(away, was(old))).toBe(false)
    expect(dock.now(away, was(old))).toEqual(['It has to touch the land. Drag it closer.', 'the dock'])
    expect(dock.now(seen(plan(LAND[0]), 'things'), was(old))[1]).toBe('dock on the shelf')
    expect(dock.now(seen(plan(LAND[0]), 'things', { thing: 'Dock' }), was(old))[1]).toBe('the island')
  })

  it('sees a path, a thing from the shelf and a few steps as Thor', () => {
    const old = plan(...LAND)
    expect(path.did(seen(plan(...LAND, { kind: 'path' })), was(old))).toBe(true)
    expect(thing.did(seen(plan(...LAND, { kind: 'path' })), was(old))).toBe(false)
    expect(thing.did(seen(plan(...LAND, { kind: 'tree', at: [1, 1] })), was(old))).toBe(true)
    expect(thing.now(seen(old, 'things', { thing: 'Tree' }), was(old))[1]).toBe('the island')
    expect(walk.did(seen(old, 'move', { thor: [500, 500] }), was(old, { thor: [500, 500] }))).toBe(false)
    expect(walk.did(seen(old, 'move', { thor: [520, 500] }), was(old, { thor: [500, 500] }))).toBe(true)
  })
})
