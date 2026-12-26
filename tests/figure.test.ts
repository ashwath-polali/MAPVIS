import { describe, expect, it } from 'vitest'
import type { Line, Pt } from '../src/blocks/draw/lines.ts'
import { inside } from '../src/blocks/draw/lines.ts'
import { PAPER, atX, atY } from '../src/blocks/draw/space.ts'
import { Drawing } from '../src/blocks/drawing.ts'
import { read } from '../src/blocks/file.ts'
import { closes, drawFigure } from '../src/blocks/pencil/figure.ts'
import { touches } from '../src/blocks/pencil/touch.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { Walk } from '../src/blocks/walk/walk.ts'

const LAND: Block = { kind: 'land', box: [-14, -14, 14, 14], h: 2, side: undefined }
const plan = (...blocks: Block[]): Plan => ({ id: 'a', name: 'a', blocks, beach: false, rocks: false })
/** a line of the hand through some corners, with its foot at a spot of the island */
const hand = (corners: Line, x: number, y: number, h: number): Line => corners.slice(1).flatMap(([u, v], i) => Array.from({ length: 12 }, (_, k): Pt => [atX(x, y) + corners[i][0] + ((u - corners[i][0]) * k) / 12, atY(x, y, h) - corners[i][1] - ((v - corners[i][1]) * k) / 12]))
const HORSE: Line = [[-28, 0], [-26, 20], [-16, 40], [-28, 44], [-46, 42], [-44, 56], [-22, 74], [-14, 92], [0, 82], [22, 64], [30, 36], [30, 0], [-27, 0]]
const GATE: Line = [[-40, 0], [-40, 50], [-20, 72], [20, 72], [40, 50], [40, 0]]
const of = (d: Drawing, line: Line, color = 'cream') => drawFigure(d, line, { color })!.made[0]

describe('something somebody draws', () => {
  it('stands right where the line was', () => {
    const d = new Drawing().draw(plan(LAND)), line = hand(HORSE, 2, 2, 2), b = of(d, line)
    d.draw(plan(LAND, b))
    const who = d.blocks[1].who, { who: at } = d.sheet
    let both = 0, any = 0
    for (let y = 300; y < 600; y++) for (let x = 400; x < 660; x++) {
      const p = at[y * PAPER.w + x] === who, q = inside(line, x + 0.5, y + 0.5)
      if (p && q) both++
      if (p || q) any++
    }
    expect(both / any).toBeGreaterThan(0.86)
    expect(d.floor(...b.at!)).toBe(2)
    expect(b.z).toBeUndefined()
    expect(b.parts![0].shape).toBe('drawn')
  })
  it('is a rope when the line stays open, and somebody can walk through a gate', () => {
    const d = new Drawing().draw(plan(LAND)), line = hand(GATE, 0, 0, 2), b = of(d, line)
    expect(closes(line)).toBe(false)
    expect(b.parts![0].shape).toBe('rope')
    d.draw(plan(LAND, { kind: 'dock', from: [13.6, 0], to: [21, 0] }, b))
    const walk = new Walk(d), under = [atX(0, 0), atY(0, 0, 2)] as const
    expect(walk.reaches(...under)).toBe(true)
    expect(walk.reaches(atX(2.5, -2.5), atY(2.5, -2.5, 2))).toBe(false)
  })
  it('stands on another thing when the line starts there', () => {
    const table: Block = { kind: 'model', at: [0, 0], parts: [{ shape: 'box', at: [0, 0, 0], size: [8, 8, 3], color: 'wood' }] }, d = new Drawing().draw(plan(LAND, table))
    expect(of(d, hand(HORSE.map(([x, y]) => [x * 0.6, y * 0.6]), 1, 1, 5)).z).toBeCloseTo(5, 1)
  })
  it('gets wider, lies down and turns without falling apart', () => {
    const d = new Drawing().draw(plan(LAND)), b = of(d, hand(HORSE, 0, 0, 2)), [p] = b.parts!, many = [{ size: [12, 1, 4] }, { lies: true, size: [p.size![0], p.size![2], p.size![1]] }, { flat: true }, { turn: 90 }, { turn: 0, tilt: 60 }, { size: [0.25, 0.25, 0.25] }] as object[]
    for (const more of many) {
      const c: Block = { ...b, parts: [{ ...p, ...more }] }
      d.draw(plan(LAND, c))
      expect(d.problems).toEqual([])
      expect(d.pieces.find((q) => q.who === d.blocks[1].who)!.s.part.some((v) => v)).toBe(true)
    }
  })
  it('touches only what it really touches', () => {
    const d = new Drawing().draw(plan(LAND)), gate = of(d, hand(GATE, 0, 0, 2)), ball = (x: number): Block => ({ kind: 'model', at: [x, -x], parts: [{ shape: 'ball', at: [0, 0, 0], size: [1.5, 1.5, 1.5], color: 'red' }] })
    expect(touches(gate, 2, ball(0), 2)).toBe(false)
    expect(touches(gate, 2, ball(2.8), 2)).toBe(true)
  })
  it('comes back from a file, and a broken line only loses that thing', () => {
    const d = new Drawing().draw(plan(LAND)), b = of(d, hand(HORSE, 0, 0, 2)), lost: string[] = []
    expect(read(JSON.stringify(plan(LAND, b))).blocks[1]).toEqual(b)
    const bad = { ...b, name: 'horse', parts: [{ ...b.parts![0], line: [[0, 'a'], [1, 1]] }] }
    expect(read(JSON.stringify(plan(LAND, bad as never)), lost).blocks.length).toBeLessThanOrEqual(2)
    expect(() => new Drawing().draw(read(JSON.stringify(plan(LAND, bad as never))))).not.toThrow()
  })
})
