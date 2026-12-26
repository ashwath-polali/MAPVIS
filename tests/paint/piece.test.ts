import { describe, expect, it } from 'vitest'
import { around, cutOf, into, type Box, type Pic } from '../../src/paint/piece.ts'

const BLUE = [60, 130, 250], GRASS = [120, 140, 60], ROOF = [160, 60, 80]
const plain = (w: number, h: number, c: number[]): Pic => ({ w, h, rgba: Uint8Array.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? 255 : c[i % 4])) })
const put = (p: Pic, [x, y, w, h]: Box, c: number[], clear = 255) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) p.rgba.set([...c, clear], (j * p.w + i) * 4); return p }
const at = (p: Pic, x: number, y: number) => [...p.rgba.subarray((y * p.w + x) * 4, (y * p.w + x) * 4 + 3)]
const copy = (p: Pic): Pic => ({ ...p, rgba: Uint8Array.from(p.rgba) })
/** a green island on the blue with a red roof on it */
const isle = () => put(put(plain(512, 512, BLUE), [60, 100, 380, 300], GRASS), [200, 180, 60, 50], ROOF)
const box: Box = [200, 180, 60, 50], sent = around(box, 512, 512)!
const changed = (a: Pic, b: Pic) => { let n = 0; for (let i = 0; i < a.rgba.length; i += 4) if ([0, 1, 2].some((k) => a.rgba[i + k] !== b.rgba[i + k])) n++; return n }

describe('the square that goes out', () => {
  it('has the thing in the middle, never less than 128 and never more than 256', () => {
    expect(sent).toEqual([166, 141, 128, 128])
    expect(around([200, 180, 120, 20], 512, 512)).toEqual([176, 106, 168, 168])
    expect(around([10, 100, 240, 90], 512, 512)).toEqual([2, 17, 256, 256])
    expect(around([10, 100, 257, 90], 512, 512)).toBeNull()
  })
  it('stays on the painting, and every side is a multiple of 4', () => {
    expect(around([0, 0, 20, 20], 512, 512)).toEqual([0, 0, 128, 128])
    expect(around([660, 370, 20, 14], 688, 384)).toEqual([560, 256, 128, 128])
    expect(around([4, 4, 8, 8], 90, 70)).toEqual([0, 0, 68, 68])
    for (let n = 1; n < 256; n++) { const s = around([30, 40, n, 9], 600, 500)!; expect(s[2] % 4 === 0 && s[2] >= n && s[0] <= 30 && s[0] + s[2] >= 30 + n).toBe(true) }
  })
})

describe('what comes back', () => {
  const back = (change: (p: Pic) => void) => { const p = cutOf(isle(), sent); change(p); return into(isle(), p, sent, box) }
  /** a box on the whole painting, on the piece */
  const on = ([x, y, w, h]: Box): Box => [x - sent[0], y - sent[1], w, h]

  it('is the same painting when nothing changed, or only a little everywhere', () => {
    const old = isle()
    expect(changed(old, back(() => {}))).toBe(0)
    expect(changed(old, back((p) => { for (let i = 0; i < p.rgba.length; i++) if (i % 4 < 3) p.rgba[i] = Math.min(255, p.rgba[i] + (i % 14)) }))).toBe(0)
  })
  it('gets the new roof, and nothing else moves', () => {
    const got = back((p) => put(p, on([200, 180, 60, 50]), [70, 90, 160]))
    expect(at(got, 230, 200)).toEqual([70, 90, 160])
    expect(changed(isle(), got)).toBe(60 * 50)
  })
  it('gets what grows out of the thing, and leaves out what is new somewhere else', () => {
    // a flag on top of it, a lamp far away and one pixel of noise
    const got = back((p) => { put(p, on([228, 150, 4, 30]), [30, 30, 30]); put(p, on([232, 150, 20, 12]), [240, 200, 40]); put(p, on([280, 250, 4, 12]), [20, 20, 20]); put(p, on([210, 190, 1, 1]), [0, 0, 0]) })
    expect(at(got, 240, 155)).toEqual([240, 200, 40])
    expect(at(got, 281, 255)).toEqual(GRASS)
    expect(at(got, 210, 190)).toEqual(ROOF)
  })
  it('keeps the old one where the painter left a hole', () => {
    const got = back((p) => { put(p, [0, 0, 128, 128], [0, 0, 0], 0); put(p, on([200, 180, 60, 50]), [70, 90, 160]) })
    expect(changed(isle(), got)).toBe(60 * 50)
  })
  it('has no square round the thing when all of it came back in other colors', () => {
    const got = back((p) => { for (let i = 0; i < p.rgba.length; i += 4) p.rgba[i] = Math.min(255, p.rgba[i] + 60) })
    // it comes in with the light of the old one, and further out it's still the island from before
    expect(at(got, 230, 200)[0]).toBeGreaterThan(ROOF[0])
    expect(at(got, 150, 120)).toEqual(GRASS)
  })
  it('has the same blue as everywhere where the island got smaller', () => {
    const old = put(isle(), [420, 200, 60, 40], ROOF), its: Box = [420, 200, 60, 40], sq = around(its, 512, 512)!, piece = put(cutOf(old, sq), [420 - sq[0], 200 - sq[1], 60, 40], [48, 118, 238])
    const got = into(old, piece, sq, its)
    expect(at(got, 460, 220)).toEqual(BLUE)
  })
  it('fits when the painter thought of another size', () => {
    const small = cutOf(put(isle(), [200, 180, 60, 50], [70, 90, 160]), sent), half: Pic = { w: 64, h: 64, rgba: new Uint8Array(64 * 64 * 4) }
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) half.rgba.set(small.rgba.subarray((y * 2 * 128 + x * 2) * 4, (y * 2 * 128 + x * 2) * 4 + 4), (y * 64 + x) * 4)
    expect(at(into(isle(), half, sent, box), 230, 200)).toEqual([70, 90, 160])
  })
  it('never touches the painting it was given', () => {
    const old = isle(), before = copy(old)
    into(old, put(cutOf(old, sent), [0, 0, 128, 128], [1, 2, 3]), sent, box)
    expect(changed(old, before)).toBe(0)
  })
})
