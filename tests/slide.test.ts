import { describe, expect, it } from 'vitest'
import { atX, atY } from '../src/blocks/draw/space.ts'
import { Hands } from '../src/blocks/hands.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'

const box = (at: [number, number], size: [number, number, number], more: Partial<Block> = {}): Block => ({ kind: 'model', at, parts: [{ shape: 'box', at: [0, 0, 0], size, color: 'grey' }], ...more })
const table = (...blocks: Block[]) => {
  const h = new Hands({ id: 'a', name: 'a', blocks: [{ kind: 'land', round: [0, 0, 18], h: 2 }, ...blocks] } as Plan)
  h.pencil = true
  return h
}
/** pulls a block some pixels over the screen, the way the mouse does it */
function pull(h: Hands, i: number, right: number, down: number) {
  const b = h.plan.blocks[i], p = h.drawing.sheet.who.findIndex((w) => w === h.drawing.blocks[i].who), x = p % 1048, y = Math.floor(p / 1048)
  h.choose([i])
  h.down(x, y)
  for (let k = 1; k <= 6; k++) h.move(x + (right * k) / 6, y + (down * k) / 6)
  h.up()
  return { was: b.at!, is: h.plan.blocks[i].at!, high: h.heightOf(i) }
}

describe('a thing that somebody pulls', () => {
  it('goes along behind the board in front of it and never jumps onto that', () => {
    const { is, high } = pull(table(box([-2, -2], [12, 12, 14]), { kind: 'board', at: [2, 2] }), 1, 16, 0)
    expect(is).toEqual([-1, -3])
    expect(high).toBe(2)
  })

  it('goes along behind a hill on its own floor', () => {
    const h = table({ kind: 'hill', box: [-2, -2, 6, 6], h: 7 }, { kind: 'house', at: [-5, -5] }), { is, high } = pull(h, 2, 16, 0)
    expect(is).toEqual([-4, -6])
    expect(high).toBe(2)
  })

  it('stands on the ground when a bush or a lamp is there', () => {
    const h = table(box([8, -8], [3.5, 3.5, 3.5]), { kind: 'bush', at: [-6, 6] }), to = [atX(-6, 6) - atX(8, -8), atY(-6, 6, 2.6) - atY(8, -8, 2)]
    expect(pull(h, 1, to[0], to[1]).high).toBe(2)
  })

  it('stands on a table when it is not much bigger than that', () => {
    const h = table(box([8, -8], [1, 1, 1]), { kind: 'table', at: [-6, 6] }), to = [atX(-6, 6) - atX(8, -8), atY(-6, 6, 3.2) - atY(8, -8, 2)]
    expect(pull(h, 1, to[0], to[1]).high).toBeCloseTo(3.2, 1)
  })

  it('a roof still finds the thin post under it', () => {
    const h = table(box([8, -8], [6, 6, 1]), box([-6, 6], [0.4, 0.4, 5])), to = [atX(-6, 6) - atX(8, -8), atY(-6, 6, 7) - atY(8, -8, 2)]
    expect(pull(h, 1, to[0], to[1]).high).toBeCloseTo(7, 1)
  })
})
