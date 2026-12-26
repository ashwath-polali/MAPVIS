import { describe, expect, it } from 'vitest'
import type { Line } from '../src/blocks/draw/lines.ts'
import { atX, atY } from '../src/blocks/draw/space.ts'
import { Hands } from '../src/blocks/hands.ts'
import type { Pen } from '../src/blocks/pencil/land.ts'
import { START, drawn } from '../src/page/tools.ts'
import type { Picked, Tool } from '../src/page/tools.ts'

const P = (x: number, y: number, h: number): [number, number] => [atX(x, y), atY(x, y, h)]
const oval = (cx: number, cy: number, r: number, h: number, back = false): Line => Array.from({ length: 50 }, (_, i) => ((back ? -i : i) / 50) * 6.283).map((a) => P(cx + r * Math.cos(a), cy + r * Math.sin(a), h))
const line = (h: number, ...p: [number, number][]): Line => p.slice(1).flatMap((q, i) => Array.from({ length: 12 }, (_, k) => P(p[i][0] + ((q[0] - p[i][0]) * k) / 11, p[i][1] + ((q[1] - p[i][1]) * k) / 11, h)))
// the first line of all becomes a whole island, so there's a small one in the sea already
const page = () => Object.assign(new Hands({ id: 'a', name: 'a', blocks: [{ kind: 'land', h: 1, box: [-34, -2, -31, 1] }] }), { pencil: true })
const draw = (h: Hands, tool: Tool, p: Line, more: Partial<Picked> = {}, cut = false) => {
  const made = drawn(h, { ...START, tool, ...more }, p, cut)
  if (made) h.make(made)
  return h.plan.blocks.slice(1).map((b) => b.kind).join(' ')
}

describe('a line comes out the same whichever way the hand goes', () => {
  for (const back of [false, true]) {
    const way = back ? 'to the left' : 'to the right'
    it(`land and a hill, ${way}`, () => {
      const h = page()
      expect(draw(h, 'land', oval(0, 0, 11, 2, back))).toBe('land')
      expect(draw(h, 'hill', oval(-4, -4, 4, 2, back))).toBe('land hill')
      expect(draw(h, 'land', oval(10, 0, 5, 2, back))).toBe('land hill')
      expect(draw(h, 'land', oval(0, 9, 3, 2, back), {}, true)).toBe('land hill')
    })
    it(`every kind of side, ${way}`, () => {
      for (const side of ['soft', 'round', 'wall'] as const) expect(draw(page(), 'land', oval(0, 0, 9, 2, back), { side: { land: side, hill: side } }), side).toBe(side === 'wall' ? 'quay' : 'land')
    })
    it(`a pool, ${way}`, () => {
      const h = page()
      draw(h, 'land', oval(0, 0, 11, 2))
      expect(draw(h, 'water', oval(2, 2, 3, 2, back))).toMatch(/pool|stream/)
    })
    it(`paint inside a line, ${way}`, () => {
      const h = page()
      draw(h, 'land', oval(0, 0, 11, 2))
      expect(draw(h, 'path', oval(2, 2, 3, 2, back), { fill: true })).toBe('land patch')
    })
  }
})

it('a dot is not land', () => expect(draw(page(), 'land', oval(0, 0, 0.4, 2))).toBe(''))

it('a box and an oval from corner to corner, from every corner', () => {
  for (const pen of ['square', 'circle'] as Pen[])
    for (const [a, z] of [[-6, 6], [6, -6]]) expect(draw(page(), 'land', [P(a, a, 2), P(0, 0, 2), P(z, z, 2)], { pen })).toBe('land')
})

it('a path that ends on the ocean gets its dock, and one over a hill gets stairs', () => {
  const h = page()
  draw(h, 'land', oval(0, 0, 11, 2))
  draw(h, 'hill', oval(-5, 0, 4, 2))
  const all = draw(h, 'path', [...line(6, [-5, 0], [-2, 0]), ...line(2, [1, 1], [6, 1], [11, 1]), ...line(0, [13, 1], [20, 1])])
  expect(all).toContain('stairs')
  expect(all).toContain('dock')
  h.finish()
  expect(h.drawing.problems).toEqual([])
})
