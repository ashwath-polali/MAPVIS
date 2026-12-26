import { describe, expect, it } from 'vitest'
import { atX, atY } from '../src/blocks/draw/space.ts'
import { colorsOf } from '../src/blocks/dyes.ts'
import { Hands } from '../src/blocks/hands.ts'
import type { Block } from '../src/blocks/plan.ts'

const pawn: Block = { kind: 'model', name: 'pawn', at: [0, 0], parts: [{ shape: 'tube', at: [0, 0, 0], size: [2, 2, 1], color: 'cream' }, { shape: 'ball', at: [0, 0, 1], size: [1.5, 1.5, 1.5], color: 'gold' }] }
const start = (...more: Block[]) => new Hands({ id: 'a', name: 'a', blocks: [{ kind: 'land', box: [-20, -20, 20, 20], h: 2 }, pawn, ...more] })
const drag = (h: Hands, from: [number, number], to: [number, number]) => {
  h.down(atX(...from), atY(...from, 2.6))
  h.move(atX(...to), atY(...to, 2.6))
  h.up()
}
const all = (h: Hands) => h.plan.blocks.slice(1).map((b) => [b.name, ...b.at!])

describe('copies', () => {
  it('go on the way somebody moved the last one', () => {
    const h = start()
    h.choose([1])
    h.copy(), h.paste()
    expect(all(h)[1]).toEqual(['pawn 2', 2, 0])
    drag(h, [2, 0], [0, 3])
    h.copy(), h.paste()
    h.copy(), h.paste()
    expect(all(h)).toEqual([['pawn', 0, 0], ['pawn 2', 0, 3], ['pawn 3', 0, 6], ['pawn 4', 0, 9]])
  })
  it('climb like steps when they hang in the air', () => {
    const h = start({ ...pawn, name: 'step', at: [5, 0] })
    h.choose([2])
    h.copy(), h.paste()
    h.nudge(1, -1, 0)
    h.nudge(0, 0, 1)
    h.copy(), h.paste()
    h.copy(), h.paste()
    expect(h.plan.blocks.slice(-3).map((b) => [...b.at!, b.on])).toEqual([[7, -1, 1], [9, -2, 2], [11, -3, 3]])
  })
  it('of something else start right next to it again', () => {
    const h = start({ ...pawn, name: 'rook', at: [8, 8] })
    h.choose([1])
    h.copy(), h.paste()
    drag(h, [2, 0], [0, 5])
    h.choose([2])
    h.copy(), h.paste()
    expect(h.plan.blocks.slice(-1)[0].at).toEqual([10, 8])
  })
  it('have names of their own, also when there are many at once', () => {
    const h = start({ ...pawn, name: 'pawn 2', at: [4, 0] })
    h.choose([1, 2])
    h.copy(), h.paste()
    expect(new Set(h.plan.blocks.map((b) => b.name)).size).toBe(h.plan.blocks.length)
  })
})

describe('one color for many things', () => {
  it('changes everywhere it is, and nothing else', () => {
    const h = start({ ...pawn, at: [5, 5] }, { kind: 'flag', at: [9, 0], color: 'red' })
    h.choose([1, 2])
    expect(colorsOf(h.chosen.map((i) => h.plan.blocks[i]))).toEqual(['cream', 'gold'])
    h.dye('cream', 'dark')
    expect(h.plan.blocks.slice(1, 3).map((b) => b.parts!.map((p) => p.color))).toEqual([['dark', 'gold'], ['dark', 'gold']])
    expect(h.plan.blocks[3].color).toBe('red')
    h.undo()
    expect(h.plan.blocks[1].parts![0].color).toBe('cream')
  })
  it('works for things that only have a usual color', () => {
    const h = start({ kind: 'flag', at: [5, 5] }, { kind: 'banner', at: [8, 5] })
    h.choose([2, 3])
    h.dye('red', 'blue')
    expect(h.plan.blocks.slice(2).map((b) => b.color)).toEqual(['blue', 'blue'])
  })
  it('of something big lie beside it, and somewhere else when that would be in the water', () => {
    const big = (at: [number, number]): Block => ({ kind: 'model', name: 'stand', at, parts: [{ shape: 'box', at: [0, 0, 0], size: [9, 6, 4] }] })
    const h = start(big([-12, 4]), big([15, 12]))
    h.choose([2]), h.copy(), h.paste()
    h.choose([3]), h.copy(), h.paste()
    expect(h.plan.blocks.slice(4).map((b) => b.at)).toEqual([[-3, 4], [15, 6]])
  })
  it('come down where the mouse is, also on top of something', () => {
    const h = start({ kind: 'model', name: 'box', at: [8, 8], parts: [{ shape: 'box', at: [0, 0, 0], size: [6, 6, 4] }] })
    h.choose([1]), h.copy()
    h.paste([atX(-10, 3), atY(-10, 3, 2)])
    h.paste([atX(8, 8), atY(8, 8, 6)])
    h.paste([atX(8, 8), atY(8, 8, 6)])
    expect(h.plan.blocks.slice(3).map((b) => [...b.at!, b.on ?? 0])).toEqual([[-10, 3, 0], [8, 8, 4], [10, 8, 4]])
  })
})
