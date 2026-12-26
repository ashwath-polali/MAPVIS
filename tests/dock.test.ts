import { expect, it } from 'vitest'
import { Hands } from '../src/blocks/hands.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { Walk } from '../src/blocks/walk/walk.ts'

const LAND: [number, number][] = [[10, -10], [18.75, 1.25], [22.25, 12.25], [20, 20], [12.25, 22.25], [1.25, 18.75], [-10, 10], [-18.75, -1.25], [-22.25, -12.25], [-20, -20], [-12.25, -22.25], [-1.25, -18.75]]
const plan = (): Plan => ({ id: 'a', name: 'a', blocks: [{ kind: 'land', shape: LAND, h: 2 }], spots: { host: [12, 8] } })
const px = (x: number, y: number, h = 0): [number, number] => [524 + (x - y) * 8, 480 + ((x + y) * 8) / 2 - h * 8]
/** somebody holds something new and comes from up left, in so many steps of the mouse */
function drop(b: Block, at: [number, number], steps: number): Hands {
  const h = new Hands(plan()), [x, y] = at
  h.pencil = true
  h.carry([b], '')
  for (let i = 1; i <= steps; i++) h.move(x - 40 * (1 - i / steps), y - 30 * (1 - i / steps)), h.done()
  h.up()
  h.done()
  return h
}

it('a dock lies at the same place however the mouse got there, and Thor gets from it to the host', () => {
  for (const at of [px(20, 6), px(21, 4), px(19, 19), px(4, 21)]) {
    const all = [1, 2, 3, 5, 9].map((n) => drop({ kind: 'dock', from: [-3.5, 0], to: [3.5, 0] }, at, n)), where = all.map((h) => h.plan.blocks.filter((b) => b.kind === 'dock').map((b) => `${b.from} ${b.to}`).join())
    expect(new Set(where).size, where.join(' | ')).toBe(1)
    expect(new Walk(all[4].drawing).goals.map((g) => [g.name, g.ok])).toEqual([['host', true]])
  }
})
