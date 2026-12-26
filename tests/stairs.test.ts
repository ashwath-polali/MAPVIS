import { describe, expect, it } from 'vitest'
import { stairFloors } from '../src/blocks/draw/joins.ts'
import { atX, atY } from '../src/blocks/draw/space.ts'
import type { Line } from '../src/blocks/draw/lines.ts'
import { Hands } from '../src/blocks/hands.ts'
import { drawLink, drawWay } from '../src/blocks/pencil/way.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'

const LAND: Block = { kind: 'land', round: [0, 0, 17], h: 2 }, STAIRS: Block = { kind: 'stairs', from: [-1.5, 0], to: [1.5, 0], wide: 3 }
const HILLS: [string, Partial<Block>][] = [['with a cliff', {}], ['with soft sides', { side: 'soft' }], ['that is round', { side: 'round' }]]
const hill = (more: Partial<Block> = {}): Block => ({ kind: 'hill', shape: [[-12, -9], [-7, -12], [-1, -10], [1, -5], [-2, 0], [-8, 1], [-12, -3]], h: 6, ...more })
const start = (...blocks: Block[]) => { const h = new Hands({ id: 'a', name: 'a', blocks: [LAND, ...blocks] } as Plan); h.pencil = true; return h }
const px = (x: number, y: number, h: number): [number, number] => [atX(x, y), atY(x, y, h)]
const stairs = (h: Hands) => h.plan.blocks.find((b) => b.kind === 'stairs')!
/** both ends of the stairs are where they have to be, and nothing is wrong with them */
const lean = (h: Hands) => {
  const { from, to } = stairs(h) as { from: [number, number]; to: [number, number] }
  expect(stairFloors({ kind: 'stairs', from, to }, h.drawing.floor)).toEqual({ up: 6, low: 2 })
  expect(h.drawing.problems.map((p) => p.text)).toEqual([])
  expect(h.plan.blocks[1].walk).toBe(true)
}

describe('stairs lean on a hill by themselves', () => {
  it.each(HILLS)('one %s, clicked in front of it', (_, more) => {
    const h = start(hill(more))
    h.put([STAIRS], ...px(-5, 4, 2))
    lean(h)
  })

  it('also when somebody clicks on top of the hill', () => {
    const h = start(hill())
    h.put([STAIRS], ...px(-5, -4, 6))
    lean(h)
    const { from, to } = stairs(h) as { from: [number, number]; to: [number, number] }
    // on a side that nobody has to walk round the hill to see
    expect(to[0] - from[0] + to[1] - from[1]).toBeGreaterThan(0)
  })

  it('and when a long hill hides half of the land', () => {
    const h = start(hill())
    h.put([STAIRS], ...px(3, -5, 2))
    lean(h)
  })

  it('one step, and the way back is one step too', () => {
    const h = start(hill()), before = h.plan
    h.put([STAIRS], ...px(-5, 4, 2))
    h.undo()
    expect(h.plan.blocks).toEqual(before.blocks)
  })

  it('and say what is missing where there is no hill', () => {
    const h = start()
    h.put([STAIRS], ...px(0, 0, 2))
    expect(h.drawing.problems.map((p) => p.text)).toEqual(['The stairs lead nowhere. Put them next to a hill.'])
  })
})

describe('stairs that somebody pulls', () => {
  const pull = (h: Hands, a: [number, number], z: [number, number]) => { const line: Line = Array.from({ length: 20 }, (_, i) => [a[0] + ((z[0] - a[0]) * i) / 19, a[1] + ((z[1] - a[1]) * i) / 19]); h.make(drawLink(h.drawing, { line, pen: 'free' }, STAIRS)) }

  it.each([['up', true], ['down', false]] as const)('go %s, and it does not matter where he starts', (_, up) => {
    const h = start(hill()), low = px(-5, 7, 2), high = px(-5, -3, 6)
    pull(h, ...(up ? [low, high] : [high, low]) as [[number, number], [number, number]])
    lean(h)
  })

  it('lean on the hill too when both ends are in front of it', () => {
    const h = start(hill())
    pull(h, px(-6, 3, 2), px(-3, 5, 2))
    lean(h)
  })

  it('turn around when somebody pulls one end over to the other side', () => {
    const h = start(hill())
    h.put([STAIRS], ...px(-5, 4, 2))
    const i = h.plan.blocks.findIndex((b) => b.kind === 'stairs')
    h.choose([i])
    const k = h.handles().find((q) => q.id === 'from')!, to = stairs(h).to as [number, number]
    h.grab(k, k.x, k.y)
    h.move(...px(to[0], to[1] + 3, 2))
    h.up()
    lean(h)
  })
})

it('a path up a hill still makes its own stairs', () => {
  const h = start(hill()), a = px(-3, 9, 2), z = px(-6, -5, 6), line: Line = Array.from({ length: 40 }, (_, i) => [a[0] + ((z[0] - a[0]) * i) / 39, a[1] + ((z[1] - a[1]) * i) / 39])
  h.make(drawWay(h.drawing, { line, pen: 'free' }, { wide: 2 })!)
  lean(h)
})
