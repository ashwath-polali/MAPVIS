import { describe, expect, it } from 'vitest'
import { Hands } from '../src/blocks/hands.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'

const shape: [number, number][] = [[-12, -10], [0, -14], [12, -10], [14, 0], [12, 11], [0, 14], [-12, 10], [-14, 0]]
const plan = (...more: Block[]): Plan => ({ id: 'c', name: 'c', spots: { host: [4, 4], game: { at: [30, 0], label: 'Far' } }, blocks: [{ kind: 'land', shape, h: 2 }, ...more] })
const hands = (...more: Block[]) => { const h = new Hands(plan(...more)); h.pencil = true; return h }
/** pulls the lower right corner so that everything gets k times as wide and tall on the screen */
const pull = (h: Hands, k: number) => {
  const all = h.handles().filter((q) => q.look === 'size'), [a, z] = [all.find((q) => q.id === 'k0')!, all.find((q) => q.id === 'k2')!]
  h.grab(z, z.x, z.y)
  h.move(a.x + (z.x - a.x) * k, a.y + (z.y - a.y) * k)
  const times = h.sizing
  h.up()
  return times
}
const wide = (b: Block) => Math.max(...b.shape!.map((p) => p[0])) - Math.min(...b.shape!.map((p) => p[0]))

describe('the corners of chosen things', () => {
  it('make drawn land smaller, and what stands on it goes along', () => {
    const tree: Block = { kind: 'tree', at: [6, -6], h: 5 }, hill: Block = { kind: 'hill', round: [-5, -5, 3], h: 6 }, h = hands(hill, tree), was = h.plan
    h.choose([0])
    expect(h.handles().map((q) => q.id)).toEqual(['tall', 'k0', 'k1', 'k2', 'k3'])
    expect(pull(h, 0.5)).toBeCloseTo(0.5, 1)
    const [land, up, green] = h.plan.blocks
    expect(wide(land)).toBeCloseTo(14, 0)
    expect(land.h).toBe(2)
    // the tree is as tall as before and stands as far from the middle as the land is smaller now
    expect(green.h).toBe(5)
    expect(Math.hypot(green.at![0] - (up.round as number[])[0], green.at![1] - (up.round as number[])[1])).toBeCloseTo(Math.hypot(11, 1) / 2, 0)
    expect(h.drawing.problems).toEqual([])
    // and the host, but not somebody who stands somewhere else
    expect(h.drawing.floor(...(h.plan.spots!.host as [number, number]))).toBe(2)
    expect(h.plan.spots!.game).toBe(was.spots!.game)
    h.undo()
    expect(h.plan).toBe(was)
  })
  it('make shapes and trees bigger in every way when there is no land with them', () => {
    const h = hands({ kind: 'tree', at: [2, 2], h: 4, wide: 2 }, { kind: 'model', at: [5, 5], parts: [{ shape: 'box', at: [0, 0, 0], size: [2, 2, 3] }] })
    h.choose([1, 2])
    expect(pull(h, 1.5)).toBeCloseTo(1.5, 1)
    expect(h.plan.blocks[1]).toMatchObject({ h: 6, wide: 3 })
    expect(h.plan.blocks[2].parts![0].size).toEqual([3, 3, 4.5])
    expect(h.plan.blocks[0]).toBe(h.past.before[0].blocks[0])
  })
  it('are not there for a single thing, it has knobs of its own', () => {
    const h = hands({ kind: 'tree', at: [2, 2] })
    h.choose([1])
    expect(h.handles().some((q) => q.look === 'size')).toBe(false)
  })
})

describe('the places of the game', () => {
  it('go along when somebody moves the land under them', () => {
    const h = hands()
    h.choose([0])
    h.down(524, 480)
    h.move(524 + 40, 480)
    h.up()
    expect(h.plan.spots!.host).toEqual([4 + 2.5, 4 - 2.5])
    expect(h.plan.spots!.game).toEqual({ at: [30, 0], label: 'Far' })
    h.nudge(1, 0)
    expect(h.plan.spots!.host).toEqual([7, 1])
  })
})
