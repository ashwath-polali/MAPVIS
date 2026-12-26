import type { Graphics } from './engine/play.js'
import type { Behind, Foot } from './behind.ts'
import type { Pt } from './stage.ts'

// the line that something stands on when somebody brushed over it. one end goes up and down alone, and the middle takes both along

/** the end that's close to here, or -1 for the whole line. near is how close that has to be */
export function footAt(all: Behind[], p: Pt, near: number): { name: string; i: number; from: Pt; q: Foot } | null {
  let best: { name: string; i: number; from: Pt; q: Foot } | null = null
  const least = { end: near, line: near * 0.6 }
  for (const { name, foot: q } of all) q.forEach(([x, y], i) => { const d = Math.hypot(x - p.x, y - p.y); if (d < least.end) { least.end = d; best = { name, i, from: p, q } } })
  if (best) return best
  for (const { name, foot: q } of all) {
    const [[ax, ay], [bx, by]] = q
    if (p.x < ax || p.x > bx) continue
    const d = Math.abs(p.y - (ay + ((by - ay) * (p.x - ax)) / (bx - ax || 1)))
    if (d < least.line) { least.line = d; best = { name, i: -1, from: p, q } }
  }
  return best
}

/** px is how big one pixel of the screen is on the island */
export function drawFeet(g: Graphics, all: Behind[], held: { name: string; i: number } | null, px: number) {
  for (const { name, foot: [a, b] } of all) {
    const lit = held?.name === name
    for (const [width, color] of [[5, 0x0b1a22], [lit ? 3 : 2, lit ? 0xf7ead0 : 0xa9b8ff]]) { g.moveTo(...a); g.lineTo(...b); g.stroke({ width: width * px, color, cap: 'round' }) }
    for (const [i, [x, y]] of [a, b].entries()) g.circle(x, y, (lit && held!.i === i ? 9 : 7) * px).fill({ color: lit && held!.i === i ? 0xf7ead0 : 0xa9b8ff }).stroke({ width: 2 * px, color: 0x0b1a22 })
  }
}
