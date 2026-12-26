import { describe, expect, it } from 'vitest'
import type { Pic } from '../../src/paint/piece.ts'
import { rough } from '../../src/paint/rough.ts'

const SKY = [42, 98, 248], W = 240, H = 180
/** boxes of one color on plain blue, the way a drawing goes to the painter */
const drawn = (...all: [x: number, y: number, w: number, h: number, c: number[]][]): Pic => {
  const rgba = new Uint8Array(W * H * 4)
  for (let i = 0; i < W * H; i++) rgba.set([...SKY, 255], i * 4)
  for (const [x, y, w, h, c] of all) for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) rgba.set(c, (b * W + a) * 4)
  return { w: W, h: H, rgba }
}
const at = (p: Pic, x: number, y: number) => [...p.rgba.subarray((y * p.w + x) * 4, (y * p.w + x) * 4 + 3)], sky = (p: Pic, i: number) => SKY.every((v, c) => p.rgba[i * 4 + c] === v)
const near = (a: number[], b: number[]) => a.every((v, c) => Math.abs(v - b[c]) < 26)
const GRASS = [104, 140, 72], ROOF = [196, 72, 60], WALL = [70, 60, 74]

describe('a drawing made rough', () => {
  const sharp = drawn([20, 30, 200, 120, GRASS], [20, 100, 200, 50, WALL], [90, 50, 48, 36, ROOF], [30, 60, 180, 1, [250, 250, 250]], [160, 44, 3, 3, [250, 240, 90]]), was = sharp.rgba.slice(), now = rough(sharp)
  it('has everything big where it was, in about its own color', () => {
    expect([near(at(now, 114, 68), ROOF), near(at(now, 50, 80), GRASS), near(at(now, 120, 130), WALL)]).toEqual([true, true, true])
    expect([now.w, now.h]).toEqual([W, H])
  })
  it('has no thin line and no tiny thing in it any more', () => {
    for (let x = 34; x < 80; x++) expect(near(at(now, x, 60), [250, 250, 250])).toBe(false)
    expect(near(at(now, 161, 45), [250, 240, 90])).toBe(false)
  })
  it('keeps the plain sky up to the same edge, and no blue gets into the land', () => {
    for (let i = 0; i < W * H; i++) { const x = i % W, y = Math.floor(i / W), corner = [20, 219].some((a) => Math.abs(x - a) < 3) && [30, 149].some((b) => Math.abs(y - b) < 3); if (!corner) expect(sky(now, i)).toBe(sky(sharp, i)) }
    for (let i = 0; i < W * H; i++) if (!sky(now, i)) expect(now.rgba[i * 4 + 2]).toBeLessThan(200)
  })
  it('has only a few colors and leaves the drawing itself alone', () => {
    const many = new Set(Array.from({ length: W * H }, (_, i) => at(now, i % W, Math.floor(i / W)).join()))
    expect(many.size).toBeLessThan(38)
    expect(sharp.rgba).toEqual(was)
    expect(rough(drawn()).rgba).toEqual(drawn().rgba)
  })
})
