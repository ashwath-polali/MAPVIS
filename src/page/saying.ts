import type { Pt } from '../blocks/draw/lines.ts'
import { PAPER, atX, atY } from '../blocks/draw/space.ts'
import type { Block, Solid } from '../blocks/plan.ts'
import { standing } from '../blocks/things/solids.ts'
import { hexOf } from './swatches.ts'

/** where the words go on the screen: a corner, the way along the side and the way up */
interface Side { from: Pt; along: Pt; up: Pt; wide: number; tall: number }
interface Screen { toScreen(px: number, py: number): Pt; dots: number }

/** the side of a block that shows the most */
function sideOf(s: Solid, at: Pt, z: number, to: Screen): Side | null {
  const go = standing(s, ...at, z), top = (s.top ?? 1) / 2, on = (x: number, y: number, h: number, out: number): Pt => {
    const p = go([x * out * 2, y * out * 2, h])
    return to.toScreen(atX(p[0], p[1]), atY(...p))
  }
  const around: Pt[] = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], all = around.flatMap((a, i): Side[] => {
    const b = around[(i + 1) % 4], p = on(...a, 0, 0.5), q = on(...b, 0, 0.5), r = on(...a, 1, top), along: Pt = [q[0] - p[0], q[1] - p[1]], up: Pt = [r[0] - p[0], r[1] - p[1]]
    // the sides that look at us run from the left to the right
    return along[0] > 1 && along[0] * up[1] - along[1] * up[0] < 0 ? [{ from: p, along, up, wide: Math.hypot(...along), tall: Math.hypot(...up) }] : []
  })
  return all.sort((a, b) => b.along[0] * b.tall - a.along[0] * a.tall)[0] ?? null
}

/** how high a line is next to its letters */
const HIGH = 0.8

/** the words in as many lines as it takes to be as big as they can. `long` says how long a text is when it's 1 high */
export function fitted(text: string, wide: number, tall: number, long: (s: string) => number): { lines: string[]; size: number } {
  const words = text.split(/\s+/).filter((w) => w)
  let best = { lines: [text], size: 0 }
  for (let n = 1; n <= Math.min(5, words.length); n++) {
    // the shortest line length that still gives n lines
    for (const most of words.flatMap((_, i) => words.slice(i).map((_, k) => long(words.slice(i, i + k + 1).join(' ')))).sort((a, b) => a - b)) {
      const lines: string[] = ['']
      for (const w of words) {
        const more = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${w}` : w
        if (long(more) <= most || !lines[lines.length - 1]) lines[lines.length - 1] = more
        else lines.push(w)
      }
      if (lines.length > n) continue
      const size = Math.min((wide * 0.92) / Math.max(...lines.map(long)), (tall * 0.9) / (lines.length * HIGH))
      if (size > best.size) best = { lines, size }
      break
    }
  }
  return best
}

const dark = (c: string) => [1, 3, 5].reduce((s, i, k) => s + parseInt(c.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k], 0) < 128

/** writes what a block stands for on its side. gives false when it's too small for that or when something is in front of it */
export function paintWords(ctx: CanvasRenderingContext2D, b: Block, z: number, to: Screen, seen: (sx: number, sy: number) => boolean): boolean {
  const s = b.parts?.length === 1 && b.parts[0].shape === 'box' ? (b.parts[0] as Solid) : null, side = s && b.at ? sideOf(s, b.at, z, to) : null
  if (!s || !side || !b.name) return false
  const { from, along, up, wide, tall } = side, spot = (u: number, v: number): Pt => [from[0] + along[0] * u + up[0] * v, from[1] + along[1] * u + up[1] * v]
  ctx.font = '100px Deckhand'
  const { lines, size } = fitted(b.name, wide, tall, (t) => ctx.measureText(t).width / 100)
  if (size < 15 * to.dots) return false
  const tries = Array.from({ length: 21 }, (_, i): Pt => [0.15 + 0.7 * ((i % 7) / 6), 0.3 + 0.2 * Math.floor(i / 7)])
  if (tries.filter((q) => seen(...spot(...q))).length < 17) return false
  ctx.save()
  ctx.setTransform(along[0] / wide, along[1] / wide, -up[0] / tall, -up[1] / tall, from[0] + up[0], from[1] + up[1])
  ctx.font = `${size}px Deckhand`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = dark(hexOf(b.parts![0].color ?? 'grey')) ? '#fff6dc' : '#14212a'
  lines.forEach((t, i) => ctx.fillText(t, wide / 2, tall / 2 + (i - (lines.length - 1) / 2) * size * HIGH))
  ctx.restore()
  return true
}

/** does a pixel of the screen show this block */
export const seenBy = (who: ArrayLike<number>, own: number | undefined, toPaper: (sx: number, sy: number) => Pt) => (sx: number, sy: number) => {
  const [x, y] = toPaper(sx, sy).map(Math.floor)
  return x >= 0 && y >= 0 && x < PAPER.w && y < PAPER.h && who[y * PAPER.w + x] === own
}
