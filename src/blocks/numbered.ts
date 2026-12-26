import type { Named } from './draw/ground.ts'
import type { Block } from './plan.ts'
import { namesOf } from './plan.ts'

export interface Known { from: Block; b: Named }

/** every block with a number of its own, which it keeps when it changes or when others come and go */
export function numbered(now: Block[], was: Known[]): Known[] {
  const known = new Map(was.map((q) => [q.from, q.b])), still = new Set(now), names = namesOf(now)
  const taken = new Set(now.map((b) => known.get(b)?.who))
  let next = 1
  return now.map((from, i) => {
    let b = known.get(from)
    if (!b) {
      const old = was[i] && !still.has(was[i].from) ? was[i].b.who : 0
      while (taken.has(next)) next++
      const who = old && !taken.has(old) ? old : next
      taken.add(who)
      b = { ...from, who, name: names[i] }
    }
    b.name = names[i]
    return { from, b }
  })
}
