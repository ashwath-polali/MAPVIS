import { describe, expect, it } from 'vitest'
import { patternOf } from '../src/blocks/draw/pattern.ts'
import { atX, atY, PAPER } from '../src/blocks/draw/space.ts'
import { Drawing } from '../src/blocks/drawing.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { settingsOf } from '../src/blocks/settings.ts'
import { turned } from '../src/blocks/turn.ts'
import { Walk } from '../src/blocks/walk/walk.ts'

const plan = (...blocks: Block[]): Plan => ({ id: 'a', name: 'a', blocks, beach: false, rocks: false })
const board: Block = { kind: 'plaza', box: [-12, -12, 12, 12], h: 2, top: 'cream', color2: 'dark', pattern: 'checkers', slab: 3, rim: 0 }
const light = (d: Drawing, x: number, y: number, h = 2) => d.pixels[4 * (Math.floor(atY(x, y, h)) * PAPER.w + Math.floor(atX(x, y)))]

describe('floors with a pattern', () => {
  it('is a chess board with eight fields on every side', () => {
    const d = new Drawing().draw(plan(board)), rows = Array.from({ length: 8 }, (_, y) => Array.from({ length: 8 }, (_, x) => light(d, -10.5 + x * 3, -10.5 + y * 3) > 170))
    rows.forEach((r, y) => r.forEach((on, x) => expect(on, `${x} ${y}`).toBe((x + y) % 2 === 0)))
  })
  it('makes the fields a bit bigger or smaller, so they end where the floor ends', () => {
    const at = patternOf({ ...board, slab: 2.8 }, [[-12, -12], [12, -12], [12, 12], [-12, 12]])!
    expect(at(11.9, 11.9, 0).slice(0, 2)).toEqual([8, 8])
    expect(patternOf({ ...board, slab: 3.1 }, [[-12, -12], [12, -12], [12, 12], [-12, 12]])!(11.9, 0, 0)[0]).toBe(7)
  })
  it('has rings that go along with the edge, on painted ground too', () => {
    const d = new Drawing().draw(plan({ kind: 'land', box: [-12, -12, 12, 12], h: 2 }, { kind: 'patch', round: [0, 0, 8, 8], color: 'red', color2: 'white', pattern: 'rings', slab: 2 })), g = (x: number) => d.pixels[4 * (Math.floor(atY(x, 0, 2)) * PAPER.w + Math.floor(atX(x, 0))) + 1]
    expect([7, 5, 3, 1].map((x) => g(x) > 150)).toEqual([false, true, false, true])
  })
  it('turns with its floor, and nothing else about the floor changes', () => {
    const stripes: Block = { ...board, pattern: 'stripes' }
    expect(turned(stripes).pattern).toBe('stripes y')
    expect(turned(turned(stripes)).pattern).toBe('stripes')
    const plain = new Walk(new Drawing().draw(plan({ ...board, pattern: undefined }, { kind: 'dock', from: [11.6, 0], to: [18, 0] }))), with_ = new Walk(new Drawing().draw(plan(board, { kind: 'dock', from: [11.6, 0], to: [18, 0] })))
    expect(with_.size).toBe(plain.size)
  })
  it('asks for a second color only when there is one', () => {
    expect(settingsOf(board).some((s) => s.key === 'color2')).toBe(true)
    expect(settingsOf({ ...board, pattern: undefined }).some((s) => s.key === 'color2')).toBe(false)
    expect(settingsOf({ kind: 'stall', at: [0, 0] }).some((s) => s.key === 'color2')).toBe(true)
  })
  it('draws a pattern nobody knows as a plain floor', () => {
    expect(new Drawing().draw(plan({ ...board, pattern: 'zebra' })).problems).toEqual([])
  })
})
