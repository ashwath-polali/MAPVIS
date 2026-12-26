import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { artOf, quartered } from '../../src/blocks/art.ts'
import { boardOf, spotsOn, withBoard } from '../../src/blocks/boards.ts'
import { Drawing } from '../../src/blocks/drawing.ts'
import { read } from '../../src/blocks/file.ts'
import { picture } from '../../src/blocks/picture.ts'
import type { Plan } from '../../src/blocks/plan.ts'
import { lettersOf } from '../../src/page/pad.ts'

import { lettered, unwritten, written } from '../../src/paint/letters.ts'

const sheet = (w: number, h: number, put: (set: (x: number, y: number, c?: number) => void) => void) => { const cells = new Uint8Array(w * h); put((x, y, c = 1) => { cells[y * w + x] = c }); return cells }
const typed = (text: string, size: number, w = 120, h = 40) => sheet(w, h, (set) => { for (const [x, y] of lettersOf(text, size).cells) set(x + 6, y + 6) })
const art = (cells: Uint8Array, w = 120, h = 40) => artOf(cells, w, h, ['#f7ead0', '#a03020', '#3050a0'])!
const many = (m: Uint8Array | null) => (m ? m.reduce((n, v) => n + v, 0) : 0)

describe('which cells are letters', () => {
  it('finds what somebody typed, in every size, also on a side that lies on its edge', () => {
    for (const size of [1, 2, 3, 4]) { const c = typed('Go Panthers!', size, 240); expect(many(written(art(c, 240)))).toBe(many(c)) }
    const c = quartered(typed('B', 3), 120, 40, 1)
    expect(many(written(art(c, 40, 120)))).toBe(many(c))
  })
  it('finds letters somebody drew by hand', () => {
    // an L and a crooked T with thick lines, two cells apart
    const c = sheet(60, 30, (set) => { for (let i = 0; i < 16; i++) { set(5, 5 + i); set(6, 5 + i) } for (let i = 0; i < 8; i++) { set(5 + i, 20); set(5 + i, 21) } for (let i = 0; i < 11; i++) { set(17 + i, 5 + (i >> 3)); set(17 + i, 6 + (i >> 3)) } for (let i = 0; i < 15; i++) { set(22, 7 + i); set(23, 7 + i) } })
    expect(many(written(art(c, 60, 30)))).toBe(many(c))
  })
  it('leaves pictures to the painter', () => {
    const windows = sheet(80, 30, (set) => { for (const at of [5, 25, 45]) for (let y = 5; y < 20; y++) for (let x = 0; x < 12; x++) if (y === 5 || y === 19 || x === 0 || x === 11) set(at + x, y) })
    const sun = sheet(60, 60, (set) => { for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) if (Math.hypot(x - 30, y - 30) < 18) set(x, y, 2) })
    expect(written(art(windows, 80, 30))).toBe(null)
    expect(written(art(sun, 60, 60))).toBe(null)
  })
})

describe('on the painting', () => {
  const plan: Plan = read(readFileSync(path.join(import.meta.dirname, 'real/culinary-arts/plan.json'), 'utf8'))
  it('puts the words back where they were, darker on a darker painting, and touches nothing else', () => {
    const d_ = new Drawing().draw(plan), side = plan.blocks.flatMap((q, i) => (q.kind === 'model' ? spotsOn(d_, i).filter((f) => f.name === 'top' && f.size > 100).map((f) => ({ block: i, part: f.part, id: f.id })) : []))[0], b = boardOf(new Drawing().draw(plan), plan, side)!, cells = Uint8Array.from(b.cells), own = [...b.colors, '#fff3e0'], t = lettersOf('BLHS', 2), ox = (b.w - t.w) >> 1, oy = (b.h - t.h) >> 1
    for (const [x, y] of t.cells) cells[(y + oy) * b.w + x + ox] = own.length
    const said = { ...plan, blocks: plan.blocks.map((q, i) => (i === side.block ? withBoard(q, b, cells, own) : q)) }
    const with_ = picture(new Drawing().draw(said)), bare = picture(new Drawing().draw(unwritten(said)!)), make = (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }), guide = { origin: with_.origin, paper: [with_.w, with_.h] as [number, number] }
    // the painter did everything right but the words, and his evening is half as bright
    const p = { width: bare.w, height: bare.h, data: bare.rgba.map((v, i) => (i % 4 === 3 ? 255 : v * 0.6)) }, out = lettered(p, said, guide, make)
    let ink = 0, other = 0, light = 0
    for (let i = 0; i < p.data.length; i += 4) {
      const letter = Math.abs(with_.rgba[i] - bare.rgba[i]) + Math.abs(with_.rgba[i + 1] - bare.rgba[i + 1]) + Math.abs(with_.rgba[i + 2] - bare.rgba[i + 2]) > 18, now = Math.abs(out.data[i] - p.data[i]) + Math.abs(out.data[i + 1] - p.data[i + 1]) + Math.abs(out.data[i + 2] - p.data[i + 2]) > 12
      if (letter) { ink++; light += out.data[i] / with_.rgba[i] } else if (now) other++
    }
    expect(ink).toBeGreaterThan(40)
    expect(other).toBe(0)
    expect(light / ink).toBeGreaterThan(0.5)
    expect(light / ink).toBeLessThan(0.85)
    // without a word on it, it's the very same picture
    expect(lettered(p, plan, guide, make)).toBe(p)
  })
})
