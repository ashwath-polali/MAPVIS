import type { Block } from '../plan.ts'
import type { Line } from './lines.ts'

export const PATTERNS = ['checkers', 'stripes', 'rings'] as const

/** which field of a pattern a spot is in: how many over, how many down, and if it has the second color */
export type Field = [number, number, boolean]

/** how many squares a floor of checkers has in both directions, when it's a whole number of them */
export function squaresOf(b: Block): [number, number] | null {
  if (!b.box) return b.across && b.down ? [b.across, b.down] : null
  const rim = b.kind === 'plaza' || b.kind === 'quay' ? 2 * (b.rim ?? 0.6) : 0, size = Math.max(0.25, b.slab ?? 3), n = (long: number) => Math.max(1, Math.round((long - rim) / size))
  return [b.across ?? n(b.box[2] - b.box[0]), b.down ?? n(b.box[3] - b.box[1])]
}

/** a floor in two colors. in a box the fields get a bit bigger or smaller until they fit exactly. `rim` is how far from the edge it begins */
export function patternOf(b: Block, p: Line, rim = 0): ((x: number, y: number, deep: number) => Field) | null {
  const kind = b.pattern?.split(' ')[0], size = Math.max(0.25, b.slab ?? 3)
  if (!PATTERNS.includes(kind as never) || !p.length) return null
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x0 = Math.min(...xs) + rim, y0 = Math.min(...ys) + rim, odd = (n: number) => (n & 1) === 1
  // somebody can say how many fields it has in each direction, and a chess board has 8
  const fit = (long: number, many?: number) => (many && long > 0 ? long / many : b.box && long > 0 ? long / Math.max(1, Math.round(long / size)) : size), w = fit(Math.max(...xs) - rim - x0, b.across), h = fit(Math.max(...ys) - rim - y0, b.down)
  if (kind === 'rings') return (_x, _y, deep) => {
    const n = Math.max(0, Math.floor((deep - rim) / size))
    return [n, 0, odd(n)]
  }
  if (kind === 'stripes') {
    const down = b.pattern!.endsWith('y')
    return (x, y) => {
      const n = Math.floor(down ? (y - y0) / h : (x - x0) / w)
      return [n, 0, odd(n)]
    }
  }
  return (x, y) => {
    const n = Math.floor((x - x0) / w), m = Math.floor((y - y0) / h)
    return [n, m, odd(n + m)]
  }
}
