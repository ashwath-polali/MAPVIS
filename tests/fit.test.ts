import { describe, expect, it } from 'vitest'
import { Drawing } from '../src/blocks/drawing.ts'
import { Hands } from '../src/blocks/hands.ts'
import { hintsFor } from '../src/blocks/hints/hints.ts'
import { joined } from '../src/blocks/links.ts'
import { shifted } from '../src/blocks/moved.ts'
import { picture, tooBig } from '../src/blocks/picture.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { turned } from '../src/blocks/turn.ts'
import { Walk } from '../src/blocks/walk/walk.ts'

/** an island with a hill, stairs, a dock and a few things, so many steps wide and deep */
const isle = (r: number, deep = r): Plan => ({
  id: 'r', name: 'r', spots: { host: [4, 6], game: { at: [8, 2], label: 'Go' } }, blocks: [
    { kind: 'land', round: [0, 0, r, deep], h: 2 }, { kind: 'hill', shape: [[-16, -12], [-10, -16], [-4, -12], [-4, -5], [-10, -3], [-16, -6]], h: 6, walk: true }, { kind: 'pool', round: [12, -6, 4] }, { kind: 'path', along: [[0, deep - 1], [0, 0], [-2, -8]], wide: 2 },
    { kind: 'stairs', from: [-4.6, -8.5], to: [-0.4, -8.5], wide: 3 }, { kind: 'dock', from: [0, deep - 0.4], to: [0, deep + 7] }, { kind: 'house', at: [10, 10], size: [6, 5] }, { kind: 'tree', at: [r - 3, 0] },
    { kind: 'model', name: 'a giant bone made of stone, leaning on a rock', at: [-10, 12], parts: [{ shape: 'box', at: [0, 0, 0], size: [10, 4, 6] }] }, { kind: 'model', name: 'star', at: [-10, 12], z: 8, parts: [{ shape: 'ball', at: [0, 0, 0], size: [2, 2, 2] }] },
  ],
})
const tips = (h: Hands) => hintsFor(h.drawing, new Walk(h.drawing))

describe('an island that is a little too big', () => {
  const h = new Hands(isle(33)), first = h.plan
  h.pencil = true
  it('says how much, and gets a button', () => {
    const [tip] = tips(h)
    expect(tip).toMatchObject({ id: 'big', fit: true, must: true })
    expect(tip.text).toMatch(/^\d+ percent too (big|wide|tall) to paint\.$/)
  })
  it('fits after one click', () => {
    const k = h.fit()
    expect(k).toBeGreaterThan(0.75)
    expect(k).toBeLessThan(1)
    expect(tooBig(h.drawing)).toBe(null)
    expect(() => picture(h.drawing)).not.toThrow()
    expect(tips(h).some((t) => t.id === 'big')).toBe(false)
  })
  it('keeps what belongs together together', () => {
    const { blocks, spots } = h.plan, of = (kind: string) => blocks.find((b) => b.kind === kind)!, d = h.drawing
    for (const b of d.blocks.filter((b) => ['stairs', 'dock'].includes(b.kind))) expect(joined(b, d)).toBe(true)
    expect(of('hill').h).toBe(6)
    expect(of('path').wide).toBe(2)
    const a = of('stairs').from!, z = of('stairs').to as [number, number]
    expect(Math.hypot(a[0] - z[0], a[1] - z[1])).toBeCloseTo(4.2, 1)
    expect(d.problems).toEqual([])
    expect(d.floor(...(spots!.host as [number, number]))).toBe(2)
    expect(spots!.game).toMatchObject({ label: 'Go' })
    // the star still lies on top of the bone
    const [bone, star] = blocks.filter((b) => b.kind === 'model')
    expect(star.z).toBeCloseTo(2 + bone.parts![0].size![2], 1)
    expect(star.at).toEqual(bone.at)
  })
  it('is back after one undo', () => {
    h.undo()
    expect(h.plan).toBe(first)
    expect(h.canUndo).toBe(false)
  })
})

describe('other islands', () => {
  it('that fit stay how they are', () => {
    const h = new Hands(isle(20)), { plan } = h
    expect(h.fit()).toBe(1)
    expect(h.plan).toBe(plan)
    expect(h.canUndo).toBe(false)
  })
  it('that are much too big only get the sentence', () => {
    const [big] = tips(new Hands(isle(44))).filter((t) => t.id === 'big')
    expect(big.must).toBe(true)
    expect(big.fit).toBe(undefined)
  })
  it('that were painted already keep their paper until they outgrow it', () => {
    const own = { ...isle(14), origin: [256, 256], paper: [512, 512] } as Plan
    expect(picture(new Drawing().draw(own))).toMatchObject({ w: 512, h: 512, origin: [256, 256] })
    expect(picture(new Drawing().draw({ ...own, blocks: isle(25).blocks })).w).toBeGreaterThan(560)
  })
})

it('a tip says the short name of a thing', () => {
  const h = new Hands({ ...isle(20), blocks: [{ kind: 'land', round: [0, 0, 14], h: 2 }, { kind: 'dock', from: [0, 13.6], to: [0, 20] }, { kind: 'model', name: 'a giant ocean wave made of stone, curling over the beach', at: [4, 4], parts: [{ shape: 'box', at: [0, 0, 0], size: [16, 4, 20] }] }] })
  const all = tips(h).map((t) => t.text).join(' ')
  expect(all).toContain('The giant ocean wave hides')
  expect(all).not.toContain('curling')
})

it('a hole goes where its land goes', () => {
  const b: Block = { kind: 'land', shape: [[0, 0], [10, 0], [10, 10], [0, 10]], holes: [[[3, 3], [6, 3], [6, 6]]], h: 2 }
  expect(shifted(b, 2, -1).holes).toEqual([[[5, 2], [8, 2], [8, 5]]])
  expect(turned(b, [0, 0]).holes![0][0]).toEqual([-3, 3])
})
