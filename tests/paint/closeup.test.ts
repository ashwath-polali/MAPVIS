import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { read } from '../../src/blocks/file.ts'
import { areas, joined } from '../../src/paint/closeup.ts'
import { closeOrder } from '../../src/paint/orders.ts'
import { cutOf, type Box, type Pic } from '../../src/paint/piece.ts'
import { squareSaid, standing } from '../../src/paint/richly.ts'

const BLUE = [42, 98, 246, 255]
/** an island of any shape on the flat blue. every spot has a color of its own, so nothing looks the same by accident */
const isle = (w: number, h: number, on: (x: number, y: number) => boolean): Pic => { const rgba = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rgba.set(on(x, y) ? [90 + ((x * 7 + y * 3) % 40), 80 + ((x * 5 + y * 11) % 50), 50 + ((x + y) % 30), 255] : BLUE, (y * w + x) * 4); return { w, h, rgba } }
const land = (p: Pic, x: number, y: number) => p.rgba[(y * p.w + x) * 4 + 2] < 200
const SHAPES: [string, Pic, number][] = [
  ['a round one', isle(512, 512, (x, y) => Math.hypot(x - 256, (y - 256) * 1.2) < 225), 7],
  ['a long hook', isle(640, 400, (x, y) => (Math.hypot(x - 180, y - 200) < 170 && Math.hypot(x - 200, y - 190) > 80) || (x > 180 && x < 620 && y > 20 && y < 90)), 7],
  ['two islands with water between', isle(660, 400, (x, y) => Math.hypot(x - 120, y - 280) < 105 || Math.hypot(x - 530, y - 120) < 110), 4],
  ['a tall narrow tower', isle(300, 720, (x, y) => (Math.abs(x - 150) < 60 && y > 20 && y < 700) || Math.hypot(x - 150, (y - 640) * 2) < 130), 5],
  ['one giant thing', isle(560, 470, (x, y) => Math.abs(x - 280) + Math.abs(y - 235) < 225), 6],
  ['a small one', isle(200, 180, (x, y) => Math.hypot(x - 100, y - 90) < 70), 1],
]

describe('the squares of an island', () => {
  it.each(SHAPES)('%s: all of it is in them, they are few, and none is nearly empty', (_, p, most) => {
    const all = areas(p), left: string[] = []
    expect(all.length).toBeGreaterThan(0)
    expect(all.length).toBeLessThanOrEqual(most)
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (land(p, x, y) && !all.some(([a, b, c, d]) => x >= a && y >= b && x < a + c && y < b + d)) left.push(`${x} ${y}`)
    expect(left).toEqual([])
    for (const [x, y, w, h] of all) {
      expect([x >= 0, y >= 0, x + w <= p.w, y + h <= p.h, w % 4, h % 4, w <= 256]).toEqual([true, true, true, true, 0, 0, true])
      let n = 0
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) n += land(p, i, j) ? 1 : 0
      expect(n / w / h).toBeGreaterThan(0.12)
    }
    expect(areas(p)).toEqual(all)
  })
  it('a stone somewhere in the water needs none of its own, and nothing at all has none', () => {
    const p = isle(600, 440, (x, y) => Math.hypot(x - 200, y - 220) < 110 || Math.hypot(x - 580, y - 20) < 4)
    expect(areas(p).length).toBe(areas(isle(600, 440, (x, y) => Math.hypot(x - 200, y - 220) < 110)).length)
    expect(areas(isle(300, 300, () => false))).toEqual([])
  })
})

describe('a square that comes back', () => {
  const [, p] = SHAPES[0], all = areas(p), fresh = (q: Pic, by: number): Pic => ({ ...q, rgba: Uint8Array.from(q.rgba, (v, i) => (i % 4 === 3 || q.rgba[(i & ~3) + 2] > 200 ? v : Math.min(255, v + by + ((i * 31) % 17)))) })
  const other = (a: Pic, b: Pic, i: number) => [0, 1, 2].some((c) => a.rgba[i * 4 + c] !== b.rgba[i * 4 + c])
  it('changes nothing outside of it, and all of them together leave nothing old', () => {
    let now = p
    all.forEach((box, k) => {
      const next = joined(now, fresh(cutOf(now, box), 40), box, { done: all.slice(0, k), later: all.slice(k + 1) })
      for (let i = 0; i < p.w * p.h; i++) { const x = i % p.w, y = (i / p.w) | 0; if ((x < box[0] || y < box[1] || x >= box[0] + box[2] || y >= box[1] + box[3]) && other(now, next, i)) throw new Error(`${x} ${y}`) }
      now = next
    })
    let old = 0
    for (let i = 0; i < p.w * p.h; i++) if (land(p, i % p.w, (i / p.w) | 0) && !other(p, now, i)) old++
    expect(old).toBeLessThan(40)
  })
  it('gets its old light back when all of it came back darker', () => {
    const box = all[0], dark = cutOf(p, box), got = joined(p, { ...dark, rgba: Uint8Array.from(dark.rgba, (v, i) => (i % 4 === 3 || dark.rgba[(i & ~3) + 2] > 200 ? v : Math.max(0, v - 30))) }, box)
    let sum = 0, n = 0
    for (let i = 0; i < p.w * p.h; i++) if (other(p, got, i)) { sum += p.rgba[i * 4] - got.rgba[i * 4]; n++ }
    expect(Math.abs(sum / n)).toBeLessThan(8)
  })
  it('has no new island in the open water', () => {
    const box = all[0], q = cutOf(p, box), far = p.rgba.slice()
    let at = -1
    for (let y = 4; y < 40 && at < 0; y++) for (let x = 4; x < 250; x++) { let clear = true; for (let j = -4; j < 9 && clear; j++) for (let i = -4; i < 9; i++) if (q.rgba[(Math.max(0, y + j) * 256 + x + i) * 4 + 2] < 200) { clear = false; break } if (clear) { at = y * 256 + x; break } }
    if (at < 0) return
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) q.rgba.set([200, 40, 40, 255], (at + j * 256 + i) * 4)
    expect(joined(p, q, box).rgba).toEqual(far)
  })
})

describe('the words for a square', () => {
  const plan = read(fs.readFileSync(path.join(import.meta.dirname, 'real/culinary-arts/plan.json'), 'utf8')), boxes: Box[] = [[0, 0, 256, 256], [256, 0, 256, 256], [0, 256, 256, 256], [256, 256, 256, 256]], on = standing(plan, boxes)
  it('name what stands in there and what it is made of, the biggest first, and nothing from somewhere else', () => {
    const said = on.map((o) => squareSaid(o, 600)), all = said.join(' ')
    expect(all).toMatch(/copper pot/i)
    expect(all).toMatch(/dark firs? with thousands of needles/i)
    // the pot stands in one place, so not every square hears about it
    expect(said.filter((s) => /copper pot/i.test(s)).length).toBeLessThan(4)
    for (const o of on) expect(o.things.map((x) => x.n)).toEqual([...o.things.map((x) => x.n)].sort((a, b) => b - a))
    expect(all).not.toMatch(/waterfall|palm|snow|lava/i)
  })
  it('lawn, rock and shore are never bare, and never longer than the painter reads', () => {
    expect(on.map((o) => squareSaid(o, 600)).join(' ')).toMatch(/small flowers in strong red[\s\S]*hanging roots, ivy/)
    for (const o of on) for (const wish of ['', 'x'.repeat(300)]) for (const time of [undefined, 'night'] as const) expect(String(closeOrder('1', new Uint8Array(30), o, { wish, time }).body.description).length).toBeLessThanOrEqual(1000)
  })
})
