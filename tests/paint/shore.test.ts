import { describe, expect, it } from 'vitest'

// a browser has it, and node doesn't
class Data { data: Uint8ClampedArray; width: number; height: number; constructor(a: any, b: number, c?: number) { if (typeof a === 'number') { this.width = a; this.height = b; this.data = new Uint8ClampedArray(a * b * 4) } else { this.data = a; this.width = b; this.height = c! } } }
;(globalThis as any).ImageData ??= Data
const { cutOut, dried } = await import('../../src/paint/pics.ts')

const SEA = [40, 98, 246], SAND = [240, 200, 130], WATER = [70, 130, 180], DARK = [44, 87, 134], FOAM = [205, 240, 240], ROCK = [70, 60, 70], SMOKE = [113, 140, 202], LINE = [235, 205, 150]
const box = (x: number, y: number, a: number, b: number, c: number, d: number) => x >= a && x < c && y >= b && y < d
const paint = (at: (x: number, y: number) => number[]) => { const p = new ImageData(200, 200); for (let y = 0; y < 200; y++) for (let x = 0; x < 200; x++) p.data.set([...at(x, y), 255], (y * 200 + x) * 4); return p }

/** a beach with water around it, a stream in the middle, a chimney that smokes, a rock and a wave in front of it */
const beach = paint((x, y) => {
  if (box(x, y, 95, 90, 105, 170)) return WATER
  if (box(x, y, 60, 10, 66, 40)) return SMOKE
  if (box(x, y, 58, 40, 68, 60)) return ROCK
  if (box(x, y, 40, 60, 160, 150)) return SAND
  if (box(x, y, 45, 156, 57, 166)) return ROCK
  if (y === 172 && x > 120 && x < 150) return LINE
  if (box(x, y, 40, 150, 160, 151)) return FOAM
  if (box(x, y, 38, 150, 162, 172)) return x < 80 ? DARK : WATER
  return SEA
})
const seen = (x: number, y: number) => cutOut(beach).data[(y * 200 + x) * 4 + 3] === 255

describe('the shallow water around a beach', () => {
  it('goes away by itself, the light and the dark one, and the line of the wave on it', () => {
    expect([seen(70, 160), seen(150, 160), seen(130, 172)]).toEqual([false, false, false])
  })
  it('leaves the beach, a rock in the water, a stream and the smoke of a chimney', () => {
    expect([seen(50, 140), seen(50, 160), seen(100, 120), seen(100, 149), seen(62, 20)]).toEqual([true, true, true, true, true])
  })
  it('goes behind the island too, when it looks like the water in front of it', () => {
    const p = paint((x, y) => (box(x, y, 40, 60, 160, 150) ? SAND : box(x, y, 40, 50, 160, 60) || box(x, y, 40, 150, 160, 160) ? WATER : SEA)), c = cutOut(p)
    expect([55, 100, 155].map((y) => c.data[(y * 200 + 100) * 4 + 3])).toEqual([0, 255, 0])
  })
  it('a kept painting has the flat blue there, so nobody has to cut it twice', () => {
    const p = dried(beach)!, at = (x: number, y: number) => [...p.data.slice((y * 200 + x) * 4, (y * 200 + x) * 4 + 4)]
    expect([at(150, 160), at(50, 140), at(0, 0)]).toEqual([[...SEA, 255], [...SAND, 255], [...SEA, 255]])
    expect(dried(paint((x, y) => (box(x, y, 40, 60, 160, 150) ? SAND : SEA)))).toBe(null)
  })
})
