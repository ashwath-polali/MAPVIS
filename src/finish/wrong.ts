import { useEffect, useReducer } from 'react'
import type { Spot } from '../../server/client.ts'
import { middle } from '../../server/ring.ts'
import type { PageName } from '../app/island.ts'

// what's wrong with an island, in the words of somebody who makes one, and what to do about it.
// the engine has its own sentences with numbers in them, and those are for whoever builds the engine

export type Mark = { x: number; y: number; says: string }
export type Row = {
  say: string
  /** the same as something to do, for the line on top that says what's next */
  do?: string
  there: boolean
  /** the page where he can do something about it, and what he needs in his hand there */
  page: PageName
  tool?: string
  way?: string
  /** the spot that's open then */
  pick?: string
  todo?: string
  marks?: Mark[]
  wrong?: true
  /** somebody is still looking at it, so nobody knows yet */
  soon?: boolean
  /** good to have, and nobody has to wait for it with his question */
  soft?: true
  /** he can look at it and say that it's good the way it is */
  fine?: true
  /** he can't get to the host or the game, so nobody can play it */
  lost?: true
  /** what the engine said, for a helper who wants to know */
  engine?: string
}

// ---- where Thor can walk, by the rules of the game ----

export type Floor = {
  stands(x: number, y: number): boolean
  gets(x: number, y: number): boolean
  /** he only gets to one of these spots through here, so it matters how wide it is */
  needs(x: number, y: number, to: [number, number][]): boolean
}

export function floorOf(levels: Uint8Array, w: number, h: number, [sx, sy]: readonly [number, number], hip = 2, most = 10): Floor {
  const stands = (x: number, y: number) => {
    if (x < hip || y < 0 || x >= w - hip || y >= h) return false
    const here = levels[y * w + x]
    if (!here) return false
    for (let d = -hip; d <= hip; d++) { const v = levels[y * w + x + d]; if (!v || Math.abs(v - here) > most) return false }
    return true
  }
  const seen = new Uint8Array(w * h), next = [sy * w + sx]
  if (stands(sx, sy)) seen[next[0]] = 1
  else next.pop()
  for (let i = 0; i < next.length; i++) {
    const at = next[i], x = at % w, y = (at - x) / w
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const n = at + dy * w + dx
      if (seen[n] || !stands(x + dx, y + dy) || Math.abs(levels[n] - levels[at]) > most) continue
      seen[n] = 1
      next.push(n)
    }
  }
  const gets = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && !!seen[y * w + x]
  /** the same walk once more, with the spot closed */
  const needs = (cx: number, cy: number, to: [number, number][], r = 9) => {
    const goals = new Set(to.map(([x, y]) => Math.round(y) * w + Math.round(x)).filter((p) => seen[p] && Math.hypot((p % w) - cx, Math.floor(p / w) - cy) > r)), been = new Uint8Array(w * h), next = [sy * w + sx]
    if (!goals.size || !seen[next[0]] || Math.hypot(sx - cx, sy - cy) <= r) return false
    been[next[0]] = 1
    for (let i = 0; i < next.length && goals.size; i++) {
      const at = next[i], x = at % w, y = (at - x) / w
      goals.delete(at)
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const n = at + dy * w + dx
        if (been[n] || !seen[n] || Math.abs(levels[n] - levels[at]) > most || (x + dx - cx) ** 2 + (y + dy - cy) ** 2 <= r * r) continue
        been[n] = 1
        next.push(n)
      }
    }
    return goals.size > 0
  }
  return { stands, gets, needs }
}

// ---- what is wrong ----

/** what the engine's walk over the finished floor said, and of which floor. wrong is sure, and look is only a guess */
export type Walk = { of: string; wrong: [number, number, string][]; look: [number, number, string][] }
/** the corners of every stairs and bridge on the painting: top left, top right, bottom right and bottom left */
export type Stairs = Record<string, [number, number][]>
/** a spot somebody has looked at, and it's good the way it is: where it is, and what the list said about it */
export type Fine = [number, number, string]
type Holds = 'floor' | 'wall' | 'stairs'
const NOWHERE = ['Some stairs lead nowhere.', 'These stairs', 'Drag the corners onto the stairs.', 'stairs'] as const
/** how one of its sentences starts, what a student reads in the list and on the island, and what he does there */
const WALKED: [RegExp, string, string, string, Holds][] = [
  [/^He can't get on or off the stairs/, ...NOWHERE],
  [/^He (gets|runs) onto /, 'Thor gets onto some stairs from the side.', 'From the side', 'Drag the corners onto the painted stairs.', 'stairs'],
  [/^At the (top|bottom) of the stairs/, 'Somewhere Thor hardly fits through.', 'Too narrow', 'Paint more floor here.', 'floor'],
  [/^(Holding |He gets stuck |A click on )/, 'Thor gets stuck somewhere.', 'Gets stuck', 'Paint the edge smoother.', 'floor'],
  [/^There's a hole /, 'There are holes in the floor.', 'A hole', 'Paint floor over the hole.', 'floor'],
  [/^He shakes /, 'The edge of the floor is rough.', 'A rough edge', 'Paint the edge smoother.', 'floor'],
  [/^He can walk right into /, 'Thor walks into something.', 'He walks into it', 'Paint a wall where it stands.', 'wall'],
  [/ (on top of|over him) /, 'Something is drawn over Thor, or under him.', 'Looks wrong', 'Paint a wall here.', 'wall'],
  [/^He gets from one height to another /, 'Thor gets up somewhere without stairs.', 'No stairs here', 'Paint a wall between the two floors.', 'wall'],
  [/^He gets off the floor /, 'Thor gets off the floor.', 'Here', 'Paint a wall here.', 'wall'],
]

/** what only looks odd to a program. he has eyes, so it's a question on the island and nothing in the list */
export function asks(say: string[], walk?: Walk): Mark[] {
  const looks = (walk?.look ?? []).flatMap(([x, y, s]) => (/^It looks like floor/.test(s) ? [{ x, y, says: 'Floor too?' }] : /^He walks over something/.test(s) ? [{ x, y, says: 'Is this floor?' }] : []))
  return [...farOf(say).slice(0, 3).map(([x, y]) => ({ x, y, says: "Thor can't get here" })), ...looks.slice(0, 3)]
}

const NARROW = 'Somewhere Thor hardly fits through.'
/** where Thor has to get to: the host, the board, the game, and whatever else somebody put there for him */
export const goalsOf = (spots: Spot[]): [number, number][] => spots.filter((s) => s.kind !== 'spawn').map((s): [number, number] => (s.stand ? [s.stand[0], s.stand[1]] : [s.x, s.y]))

/** the floor around it can change a bit, and it's still the same spot */
const SAME = 14
/** python moves a spot to the closest floor. this near he's still where somebody meant him to be */
const NEAR = 28
const called = (name: string) => (name === 'host' || name === 'game' ? `the ${name}` : name === 'board' || name === 'the_board' ? 'the notice board' : name)
const Big = (s: string) => s[0].toUpperCase() + s.slice(1)

function cut(name: string, x: number, y: number, there: string): Row {
  const who = called(name)
  return { say: `Thor can't get to ${who}.`, there: false, page: 'finish', tool: 'floor', way: 'floor', todo: 'Paint floor up to here.', marks: [{ x, y, says: `${Big(who)} ${there}` }], wrong: true, ...((name === 'host' || name === 'game') && { lost: true }) }
}

/** the places on the far side of a river or a wall. nothing is wrong with them, they are only there to look at */
export const farOf = (say: string[]): [number, number][] => say.flatMap((s) => { const m = /^he can't get to the floor at (\d+),(\d+)/.exec(s); return m ? [[+m[1], +m[2]] as [number, number]] : [] })

export function wrongs(say: string[], spots: Spot[], floor: Floor | null, walk?: Walk, { fine = [], stairs = {} }: { fine?: Fine[]; stairs?: Stairs } = {}): Row[] {
  const out: Row[] = [], had = new Set<string>(), all = (s: string) => [...s.matchAll(/(\d+),(\d+)/g)].map((m) => [+m[1], +m[2]])
  const goals = goalsOf(spots), one = (id: string, row: Omit<Row, 'there' | 'wrong'>) => {
    // a narrow spot only matters where he has to get through
    if (row.say === NARROW && floor && goals.length) { row.marks = row.marks?.filter((m) => floor.needs(m.x, m.y, goals)); if (!row.marks?.length) return }
    if (row.fine) row.marks = row.marks!.filter((m) => !fine.some(([x, y, what]) => what === row.say && Math.hypot(x - m.x, y - m.y) < SAME))
    if (row.fine && !row.marks!.length) return
    // an island from before doesn't know its stairs, so there's only the brush
    if (row.way === 'stairs' && !Object.keys(stairs).length) Object.assign(row, { way: 'floor', todo: 'Paint floor where these stairs start and end.' })
    const old = out.find((r) => r.say === row.say)
    if (old) old.marks?.push(...(row.marks ?? []))
    else out.push({ ...row, there: false, wrong: true })
    had.add(id)
  }
  const nowhere = (x: number, y: number) => one('stairs', { fine: true, say: NOWHERE[0], page: 'finish', tool: 'floor', way: NOWHERE[3], todo: NOWHERE[2], marks: [{ x, y, says: NOWHERE[1] }] })
  for (const s of say) {
    let m: RegExpExecArray | null
    if (/^he can't get to the floor|never reached from the spawn$|^the painting is only/.test(s)) continue
    if (/^there is no floor at all/.test(s)) one('floor', { say: "There's no floor for Thor yet.", page: 'finish', tool: 'floor', way: 'floor', todo: 'Paint where Thor can walk.', lost: true })
    else if ((m = /^he can't stand at (.+) \((-?\d+),(-?\d+)\), so it went (\d+) pixels away to (\d+),(\d+)/.exec(s))) {
      const name = m[1].replace(/[ -]/g, '_'), q = spots.find((p) => p.name === name || p.name === `the_${name}`), there = (x: number, y: number) => Math.hypot(x - +m![5], y - +m![6]) < 12
      // he has picked another place for it himself, so that's where it belongs
      if (+m[4] <= NEAR || (q && !there(q.x, q.y) && !(q.stand && there(...q.stand)))) continue
      out.push(cut(q?.name ?? name, +m[2], +m[3], 'belongs here'))
      had.add(q?.name ?? name)
    } else if (/^the way is hardly wide enough/.test(s)) one('narrow', { fine: true, say: 'Somewhere Thor hardly fits through.', page: 'finish', tool: 'floor', way: 'floor', todo: 'Paint more floor here.', marks: all(s).map(([x, y]) => ({ x, y, says: 'Too narrow' })) })
    else if (/^the \d+ stair at/.test(s)) {
      const [[x0, y0], [x1, y1]] = [...s.matchAll(/(\d+),(\d+)-(\d+),(\d+)/g)].flatMap((b) => [[+b[1], +b[2]], [+b[3], +b[4]]])
      nowhere((x0 + x1) / 2, (y0 + y1) / 2)
    } else if ((m = /^(.+): there is no floor at the (top|bottom) of them$/.exec(s))) {
      const q = stairs[m[1]], [a, b] = q ? (m[2] === 'top' ? [q[0], q[1]] : [q[2], q[3]]) : [[0, 0], [0, 0]]
      if (q) nowhere((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    } else if (/^the floors are joined/.test(s)) one('heights', { say: 'Too many heights. Give two floors the same one.', page: 'build' })
    else if ((m = /^the spot (.+) at .* is in the water$/.exec(s))) {
      const name = m[1].replace(/[ -]/g, '_')
      if (!spots.some((p) => p.name === name)) one(name, { say: `${Big(called(name))} is in the water.`, page: 'build', ...((name === 'host' || name === 'game') && { lost: true }) })
    } else {
      const [at] = all(s)
      one('else', { say: "Something doesn't fit together. Ask a helper.", page: 'finish', tool: 'floor', way: 'floor', todo: 'Show this to a helper.', marks: at ? [{ x: at[0], y: at[1], says: 'Here' }] : [], engine: s })
    }
  }
  // spots he can't get to and floor on the far side of a river are looked at on their own
  for (const [x, y, s] of walk?.wrong ?? []) {
    const w = WALKED.find(([starts]) => starts.test(s))
    if (w) one(w[1], { fine: true, say: w[1], page: 'finish', tool: 'floor', way: w[4], todo: w[3], marks: [{ x, y, says: w[2] }], engine: s })
  }
  if (floor) for (const q of spots) {
    // the server looks at the same ones before anybody can ask for a yes
    if (had.has(q.name) || had.has('floor') || !['door', 'post', 'point'].includes(q.kind)) continue
    const r = Math.min(q.r || 14, 200), [cx, cy] = middle(q)
    let ok = false, on = false
    for (let y = cy - r; y <= cy + r && !ok; y++) for (let x = cx - r; x <= cx + r && !ok; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) (ok = floor.gets(x, y)), (on ||= floor.stands(x, y))
    // on a wall or in the water nobody paints floor, so there the spot moves
    if (!ok) out.push({ ...cut(q.name, q.x, q.y, 'is here'), ...(!on && { page: 'spots' as const, tool: 'spots', way: undefined, pick: q.name, todo: 'Drag it onto the ground.' }) })
  }
  // when some stairs lead nowhere, he can't get to anything behind them either, so they come first
  const steps = out.find((r) => r.say === NOWHERE[0]), rank = (r: Row) => (had.has('floor') && r === out.find((q) => q.lost) ? 0 : r === steps ? 1 : 2)
  if (steps && out.some((r) => r.lost)) steps.lost = true
  return [...out.filter((r) => r.lost).sort((a, b) => rank(a) - rank(b)), ...out.filter((r) => !r.lost)]
}

/** what the server found on top of it, before it lets somebody ask */
export function fromServer(said: string, spots: Spot[]): Row {
  const row = (page: PageName, more: Partial<Row> = {}): Row => ({ say: said, there: false, wrong: true, page, ...more }), named = (r: RegExp) => { const m = r.exec(said); return m && spots.find((q) => q.name === m[1]) }
  const far = named(/^Thor can't walk to (\S+) from/), none = named(/^There's no floor at (\S+),/) ?? named(/^Thor should stand next to (\S+),/)
  if (far) return { ...cut(far.name, far.x, far.y, 'is here'), say: said }
  if (none) return row('spots', { tool: 'spots', pick: none.name, todo: `Drag ${called(none.name)} to where Thor can walk.` })
  if (/where he starts|where Thor starts/.test(said)) return row('spots', { tool: 'dock', todo: 'Drag Thor to where he gets off the ship.' })
  if (/painting yet/.test(said)) return row('paint')
  return row('finish')
}

// ---- a click on the list ----

let now: Row | null = null
const ears = new Set<() => void>()
/** what he came for. null when he's done with it */
export function sendTo(row: Row | null) {
  if (now === row) return
  now = row
  for (const f of [...ears]) f()
}
/** what somebody clicked in the list, for the page it leads to */
export function useErrand(page: PageName): Row | null {
  const [, again] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    ears.add(again)
    if (now && now.page !== page) sendTo(null)
    return () => { ears.delete(again) }
  }, [page])
  return now?.page === page ? now : null
}
