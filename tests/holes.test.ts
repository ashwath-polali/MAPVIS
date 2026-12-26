import { describe, expect, it } from 'vitest'
import { PAPER, atX, atY } from '../src/blocks/draw/space.ts'
import { Hands } from '../src/blocks/hands.ts'
import { newHole } from '../src/blocks/pencil/holes.ts'
import { seenOf } from '../src/blocks/pencil/rest.ts'
import type { Block } from '../src/blocks/plan.ts'
import { drawn, START } from '../src/page/tools.ts'

const box = (name: string, at: [number, number], size: [number, number, number], more: object = {}) => ({ kind: 'model', name, at, parts: [{ shape: 'box', at: [0, 0, 0], size, color: '#d8c8a8' }], ...more }) as unknown as Block
const land = { kind: 'land', h: 6, box: [-14, -14, 14, 14] } as unknown as Block
const page = (...blocks: Block[]) => new Hands({ id: 'a', name: 'a', blocks })
const seen = (h: Hands, x: number, y: number, z: number) => { return h.drawing.sheet.near[Math.floor(atY(x, y, z)) * PAPER.w + Math.floor(atX(x, y))] }

describe('a hole', () => {
  it('goes through a wall, so what is behind it shows', () => {
    const wall = box('wall', [0, 0], [8, 0.6, 6]), h = page(land, wall), before = seen(h, 0, 0.3, 9)
    expect(before).toBeCloseTo(0.3 + 9, 0)
    const cut = page(land, wall, box('hole', [0, 0], [2, 3, 2], { hole: true, z: 8 }))
    expect(seen(cut, 0, 0.3, 9)).toBeLessThan(before - 1)
    expect(seen(cut, 3, 0.3, 9)).toBeCloseTo(3 + 0.3 + 9, 0)
  })
  it('in a cliff is a cave with a wall at the end, and in the ground a pit', () => {
    const cave = page(land, box('hole', [0, 14], [4, 6, 3], { hole: true, z: 1 }))
    expect(seen(cave, 0, 14, 2.5)).toBeLessThan(0 + 14 + 2.5 - 2)
    const pit = page(land, box('hole', [0, 0], [6, 6, 2.3], { hole: true, z: 4 }))
    expect(seen(pit, 0, 0, 6)).toBeLessThan(6 - 1)
  })
  it('in a group only goes through its group, and leaves what somebody puts into it', () => {
    const wall = box('wall', [0, 0], [8, 0.6, 6]), hole = box('hole', [0, 0], [2, 3, 2], { hole: true, z: 8, group: 'g' })
    expect(seen(page(land, wall, hole), 0, 0.3, 9)).toBeCloseTo(9.3, 0)
    const lamp = box('lamp', [0, 0], [0.8, 0.8, 0.8], { z: 8.4 })
    const h = page(land, wall, box('hole', [0, 0], [2, 3, 2], { hole: true, z: 8 }), lamp)
    expect(h.drawing.pieces.find((p) => p.b.name === 'lamp')!.whole).toBeUndefined()
    expect(h.drawing.pieces.find((p) => p.b.name === 'wall')!.whole).toBeDefined()
  })
  it('gets pulled open on a wall, turns with it and goes down to the floor like a door', () => {
    const h = page(land, box('wall', [0, 0], [8, 0.6, 6])), from: [number, number] = [atX(-1, 0.3), atY(-1, 0.3, 9.5)], to: [number, number] = [atX(1, 0.3), atY(1, 0.3, 6.3)]
    const b = newHole(seenOf(h.drawing), 'box', from)!(...to, false)
    expect(b).toMatchObject({ kind: 'model', hole: true, z: 6 })
    expect(b.at![0]).toBeCloseTo(0, 0)
    expect(b.parts![0].size![0]).toBeCloseTo(2, 0)
    expect(b.parts![0].size![2]).toBeCloseTo(3.5, 0)
  })
})

describe('the first line of an island', () => {
  it('comes out with a second floor, stairs and a dock, and the next ones are what they are', () => {
    const h = Object.assign(page(), { pencil: true }), ring = Array.from({ length: 50 }, (_, i): [number, number] => [atX(15 * Math.cos(i / 8), 13 * Math.sin(i / 8)), atY(15 * Math.cos(i / 8), 13 * Math.sin(i / 8), 0)])
    const made = drawn(h, { ...START, tool: 'land' }, ring, false)
    if (made) h.make(made)
    const kinds = h.plan.blocks.map((b) => b.kind)
    for (const k of ['land', 'hill', 'stairs', 'dock']) expect(kinds).toContain(k)
    expect(h.drawing.problems).toEqual([])
  })
})
