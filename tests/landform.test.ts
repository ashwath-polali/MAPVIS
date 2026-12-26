import { describe, expect, it } from 'vitest'
import { Drawing } from '../src/blocks/drawing.ts'
import { landform } from '../src/blocks/landform.ts'
import type { Line } from '../src/blocks/draw/lines.ts'
import { PAPER } from '../src/blocks/draw/space.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { usedOf } from '../src/blocks/room.ts'
import { Walk } from '../src/blocks/walk/walk.ts'
import { rich } from '../src/paint/rich.ts'

/** what somebody pulls with the mouse: so wide and so high on the screen */
const line = (rx: number, ry: number, k = 1): Line => Array.from({ length: 40 }, (_, i) => {
  const a = (i / 40) * Math.PI * 2, r = 1 + 0.1 * Math.sin(a * 3 + k) + 0.06 * Math.sin(a * 5 + 2 * k), u = Math.cos(a) * rx * r, v = Math.sin(a) * ry * r
  return [Math.round((u + v) * 70.7) / 100, Math.round((v - u) * 70.7) / 100]
})
const plan = (p: Line, nature?: string): Plan => ({ id: 'form', name: 'Form', ...(nature ? { nature } : {}), blocks: landform({ kind: 'land', name: 'Land', shape: p, h: 2 }, { nature }) }) as Plan
const usedBy = (d: Drawing) => {
  let [x0, y0, x1, y1] = [PAPER.w, PAPER.h, 0, 0]
  d.sheet.part.forEach((v, i) => { if (v) { const x = i % PAPER.w, y = Math.floor(i / PAPER.w); x0 = Math.min(x0, x), x1 = Math.max(x1, x + 1), y0 = Math.min(y0, y), y1 = Math.max(y1, y + 1) } })
  return usedOf({ x0, y0, x1, y1 }).part
}

describe('the first line on the ocean', () => {
  it.each([[31, 24], [23, 41], [28, 34, 'jungle'], [40, 40, 'snow'], [48, 20, 'sand']] as [number, number, string?][])('fits into one painting, however big somebody pulls it: %d by %d', (rx, ry, nature) => {
    expect(usedBy(new Drawing().draw(rich(plan(line(rx, ry), nature))))).toBeLessThan(1)
  })
  it('has a landing, a floor, a terrace and rock in the back, and Thor gets up all the stairs', () => {
    const p = plan(line(26, 28)), d = new Drawing().draw(p), h = (kind: string) => p.blocks.filter((b: Block) => b.kind === kind).map((b) => b.h ?? 0)
    expect(Math.min(...h('land'))).toBe(1.5)
    expect(new Set([...h('land'), ...h('hill')]).size).toBeGreaterThan(5)
    expect(p.blocks.filter((b) => b.kind === 'stairs').length).toBe(3)
    expect(d.problems).toEqual([])
    const w = new Walk(d), floor = p.blocks.find((b) => b.name === 'Terrace')!.shape!, at = floor.reduce((s, q) => [s[0] + q[0] / floor.length, s[1] + q[1] / floor.length], [0, 0])
    expect(w.lit.reduce((n: number, v: number) => n + (v === 2 ? 1 : 0), 0)).toBeGreaterThan(20000)
    expect(at[0]).toBeLessThan(0)
  })
  it('never has a volcano or a house that nobody asked for', () => {
    for (const nature of ['lava', 'snow', 'stone']) {
      const p = plan(line(26, 28), nature), all = rich(p)
      expect(all.blocks.some((b) => b.side === 'peak' || b.kind === 'house')).toBe(false)
    }
  })
  it('stays a small rock when the line is small', () => expect(plan(line(3, 3)).blocks.length).toBe(1))
})

describe('an island that began before', () => {
  it('keeps its old edges, because its painting lies over them', async () => {
    const { Hands } = await import('../src/blocks/hands.ts'), old: Plan = { id: 'o', name: 'o', blocks: [{ kind: 'land', shape: line(12, 12), h: 4 }] } as Plan
    const h = new Hands(old)
    h.light('night')
    expect(h.plan.since).toBeUndefined()
    const fresh = new Hands({ id: 'n', name: 'n', blocks: [] } as Plan)
    fresh.replan({ ...fresh.plan, blocks: [{ kind: 'land', shape: line(12, 12), h: 4 }] as Block[] })
    expect(fresh.plan.since).toBe(2)
  })
})

describe('the paper', () => {
  it('never cuts an island off, however far somebody builds to the back', async () => {
    const { Hands } = await import('../src/blocks/hands.ts'), h = new Hands({ id: 'n', name: 'n', blocks: [] } as Plan)
    h.replan({ ...h.plan, blocks: [{ kind: 'land', shape: line(20, 20).map(([x, y]) => [x - 50, y - 50] as [number, number]), h: 4 }, { kind: 'house', at: [-50, -50], size: [4, 4] }] as Block[] })
    for (let i = 0; i < 4 && h.backToMiddle(); i++);
    const { x0, y0, x1, y1 } = h.drawing.bounds, [land, house] = h.plan.blocks, xs = land.shape!.map((q) => q[0]), mid = (Math.min(...xs) + Math.max(...xs)) / 2
    expect(Math.min(x0, y0, PAPER.w - x1, PAPER.h - y1)).toBeGreaterThan(20)
    expect(Math.abs(house.at![0] - mid)).toBeLessThan(2)
  })
})
