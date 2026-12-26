import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Plan } from '../../src/blocks/plan.ts'
import { biggest, camera, onPlace } from '../../src/paint/close.ts'
import { START } from '../../src/paint/stage.ts'

/** what a browser has and node doesn't */
class Data { data: Uint8ClampedArray; width: number; height: number; constructor(a: Uint8ClampedArray | number, b: number, c?: number) { [this.data, this.width, this.height] = typeof a === 'number' ? [new Uint8ClampedArray(a * b * 4), a, b] : [a, b, c!] } }
;(globalThis as { ImageData?: unknown }).ImageData ??= Data
const { drawn } = await import('../../src/paint/pics.ts'), { onIsland } = await import('../../src/paint/close.ts')

const REAL = path.join(import.meta.dirname, 'real'), plans = fs.readdirSync(REAL).filter((d) => fs.existsSync(path.join(REAL, d, 'plan.json')))

describe('the close look', () => {
  it('goes to one piece of a thing that stands in many places', () => {
    const mask = Uint8Array.from(['0110000001', '0010001100', '0010001100', '0000000100'].join(''), Number)
    expect(biggest(mask, 10)).toEqual([6, 1, 2, 3])
    expect(biggest(new Uint8Array(40), 10)).toBeNull()
  })

  it.each(plans)('%s: asks about what matters, from the left to the right', (d) => {
    const plan = JSON.parse(fs.readFileSync(path.join(REAL, d, 'plan.json'), 'utf8')) as Plan, one = drawn(plan), all = onIsland(one), mid = all.map((s) => s.box[0] + s.box[2] / 2)
    expect(all.map((s) => s.ask)).toMatchSnapshot()
    expect(all.length).toBeGreaterThan(2)
    expect(all.length).toBeLessThan(6)
    expect(mid).toEqual([...mid].sort((a, b) => a - b))
    for (const { box: [x, y, w, h] } of all) expect(x >= 0 && y >= 0 && x + w <= one.pic.width && y + h <= one.pic.height && w > 3 && h > 3).toBe(true)
  })

  it('still shows an island that is too big for the painter, all of it', () => {
    const land = (r: number) => drawn({ id: 'big', name: 'Big', blocks: [{ kind: 'land', round: [0, 0, r, r], h: 2 }] } as unknown as Plan), one = land(38), { width: w, height: h, data } = one.pic
    expect([land(20).big, one.big]).toEqual([false, true])
    const ink = (x: number, y: number) => data[(y * w + x) * 4 + 3] > 0
    expect(Array.from({ length: w }, (_, x) => ink(x, 0) || ink(x, h - 1)).includes(true) || Array.from({ length: h }, (_, y) => ink(0, y) || ink(w - 1, y)).includes(true)).toBe(false)
    expect(ink(w / 2, h / 2)).toBe(true)
  })

  it('looks at the floor of a place first', () => {
    const shapes = [{ kind: 'box' as const, x: 500, y: 40, w: 300, h: 100, color: '#000000', name: 'windows' }, { kind: 'box' as const, x: 20, y: 60, w: 60, h: 90, color: '#000000', name: 'shelf' }, { kind: 'box' as const, x: 100, y: 60, w: 20, h: 90, color: '#000000', name: 'shelf' }, { kind: 'box' as const, x: 0, y: 0, w: 9, h: 9, color: '#000000' }]
    expect(onPlace({ ...START, shapes })).toEqual([
      { name: 'floor', ask: 'Is the floor calm, without dark shadows?', box: [0, 168, 688, 216] },
      { name: 'shelf', ask: 'Is the shelf right?', box: [20, 60, 60, 90] },
      { name: 'windows', ask: 'Are the windows right?', box: [500, 40, 188, 100] },
    ])
    expect(onPlace(null).map((s) => s.name)).toEqual(['floor'])
  })

  it.each([[1873, 912, 1], [1366, 641, 1], [1707, 830, 1.5], [1100, 900, 2]])('puts a thing in the middle of a window of %i by %i, with whole pixels', (w, h, dots) => {
    const sea = { w: 1873, h: 912 }, pic = { x: 250, y: 130, s: 1.0116 }, box = [300, 220, 90, 120] as [number, number, number, number], origin = [702, 472] as [number, number], u = Math.max(w / sea.w, h / sea.h)
    const c = camera(box, pic, sea, { w, h, dots }, [936.5, 500], [0.62, 0.58], origin), screen = (p: number, o: number, t: number, size: number, all: number) => (size - all * u) / 2 + (o + c.k * (p - o) + t) * u
    const x = (n: number) => screen(pic.x + n * pic.s, origin[0], c.x, w, sea.w), y = (n: number) => screen(pic.y + n * pic.s, origin[1], c.y, h, sea.h)
    expect(x(345)).toBeCloseTo(w / 2, -0.2)
    expect((x(1) - x(0)) * dots).toBeCloseTo(c.dots, 6)
    expect(Number.isInteger(c.dots) && c.dots >= 2 && c.dots <= 5 * Math.ceil(dots)).toBe(true)
    expect(x(0) * dots - Math.round(x(0) * dots)).toBeCloseTo(0, 6)
    expect(y(0) * dots - Math.round(y(0) * dots)).toBeCloseTo(0, 6)
    // and all of it can be seen
    expect(x(300) > 0 && x(390) < w && y(220) > 0 && y(340) < h).toBe(true)
  })
})
