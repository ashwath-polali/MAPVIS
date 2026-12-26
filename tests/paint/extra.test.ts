import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { pixels } from '../../server/png.ts'

// a browser has it, and node doesn't
class Data { data: Uint8ClampedArray; width: number; height: number; constructor(a: any, b: number, c?: number) { if (typeof a === 'number') { this.width = a; this.height = b; this.data = new Uint8ClampedArray(a * b * 4) } else { this.data = a; this.width = b; this.height = c ?? a.length / 4 / b } } }
;(globalThis as any).ImageData ??= Data
const { cutOut } = await import('../../src/paint/pics.ts'), { away, extras, saidOf, saidOn, without } = await import('../../src/paint/extra.ts')

const SEA = [45, 107, 249], SAND = [240, 200, 130], LEAF = [60, 130, 70], DARK = [40, 30, 40], RED = [200, 70, 60]
const box = (x: number, y: number, a: number, b: number, c: number, d: number) => x >= a && x < c && y >= b && y < d
const paint = (at: (x: number, y: number) => number[]) => { const p = new ImageData(300, 260); for (let y = 0; y < 260; y++) for (let x = 0; x < 300; x++) p.data.set([...at(x, y), 255], (y * 300 + x) * 4); return p }
const has = (p: { data: Uint8ClampedArray; width: number }, x: number, y: number) => p.data[(y * p.width + x) * 4 + 3] >= 128

describe('what nobody drew', () => {
  const real = (n: string) => { const p = pixels(readFileSync(new URL(`real/whale/${n}.png`, import.meta.url))); return new ImageData(new Uint8ClampedArray(p.rgba), p.w, p.h) }
  // the upper half of the first island that got painted through mapvis. the painter put a second tail with four ribs into the empty corner
  const guide = real('guide'), whale = real('island'), cut = cutOut(whale), found = extras(cut, guide), w = whale.width, h = whale.height

  it('is the second tail of the whale, and only that', () => {
    expect(found.length).toBe(1)
    const [x, y, wide, high] = found[0].box
    expect(x > 200 && y < 15 && x + wide < 455 && y + high < 160 && found[0].n > 12000).toBe(true)
  })
  it('goes away with its edge, and the first tail, the back and the skull stay the way they were', () => {
    const after = new ImageData(without(whale, found)!, w, h), now = cutOut(after), gone = [[233, 37], [323, 37], [277, 90], [363, 83], [410, 133]], stays = [[60, 45], [130, 40], [231, 95], [310, 117], [340, 127], [383, 150]]
    expect(stays.map(([x, y]) => has(cut, x, y) && has(now, x, y))).toEqual(stays.map(() => true))
    expect(gone.map(([x, y]) => has(cut, x, y) && !has(now, x, y))).toEqual(gone.map(() => true))
    // nothing is left of it: the back of the whale got 27 pixels higher than it was drawn, and nothing else is further out than that
    const land = Uint8Array.from({ length: w * h }, (_, i) => (now.data[i * 4 + 3] >= 128 ? 1 : 0)), far = away(Uint8Array.from({ length: w * h }, (_, i) => (guide.data[i * 4 + 2] > 220 ? 0 : 1)), w, h, 200)
    let most = 0, other = 0
    for (let i = 0; i < w * h; i++) { if (land[i]) most = Math.max(most, far[i]); if ([0, 1, 2].some((c) => after.data[i * 4 + c] !== whale.data[i * 4 + c]) && [0, 1, 2].some((c) => after.data[i * 4 + c] !== whale.data[c])) other++ }
    expect([most < 30, other]).toEqual([true, 0])
  })

  const island = (x: number, y: number) => box(x, y, 40, 140, 260, 240), tree = (r: number) => (x: number, y: number) => (island(x, y) ? SAND : Math.hypot(x - 150, y - 140 + r * 0.8) < r ? LEAF : SEA)
  it('is asked about when a tree got a lot bigger, and nothing goes away by itself', () => {
    const drawing = paint(tree(20)), grown = cutOut(paint(tree(48))), all = extras(grown, drawing)
    expect([all.length, saidOf([], all[0]), without(grown, [])]).toEqual([1, undefined, null])
    expect(extras(cutOut(paint(tree(32))), drawing)).toEqual([])
  })
  it('leaves the thing it touches whole, with the dark line round it', () => {
    const drawing = paint((x, y) => (island(x, y) ? SAND : SEA)), p = cutOut(paint((x, y) => (box(x, y, 40, 138, 260, 140) ? DARK : island(x, y) ? SAND : box(x, y, 100, 60, 170, 138) ? RED : SEA))), [e] = extras(p, drawing), now = { width: 300, data: without(p, [e])! }
    expect([has(now, 120, 80), has(now, 120, 137), has(now, 120, 138), has(now, 120, 145), e.n]).toEqual([false, false, true, true, 70 * 78])
  })
  it('keeps its answer when one thing next to it gets painted again, and the last answer counts', () => {
    const e = found[0], jobs = [{ id: 'a' }, { id: 'b', piece: { of: 'a' } }], [x, y, a, b] = e.box, said = { a: [{ box: e.box, out: false }, { box: [x, y + 2, a - 3, b] as typeof e.box, out: true }] }
    expect([saidOf(saidOn(jobs[1], jobs, said), e), saidOf(saidOn(jobs[1], jobs, { ...said, b: [{ box: e.box, out: false }] }), e), saidOf(saidOn(jobs[0], jobs, undefined), e)]).toEqual([true, false, undefined])
  })
})
