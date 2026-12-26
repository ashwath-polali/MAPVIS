import type { Spot } from '../blocks/boards.ts'
import type { Plan } from '../blocks/plan.ts'

const KEY = 'mapvis.side', island = () => location.pathname.split('/').slice(0, 3).join('/')
/** another page wants somebody to draw on this side of a shape */
export const sendToSide = (s: Spot) => sessionStorage.setItem(KEY, JSON.stringify({ ...s, island: island() }))
/** the side that was asked for, once, and only on the same island */
export function sentTo(plan: Plan): Spot | null {
  const text = sessionStorage.getItem(KEY)
  sessionStorage.removeItem(KEY)
  if (!text) return null
  try { const { island: of, ...s } = JSON.parse(text) as Spot & { island: string }; return of === island() && plan.blocks[s.block]?.kind === 'model' ? s : null } catch { return null }
}
