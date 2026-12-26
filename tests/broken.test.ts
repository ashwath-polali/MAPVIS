import { expect, it } from 'vitest'
import { Drawing } from '../src/blocks/drawing.ts'
import { read, sorry } from '../src/blocks/file.ts'
import type { Block } from '../src/blocks/plan.ts'

const LAND: Block = { kind: 'land', h: 2, shape: [[-9, -9], [9, -9], [9, 9], [-9, 9]] }, file = (...blocks: unknown[]) => JSON.stringify({ id: 'a', name: 'a', blocks: [LAND, ...blocks] })

it('a block nobody could draw stays out, and everything else is there', () => {
  for (const b of [null, { kind: 'castle' }, { kind: 'land', h: 2, shape: [] }, { kind: 'house', at: ['a', 0] }, { kind: 'dock', from: [9], to: [15, 0] }, { kind: 'path', along: [[0, 0]] }, { kind: 'model', at: [0, 0], parts: [{ box: [0, 0, 0, 1] }] }]) {
    const lost: string[] = []
    expect(read(file(b, { kind: 'tree', at: [0, 0] }), lost).blocks.map((q) => q.kind), JSON.stringify(b)).toEqual(['land', 'tree'])
    expect(lost).toHaveLength(1)
  }
})

it('a number that is too big or no number is left to the page', () => {
  expect(read(file({ kind: 'house', name: 'the barn', at: [0, 0], size: [1e9, 4], rise: 'x' })).blocks[1]).toEqual({ kind: 'house', name: 'the barn', at: [0, 0] })
  expect(read(file({ kind: 'model', at: [0, 0], parts: [{ box: [0, 0, 0, 1] }, { box: [0, 0, 0, 1, 1, 1] }] })).blocks[1].parts).toHaveLength(1)
})

it('the sentence says what is missing', () => {
  expect(sorry([])).toBe('')
  expect(sorry(['barn'])).toBe("The barn in this file is broken, so it isn't here.")
  expect(sorry(['barn', 'pot', 'tree'])).toBe("The barn and 2 more things in this file are broken, so they aren't here.")
})

it('what the page writes itself always comes in again', () => {
  const horn = { kind: 'model', name: 'horn', at: [0, 0], turn: 30, parts: [{ shape: 'cone', at: [0, 0, 1], size: [2, 2, 3], turn: 200, tilt: -35, top: 0.2, color: '#ff8800' }] }
  expect(read(file(horn)).blocks[1]).toEqual(horn)
})

it('a wrong color takes only its own block away', () => {
  const d = new Drawing()
  d.draw(read(file({ kind: 'hill', h: 5, shape: [[-4, -4], [4, -4], [4, 4], [-4, 4]], rock: 'nothing' }, { kind: 'house', at: [0, 6], color: 50 }, { kind: 'tree', at: [-6, 0] })))
  expect(d.floor(0, 0)).toBe(2)
  expect(d.pieces.some((p) => p.b.kind === 'tree')).toBe(true)
  expect(d.problems.map((p) => p.who)).toEqual([d.blocks[1].who, d.blocks[2].who])
})
