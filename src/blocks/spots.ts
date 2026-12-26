import type { Pt } from './draw/lines.ts'
import type { Drawing } from './drawing.ts'
import type { Plan, Spot } from './plan.ts'
import { spotAt } from './plan.ts'

export const moveSpot = (s: Spot | undefined, at: Pt): Spot => (s && !Array.isArray(s) ? { ...s, at } : at)

/** the places of the game that stand on some of the blocks */
export function spotsOn(d: Drawing, which: Set<number>): Set<string> {
  return new Set(Object.entries(d.plan.spots ?? {}).filter(([, s]) => {
    const top = d.plateAt(...spotAt(s))
    return !!top && which.has(d.blocks.indexOf(top.b))
  }).map(([name]) => name))
}

/** the plan with some of its places somewhere else */
export function withSpots(plan: Plan, names: Set<string>, go: (p: Pt) => Pt): Plan {
  if (!plan.spots || !names.size) return plan
  return { ...plan, spots: Object.fromEntries(Object.entries(plan.spots).map(([name, s]) => [name, names.has(name) ? moveSpot(s, go(spotAt(s))) : s])) }
}
