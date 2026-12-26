import fs from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import type { Plan } from '../../src/blocks/plan.ts'

class Data { data: Uint8ClampedArray; width: number; height: number; constructor(a: Uint8ClampedArray | number, b: number, c?: number) { [this.data, this.width, this.height] = typeof a === 'number' ? [new Uint8ClampedArray(a * b * 4), a, b] : [a, b, c!] } }
;(globalThis as { ImageData?: unknown }).ImageData ??= Data
const { drawn } = await import('../../src/paint/pics.ts'), { before, jumps, measured, repairedBy } = await import('../../src/paint/before.ts'), { read } = await import('../../src/blocks/file.ts')

const REAL = path.join(import.meta.dirname, 'real'), land = { kind: 'land', h: 6, shape: [[-15, -15], [15, -15], [15, 15], [-15, 15]] }
const island = (...blocks: object[]) => ({ id: 'x', name: 'x', blocks: [land, ...blocks] }) as unknown as Plan, see = (p: Plan) => before(p, drawn(p)), ids = (p: Plan) => see(p).map((s) => s.id)
const box = (name: string | undefined, r: number, h: number, at = [0, 0]) => ({ kind: 'model', ...(name && { name }), at, parts: [{ shape: 'box', at: [0, 0, 0], size: [r * 2, r * 2, h], color: '#b06a3a' }] })
const pot = { kind: 'model', name: 'pot', at: [0, 0], parts: [{ cylinder: [0, 0, 0, 6, 10], color: '#b06a3a' }, { ring: [0, 0, 10, 6, 0.6], color: '#e0a060' }] }

it('has nothing to say about how Band is built, and never more than four things about any island', { timeout: 200000 }, () => {
  for (const d of fs.readdirSync(REAL).filter((d) => fs.existsSync(path.join(REAL, d, 'plan.json')))) {
    const plan = JSON.parse(fs.readFileSync(path.join(REAL, d, 'plan.json'), 'utf8')) as Plan
    if (!plan.blocks?.length) continue
    const all = ids(plan)
    expect(all.length, d).toBeLessThanOrEqual(4)
    if (d === 'bandstand-1') expect(all).toEqual([])
    // they're all finished, so nothing in them is a box or without a name
    expect(all.filter((id) => /^(name|box|bricks)/.test(id)), d).toEqual([])
  }
})

const student = (name: string) => read(JSON.stringify((JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'students', `${name}.json`), 'utf8')) as { plan: Plan }).plan))
it('fills the paper, raises the edge and puts lamps, and what somebody built stays on its floor', { timeout: 120000 }, () => {
  let plan = student('chess')
  const first = measured(plan, drawn(plan)), piece = (p: Plan) => p.blocks.filter((b) => b.kind === 'model').length, was = plan
  for (const id of ['paper', 'edge', 'lights']) { const s = see(plan).find((q) => q.id === id)!, now = repairedBy(plan, s); expect(now, id).toBeTruthy(); plan = now! }
  const m = measured(plan, drawn(plan))
  expect(m.ink).toBeGreaterThan(first.ink + 0.08)
  expect(m.edge).toBeGreaterThanOrEqual(48)
  expect(m.lights).toBeGreaterThanOrEqual(10)
  expect(piece(plan)).toBe(piece(was))
  expect(ids(plan)).not.toContain('paper')
})

it('the small one of two things goes to free ground when nobody sees one of them', { timeout: 60000 }, () => {
  const p = island(box('wall', 5, 9, [2, 2]), box('duck', 1, 2, [-5, -5]), { kind: 'dock', from: [16, 0], to: [22, 0] }), s = see(p).find((q) => /^(apart|out) duck/.test(q.id))!
  expect(s.button).toMatch(/Move apart|Bring it out/)
  const now = s.fix!(p)
  expect(now.blocks[1]).toEqual(p.blocks[1])
  expect(drawn(now).hides('duck').part).toBeLessThan(0.2)
})

it('what is nearly black gets a bit of light', () => {
  const p = island({ ...pot, parts: [{ shape: 'box', at: [0, 0, 0], size: [16, 16, 12], color: '#14101c' }, { shape: 'cylinder', at: [0, 0, 12], size: [4, 4, 5], color: '#1c1424' }] }), dark = see(p).find((s) => s.id === 'dark')!
  expect(measured(dark.fix!(p), drawn(dark.fix!(p))).black).toBeLessThan(measured(p, drawn(p)).black * 0.6)
})

it('asks what something is once for all copies, and the name goes to each of them', () => {
  const p = island(pot, box(undefined, 2, 5, [10, 10]), box(undefined, 2, 5, [10, -10])), spot = see(p).filter((s) => s.asks)
  expect(spot).toHaveLength(1)
  const now = spot[0].fix!(p, 'paper lantern')
  expect(now.blocks.slice(2).map((b) => b.name)).toEqual(['paper lantern', 'paper lantern 2'])
  expect(see(now).some((s) => s.asks)).toBe(false)
})

it('a big box is still a box, and one that holds something else is not', () => {
  const stick = (at: number[]) => ({ kind: 'model', name: 'stick', at, parts: [{ shape: 'cylinder', at: [0, 0, 0], size: [1, 1, 14], color: '#e0a060' }] })
  expect(ids(island(box('rack', 6, 12)))).toContain('box rack')
  expect(ids(island(box('rack', 5, 12), stick([5, 0])))).not.toContain('box rack')
  expect(ids(island(pot, box('cup', 0.6, 1, [9, 9])))).not.toContain('box cup')
})

it('counts how much jumps from one pixel to the next', () => {
  const pic = (f: (x: number, y: number) => number) => { const p = new ImageData(16, 16); for (let i = 0; i < 256; i++) p.data.set([f(i % 16, i >> 4), f(i % 16, i >> 4), f(i % 16, i >> 4), 255], i * 4); return p }
  expect(jumps(pic(() => 90))).toBe(0)
  expect(jumps(pic((x, y) => ((x + y) % 2 ? 40 : 200)))).toBeGreaterThan(0.95)
})

it('says where the water really ends', async () => {
  const { sentence } = await import('../../src/paint/first.ts'), stream = (to: number[]) => ({ kind: 'stream', name: 'meltwater', along: [[-8, -8], to], wide: 2 }), pond = { kind: 'pool', name: 'green pond', round: [4, 4, 3] }
  expect(sentence(island(stream([4, 4]), pond), 'meltwater')).toMatch(/runs into .*green pond/)
  expect(sentence(island(stream([0, 0])), 'meltwater')).toMatch(/ends there/)
  expect(sentence(island(stream([18, 3])), 'meltwater')).toMatch(/down to the sea/)
})

it('makes a big island fit with everything that grows at its edges', { timeout: 60000 }, async () => {
  const { paintable } = await import('../../src/paint/before.ts'), huge = { ...island(pot), blocks: [{ ...land, shape: land.shape.map(([x, y]) => [x * 2.6, y * 2.6]) }, pot] } as unknown as Plan
  expect(paintable(huge)).toBe(false)
  const spot = see(huge).find((s) => s.id === 'big')!
  expect(paintable(spot.fix!(huge))).toBe(true)
})
