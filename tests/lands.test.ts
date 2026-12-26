import { afterEach, describe, expect, it } from 'vitest'
import { Drawing } from '../src/blocks/drawing.ts'
import type { Line, Pt } from '../src/blocks/draw/lines.ts'
import { inside, offLine } from '../src/blocks/draw/lines.ts'
import { PAPER, atX, atY } from '../src/blocks/draw/space.ts'
import { LANDS, landOf } from '../src/blocks/lands/index.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { isFloor } from '../src/blocks/plan.ts'
import { usedOf } from '../src/blocks/room.ts'
import { Walk } from '../src/blocks/walk/walk.ts'
import { rich } from '../src/paint/rich.ts'

/** a line somebody pulls round an island: so wide and so high on the screen. it begins in front, 0 is right and 90 is straight down */
const blob = (rx: number, ry: number, begin: number, r: (a: number) => number): Line => Array.from({ length: 44 }, (_, i) => {
  const a = (begin * Math.PI) / 180 + (i / 44) * Math.PI * 2, u = Math.cos(a) * rx * r(a), v = Math.sin(a) * ry * r(a)
  return [Math.round((u + v) * 70.7) / 100, Math.round((v - u) * 70.7) / 100]
})
const wob = (k: number) => (a: number) => 1 + 0.1 * Math.sin(a * 3 + k) + 0.06 * Math.sin(a * 5 + 2 * k)
const bay = (at: number, k: number) => (a: number) => { const d = Math.atan2(Math.sin(a - at), Math.cos(a - at)); return wob(k)(a) * (1 - 0.5 * Math.exp((-d * d) / 0.22)) }
const LINES: Record<string, Line> = { round: blob(23, 25, 40, wob(1)), long: blob(31, 18, 75, wob(2)), bay: blob(26, 27, 140, bay(0.3, 3)) }

const planOf = (kind: string, line: string, nature?: string): Plan => ({ id: 'form', name: 'Form', since: 2, ...(nature ? { nature } : {}), blocks: landOf(kind, { kind: 'land', name: 'Land', shape: LINES[line], h: 2 }, { nature }) }) as Plan
const usedBy = (d: Drawing) => {
  let [x0, y0, x1, y1] = [PAPER.w, PAPER.h, 0, 0]
  d.sheet.part.forEach((v, i) => { if (v) { const x = i % PAPER.w, y = Math.floor(i / PAPER.w); x0 = Math.min(x0, x), x1 = Math.max(x1, x + 1), y0 = Math.min(y0, y), y1 = Math.max(y1, y + 1) } })
  return usedOf({ x0, y0, x1, y1 }).part
}
/** every spot of a floor that nothing higher lies on */
const spotsOf = (d: Drawing, h: number, p: Line) => {
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), out: Pt[] = []
  for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.5) for (let y = Math.min(...ys); y < Math.max(...ys); y += 0.5) if (inside(p, x, y) && Math.abs((d.floor(x, y) ?? -9) - h) < 0.01) out.push([x, y])
  return out
}

// drawing takes a while, so vitest gets a moment in between to say how far it is
afterEach(() => new Promise<void>((done) => setTimeout(done, 0)))

describe.each(LANDS.map((k) => [k.id, k.name]))('%s', (id) => {
  it.each([['round', undefined], ['long', 'snow'], ['bay', 'lava']] as [string, string | undefined][])('is an island for Thor out of a %s line, made of %s', (line, nature) => {
    const plan = planOf(id, line, nature), p = LINES[line], d = new Drawing().draw(plan), dock = plan.blocks.find((b) => b.kind === 'dock')!
    expect(plan.blocks.length > 5).toBe(id !== 'plain')
    // all of it stays inside the line. only the dock goes out on the water
    for (const b of plan.blocks) if (b.kind !== 'dock') for (const [x, y] of [...(b.shape ?? []), ...(b.box ? [[b.box[0], b.box[1]], [b.box[2], b.box[3]]] : []), ...(b.from ? [b.from, b.to as Pt] : []), ...(b.at ? [b.at] : [])] as Line) expect(inside(p, x, y) || offLine(p, x, y, true) < 0.8, `${b.kind} ${b.name ?? ''} at ${x} ${y}`).toBe(true)
    expect(usedBy(new Drawing().draw(rich(plan)))).toBeLessThan(1)
    // the ship lands where the line begins. a line that is too big for one painting gets a little smaller
    expect(Math.hypot(dock.from![0] - p[0][0], dock.from![1] - p[0][1])).toBeLessThan(7)
    const w = new Walk(d), wrong = [...d.problems, ...w.problems]
    expect(wrong).toEqual([])
    // he gets to every floor that isn't rock, to most of it
    const floors = plan.blocks.filter((b: Block) => isFloor(b) && b.walk !== false && b.kind !== 'hill').map((b) => ({ name: b.name, all: spotsOf(d, b.h!, b.shape ?? [[b.box![0], b.box![1]], [b.box![2], b.box![1]], [b.box![2], b.box![3]], [b.box![0], b.box![3]]]), h: b.h! })).filter((q) => q.all.length > 12)
    expect(floors.length).toBeGreaterThan(0)
    for (const { name, all, h } of floors) expect(all.filter(([x, y]) => w.reaches(atX(x, y), atY(x, y, h))).length / all.length, `${name} ${h}`).toBeGreaterThan(0.5)
    // one of them has room for a host and a crowd
    const wide = floors.some(({ all, h }) => all.some(([x, y]) => { for (let u = 0; u <= 8; u++) for (let v = 0; v <= 8; v++) if (Math.abs((d.floor(x + u, y + v) ?? -9) - h) > 0.3) return false; return true }))
    expect(wide).toBe(true)
  })
  it('stays a small rock when the line is tiny, and always has a dock when it is bigger than that', () => {
    const of = (size: number) => landOf(id, { kind: 'land', shape: blob(size, size, 40, wob(1)), h: 2 }, {}).map((b) => b.kind)
    expect(of(3)).toEqual(['land'])
    for (const size of [6, 8, 10]) expect(of(size)).toContain('dock')
  })
})
