import { beforeEach, describe, expect, it, vi } from 'vitest'
import { atX, atY } from '../src/blocks/draw/space.ts'
import { Hands } from '../src/blocks/hands.ts'
import { like, many } from '../src/blocks/pencil/brush.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { across } from '../src/blocks/sizes.ts'
import { NATURE } from '../src/blocks/start/nature.ts'

const PLAN = { id: 'a', name: 'a', size: 'small', blocks: [{ kind: 'land', h: 2, box: [-16, -16, 16, 16] }, { kind: 'model', name: 'tower', at: [8, -6], parts: [{ shape: 'box', at: [0, 0, 0], size: [8, 8, 6] }] }] } as unknown as Plan
const of = (name: string) => [NATURE.find((n) => n.name === name)!.block], look = { size: 1, wide: 5, many: 3 }
const sweep = (h: Hands, from: [number, number, number], to: [number, number, number]) => { for (let i = 0; i <= 12; i++) { const [x, y, z] = from.map((v, k) => v + ((to[k] - v) * i) / 12); h.move(atX(x, y), atY(x, y, z)) } h.up() }

// the same dice every time
beforeEach(() => { let n = 7; vi.spyOn(Math, 'random').mockImplementation(() => (n = (n * 16807) % 2147483647) / 2147483647) })

describe('the brush', () => {
  it('puts many of a thing where somebody drags, in one group and as one step', () => {
    const h = new Hands(PLAN)
    h.brush(of('Crystals'), 'Crystals', look)
    sweep(h, [-10, 4, 2], [4, 8, 2])
    const now = h.plan.blocks.slice(2), [id] = Object.keys(h.plan.groups ?? {})
    expect(now.length).toBeGreaterThan(6)
    expect(h.plan.groups![id]).toEqual({ name: 'Crystals', brushed: true })
    expect(now.every((b) => b.group === id && b.at![1] > -1 && b.at![1] < 13)).toBe(true)
    expect(new Set(now.map((b) => b.name)).size).toBe(now.length)
    // every one of them has its own size
    expect(new Set(now.map((b) => across(b).toFixed(2))).size).toBeGreaterThan(3)
    h.undo()
    expect(h.plan.blocks.length).toBe(2)
  })
  it('lands on top of a thing too, and never in the water', () => {
    const h = new Hands(PLAN)
    h.brush(of('Snow'), 'Snow', { ...look, wide: 3 })
    sweep(h, [6, -8, 8], [10, -4, 8])
    expect(h.plan.blocks.length).toBeGreaterThan(3)
    expect(h.plan.blocks.slice(2).filter((b) => b.on === 6).length).toBeGreaterThan(1)
    const n = h.plan.blocks.length
    h.brush(of('Snow'), 'Snow', look)
    sweep(h, [30, 4, 0], [36, 8, 0])
    expect(h.plan.blocks.length).toBe(n)
  })
  it('a brush for one puts exactly one where the mouse is', () => {
    const h = new Hands(PLAN)
    h.brush([{ kind: 'lamp', at: [0, 0] }], 'Lamp', { size: 1, wide: 0, many: 3 })
    h.move(atX(-6, 5), atY(-6, 5, 2))
    h.up()
    expect(h.plan.blocks.length).toBe(3)
    expect(h.plan.blocks[2].at!.map(Math.round)).toEqual([-6, 5])
  })
  it('takes away what a brush put there, and leaves the rest alone', () => {
    const h = new Hands(PLAN)
    h.make({ blocks: [...h.plan.blocks, { kind: 'bench', at: [-6, 6] }], made: [] })
    h.brush(of('Grass'), 'Grass', look)
    sweep(h, [-10, 6, 2], [4, 6, 2])
    expect(h.plan.blocks.length).toBeGreaterThan(8)
    h.brush(of('Moss'), 'Moss', { ...look, wide: 9 }, true)
    sweep(h, [-11, 6, 2], [6, 6, 2])
    expect(h.plan.blocks.map((b) => b.kind)).toEqual(['land', 'model', 'bench'])
    expect(h.plan.groups).toBeUndefined()
  })
  it('goes on with the same group next to where he stopped', () => {
    const h = new Hands(PLAN)
    for (const x of [-10, -6]) h.brush(of('Moss'), 'Moss', look), sweep(h, [x, 6, 2], [x + 3, 6, 2])
    expect(Object.keys(h.plan.groups!)).toHaveLength(1)
  })
  it('knows what belongs together', () => {
    expect([many('Bush'), many('Rock'), many('Grass'), many('Crystals')]).toEqual(['Bushes', 'Rocks', 'Grass', 'Crystals'])
    expect(like({ kind: 'tree', of: 'fir' } as Block, [{ kind: 'tree' }])).toBe(false)
  })
})
