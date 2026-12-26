import { STEP, atX, atY } from './draw/space.ts'
import type { Block, Spot3 } from './plan.ts'
import { roomOf, strung } from './exact.ts'
import type { Pt } from './draw/lines.ts'

type Floor = (x: number, y: number) => number | null

/** the spot of a string between its two ends, k goes from 0 to 1. it hangs down in the middle */
export function spotOn(b: Block, floor: Floor): (k: number) => Spot3 {
  const a = b.from!, e = b.to as Pt, h = b.h ?? 6.5, h2 = b.h2 ?? h, sag = b.sag ?? (b.kind === 'bunting' ? 1.2 : 1.5), z = (b.z ?? floor(...a) ?? 0) + (b.on ?? 0), z1 = floor(...e) ?? z
  return (k) => [a[0] + (e[0] - a[0]) * k, a[1] + (e[1] - a[1]) * k, z + h + (z1 + h2 - z - h) * k - sag * 4 * k * (1 - k)]
}

/** where something hangs that comes close to a string with its top or with the mouse: right under it, as far down as it is tall */
export function hung(blocks: Block[], floor: Floor, px: number, py: number, tall: number, near = 7): { at: Pt; z: number } | null {
  let best: { at: Pt; z: number } | null = null, least = near
  for (const b of blocks) {
    if (!strung(b) || b.hidden) continue
    const spot = spotOn(b, floor)
    for (let i = 1; i < 40; i++) {
      const [x, y, z] = spot(i / 40), X = atX(x, y), Y = atY(x, y, z), far = Math.min(Math.hypot(X - px, Y - py), Math.hypot(X - px, Y - (py - tall * STEP)))
      if (far < least) least = far, best = { at: [Math.round(x * 100) / 100, Math.round(y * 100) / 100], z: Math.round((z - tall) * 100) / 100 }
    }
  }
  return best
}

/** which ends of strings are tied to some blocks, and which things hang on some strings */
export function tiedTo(blocks: Block[], which: Set<number>, high: (i: number) => number, floor: Floor): { i: number; end: 'from' | 'to' | 'all' }[] {
  const rooms = [...which].filter((i) => blocks[i].at).map((i) => roomOf(blocks[i], high(i))), out: { i: number; end: 'from' | 'to' | 'all' }[] = []
  const strings = [...which].filter((i) => strung(blocks[i])).map((i) => spotOn(blocks[i], floor))
  blocks.forEach((b, i) => {
    if (which.has(i) || b.locked) return
    if (strung(b)) {
      const spot = spotOn(b, floor)
      for (const [end, k] of [['from', 0], ['to', 1]] as const) { const [x, y, z] = spot(k); if (rooms.some((r) => x > r.x0 - 0.4 && x < r.x1 + 0.4 && y > r.y0 - 0.4 && y < r.y1 + 0.4 && z > r.z0 - 0.3 && z < r.z1 + 0.6)) out.push({ i, end }) }
    } else if (b.at && strings.length) {
      const top = roomOf(b, high(i)).z1
      if (strings.some((spot) => Array.from({ length: 21 }, (_, k) => spot(k / 20)).some(([x, y, z]) => Math.hypot(x - b.at![0], y - b.at![1]) < 0.6 && Math.abs(z - top) < 0.6))) out.push({ i, end: 'all' })
    }
  })
  return out
}
