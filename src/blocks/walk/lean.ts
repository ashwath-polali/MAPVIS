import { PAPER, STEP } from '../draw/space.ts'

interface Seen { near: ArrayLike<number>; who: ArrayLike<number>; part: ArrayLike<number> }

/** where a pixel of a thing really is, its depth says it exactly */
export function placeAt({ near }: Seen, p: number) {
  const x = p % PAPER.w, a = (x - PAPER.cx) / STEP, b = ((p - x) / PAPER.w - PAPER.cy) / STEP, k = ((near[p] + b) * 2) / 3
  return { x: (k + a) / 2, y: (k - a) / 2, h: near[p] - k }
}
/** he can walk on a side of a thing that leans no more than a ramp. Build and Finish both ask here, so he gets to the same places on both */
export function leans(s: Seen, p: number): boolean {
  const { who, part } = s, next = (step: number) => [2, -2, 1, -1].map((k) => k * step).find((k) => p + k >= 0 && p + k < who.length && who[p + k] === who[p] && part[p + k] === part[p]), a = next(1), b = next(PAPER.w)
  if (!a || !b) return false
  const o = placeAt(s, p), [q, r] = [placeAt(s, p + a), placeAt(s, p + b)].map((v) => [v.x - o.x, v.y - o.y, v.h - o.h]), n = [q[1] * r[2] - q[2] * r[1], q[2] * r[0] - q[0] * r[2], q[0] * r[1] - q[1] * r[0]]
  return Math.abs(n[2]) > Math.hypot(...n) * 0.78
}
