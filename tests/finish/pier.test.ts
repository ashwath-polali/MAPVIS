// what Thor walks on in Build is floor on Finish from the start, and its ground is what it's made of
import { expect, it } from 'vitest'
import type { Plan } from '../../src/blocks/plan.ts'
import { early } from '../../src/finish/early.ts'
import { inFront } from '../../src/finish/floors.ts'
import { drawn } from '../../src/paint/pics.ts'
import { floorOf } from '../../src/finish/wrong.ts'

class Data { data: Uint8ClampedArray; width: number; height: number; constructor(a: number | Uint8ClampedArray, b: number, c?: number) { if (typeof a === 'number') { this.data = new Uint8ClampedArray(a * b * 4); this.width = a; this.height = b } else { this.data = a; this.width = b; this.height = c ?? a.length / 4 / b } } }
;(globalThis as { ImageData?: unknown }).ImageData ??= Data

const land = { kind: 'land', h: 3, shape: [[-12, -12], [12, -12], [12, 12], [-12, 12]] }
const of = (...blocks: object[]) => { const plan = { id: 'x', name: 'x', since: 2, blocks: [land, ...blocks] } as unknown as Plan, p = drawn(plan); return { e: early({ plan, w: p.pic.width, h: p.pic.height, origin: p.origin }), w: p.pic.width, h: p.pic.height, at: (x: number, y: number, z: number): [number, number] => [Math.round(p.origin[0] + 8 * (x - y)), Math.round(p.origin[1] + 8 * ((x + y) / 2 - z))] } }

const names = (e: { names: { name: string }[] }, name: string) => e.names.findIndex((n) => n.name === name) + 1
it('he walks out on a pier over the water, and it sounds like wood', { timeout: 60000 }, () => {
  const { e, w, h, at } = of({ kind: 'pier', along: [[8, 0], [22, 0]], wide: 3, h: 3 }), end = at(20, 0, 3), start = at(0, 0, 3)
  expect(e.levels[end[1] * w + end[0]]).toBeGreaterThan(0)
  expect(floorOf(e.levels, w, h, start).gets(...end)).toBe(true)
  expect([e.grounds[start[1] * w + start[0]], e.grounds[end[1] * w + end[0]]]).toEqual([3, 1])
})
it('a ramp that he can walk on in Build leads him up to the terrace', { timeout: 60000 }, () => {
  const ramp = (walk: boolean) => of({ kind: 'plaza', box: [-10, -4, -2, 4], h: 4.4, top: 'stone' }, { kind: 'model', name: 'ramp', at: [0.4, 0], parts: [{ shape: 'wedge', at: [0, 0, 0], size: [4.8, 4, 1.4], color: 'wood' }], ...(walk && { walk: true }) })
  const { e, w, h, at } = ramp(true), start = at(8, 0, 3), top = at(-6, 1, 4.4), side = names(e, 'ramp')
  expect(floorOf(e.levels, w, h, start).gets(...top)).toBe(true)
  // its walls are no floor, only what it carries him up on
  const all = [...e.whose].flatMap((n, i) => (n === side ? [i] : [])), on = all.filter((i) => e.levels[i])
  expect([on.length > all.length * 0.5, on.length < all.length]).toEqual([true, true])
  // and he doesn't vanish behind it when he's on it. its wall still hides whoever stands behind
  const plane = new Uint8Array(w * h).fill(1), open = inFront(plane, e)
  expect([on.some((i) => open[i]), all.some((i) => open[i]), open === plane]).toEqual([false, true, false])
  expect(inFront(open, e)).toBe(open)
  const flat = ramp(false).e
  expect([...flat.whose].some((n, i) => n === names(flat, 'ramp') && flat.levels[i])).toBe(false)
})
it('the steps of the stairs are floor and the walls on their sides are not', { timeout: 60000 }, () => {
  const { e, w, h, at } = of({ kind: 'land', h: 6, shape: [[-11, -8], [-2, -8], [-2, 8], [-11, 8]] }, { kind: 'stairs', from: [-2.75, 0], to: [0.5, 0], wide: 4 }), n = names(e, 'stairs'), all = [...e.whose].flatMap((v, i) => (v === n ? [i] : []))
  const on = floorOf(e.levels, w, h, at(8, 0, 3))
  expect(on.gets(...at(-3, 0, 6))).toBe(true)
  // both edges of the steps, a row of pixels further out is wall
  const side = (y: number) => all.filter((i) => { const [x, r] = at(-1.1, y, 4.5); return Math.abs((i % w) - x) < 2 && Math.abs(Math.floor(i / w) - r) < 2 && e.levels[i] }).length
  expect(side(0)).toBeGreaterThan(4)
  expect([side(1.95), side(-1.95)]).toEqual([0, 0])
})
it('he walks around a shape that stands on the ground and under one that hangs high', { timeout: 60000 }, () => {
  const box = (name: string, at: number[], z: number, more = {}) => ({ kind: 'model', name, at, parts: [{ shape: 'box', at: [0, 0, z], size: [3, 3, 0.6], color: 'black' }], ...more })
  const { e, w, at } = of(box('key', [-5, 0], 0), box('cloud', [5, 0], 5), box('rug', [0, 6], 0, { solid: false })), foot = (x: number, y: number) => { const [a, b] = at(x, y, 3); return e.feet[b * w + a] }
  expect([foot(-5, 0), foot(-5.8, 0.8), foot(5, 0), foot(0, 6), foot(0, -6)]).toEqual([1, 1, 0, 0, 0])
})
it('snow, sand and stone sound like what they are', { timeout: 60000 }, () => {
  const { e, w, at } = of({ kind: 'plaza', box: [-10, -10, -2, -2], h: 3.4, top: 'stone' }, { kind: 'path', along: [[2, 6], [10, 6]], wide: 2 }), g = (x: number, y: number, z = 3) => { const [a, b] = at(x, y, z); return e.grounds[b * w + a] }
  expect(g(8, -6)).toBe(3)
  expect(g(6, 6)).toBe(5)
})
it('a wheel on a wall knows which way it turns', { timeout: 60000 }, () => {
  const { e } = of({ kind: 'model', name: 'mill wheel', at: [0, 0], parts: [{ shape: 'cylinder', at: [0, 0, 1], size: [8, 1, 8], color: '#8a5a3c' }] }, { kind: 'model', name: 'record', at: [8, 8], parts: [{ shape: 'cylinder', at: [0, 0, 0], size: [5, 5, 0.5], color: '#202020' }] }), side = (n: string) => e.names.find((q) => q.name === n)?.side
  expect([side('mill wheel'), side('record')]).toEqual(['left', 'flat'])
})
