import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { pixels, png } from '../../server/png.ts'

// a browser has it, and node doesn't
class Data { data: Uint8ClampedArray; width: number; height: number; constructor(a: any, b: number, c?: number) { if (typeof a === 'number') { this.width = a; this.height = b; this.data = new Uint8ClampedArray(a * b * 4) } else { this.data = a; this.width = b; this.height = c! } } }
;(globalThis as any).ImageData ??= Data
const { cleaned, framed, tight, whole } = await import('../../src/paint/cut.ts'), { halves } = await import('../../src/paint/keep.ts')
type Pix = ReturnType<typeof tight>

const pic = (w: number, h: number, at: (x: number, y: number) => number[]): Pix => { const p = new ImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.data.set(at(x, y), (y * w + x) * 4); return p }
const NONE = [0, 0, 0, 0], round = (x: number, y: number, a: number, b: number, r: number) => (x - a) ** 2 + (y - b) ** 2 < r * r
const alpha = (p: Pix, x: number, y: number) => p.data[(y * p.width + x) * 4 + 3]

describe('cutting a picture out', () => {
  // a dark ring with a hole that belongs there, and one the scissors ate out of something light
  const mug = pic(40, 40, (x, y) => (round(x, y, 12, 20, 3) ? NONE : round(x, y, 27, 20, 2) ? NONE : round(x, y, 12, 20, 6) ? [30, 20, 30, 255] : round(x, y, 20, 20, 15) ? [230, 200, 150, 255] : round(x, y, 36, 4, 3) ? [250, 220, 150, 255] : x === 1 && y === 38 ? [9, 9, 9, 255] : NONE))

  it('keeps the hole of a handle, fills one that was eaten, and takes away the little sun and single pixels', () => {
    const c = cleaned(mug)
    expect(alpha(c, 12, 20)).toBe(0)
    expect([...c.data.slice((20 * 40 + 27) * 4, (20 * 40 + 27) * 4 + 4)]).toEqual([230, 200, 150, 255])
    expect(alpha(c, 36, 4)).toBe(0)
    expect(alpha(c, 1, 38)).toBe(0)
    expect([tight(c).width, tight(c).height]).toEqual([29, 29])
  })
  it('takes the background away when the painter left it there', () => {
    const c = cleaned(pic(30, 30, (x, y) => (round(x, y, 15, 15, 8) ? [40, 60, 80, 255] : [200 + (x % 3), 210, 190, 255])))
    expect(alpha(c, 0, 0)).toBe(0)
    expect(alpha(c, 15, 15)).toBe(255)
  })
  it('somebody on a bigger canvas keeps the feet where they are', () => {
    const who = (dx: number) => pic(96, 96, (x, y) => (x >= 40 + dx && x < 56 && y >= 20 && y < 80 ? [90, 60, 50, 255] : NONE)), all = framed([who(0), who(-3)])
    expect(all.map((p) => [p.width, p.height])).toEqual([[80, 80], [80, 80]])
    const low = (p: Pix) => { for (let y = 79; y >= 0; y--) for (let x = 0; x < 80; x++) if (alpha(p, x, y)) return y; return -1 }
    expect(low(all[0])).toBe(low(all[1]))
    expect(() => framed([pic(96, 96, () => [1, 2, 3, 255])])).toThrow('too big for the game')
  })
  it('says what to do about one that is empty or has another size', () => {
    expect(() => cleaned(pic(8, 8, () => NONE))).toThrow('Try it again.')
    expect(() => whole(pic(600, 380, () => [1, 2, 3, 255]))).toThrow('Try it again.')
  })
  it('a cover fits together again without a seam', () => {
    const p = pic(688, 380, (x, y) => [x % 256, y % 256, (x >> 8) * 40, 255]), [l, r] = halves(p)
    expect([l.width, l.height, r.width, r.height]).toEqual([360, 400, 360, 400])
    expect([...l.data.slice((200 * 360 + 359) * 4, (200 * 360 + 359) * 4 + 3)]).toEqual([343 % 256, 190, 40])
    expect([...r.data.slice(200 * 360 * 4, 200 * 360 * 4 + 3)]).toEqual([344 % 256, 190, 40])
  })
  it('a cover somebody cut out stays exactly the way it was, up to its edges', () => {
    const p = pic(720, 400, (x, y) => [x % 256, y % 256, (x >> 8) * 40, 255]), [l, r] = halves(p), at = (q: Pix, x: number, y: number) => [...q.data.slice((y * q.width + x) * 4, (y * q.width + x) * 4 + 4)]
    expect([at(l, 0, 0), at(l, 359, 399), at(r, 0, 0), at(r, 359, 399)]).toEqual([at(p, 0, 0), at(p, 359, 399), at(p, 360, 0), at(p, 719, 399)])
  })
})

/** the same picture through npm run paint of the engine and through this page. ENGINE is a folder with the engine, and PAINTED one with paintings we have */
const { ENGINE, PAINTED } = process.env, tool = ENGINE && path.join(ENGINE, 'scripts/paint/pictures.py')
describe.skipIf(!tool || !existsSync(tool))('npm run paint', () => {
  it('cuts out every picture the same way', () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'cut-')), all: [string, Pix][] = [['made', pic(40, 40, (x, y) => (round(x, y, 27, 20, 2) ? NONE : round(x, y, 20, 20, 15) ? [230, 200, 150, 255] : NONE))]]
    for (const island of PAINTED && existsSync(PAINTED) ? readdirSync(PAINTED) : []) for (const kind of ['things', 'trophy', 'face']) {
      const at = path.join(PAINTED!, island, kind)
      for (const f of existsSync(at) ? readdirSync(at) : []) { const p = pixels(readFileSync(path.join(at, f))); all.push([`${island}-${kind}-${f.replace('.png', '')}`, new ImageData(new Uint8ClampedArray(p.rgba), p.w, p.h)]) }
    }
    try {
      all.forEach(([, p], i) => writeFileSync(path.join(folder, `${i}.png`), png({ w: p.width, h: p.height, rgba: new Uint8Array(p.data) })))
      const code = `import sys, os\nsys.path.insert(0, sys.argv[1])\nimport pictures\nfor i in range(int(sys.argv[3])):\n    a = pictures.cleaned(pictures.rgba(os.path.join(sys.argv[2], f'{i}.png')))\n    pictures.save(a, sys.argv[2], f'{i}-cut.png')\n`
      const run = spawnSync('python', ['-c', code, path.dirname(tool!), folder, String(all.length)], { encoding: 'utf8' })
      expect(run.stderr).toBe('')
      const other: string[] = []
      all.forEach(([name, p], i) => {
        const a = cleaned(p).data, b = pixels(readFileSync(path.join(folder, `${i}-cut.png`))).rgba
        // a hole gets the color of the nearest pixel, and when two are just as near either one is right
        for (let k = 0; k < a.length; k += 4) if (a[k + 3] !== b[k + 3] || (p.data[k + 3] && a[k + 3] && (a[k] !== b[k] || a[k + 1] !== b[k + 1] || a[k + 2] !== b[k + 2]))) return void other.push(name)
      })
      console.log(`${all.length} pictures cut out, ${other.length} of them another way`)
      expect(other).toEqual([])
    } finally { rmSync(folder, { recursive: true }) }
  })
})
