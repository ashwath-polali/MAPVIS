import { describe, expect, it } from 'vitest'
import { Drawing } from '../src/blocks/drawing.ts'
import { dusk, lightOf } from '../src/blocks/draw/evening.ts'
import { PAPER, atX, atY } from '../src/blocks/draw/space.ts'
import { Hands } from '../src/blocks/hands.ts'
import { guessed, natureOf } from '../src/blocks/nature.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { Floors } from '../src/blocks/walk/floors.ts'
import { wholes } from '../src/blocks/whole.ts'
import { orders } from '../src/paint/orders.ts'
import { read } from '../src/paint/words.ts'
import { onto, png } from '../server/png.ts'

const box = (name: string | undefined, at: [number, number], size: [number, number, number], more: object = {}) => ({ kind: 'model', ...(name ? { name } : {}), at, parts: [{ shape: 'box', at: [0, 0, 0], size, color: '#d8c8a8' }], ...more }) as unknown as Block
const land = { kind: 'land', h: 6, box: [-14, -14, 14, 14] } as unknown as Block
const gray = (w: number, h: number) => png({ w, h, rgba: new Uint8Array(w * h * 4) })
const orderOf = (plan: Plan) => orders('island', { words: read('ISLAND\nA beach. In the middle stands a giant wave.\n'), plan: { ...plan, exact: true } as never, file: () => gray(600, 432), ours: () => gray(64, 64), onto, rough: (b: Uint8Array) => b })[0].body.description as string
const planOf = (...blocks: Block[]) => ({ id: 'a', name: 'a', blocks }) as Plan
const page = (...blocks: Block[]) => new Hands(planOf(...blocks))

describe('where Thor gets to', () => {
  const floors = (...blocks: Block[]) => new Floors(new Drawing().draw(planOf(...blocks))) as unknown as { solid: Record<number, number>; at(x: number, y: number): number; bare: Record<number, number> }
  const stops = (f: ReturnType<typeof floors>, x: number, y: number) => f.solid[f.at(Math.floor(atX(x, y)), Math.floor(atY(x, y, 6)))]
  it('goes through a hole that starts at the floor, and not through the wall beside it', () => {
    const wall = box('wall', [0, 0], [10, 1, 6]), door = box('hole', [0, 0], [4, 3, 4], { hole: true })
    expect(stops(floors(land, wall), 0, 0)).toBeTruthy()
    const f = floors(land, wall, door)
    expect(stops(f, 0, 0)).toBeFalsy()
    expect(stops(f, 4, 0)).toBeTruthy()
    // a window is no way in
    expect(stops(floors(land, wall, box('hole', [0, 0], [4, 3, 2], { hole: true, z: 9 })), 0, 0)).toBeTruthy()
  })
  it('walks on a thing when that is ticked', () => {
    const stage = box('stage', [0, 0], [6, 6, 1]), top = (f: ReturnType<typeof floors>) => f.solid[f.at(Math.floor(atX(0, 0)), Math.floor(atY(0, 0, 7)))]
    expect(top(floors(land, stage))).toBeTruthy()
    expect(top(floors(land, { ...stage, walk: true } as Block))).toBeFalsy()
  })
})

describe('numbers', () => {
  it('a number only changes its own side', () => {
    const h = page(land, box('box', [2, 4], [2, 4, 6]))
    h.choose([1])
    h.setNumber('high', 6)
    expect(h.plan.blocks[1].parts![0].size).toEqual([2, 4, 12])
  })
  it('leans both ways, and goes into the ground', () => {
    const h = page(land, box('box', [0, 0], [2, 2, 8]))
    h.choose([1])
    h.setNumber('tilt', 30); h.setNumber('roll', -20); h.setNumber('up', -1)
    expect(h.numbers()).toMatchObject({ tilt: 30, roll: -20, up: -1 })
  })
})

describe('a rope', () => {
  it('goes along with the thing it is tied to, and the other end stays', () => {
    const post = (name: string, x: number) => box(name, [x, 0], [1, 1, 6]), rope = { kind: 'bunting', of: 'nothing', from: [-6, 0], to: [6, 0], h: 6, h2: 6, ends: [false, false] } as unknown as Block
    const h = page(land, post('a', -6), post('b', 6), rope), p = (x: number, y: number, z: number): [number, number] => [atX(x, y), atY(x, y, z)]
    h.down(...p(-6, 0.5, 9), {} as never); h.move(...p(-6, 2, 9)); h.move(...p(-6, 4.5, 9)); h.up()
    const r = h.plan.blocks[3], a = h.plan.blocks[1]
    expect(a.at).not.toEqual([-6, 0])
    expect(r.from![0] - a.at![0]).toBeCloseTo(0, 0)
    expect(r.from![1] - a.at![1]).toBeCloseTo(0, 0)
    expect(r.to).toEqual([6, 0])
  })
})

describe('too big for one painting', () => {
  it('less land keeps the things as big as they are', () => {
    const big = { kind: 'land', h: 6, box: [-40, -40, 40, 40] } as unknown as Block, h = page(big, box('box', [0, 0], [4, 4, 4]))
    expect(h.tooMuch).toBeGreaterThan(1)
    h.fit('land')
    expect(h.tooMuch).toBe(1)
    expect(h.plan.blocks[1].parts![0].size).toEqual([4, 4, 4])
  })
})

describe('what an island is made of', () => {
  it('comes from the words of the idea', () => {
    expect(guessed('a ski club on a snowy mountain')).toBe('snow')
    expect(guessed('dungeons and dragons next to a volcano')).toBe('lava')
  })
  it('is in the sentence about the rock', () => {
    const said = (nature: string) => orderOf({ ...planOf(land), nature } as Plan)
    expect(said('snow')).toContain(natureOf({ nature: 'snow', blocks: [] } as unknown as Plan).cliffs)
    expect(said('snow')).not.toContain('grass hanging')
    expect(said('lawn')).toContain('grass hanging')
  })
  it('a thing nobody named has no name for the painter, and a hole is no thing', () => {
    const names = wholes({ ...planOf(land, box(undefined, [0, 0], [2, 2, 2], { group: 'g' }), box(undefined, [3, 0], [2, 2, 2], { group: 'g' }), box('Hole', [8, 0], [2, 2, 2], { hole: true })), groups: { g: { name: 'Group 2' } } } as Plan)
    expect(names.map((w) => w.name).filter((n) => /group|hole/i.test(n ?? ''))).toEqual([])
    expect(names.some((w) => w.who.includes(3))).toBe(false)
  })
})

it('in the evening it is dark, but not next to a lamp', () => {
  const d = new Drawing().draw(planOf(land, { kind: 'lamp', at: [-6, 0] } as unknown as Block)), light = lightOf(d.blocks, d.floor), to = new Uint8ClampedArray(d.pixels.length), i = (x: number) => Math.floor(atY(x, 0.6, 6)) * PAPER.w + Math.floor(atX(x, 0.6))
  dusk(d.pixels, to, light, { x0: 0, y0: 0, x1: PAPER.w, y1: PAPER.h })
  expect(light[i(9)]).toBe(0)
  expect(light[i(-5)]).toBeGreaterThan(0.5)
  expect(to[4 * i(9)]).toBeLessThan(d.pixels[4 * i(9)] * 0.5)
  expect(to[4 * i(-5)]).toBeGreaterThan(d.pixels[4 * i(-5)] * 0.7)
})

it('what stands in the water comes back to land with one click', () => {
  const h = page(land, box('a', [20, 0], [2, 2, 2]), box('b', [0, 0], [2, 2, 2]), box('c', [0, 22], [2, 2, 2]))
  expect(h.drawing.problems).toHaveLength(2)
  expect(h.ashore()).toBe(2)
  expect(h.drawing.problems).toEqual([])
  expect(h.plan.blocks[2].at).toEqual([0, 0])
  h.undo()
  expect(h.plan.blocks[1].at).toEqual([20, 0])
})
