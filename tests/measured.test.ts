import { expect, it } from 'vitest'
import { Drawing } from '../src/blocks/drawing.ts'
import { hintsFor } from '../src/blocks/hints/hints.ts'
import { measured } from '../src/blocks/measured.ts'
import type { Block } from '../src/blocks/plan.ts'
import { cornersOf, middleOf } from '../src/blocks/turn.ts'
import { Walk } from '../src/blocks/walk/walk.ts'

it('a knob says how big the thing is right now', () => {
  const tube: Block = { kind: 'model', at: [0, 0], parts: [{ shape: 'tube', at: [0, 0, 0], size: [2, 3, 4.25], turn: 45 }] }
  expect(['gx', 'gy', 'gz', 'gturn', 'gtilt', 'glift'].map((id) => measured(tube, id, 2.5))).toEqual(['2', '3', '4.25', '45', '0', '2.5'])
  expect(measured({ kind: 'plaza', box: [-4, -3, 8, 3], h: 2 }, 'c1', 2)).toBe('12 by 6')
  expect(measured({ kind: 'land', round: [0, 0, 5], h: 2 }, 'rx', 2)).toBe('10 by 10')
  expect(measured({ kind: 'house', at: [0, 0] }, 'sx1', 2)).toBe('6 by 5')
  expect(measured({ kind: 'dock', from: [0, 0], to: [3, 4] }, 'to', 1)).toBe('5')
})

it('every block has its corners, and the middle lies between them', () => {
  expect(cornersOf({ kind: 'patch', box: [1, 2, 5, 4], color: 'dark' })).toEqual([[1, 2], [5, 2], [5, 4], [1, 4]])
  expect(cornersOf({ kind: 'beach' })).toEqual([])
  expect(middleOf({ kind: 'land', round: [3, 4, 5, 2] })).toEqual([3, 4])
  expect(middleOf({ kind: 'beach' })).toEqual([0, 0])
})

it('a board at the edge says that it needs floor in front of it', () => {
  const d = new Drawing(), says = (x: number) => {
    d.draw({ id: 'a', name: 'a', blocks: [{ kind: 'quay', box: [-8, -8, 8, 8], h: 1.5 }, { kind: 'dock', from: [0, 8.5], to: [0, 15] }, { kind: 'board', at: [x, 0] }] })
    return hintsFor(d, new Walk(d)).find((h) => h.id === 'board')
  }
  expect(says(7.5)).toMatchObject({ text: "Thor can't get to the board.", more: 'There is no floor in front of it, so move it further in.' })
  expect(says(3)).toBeUndefined()
})

it('Thor walks over a wide rim', () => {
  const d = new Drawing(), gets = (rim: number) => {
    d.draw({ id: 'a', name: 'a', blocks: [{ kind: 'quay', box: [-10, -10, 10, 10], h: 2, rim }, { kind: 'dock', from: [9.5, 0], to: [16.5, 0] }], spots: { host: [0, 0] } })
    return new Walk(d).goals.find((g) => g.name === 'host')?.ok
  }
  expect([0.3, 0.6, 1.8, 3].map(gets)).toEqual([true, true, true, true])
})
