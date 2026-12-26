import { expect, it } from 'vitest'
import type { Pt } from '../src/blocks/draw/lines.ts'
import { atX, atY } from '../src/blocks/draw/space.ts'
import { Drawing } from '../src/blocks/drawing.ts'
import type { Block } from '../src/blocks/plan.ts'
import { Walk } from '../src/blocks/walk/walk.ts'

const LAND: Block = { kind: 'land', box: [-16, -10, 16, 10], h: 2 }, HIGH: Block = { kind: 'land', box: [-16, -10, -5, 10], h: 5 }, DOCK: Block = { kind: 'dock', from: [16, 0], to: [22, 0] }
const ramp = (part: object, walk = true): Block => ({ kind: 'model', at: [0, 0], name: 'ramp', walk, parts: [{ at: [0, 0, 0], color: 'cream', ...part }] }) as unknown as Block
const at = (x: number, y: number, h: number): Pt => [atX(x, y), atY(x, y, h)], TO = at(-10, 0, 5)
const goes = (b?: Block) => { const w = new Walk(new Drawing().draw({ id: 'r', name: 'r', blocks: [LAND, HIGH, DOCK, ...(b ? [b] : [])] })), end = w.way(at(10, 0, 2), TO).at(-1); return !!end && Math.hypot(end[0] - TO[0], end[1] - TO[1]) < 12 }

it('he walks up a ramp and a leaning board, as far as they are no wall', () => {
  expect(goes()).toBe(false)
  // the high end of a ramp is at -x, right at the edge of the high floor
  expect(goes(ramp({ shape: 'wedge', size: [10, 4, 3] }))).toBe(true)
  expect(goes(ramp({ shape: 'wedge', size: [10, 4, 3] }, false))).toBe(false)
  expect(goes(ramp({ shape: 'wedge', size: [10, 4, 3], turn: 180 }))).toBe(false)
  // too steep to walk on
  expect(goes(ramp({ shape: 'wedge', size: [2, 4, 3], at: [-4, 0, 0] }))).toBe(false)
})
