// games to start from. each one plays right away, and everything in it can be moved, painted and changed like something he put in himself
// nothing in here knows a browser
import { toOthers, type Job, type Rules, type Then } from './jobs.ts'
import { base, called, free, type Kept, type Thing } from './kept.ts'
import { COLORS } from '../../paint/stage.ts'

type New = Omit<Thing, 'id'> & { id: string }
const thor = (x: number, y: number, more: Partial<Thing> = {}): New => ({ id: 't1', kind: 'thor', name: 'Thor', x, y, w: 16, h: 36, ...more })
const box = (id: string, name: string, x: number, y: number, w: number, h: number, color: string, does?: Job[], more: Partial<Thing> = {}): New => ({ id, kind: 'box', name, x, y, w, h, color: COLORS[color], ...(does && { does }), ...more })
const point: Then = { do: 'point', n: 1 }, touch = (...then: Then[]): Job => ({ how: 'when', is: 'touch', then })
const line = (to: [number, number][], fast: number, end?: 'again' | 'stay'): Job => ({ how: 'line', to, fast, ...(end && { end }) })
const five = (id: string, name: string, spots: [number, number][], make: (id: string, name: string, x: number, y: number) => New): New[] => spots.map(([x, y], i) => make(`${id}${i + 1}`, i ? `${name} ${i + 1}` : name, x, y))

export type Ready = { id: string; name: string; /** words in an idea that sound like it */ like: RegExp; rules: Rules; things: New[] }
export const GAMES: Ready[] = [
  { id: 'catch', name: 'Catch', like: /catch|fall|drop|rain/i, rules: { clock: 45, lives: 3 }, things: [thor(320, 262),
    box('t2', 'good one', 180, 262, 26, 26, 'gold', [{ how: 'falls', secs: 2.2, any: true }, touch(point, { do: 'again' })]), box('t3', 'good one 2', 420, 262, 26, 26, 'gold', [{ how: 'falls', secs: 2.8, any: true }, touch(point, { do: 'again' })]), box('t4', 'bad one', 520, 262, 30, 30, 'dark red', [{ how: 'falls', secs: 2.5, any: true }, touch({ do: 'heart' }, { do: 'again' })])] },
  { id: 'collect', name: 'Collect', like: /collect|find|gather|pick up|treasure|search/i, rules: { clock: 40, lives: 3 }, things: [thor(320, 230),
    ...five('t', 'gem', [[90, 190], [560, 180], [200, 270], [450, 280], [330, 165], [590, 270]], (id, name, x, y) => box(`t${Number(id.slice(1)) + 1}`, name, x, y, 22, 22, 'teal', [touch(point, { do: 'gone' })])), box('t8', 'ghost', 60, 285, 34, 44, 'plum', [{ how: 'after', fast: 70 }, touch({ do: 'heart' })])] },
  { id: 'dodge', name: 'Dodge', like: /dodge|avoid|fire|dragon|hide|escape|run (away|from|past|through)|laser|trap/i, rules: { lives: 3, clock: 60 }, things: [thor(50, 230), box('t2', 'way out', 600, 230, 34, 60, 'gold', [touch({ do: 'win' })]),
    ...five('f', 'flame', [[180, 200], [330, 260], [480, 200]], (id, name, x, y) => box(`t${Number(id.slice(1)) + 2}`, name, x, y, 46, 40, 'orange', [{ how: 'blinks', on: 1.4, off: 1.2 }, touch({ do: 'heart' }, { do: 'home' })])), box('t6', 'shield', 255, 220, 34, 50, 'blue', [{ how: 'hides' }]), box('t7', 'ball', 405, 160, 28, 28, 'dark red', [line([[405, 288]], 110), touch({ do: 'heart' })])] },
  { id: 'bring', name: 'Bring', like: /bring|carry|deliver|clean|sort|build|put|stack|throw/i, rules: { clock: 60, done: 5 }, things: [thor(320, 230), box('t2', 'bowl', 560, 220, 70, 44, 'dark wood', [{ how: 'when', is: 'gets', of: 't3', then: [point] }]),
    ...five('e', 'egg', [[70, 170], [150, 285], [250, 180], [60, 240], [390, 285]], (id, name, x, y) => box(`t${Number(id.slice(1)) + 2}`, name, x, y, 24, 28, 'cream', [{ how: 'when', is: 'space', then: [{ do: 'take' }] }]))] },
  { id: 'orders', name: 'Orders', like: /order|serve|cook|customer|restaurant|sell|bake|ramen|food|kitchen|help/i, rules: { clock: 60, lives: 3 }, things: [thor(320, 230),
    ...(['red', 'green', 'blue'] as const).map((name, i) => box(`t${i + 2}`, `${name} one`, 110 + i * 90, 285, 34, 30, { red: 'dark red', green: 'green', blue: 'blue' }[name], [{ how: 'when', is: 'space', then: [{ do: 'take', more: true }] }])),
    ...['guest', 'guest 2'].map((name, i): New => ({ id: `t${i + 5}`, kind: 'who', look: ['girl-braids', 'boy-hoodie'][i], name, x: 430 + i * 130, y: 180, w: 32, h: 60, does: [{ how: 'wants', all: ['t2', 't3', 't4'], then: [point], wrong: [{ do: 'heart' }] }] }))] },
  { id: 'ride', name: 'Ride', like: /ride|slide|ski|snowboard|skate|jump|race|surf|drive|board|bike/i, rules: { lives: 3 }, things: [box('t2', 'slope', 330, 300, 760, 60, 'light gray', undefined, { angle: 12, depth: 'floor', plain: true }), box('t3', 'board', 30, 180, 44, 7, 'dark red', [{ how: 'with' }]), thor(30, 176, { does: [line([[600, 297]], 150, 'stay')] }),
    ...five('r', 'rock', [[210, 215], [390, 253]], (id, name, x, y) => box(`t${Number(id.slice(1)) + 3}`, name, x, y, 26, 22, 'gray', [touch({ do: 'heart' })])), ...five('c', 'coin', [[300, 170], [490, 210]], (id, name, x, y) => box(`t${Number(id.slice(1)) + 5}`, name, x, y, 20, 20, 'gold', [touch(point, { do: 'gone' })])), box('t8', 'flag', 598, 297, 20, 70, 'orange', [touch({ do: 'win' })])] },
]
/** a whole game in the place of an empty one. the place itself stays the way it is */
export const begins = (k: Kept, g: Ready): Kept => ({ v: 2, ...(k.scene && { scene: k.scene }), ...(k.stage && { stage: k.stage }), rules: { ...g.rules }, floor: k.floor, walls: k.walls, things: structuredClone(g.things) })
/** a picture of something he has already: from his island, or drawn */
export type Own = { name: string; look: string; w: number; h: number }
/** the same game with his own things in it, as big as the boxes were */
export function dressed(things: Thing[], own: Own[]): Thing[] {
  const kinds = [...new Set(things.filter((t) => t.kind === 'box' && !t.plain && t.does?.some((j) => j.how === 'when')).map((t) => base(t.name)))]
  return things.map((t) => {
    const o = t.kind === 'box' && kinds.includes(base(t.name)) ? own[kinds.indexOf(base(t.name))] : undefined
    if (!o) return t
    const { color: _, ...rest } = t, k = Math.max(0.2, Math.min(1, Math.round(Math.min((t.w * 1.7) / o.w, (t.h * 1.7) / o.h) * 20) / 20))
    return { ...rest, kind: 'thing', look: o.look, name: `${o.name}${/ \d+$/.exec(t.name)?.[0] ?? ''}`, ...(k !== 1 && { scale: k }) }
  })
}
/** it's still where a ready game put it, so another kind of game can take it out again */
export const untouched = (t: Thing): boolean => GAMES.some((g) => g.things.some((o) => o.x === t.x && o.y === t.y && o.w === t.w && o.h === t.h && JSON.stringify(o.does ?? []) === JSON.stringify(t.does ?? [])))
/** another kind of game. everything somebody put in or changed himself stays where it is */
export function becomes(k: Kept, g: Ready, own: Own[] = []): Kept {
  const mine = k.things.filter((t) => !untouched(t) && !(t.kind === 'thor' && !t.does && t.x === 320 && t.y === 250)), thor = mine.find((t) => t.kind === 'thor'), out = [...mine], ids = new Map<string, string>()
  for (const t of dressed(structuredClone(g.things), own)) {
    if (t.kind === 'thor' && thor) { ids.set(t.id, thor.id); continue }
    const id = out.some((o) => o.id === t.id) ? free('t', [...out, ...g.things]) : t.id
    ids.set(t.id, id)
    out.push({ ...t, id, name: t.kind === 'thor' ? t.name : called(t.name, out.map((o) => o.name)) })
  }
  const old = new Set(mine.map((t) => t.id)), { rules: _, ...rest } = k
  return { ...rest, rules: { ...g.rules, ...(k.rules?.how && { how: k.rules.how }) }, things: out.map((t) => (t.does && !old.has(t.id) ? { ...t, does: toOthers(t.does, (id) => ids.get(id)) } : t)) }
}
/** the one that sounds most like what he wrote about his game */
export const sounds = (idea: string): string | null => GAMES.map((g) => ({ id: g.id, n: (idea.match(new RegExp(g.like.source, 'gi')) ?? []).length })).filter((o) => o.n).sort((a, b) => b.n - a.n)[0]?.id ?? null
