import type { Spot } from './spots.ts'

/** the middle of the ring he can press E in. next to something big it lies on the floor in front of it, and not on the thing itself */
export function middle(s: Pick<Spot, 'x' | 'y' | 'meta'>): [number, number] {
  const q = s.meta?.ring
  return Array.isArray(q) && q.length === 2 && q.every((n) => Number.isFinite(n)) ? [s.x + Math.round(q[0]), s.y + Math.round(q[1])] : [s.x, s.y]
}
