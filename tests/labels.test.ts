import { describe, expect, it } from 'vitest'
import type { Pt } from '../src/blocks/draw/lines.ts'
import { Labels, wrapped } from '../src/page/labels.ts'

const ctx = { font: '', measureText: (t: string) => ({ width: t.length * 10 }) } as unknown as CanvasRenderingContext2D
const over = (a: { x0: number; x1: number; y0: number; y1: number }, b: typeof a) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

describe('the words on the island', () => {
  it('go into short lines when a name is long', () => {
    expect(wrapped('Host')).toEqual(['Host'])
    expect(wrapped('wooden rack with five colorful surfboards')).toEqual(['wooden rack with', 'five colorful', 'surfboards'])
    expect(wrapped('a supercalifragilistic hat')).toEqual(['a', 'supercalifragilistic', 'hat'])
  })
  it('never lie on each other when there is another place', () => {
    const all = new Labels([{ x0: 0, y0: 0, x1: 50, y1: 50 }]), places = (x: number, y: number): Pt[] => [[x, y], [x, y - 40], [x, y - 80]]
    const a = all.place(ctx, 1, ['Host'], places(200, 200)), b = all.place(ctx, 1, ['Game'], places(210, 204)), c = all.place(ctx, 1, ['Start'], places(205, 202))
    expect([over(a, b), over(b, c), over(a, c)]).toEqual([false, false, false])
    expect(all.place(ctx, 1, ['x'], places(20, 45)).y1).toBe(-35)
  })
})
