import { describe, expect, it } from 'vitest'
import { Drawing } from '../src/blocks/drawing.ts'
import type { Line, Pt } from '../src/blocks/draw/lines.ts'
import { inside, offLine } from '../src/blocks/draw/lines.ts'
import { atX, atY } from '../src/blocks/draw/space.ts'
import { landOf } from '../src/blocks/lands/index.ts'
import { tooBig } from '../src/blocks/picture.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { Walk } from '../src/blocks/walk/walk.ts'
import { rich } from '../src/paint/rich.ts'

/** a line somebody pulls with the mouse: so wide and so high on the screen, and where it begins. 0 is on the right, 90 in front */
const line = (rx: number, ry: number, begin: number, k: number): Line => Array.from({ length: 40 }, (_, i) => {
  const a = (begin * Math.PI) / 180 + (i / 40) * Math.PI * 2, r = 1 + 0.1 * Math.sin(a * 3 + k) + 0.06 * Math.sin(a * 5 + 2 * k), u = Math.cos(a) * rx * r, v = Math.sin(a) * ry * r
  return [Math.round((u + v) * 70.7) / 100, Math.round((v - u) * 70.7) / 100]
})
const LINES: [string, Line, string?][] = [['round', line(23, 25, 30, 1)], ['wide', line(32, 20, 90, 3), 'snow'], ['small', line(13, 14, 150, 2), 'sand']]
const made = (kind: string, p: Line, nature?: string) => landOf(kind, { kind: 'land', name: 'Land', shape: p, h: 2 }, { nature })
const pointsOf = (b: Block): Line => [...(b.shape ?? []), ...(b.along ?? []), ...(b.from ? [b.from, b.to as Pt] : [])]
/** the walked floors of an island with their outline: land, and decks on posts too */
const floorsOf = (blocks: Block[]) => blocks.filter((b) => ['land', 'plaza', 'pier'].includes(b.kind) && b.name)

/** a test that says nothing for a minute counts as broken, and a slow computer needs that long for a big island */
const breath = () => new Promise((done) => setTimeout(done, 5))

describe.each(['peak', 'ring', 'pair', 'stilts'])('%s', (kind) => {
  it.each(LINES)('becomes an island Thor can walk on out of a %s line', { timeout: 300000 }, async (_name, p, nature) => {
    const blocks = made(kind, p, nature), plan = { id: 'four', name: 'Four', since: 2, ...(nature ? { nature } : {}), blocks } as Plan, d = new Drawing().draw(plan)
    await breath()
    const w = new Walk(d)
    await breath()
    expect(blocks.filter((b) => b.kind !== 'dock').flatMap((b) => pointsOf(b).filter(([x, y]) => !inside(p, x, y) && offLine(p, x, y, true) >= 0.8).map(([x, y]) => `${b.kind} ${b.name ?? ''} at ${x} ${y}`))).toEqual([])
    expect([...d.problems, ...w.problems].map((q) => q.text)).toEqual([])
    const more = rich(plan)
    await breath()
    expect(tooBig(new Drawing().draw(more))).toBe(null)
    await breath()
    // he gets to every floor somebody can see
    const per = new Map<number, [number, number]>(), { on, levels } = w.floors
    on.forEach((v, i) => { if (v) { const q = per.get(v) ?? [0, 0]; per.set(v, [q[0] + 1, q[1] + (w.lit[i] === 2 ? 1 : 0)]) } })
    for (const [v, [all, there]] of per) if (all > 500) expect(there / all, `${levels[v].name} at ${levels[v].h}`).toBeGreaterThan(0.5)
    // and one of them has room for a host and a crowd
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), heights = floorsOf(blocks).map((b) => b.h)
    // the same spots come up again and again, and asking the drawing for each of them takes a minute on a slow computer
    const known = new Map<string, number | null>(), floor = (x: number, y: number) => { const k = `${Math.round(x * 100)} ${Math.round(y * 100)}`; if (!known.has(k)) known.set(k, d.floor(x, y)); return known.get(k) ?? null }
    let wide = false
    for (const step of [2, 0.5]) for (let x = Math.min(...xs); x < Math.max(...xs) && !wide; x += step) for (let y = Math.min(...ys); y < Math.max(...ys) && !wide; y += step) {
      const h = floor(x, y)
      if (h === null || !heights.includes(h) || !w.reaches(atX(x, y), atY(x, y, h))) continue
      wide = true
      for (let u = -4; u <= 4 && wide; u++) for (let v = -4; v <= 4 && wide; v++) wide = Math.abs((floor(x + u, y + v) ?? -9) - h) < 0.3
    }
    expect(wide).toBe(true)
  })
  it('is another island for another line, and the same one for the same line', () => {
    const [a, b] = [line(23, 25, 30, 1), line(23, 25, 150, 4)], what = (all: Block[]) => all.map((q) => `${q.kind} ${q.name ?? ''} ${q.h ?? ''}`).join(), side = (all: Block[]) => { const q = all.find((o) => o.kind === 'dock')!; return Math.sign(q.from![0] - q.from![1]) }
    expect(made(kind, a)).toEqual(made(kind, a))
    expect(what(made(kind, a)) !== what(made(kind, b)) || side(made(kind, a)) !== side(made(kind, b))).toBe(true)
    expect(side(made(kind, a))).not.toBe(side(made(kind, b)))
  })
})
