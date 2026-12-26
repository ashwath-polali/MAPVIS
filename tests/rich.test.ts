import { SIDE } from '../src/blocks/draw/space.ts'
import { describe, expect, it } from 'vitest'
import { Drawing } from '../src/blocks/drawing.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { rich } from '../src/paint/rich.ts'

const plan = (...blocks: object[]) => ({ id: 'a', name: 'a', size: 'small', spots: { host: [0, 6], dock: [0, 14] }, blocks }) as unknown as Plan

describe('what grows and breaks by itself', () => {
  it('slopes and round sides are as rich as cliffs', () => {
    // how many different tones there are on its sides
    const of = (side?: string) => { const { ground: g } = new Drawing().draw(plan({ kind: 'land', h: 6, box: [-14, -14, 14, 14], ...(side ? { side } : {}) })), all = new Map<string, number>(); g.part.forEach((p, i) => { if (p === SIDE) { const k = [0, 1, 2].map((c) => g.rgb[3 * i + c] >> 3).join(); all.set(k, (all.get(k) ?? 0) + 1) } }); return [...all.values()].filter((n) => n > 12).length }
    const cliff = of()
    expect(cliff).toBeGreaterThan(5)
    expect(of('soft')).toBeGreaterThan(cliff * 0.25)
    expect(of('round')).toBeGreaterThan(cliff * 0.25)
  })
  it('nothing grows on a small bridge of land, because that is where people walk', () => {
    const p = plan({ kind: 'land', h: 4, box: [-16, -16, 16, -4] }, { kind: 'land', h: 4, box: [-1.5, -4, 1.5, 4] }, { kind: 'land', h: 4, box: [-16, 4, 16, 16] }), more = rich(p).blocks.slice(p.blocks.length) as (Block & { at: [number, number] })[]
    expect(more.length).toBeGreaterThan(20)
    expect(more.filter((b) => b.z === 4 && Math.abs(b.at[0]) < 0.6 && Math.abs(b.at[1]) < 3)).toEqual([])
  })
})
