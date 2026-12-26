import { expect, it } from 'vitest'
import { Drawing } from '../src/blocks/drawing.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { handOver } from '../src/finish/hand.ts'
import { hung, shaded } from '../src/page/Hangs.tsx'

const cloth = { kind: 'model', name: 'curtain', at: [0, 0], parts: [{ shape: 'box', at: [0, 0, 3], size: [6, 0.4, 5], color: 'red' }] } as Block
const plan = (b: Block) => ({ id: 'a', name: 'a', size: 'small', blocks: [{ kind: 'land', h: 2, box: [-10, -10, 10, 10] }, b] }) as Plan
const piece = (b: Block) => new Drawing().draw(plan(b)).pieces.find((q) => q.b.kind === 'model')!

it('what hangs never stops Thor, and he goes behind it where it hangs', () => {
  const low = { ...cloth, parts: [{ ...cloth.parts![0], at: [0, 0, 0.2] as [number, number, number] }] }, was = piece(low), now = piece(hung(low, true))
  expect(was.solid.length).toBeGreaterThan(0)
  expect(now.solid).toEqual([])
  // the ground under it, as wide as the cloth
  const xs = now.over.flat().map((p) => p[0]), ys = now.over.flat().map((p) => p[1])
  expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([-3, 3, -0.2, 0.2])
  // high up it's the same, and python hears about it
  expect(piece(hung(cloth, true)).over).toEqual(now.over)
  expect(Object.values(handOver(plan(hung(cloth, true)), null).over)).toHaveLength(1)
})
it('without a shadow there is none, and both go away again without a trace', () => {
  expect(piece(cloth).s.casts.length).toBeGreaterThan(0)
  expect(piece(shaded(cloth, false)).s.casts).toHaveLength(0)
  expect(shaded(shaded(cloth, false), true)).toEqual(cloth)
  expect(hung(hung(cloth, true), false)).toEqual(cloth)
  // every piece of it, the way the 13 islands say it
  expect(hung({ ...cloth, parts: [...cloth.parts!, ...cloth.parts!] }, true).parts!.every((p) => p.hangs)).toBe(true)
})
it('what goes over his head stops nobody and still hides him', () => {
  // a spine that somebody drew with Rope, high over the ground, and it doesn't hang
  const spine = { kind: 'model', name: 'spine', at: [0, 0], z: 2.6, parts: [{ shape: 'drawn', at: [0, 0, 0], size: [12, 2, 7], line: [[0, 0.8, 0.1], [0.5, 0.9, 0.1], [1, 0.8, 0.1]], color: 'cream' }] } as unknown as Block
  for (const b of [spine, cloth]) {
    const p = piece(b)
    expect(p.solid).toEqual([])
    expect(p.over).toHaveLength(1)
    const out = handOver(plan(b), null)
    expect([Object.keys(out.solid), Object.values(out.over).length]).toEqual([[], 1])
  }
  // a flat thing somebody walks over stays one
  expect(piece({ ...cloth, solid: false, parts: [{ ...cloth.parts![0], at: [0, 0, 0], size: [3, 3, 0.1] }] }).over).toEqual([])
})
it('a long thing that stands on one end has the ground under all of it too, and an arch only its feet', () => {
  const line = (at: [number, number][], size: [number, number, number]) => ({ kind: 'model', name: 'long', at: [0, 0], parts: [{ shape: 'rope', at: [0, 0, 0], size, line: at, color: 'cream' }] }) as unknown as Block
  const wide = (all: number[][][]) => { const x = all.flat().map((p) => p[0] - p[1]); return [Math.min(...x), Math.max(...x)] }
  const neck = piece(line([[0.05, 0.02], [0.1, 0.9], [0.95, 0.9]], [14, 1.4, 7]))
  expect(wide(neck.solid)[1]).toBeLessThan(-2)
  expect(wide(neck.over)[1]).toBeGreaterThan(5)
  expect(neck.over.length).toBeLessThan(6)
  expect(piece(line([[0.1, 0.02], [0.12, 0.9], [0.88, 0.9], [0.9, 0.02]], [9, 1.4, 7])).over).toEqual([])
})
