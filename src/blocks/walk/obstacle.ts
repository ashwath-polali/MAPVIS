import { PAPER } from '../draw/space.ts'
import { bareName, doing } from '../names.ts'
import type { Floors } from './floors.ts'

const MOST = 400

/** the easiest way to a spot he can't get to, and what stops him on it */
export function obstacle(f: Floors, from: number, to: number, seen: Uint8Array): { why: string; who?: number } {
  if (to < 0) return { why: 'That spot is in the water.' }
  const { w, h, bare, on, solid } = f, cost = new Float64Array(w * h).fill(Infinity), came = new Int32Array(w * h).fill(-1), lines: number[][] = Array.from({ length: MOST + 1 }, () => [])
  const price = (a: number, b: number) => {
    if (on[b]) return !on[a] || f.tied(on[a], on[b]) ? 1 : MOST
    if (solid[b] && bare[b]) return 12
    return bare[b] ? 14 : 30
  }
  cost[from] = 0
  lines[0].push(from)
  let left = 1
  for (let c = 0; left > 0; c++) {
    const line = lines[c % (MOST + 1)]
    lines[c % (MOST + 1)] = []
    for (const i of line) {
      left--
      if (cost[i] !== c) continue
      if (i === to) left = 0
      const x = i % w, y = (i / w) | 0
      for (const k of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
        if (k < 0) continue
        const v = c + price(i, k)
        if (v >= cost[k]) continue
        cost[k] = v
        came[k] = i
        lines[v % (MOST + 1)].push(k)
        left++
      }
    }
  }
  const way: number[] = []
  for (let i = to; i >= 0; i = came[i]) way.push(i)
  way.reverse()
  const name = (who: number) => f.d.blocks.find((b) => b.who === who)?.name ?? 'something', many = new Map<number, number>()
  let water = 0, wall = 0, jump: [number, number] | null = null, last = on[from]
  way.forEach((i, n) => {
    if (seen[i]) last = on[i]
    if (solid[i]) many.set(solid[i], (many.get(solid[i]) ?? 0) + 1)
    else if (!bare[i]) f.d.ground.part[(((i / w) | 0) + f.r.y0) * PAPER.w + (i % w) + f.r.x0] ? wall++ : water++
    const a = n ? on[way[n - 1]] : 0
    if (!jump && on[i] && on[i] !== last && !f.tied(last, on[i]) && (!a || !f.tied(a, on[i]))) jump = [last, on[i]]
  })
  const [who, much] = [...many].sort((a, b) => b[1] - a[1])[0] ?? [0, 0]
  if (jump && !(much > wall + water)) {
    const [a, b] = (jump as [number, number]).map((k) => f.levels[k])
    if (a && b && a.id && Math.abs(a.h - b.h) > 0.3) return { why: water > 6 ? `There is water between ${the(a.name)} and ${the(b.name)}. Build a bridge.` : `There are no stairs between ${the(a.name)} and ${the(b.name)}.` }
  }
  if (water > 6 && water >= much) return { why: 'There is water in between. Build a bridge.' }
  if (much) return { why: `${doing(name(who), 'is', 'are')} in the way.`, who }
  if (wall > 2) return { why: 'Put a path or stairs in between.' }
  return { why: 'The way is too narrow.' }
}

export const the = (name: string, big = false) => `${big ? 'The' : 'the'} ${bareName(name)}`
