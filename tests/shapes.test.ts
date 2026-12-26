import { describe, expect, it } from 'vitest'
import { atX, atY } from '../src/blocks/draw/space.ts'
import { Hands } from '../src/blocks/hands.ts'
import { apart, together } from '../src/blocks/pencil/shapes.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'

const shape = (kind: string, at: [number, number], size: [number, number, number], more: Partial<Block> = {}): Block => ({ kind: 'model', at, ...more, parts: [{ shape: kind, at: [0, 0, 0], size, color: 'gold' }] })
/** a lawn, a stage on it that's higher, and a box on the stage */
const PLAN: Plan = { id: 't', name: 'T', blocks: [{ kind: 'land', round: [0, 0, 20, 16], h: 4 }, { kind: 'plaza', box: [-12, -5, -2, 5], h: 6 }, shape('box', [-7, 0], [4, 4, 5]), shape('tube', [8, 6], [1, 1, 2])] }
const table = (plan = PLAN) => {
  const h = new Hands(plan)
  h.pencil = true
  return h
}
const at = (x: number, y: number, z: number): [number, number] => [atX(x, y), atY(x, y, z)]
/** pulls a shape so that its foot goes from one spot to another */
function drag(h: Hands, i: number, to: [number, number, number]) {
  const b = h.plan.blocks[i], z = h.heightOf(i), from = at(...b.at!, z + 1), end = at(to[0], to[1], to[2] + 1)
  h.choose([i])
  h.down(...from)
  for (const t of [0.3, 0.6, 0.9, 1]) h.move(from[0] + (end[0] - from[0]) * t, from[1] + (end[1] - from[1]) * t)
  h.up()
  return h.plan.blocks[i]
}

describe('shapes in the air', () => {
  it('a shape from the lawn comes down on top of a box', () => {
    const h = table(), b = drag(h, 3, [-7, 0, 11])
    expect(b.at).toEqual([-7, 0])
    expect(h.heightOf(3)).toBeCloseTo(11, 1)
    expect(h.landing()).toBeNull()
  })

  it('one that hangs in the air does the same, whatever floor it was over', () => {
    const h = table({ ...PLAN, blocks: [...PLAN.blocks.slice(0, 3), { ...PLAN.blocks[3], z: 14 }] }), b = drag(h, 3, [-7, 0, 11])
    expect(b.at).toEqual([-7, 0])
    expect(h.heightOf(3)).toBeCloseTo(11, 1)
  })

  it('a ring shows where it would land, and pulling the ring keeps it as high as it is', () => {
    const h = table({ ...PLAN, blocks: [...PLAN.blocks.slice(0, 3), { ...PLAN.blocks[3], z: 14 }] })
    h.choose([3])
    expect(h.landing()).toMatchObject({ x: 8, y: 6, h: 4 })
    const foot = h.handles().find((k) => k.id === 'gfoot')!, to = at(-11, 3, 6)
    h.grab(foot, foot.x, foot.y)
    h.move(...to)
    h.up()
    expect(h.plan.blocks[3].at).toEqual([-11, 3])
    expect(h.heightOf(3)).toBe(14)
    expect(h.landing()!.h).toBe(6)
  })

  it('shapes that touch become one thing, and nothing moves', () => {
    const h = table()
    drag(h, 3, [-7, 0, 11])
    expect(h.touching()).toEqual([2, 3])
    const before = Uint8ClampedArray.from(h.drawing.draw(h.plan).pixels)
    h.groupTouching()
    expect(h.plan.blocks.length).toBe(4)
    expect(h.group).toBe('g1')
    h.finish()
    let other = 0
    for (let i = 0; i < before.length; i += 4) if (before[i] !== h.drawing.pixels[i] || before[i + 1] !== h.drawing.pixels[i + 1]) other++
    expect(other).toBeLessThan(40)
    h.undo()
    expect(h.plan.groups).toBe(undefined)
  })

  it('a thing that was lifted up stays there when it becomes part of another one', () => {
    const one = together([shape('dome', [0, 0], [6, 6, 4], { on: 8 }), shape('tube', [0, 0], [1, 1, 2], { z: 17 })], [13, 17], 'roof')
    expect(one).toMatchObject({ on: 8, at: [0, 0] })
    expect(one.parts!.map((p) => p.at![2])).toEqual([0, 4])
    expect(apart(one, 13).map((b) => b.z)).toEqual([13, 17])
  })
})

it('a pulled box takes everything inside it, fences and painted squares too', () => {
  const h = new Hands({ id: 'a', name: 'a', blocks: [
    { kind: 'land', round: [0, 0, 16], h: 2 }, { kind: 'patch', box: [-2, -2, 1, 1], color: 'dark' }, { kind: 'patch', box: [4, 4, 14, 9], color: 'dark' },
    { kind: 'fence', along: [[-4, 3], [2, 3]] }, { kind: 'fence', along: [[-4, -4], [14, -4]] }, { kind: 'tree', at: [0, 0] }, { kind: 'lamp', at: [12, 0] },
  ] })
  expect(h.inBox([612, 380], [436, 540])).toEqual([1, 3, 5])
  expect(h.inBox([0, 0], [1048, 960])).toHaveLength(7)
})
