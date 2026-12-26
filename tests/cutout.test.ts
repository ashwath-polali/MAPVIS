import { describe, expect, it } from 'vitest'
import { cleanSheet, cutout, recut, uncut } from '../src/blocks/cutout.ts'
import { Drawing } from '../src/blocks/drawing.ts'
import { read, write } from '../src/blocks/file.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'

const LAND: Block = { kind: 'land', name: 'land', box: [-12, -12, 12, 12], h: 2 }
const planOf = (...blocks: Block[]): Plan => ({ id: 'test', name: 'Test', rocks: false, beach: false, blocks: [LAND, ...blocks] })
/** a sheet with boxes on it: left, top, right, bottom, color */
const sheet = (...boxes: number[][]) => { const s = cleanSheet(); for (const [x0, y0, x1, y1, c] of boxes) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) s.cells[y * s.w + x] = c; return s }
const COLORS = ['#ff0000', '#00ff00']

describe('a picture somebody draws himself', () => {
  it('stands on the ground as big as it was drawn', () => {
    const s = sheet([30, 20, 46, 36, 1]), b = cutout(s.cells, s.w, s.h, COLORS, [3, 1], 'sign')!
    expect(b).toMatchObject({ kind: 'model', name: 'sign', at: [3, 1] })
    expect(b.parts).toHaveLength(1)
    expect(b.parts![0].size![0]).toBeCloseTo(2, 5)
    expect(b.parts![0].size![2]).toBeCloseTo(2, 5)
    expect(b.parts![0].at![2]).toBeCloseTo(0, 5)
    const d = new Drawing().draw(planOf(b)), all = [...Array(d.pixels.length / 4).keys()].filter((i) => d.pixels[4 * i] > 90 && d.pixels[4 * i] > 3 * d.pixels[4 * i + 1])
    expect(all.length).toBeGreaterThan(150)
  })
  it('is nothing when nobody drew', () => {
    const s = cleanSheet()
    expect(cutout(s.cells, s.w, s.h, [], [0, 0])).toBeNull()
  })
  it('keeps pieces that float next to each other where they were', () => {
    const s = sheet([10, 10, 20, 20, 1], [40, 40, 50, 50, 2]), b = cutout(s.cells, s.w, s.h, COLORS, [0, 0])!
    expect(b.parts).toHaveLength(2)
    expect(Math.hypot(b.parts![0].at![0] - b.parts![1].at![0], b.parts![0].at![1] - b.parts![1].at![1])).toBeCloseTo(30 / 8, 3)
    expect(Math.abs(b.parts![0].at![2] - b.parts![1].at![2])).toBeCloseTo(30 / 8, 5)
  })
  it('lies on the sheet again the way it was drawn, also after it was saved', () => {
    const s = sheet([10, 10, 20, 20, 1], [40, 40, 50, 50, 2]), b = cutout(s.cells, s.w, s.h, COLORS, [2, 2], 'x')!
    const kept = read(write(planOf(b))).blocks[1], back = uncut(kept)!
    const count = (cells: ArrayLike<number>) => Array.from(cells).filter(Boolean).length
    expect(count(back.cells)).toBe(200)
    const again = recut(kept, back.cells, back.w, back.h, back.colors)!
    again.parts!.forEach((p, i) => { for (const k of [0, 1, 2]) { expect(p.at![k]).toBeCloseTo(kept.parts![i].at![k], 1); expect(p.size![k]).toBeCloseTo(kept.parts![i].size![k], 1) } })
    expect(again).toMatchObject({ name: 'x', at: [2, 2] })
  })
  it('leaves everything else alone', () => {
    expect(uncut({ kind: 'model', name: 'box', at: [0, 0], parts: [{ shape: 'box', at: [0, 0, 0], size: [2, 2, 2], color: 'red' }] } as Block)).toBeNull()
    expect(uncut(LAND)).toBeNull()
  })
})
