import { describe, expect, it } from 'vitest'
import { artOf, cellsOf, fitted, isArt, quartered } from '../src/blocks/art.ts'
import { boardOf, colorsIn, groundOf, onGround, spotUnder, spotsOn, withBoard } from '../src/blocks/boards.ts'
import { mended } from '../src/blocks/check.ts'
import { PAPER, atX, atY } from '../src/blocks/draw/space.ts'
import { Drawing } from '../src/blocks/drawing.ts'
import { read, write } from '../src/blocks/file.ts'
import type { Block, Part, Plan } from '../src/blocks/plan.ts'

const LAND: Block = { kind: 'land', name: 'land', box: [-12, -12, 12, 12], h: 2 }
const thing = (p: Partial<Part>, at: [number, number] = [0, 0]): Block => ({ kind: 'model', name: 'thing', at, parts: [{ shape: 'box', at: [0, 0, 0], size: [4, 4, 4], color: 'white', ...p } as Part] })
const planOf = (...blocks: Block[]): Plan => ({ id: 'test', name: 'Test', rocks: false, beach: false, blocks: [LAND, ...blocks] })
const full = (w: number, h: number, c = 1) => new Uint8Array(w * h).fill(c)
/** how many pixels of the paper look red */
const red = (d: Drawing) => { let n = 0; for (let i = 0; i < d.pixels.length; i += 4) if (d.pixels[i] > 2.2 * d.pixels[i + 1] && d.pixels[i] > 2.2 * d.pixels[i + 2] && d.pixels[i] > 60) n++; return n }

describe('what somebody draws on a side', () => {
  it('is the same after it was kept', () => {
    const cells = new Uint8Array(12 * 7).map((_, i) => (i * 7) % 4), art = artOf(cells, 12, 7, ['#ff0000', '#00ff00', '#0000ff'])!
    expect(isArt(art)).toBe(true)
    expect([...cellsOf(JSON.parse(JSON.stringify(art)))]).toEqual([...cells])
  })
  it('is nothing when it is empty, and forgets colors nobody used', () => {
    expect(artOf(new Uint8Array(9), 3, 3, ['#ff0000'])).toBeUndefined()
    expect(artOf(full(3, 3, 2), 3, 3, ['#ff0000', '#00ff00'])).toMatchObject({ colors: ['#00ff00'], px: 'a9' })
  })
  it('turns four times and is itself again', () => {
    const cells = new Uint8Array(15).map((_, i) => i)
    expect([...quartered(cells, 5, 3, 1).slice(0, 3)]).toEqual([10, 5, 0])
    expect([...quartered(quartered(cells, 5, 3, 1), 3, 5, 3)]).toEqual([...cells])
    expect(fitted(cells, 5, 3, 10, 6)).toHaveLength(60)
  })
  it('stays out when somebody broke it, and the thing stays', () => {
    const b = thing({ art: { y: { w: 2, h: 2, colors: ['red'], px: 'a4' } } })
    expect(mended(b)?.parts?.[0]).not.toHaveProperty('art')
    expect(mended(thing({}))?.parts).toHaveLength(1)
  })
})

describe('a side', () => {
  it('has a cell for every pixel of the painting', () => {
    const plan = planOf(thing({})), d = new Drawing().draw(plan), sides = spotsOn(d, 1)
    expect(sides.map((s) => s.name).sort()).toEqual(['left side', 'right side', 'top'])
    for (const s of sides) {
      const b = boardOf(d, plan, s)!
      expect([b.w, b.h]).toEqual([32, 32])
      const on = new Drawing().draw({ ...plan, blocks: [LAND, withBoard(plan.blocks[1], b, full(32, 32), ['#ff0000'])] })
      expect(red(on)).toBeGreaterThan(32 * 32 * 0.9)
      expect(red(on)).toBeLessThan(32 * 32 * 1.12)
    }
  })
  it('shows the picture the right way round', () => {
    const plan = planOf(thing({})), d = new Drawing().draw(plan)
    for (const name of ['left side', 'right side']) {
      const b = boardOf(d, plan, spotsOn(d, 1).find((s) => s.name === name)!)!, cells = new Uint8Array(32 * 32)
      for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) cells[y * 32 + x] = 1
      const on = new Drawing().draw({ ...plan, blocks: [LAND, withBoard(plan.blocks[1], b, cells, ['#ff0000'])] }), z = 2, mid = name === 'left side' ? [0, 2] : [2, 0]
      let x = 0, y = 0, n = 0
      for (let i = 0; i < on.pixels.length; i += 4) if (on.pixels[i] > 2.2 * on.pixels[i + 1] && on.pixels[i] > 60) (x += (i / 4) % PAPER.w), (y += Math.floor(i / 4 / PAPER.w)), n++
      expect(x / n).toBeLessThan(atX(mid[0], mid[1]) - 6)
      expect(y / n).toBeLessThan(atY(mid[0], mid[1], z + 2) - 2)
    }
  })
  it('opens again the way it was, also when the thing was turned', () => {
    for (const p of [{}, { shape: 'tube' }, { shape: 'ball' }, { shape: 'drawn', flat: true, size: [4, 0.5, 4], line: [[0, 0], [1, 0], [0.5, 1]] }] as Partial<Part>[]) {
      const plan = planOf(thing(p)), d = new Drawing().draw(plan), spot = spotUnder(d, 1)!, b = boardOf(d, plan, spot)!, cells = new Uint8Array(b.w * b.h).map((_, i) => (i % 5 === 0 ? 1 : 0)), now = withBoard(plan.blocks[1], b, cells, ['#ff0000'])
      const again = boardOf(new Drawing().draw({ ...plan, blocks: [LAND, now] }), { blocks: [LAND, now] }, spot)!
      expect([...again.cells]).toEqual([...cells])
    }
    const spun = { ...thing({}), parts: [{ ...thing({}).parts![0], turn: 90 }] }, plan = planOf(spun), d = new Drawing().draw(plan)
    for (const s of spotsOn(d, 1)) expect(boardOf(d, plan, s)!.w).toBe(32)
  })
  it('of a house and of a sign works too', () => {
    const plan = planOf({ kind: 'house', name: 'house', at: [-4, 0], size: [5, 5] }, { kind: 'screen', name: 'scoreboard', at: [5, 0] }), d = new Drawing().draw(plan), none = red(d)
    for (const i of [1, 2]) {
      const b = boardOf(d, plan, spotUnder(d, i)!)!, blocks = plan.blocks.map((q, k) => (k === i ? withBoard(q, b, full(b.w, b.h), ['#ff0000']) : q))
      expect(red(new Drawing().draw({ ...plan, blocks })) - none).toBeGreaterThan(300)
      // a bigger house takes it along
      const big = blocks.map((q) => (q.kind === 'house' ? { ...q, size: [7, 7] as [number, number] } : q))
      if (i === 1) expect(red(new Drawing().draw({ ...plan, blocks: big })) - none).toBeGreaterThan(500)
    }
  })
  it('comes back out of the file', () => {
    const plan = planOf(thing({})), d = new Drawing().draw(plan), b = boardOf(d, plan, spotUnder(d, 1)!)!, now = { ...plan, blocks: [LAND, withBoard(plan.blocks[1], b, full(b.w, b.h), ['#ff0000'])] }
    expect(read(write(now)).blocks).toEqual(now.blocks)
    expect(colorsIn(now.blocks)[0]).toBe('#ff0000')
  })
})

describe('a drawing on the ground', () => {
  it('has a pixel for every cell and is as small as it can be', () => {
    const plan = planOf(), d = new Drawing().draw(plan), g = groundOf(d, 0, 0, 2), cells = new Uint8Array(g.w * g.h)
    expect([g.w, g.h]).toEqual([192, 192])
    for (let y = 80; y < 112; y++) for (let x = 60; x < 124; x++) cells[y * g.w + x] = 1
    const b = onGround(g, cells, ['#ff0000'])!, on = new Drawing().draw({ ...plan, blocks: [LAND, b] })
    expect(b.box).toEqual([-4.5, -2, 3.5, 2])
    expect(red(on)).toBe(64 * 32)
    expect(on.blockAt(atX(0, 0), atY(0, 0, 2))).toBe(1)
    const again = groundOf(on, 0, 0, 2, 1)
    expect([...again.cells]).toEqual([...cells])
    expect(onGround(again, new Uint8Array(cells.length), [], b)).toBeNull()
  })
  it('lets a click through where nobody drew', () => {
    const plan = planOf(), d = new Drawing().draw(plan), g = groundOf(d, 0, 0, 2), cells = new Uint8Array(g.w * g.h)
    cells[40 * g.w + 40] = cells[150 * g.w + 150] = 1
    const on = new Drawing().draw({ ...plan, blocks: [LAND, onGround(g, cells, ['#ff0000'])!] })
    expect(on.blockAt(atX(0, 0), atY(0, 0, 2))).toBe(0)
  })
})
