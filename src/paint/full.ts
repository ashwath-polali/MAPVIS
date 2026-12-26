import { Drawing } from '../blocks/drawing.ts'
import type { Plan } from '../blocks/plan.ts'
import { broken } from './cliffs.ts'
import { rich } from './rich.ts'

/** the drawing the painter gets, with full edges and broken cliffs. the page and the server both make it, and it has to come out the same or the server puts its own in */
export function full(plan: Plan, wider: (d: Drawing) => Partial<Plan> | null = () => null): { d: Drawing; own: Partial<Plan> | null } {
  const more = rich(plan)
  let d = new Drawing().draw(more)
  const own = wider(d)
  if (own) d = new Drawing().draw({ ...more, ...own })
  if (plan.edges !== 'bare') broken(d)
  return { d, own }
}
