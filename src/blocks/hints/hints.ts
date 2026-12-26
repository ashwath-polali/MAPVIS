import type { Pt } from '../draw/lines.ts'
import { along, inside } from '../draw/lines.ts'
import { STEP, atX, atY } from '../draw/space.ts'
import type { Drawing } from '../drawing.ts'
import { bareName, briefly, doing, them } from '../names.ts'
import { inked, roomUp, tooBig } from '../picture.ts'
import { isFloor } from '../plan.ts'
import type { Walk } from '../walk/walk.ts'
import type { Look, Place } from './measure.ts'
import { measure } from './measure.ts'

/** one sentence about the island, the pixel of the paper it is about and the block, as a place in the plan. `must` is what stops the island from working */
export interface Hint { id: string; /** what's wrong or missing, in a few words */ text: string; /** what helps, for somebody who asks */ more?: string; must?: true; x?: number; y?: number; block?: number; /** a button can make the whole island a little smaller */ fit?: true }

/** what the six finished islands have in common, with a little room */
export const GOOD = { share: 0.035, tall: 0.3, heights: 3, room: 0.6, hidden: 0.36, bareEdge: 14, empty: 5.5 }

const PLACES: Record<string, string> = { host: 'the host', game: 'the game', board: 'the board' }
/** an island that has to lose more than a quarter needs somebody who thinks about it */
const MOST = 4 / 3
/** how many steps he is tall */
const THOR = 3
const COUNT = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']

/** everything there is to say about an island, the most important thing first */
export function hintsFor(d: Drawing, walk: Walk): Hint[] {
  const all: Hint[] = [...musts(d, walk), ...(d.blocks.some(isFloor) ? advice(d, measure(d, walk)) : []), ...walk.problems.filter((p) => p.apart).map((p) => ({ id: 'apart', ...cut(p.text), x: p.x, y: p.y }))], say = briefly(d.plan)
  return all.map((h) => ({ ...h, text: say(h.text), ...(h.more ? { more: say(h.more) } : {}) }))
}

/** the first sentence says what's wrong, and the rest says what helps */
const cut = (text: string) => { const [, first, more] = /^(.+?\.) (.+)$/.exec(text) ?? [, text]; return { text: first!, ...(more ? { more } : {}) } }

const placeOf = (d: Drawing, who?: number) => {
  const block = who ? d.blocks.findIndex((b) => b.who === who) : -1
  return block < 0 ? {} : { block }
}

function musts(d: Drawing, walk: Walk): Hint[] {
  const over = tooBig(d), out: Hint[] = over ? [{ id: 'big', text: `${Math.max(1, Math.round(100 * over.times - 100))} percent too ${over.how} to paint.`, must: true, ...(over.times < MOST ? { fit: true } : {}) }] : []
  out.push(...d.problems.map((p): Hint => ({ id: 'broken', ...cut(p.text.replace(/\b(the) (?:the|an?) /gi, '$1 ')), must: true, ...where(d, p.who), ...placeOf(d, p.who) })))
  for (const p of walk.problems) if (!p.apart) out.push({ id: 'way', ...cut(p.text), must: true, x: p.x, y: p.y })
  for (const g of walk.goals) if (!g.ok) out.push({ id: g.name, text: `Thor can't get to ${PLACES[g.name] ?? g.name}.`, ...(g.why ? { more: g.why } : {}), must: true, x: g.x, y: g.y, ...placeOf(d, g.who) })
  const named = new Set(walk.goals.map((g) => g.name))
  if (d.docks.length) for (const [name, text] of [['host', 'No spot for the host yet.'], ['game', 'No spot for the game yet.'], ['board', 'No board for the scores yet.']]) if (!named.has(name)) out.push({ id: name, text, must: true })
  return out
}

function advice(d: Drawing, m: Look): Hint[] {
  const out: Hint[] = [], back = behind(d), name = (who: number) => said(d, who), add = (id: string, text: string, more: string, at: Place, who = 0) => out.push({ id, text, more, x: at.x, y: at.y, ...placeOf(d, who) })
  for (const r of m.room) if (r.free < GOOD.room) add('room', `Too little room around ${PLACES[r.name]}.`, r.who ? `Move the ${name(r.who)} a little away.` : 'Make the floor there wider.', r.at, r.who)
  if (m.share < GOOD.share) add('one thing', 'Nothing here is giant yet.', 'Put one thing here that is much bigger than the rest.', m.emptyAt)
  // something so tall that the island gets too big for one painting is no good idea
  const left = roomUp(d), tall = Math.min(Math.max(2, Math.round((m.wide * 0.36) / THOR)), Math.floor((left + back.y - inked(d).y0) / STEP / THOR))
  if (m.high / m.wide < GOOD.tall && left >= 30 && tall > 1) add('flat', 'Nothing tall stands at the back.', `Put a cliff or a tower there, about ${COUNT[tall] ?? 'eight'} times as tall as Thor.`, back)
  if (m.heights.length < GOOD.heights) add('one height', m.heights.length < 2 ? 'All of it is flat.' : 'There are only two heights.', m.heights.length < 2 ? 'Draw a hill here, and a path up to it.' : 'Drag a hill higher, or draw another one.', back)
  if (m.same.length) add('same', `${m.same.length} houses look the same.`, 'Turn one, or give it another color.', where(d, m.same[m.same.length >> 1]), m.same[m.same.length >> 1])
  if (m.hidden > GOOD.hidden) add('hidden', `${doing(name(m.hider), 'hides', 'hide')} a lot of the floor.`, `Move ${them(name(m.hider))} further back, or make ${them(name(m.hider))} lower.`, where(d, m.hider), m.hider)
  if (m.bareEdge > GOOD.bareEdge) add('edge', 'This edge is empty.', 'Bushes, rocks or a fence look good here.', m.bareEdgeAt)
  if (m.empty > GOOD.empty) add('empty', 'This floor is empty.', 'Put something here that belongs to your map.', m.emptyAt)
  return out
}

/** the name of a block the way somebody says it, without the number at its end */
const said = (d: Drawing, who: number) => {
  const b = d.blocks.find((q) => q.who === who)
  return bareName(b?.name ?? b?.kind ?? 'block')
}

/** the middle of a block on the paper */
function where(d: Drawing, who: number): Place {
  const plate = d.plates.find((q) => q.b.who === who), b = d.blocks.find((q) => q.who === who), p = plate?.p ?? b?.shape ?? b?.along ?? (b?.at ? [b.at] : b?.from ? [b.from, b.to as Pt] : [[0, 0] as Pt])
  const x = p.reduce((s, q) => s + q[0], 0) / p.length, y = p.reduce((s, q) => s + q[1], 0) / p.length
  return { x: atX(x, y), y: atY(x, y, plate?.h ?? d.pieces.find((q) => q.who === who)?.z ?? d.plateAt(x, y)?.h ?? 0) }
}

/** the back of the island, three steps in from the edge */
function behind(d: Drawing): Place {
  const lands = d.plates.filter((q) => q.p.length > 2 && q.b.kind !== 'beach' && q.b.kind !== 'dock' && q.b.kind !== 'pier'), spots = lands.flatMap((q) => along(q.p, 1)).sort((a, b) => a[0] + a[1] - b[0] - b[1]), [x, y] = spots[0] ?? [0, 0], at = [x + 2, y + 2] as const
  return { x: atX(...at), y: atY(...at, lands.filter((q) => inside(q.p, ...at)).reduce((m, q) => Math.max(m, q.h), 0)) }
}
