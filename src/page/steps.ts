import type { Block, Plan } from '../blocks/plan.ts'
import { called } from '../blocks/groups.ts'

const WORDS: [string, (keyof Block)[]][] = [['Moved', ['at', 'from', 'to', 'along', 'box', 'shape', 'round', 'holes', 'z', 'on']], ['Height', ['h', 'h2', 'rise']], ['Name', ['name', 'answers']], ['Group', ['group']], ['Drawing', ['art']], ['Hidden', ['hidden']], ['Locked', ['locked']]]
const first = (s: string) => s[0].toUpperCase() + s.slice(1)

/** what somebody did between two plans, in two or three words */
export function stepOf(a: Plan, b: Plan): string {
  const was = new Set(a.blocks), now = new Set(b.blocks), more = b.blocks.length - a.blocks.length, of = (all: Block[]) => { const n = all.length, [q] = all; return n ? `${first(called(q))}${n > 1 ? ` and ${n - 1} more` : ''}` : '' }
  const came = b.blocks.filter((q) => !was.has(q)), gone = a.blocks.filter((q) => !now.has(q))
  if (more > 0) return `${of(came.slice(-more))} added`
  if (more < 0) return `${of(gone.length > -more ? gone.filter((q) => !came.some((c) => c.name === q.name && c.kind === q.kind)).slice(0, -more) : gone)} deleted`
  if (!came.length) return a.nature !== b.nature ? 'Made of' : a.spots !== b.spots ? 'Host or game moved' : a.groups !== b.groups ? 'Group' : a.edges !== b.edges || a.free !== b.free ? 'Plants' : 'Island'
  const [q] = came, p = gone.find((g) => g.kind === q.kind && g.name === q.name) ?? gone[0], keys = p ? (Object.keys({ ...p, ...q }) as (keyof Block)[]).filter((k) => JSON.stringify(p[k]) !== JSON.stringify(q[k])) : []
  const word = keys.some((k) => ['color', 'color2', 'top', 'rock', 'wall', 'cloth', 'goods', 'tiles', 'ribs'].includes(k)) ? 'Color' : (WORDS.find(([, all]) => keys.some((k) => all.includes(k)))?.[0] ?? 'Shape')
  return `${word}: ${of(came)}`
}
