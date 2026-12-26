import { describe, expect, it } from 'vitest'
import { Drawing } from '../src/blocks/drawing.ts'
import { outlineOf } from '../src/blocks/draw/ground.ts'
import type { Pt } from '../src/blocks/draw/lines.ts'
import { atX, atY } from '../src/blocks/draw/space.ts'
import { boxed, oval } from '../src/blocks/pencil/between.ts'
import { newShape } from '../src/blocks/pencil/shapes.ts'

const MID: Pt = [524, 480], to = (dx: number, dy: number): [Pt, Pt] => [[MID[0] - dx / 2, MID[1] - dy / 2], [MID[0] + dx / 2, MID[1] + dy / 2]]
/** how wide and how high an outline is on the screen, and where its middle is */
const seen = (o: ReturnType<typeof oval>) => {
  const p = outlineOf({ kind: 'land', ...o! }, true), x = p.map((q) => atX(...q)), y = p.map((q) => atY(...q)), [x0, x1, y0, y1] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]
  return { w: x1 - x0, t: y1 - y0, x: (x0 + x1) / 2, y: (y0 + y1) / 2 }
}
const WAYS: [number, number][] = [[200, 100], [-200, 100], [200, -100], [160, 160], [300, 60], [90, 0], [0, 90], [120, 30], [-70, 140]]

describe('the round pen', () => {
  it('fills the box somebody pulls, whichever way', () => {
    for (const [dx, dy] of WAYS) {
      const { w, t, x, y } = seen(oval(...to(dx, dy), 0, 0.02)), W = Math.max(Math.abs(dx), Math.abs(dy)), T = Math.max(Math.abs(dy), Math.abs(dx) / 4)
      expect([dx, dy, Math.abs(w - W) < W * 0.05 + 2, Math.abs(t - T) < T * 0.12 + 2, Math.hypot(x - 524, y - 480) < 3]).toEqual([dx, dy, true, true, true])
    }
  })
  it('makes a real circle when it looks like one', () => {
    expect(oval(...to(200, 100), 0)!.round).toEqual([0, 0, 9])
    expect(oval(...to(200, 160), 0)!.shape).toHaveLength(12)
    expect(oval(...to(4, 3), 0)).toBe(null)
  })
})

describe('the square pen', () => {
  it('never makes a needle', () => {
    for (const [dx, dy] of WAYS) {
      const [x0, y0, x1, y1] = boxed(...to(dx, dy), 0)!.box!
      expect(Math.min(x1 - x0, y1 - y0) / Math.max(x1 - x0, y1 - y0)).toBeGreaterThan(0.3)
    }
  })
})

describe('round shapes', () => {
  const d = new Drawing().draw({ id: 'b', name: 'b', blocks: [{ kind: 'land', round: [0, 0, 20], h: 2 }] })
  it('are as wide as they are deep, however somebody pulls', () => {
    for (const shape of ['tube', 'cone', 'dome', 'ball', 'ring']) {
      const [w, deep] = newShape(d, shape, [524, 464], 'red')(588, 496).parts![0].size!
      expect([shape, w]).toEqual([shape, deep])
      expect(w).toBeCloseTo(8, 0)
    }
  })
  it('and a box keeps its sides, but it is never as thin as paper', () => {
    const [w, deep] = newShape(d, 'box', [524, 464], 'red')(588, 496).parts![0].size!
    expect(w).toBeCloseTo(8, 0)
    expect(deep).toBeGreaterThan(0.7)
  })
})
