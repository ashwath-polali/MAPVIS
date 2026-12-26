// everything somebody can do with the things in a game: move, size, copy, line up, take out. it gives back what's there afterwards, and the page keeps the steps.
// nothing in here knows a browser
import type { Shape, Stage } from '../../paint/stage.ts'
import { base, called, floorOf, free, hangs, HIGH, inside, OFF, offOf, onPicture, pieces, sized, WIDE, wideOf, type Area, type Kept, type Thing, type Wall } from './kept.ts'
import { about, movedJobs, toOthers, type Job } from './jobs.ts'
import { placed } from './order.ts'

export type Now = { kept: Kept; place: Stage }
/** how big a thing is on the screen. only somebody with the pictures knows that */
export type Size = (t: Thing) => { w: number; h: number }
export type What = 'thing' | 'wall' | 'floor' | 'piece' | 'place'
export const whatIs = (id: string): What => (id === 'floor' || id === 'place' ? id : id.startsWith('w') ? 'wall' : id.startsWith('p') ? 'piece' : 'thing')

export const thingOf = (now: Now, id: string): Thing | undefined => now.kept.things.find((t) => t.id === id)
/** the points of a line somebody pulled, where it hangs right now */
export const ropeOf = (t: Pick<Thing, 'x' | 'y' | 'to' | 'sag'>): [number, number][] => hangs(t.x, t.y, t.x + (t.to?.[0] ?? 0), t.y + (t.to?.[1] ?? 0), t.sag)
export const areaOf = (t: Thing, size: Size): Area => {
  if (t.kind === 'rope') { const p = ropeOf(t), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x = Math.min(...xs) - t.w / 2, y = Math.min(...ys) - t.w / 2; return { x, y, w: Math.max(...xs) + t.w / 2 - x, h: Math.max(...ys) + t.w / 2 - y } }
  const { w, h } = size(t)
  return { x: t.x - w / 2, y: t.y - h, w, h }
}
export function area(now: Now, id: string, size: Size): Area | null {
  const what = whatIs(id)
  if (what === 'floor') return floorOf(now.kept, now.place)
  if (what === 'wall') return now.kept.walls.find((w) => w.id === id) ?? null
  if (what === 'piece') return pieces(now.place, offOf(now.kept)).find((p) => p.id === id) ?? null
  const t = thingOf(now, id)
  return t ? areaOf(t, size) : null
}
export const around = (all: Area[]): Area => { const x = Math.min(...all.map((a) => a.x)), y = Math.min(...all.map((a) => a.y)); return { x, y, w: Math.max(...all.map((a) => a.x + a.w)) - x, h: Math.max(...all.map((a) => a.y + a.h)) - y } }

const pieceAt = (now: Now, id: string, more: (s: Shape) => Shape): Now => ({ ...now, place: { ...now.place, shapes: now.place.shapes.map((s, i) => (`p${i}` === id ? more(s) : s)) } })
const asPiece = (s: Shape, a: Area, off = OFF): Shape => { const b = onPicture({ ...a, x: a.x + off.x - OFF.x }); return { ...s, x: b.x + OFF.x, y: b.y + OFF.y, w: b.w, h: b.h } }

/** nothing goes so far away that nobody finds it again */
const stays = (t: Thing, wide: number): Thing => ({ ...t, x: sized(t.x, -60, wide + 60), y: sized(t.y, -40, HIGH + 90) })
/** the points of its line stay where somebody can grab them */
const seen = (does: Job[] | undefined, wide: number): Job[] | undefined => does?.map((j) => (j.how === 'line' ? { ...j, to: j.to.map(([x, y]): [number, number] => [sized(x, 0, wide), sized(y, 0, HIGH)]) } : j))
/** somewhere else, and the points of its line go along. where Thor goes is a place on the stage, so that stays */
const goes = (t: Thing, dx: number, dy: number, wide: number): Thing => { const n = stays({ ...t, x: t.x + dx, y: t.y + dy }, wide), does = seen(t.kind === 'thor' ? t.does : movedJobs(t.does, n.x - t.x, n.y - t.y), wide); return does ? { ...n, does } : n }

export const change = (now: Now, ids: string[], more: Partial<Thing>): Now => ({ ...now, kept: { ...now.kept, things: now.kept.things.map((t) => { if (!ids.includes(t.id)) return t; const n = { ...t, ...more }; for (const k of Object.keys(more) as (keyof Thing)[]) if (n[k] === undefined) delete n[k]; return n }) } })

export function shift(now: Now, ids: string[], dx: number, dy: number): Now {
  let next = now
  for (const id of ids) {
    const what = whatIs(id)
    if (what === 'thing') next = { ...next, kept: { ...next.kept, things: next.kept.things.map((t) => (t.id === id ? goes(t, dx, dy, wideOf(next.kept)) : t)) } }
    else { const a = area(next, id, () => ({ w: 0, h: 0 })); if (a) next = put(next, id, { ...a, x: a.x + dx, y: a.y + dy }) }
  }
  return next
}

/** one of the flat ones gets its corner and its size, and a plain box its middle and its feet */
/** a number somebody typed for the floor, a wall or a piece of the place. it stays the way he typed it, and when there's no room for the size it had, the size gives way */
export function typed(a: Area, what: What, more: { x?: number; y?: number; w?: number; h?: number }, all = WIDE): Area {
  const free = what === 'piece', { x = a.x + a.w / 2, y = a.y + a.h, w = a.w, h = a.h } = more, wide = free ? w : Math.min(w, 2 * Math.min(x, all - x)), high = free ? h : Math.min(h, y)
  return { x: x - wide / 2, y: y - high, w: wide, h: high }
}
export function put(now: Now, id: string, a: Area): Now {
  const what = whatIs(id), b = { x: Math.round(a.x), y: Math.round(a.y), w: Math.max(4, Math.round(a.w)), h: Math.max(4, Math.round(a.h)) }
  if (what === 'floor') return { ...now, kept: { ...now.kept, floor: inside(b, wideOf(now.kept)) } }
  if (what === 'wall') return { ...now, kept: { ...now.kept, walls: now.kept.walls.map((w) => (w.id === id ? { ...w, ...inside(b, wideOf(now.kept)) } : w)) } }
  if (what === 'piece') return pieceAt(now, id, (s) => asPiece(s, b, offOf(now.kept)))
  return change(now, [id], { x: Math.round(a.x + a.w / 2), y: b.y + b.h, w: b.w, h: b.h })
}
/** a picture keeps its shape, so it only gets bigger or smaller. its feet stay where the hand isn't */
export const scaled = (now: Now, id: string, a: Area, natural: { w: number }): Now => change(now, [id], { x: Math.round(a.x + a.w / 2), y: Math.round(a.y + a.h), w: Math.max(2, Math.round(a.w)), h: Math.max(2, Math.round(a.h)), scale: Math.max(0.1, Math.round((a.w / natural.w) * 100) / 100) })

export function without(now: Now, ids: string[]): Now {
  const { kept, place } = now, gone = (id: string) => ids.includes(id), left = kept.things.filter((t) => !gone(t.id))
  // a job about the egg that's gone is about the next egg now, and about nothing when there's none
  const other = (id: string) => { if (!gone(id)) return id; const was = kept.things.find((t) => t.id === id); return was && left.find((t) => base(t.name) === base(was.name))?.id }
  return {
    kept: tidy({ ...kept, things: left.map((t) => (about(t.does).some(gone) ? { ...t, does: toOthers(t.does!, other) } : t)), walls: kept.walls.filter((w) => !gone(w.id)), floor: gone('floor') ? null : kept.floor }),
    place: place.shapes.some((_, i) => gone(`p${i}`)) ? { ...place, shapes: place.shapes.filter((_, i) => !gone(`p${i}`)) } : place,
  }
}

/** how far a copy goes so it lies right next to what it's a copy of, as far as that is wide */
export function beside(a: Area): [number, number] {
  const w = Math.round(a.w), h = Math.round(a.h)
  return a.x + w * 2 <= WIDE ? [w, 0] : a.x >= w ? [-w, 0] : a.y + h * 2 <= HIGH ? [0, h] : [0, -h]
}
/** how far something goes so its middle is where the mouse is, and none of it is off the picture */
export const onto = (a: Area, at: { x: number; y: number }): [number, number] =>
  [Math.round(sized(at.x - a.w / 2, 0, Math.max(0, WIDE - a.w)) - a.x), Math.round(sized(at.y - a.h / 2, 0, Math.max(0, HIGH - a.h)) - a.y)]

/** the same again, a step away. there's only one Thor and one floor */
export function twice(now: Now, ids: string[], dx: number, dy: number): { now: Now; ids: string[] } {
  let next = now
  const out: string[] = [], groups = new Map<string, string>()
  // a whole group stays a group, and one alone out of it doesn't belong to anybody
  const whose = (g: string | undefined) => {
    if (!g || ![...now.kept.things, ...now.kept.walls].every((o) => o.group !== g || ids.includes(o.id))) return undefined
    if (!groups.has(g)) { const id = freeGroup(next.kept, [...groups.values()]); groups.set(g, id); next = { ...next, kept: { ...next.kept, groups: { ...next.kept.groups, [id]: called(next.kept.groups?.[g] ?? 'Group', Object.values(next.kept.groups ?? {})) } } } }
    return groups.get(g)
  }
  for (const id of ids) {
    const what = whatIs(id), t = what === 'thing' ? thingOf(next, id) : undefined, w = what === 'wall' ? next.kept.walls.find((o) => o.id === id) : undefined, p = what === 'piece' ? next.place.shapes[Number(id.slice(1))] : undefined
    if (t && t.kind !== 'thor') {
      const { group: g, ...rest } = goes(t, dx, dy, wideOf(next.kept)), group = whose(g), one: Thing = { ...rest, id: free('t', next.kept.things), name: called(t.name, next.kept.things.map((o) => o.name)), ...(group && { group }) }
      next = { ...next, kept: { ...next.kept, things: [...next.kept.things, one] } }
      out.push(one.id)
    } else if (w) {
      const { group: g, ...rest } = w, group = whose(g), one: Wall = { ...rest, ...inside({ ...w, x: w.x + dx, y: w.y + dy }, wideOf(next.kept)), id: free('w', next.kept.walls), ...(group && { group }) }
      next = { ...next, kept: { ...next.kept, walls: [...next.kept.walls, one] } }
      out.push(one.id)
    } else if (p) {
      out.push(`p${next.place.shapes.length}`)
      next = { ...next, place: { ...next.place, shapes: [...next.place.shapes, { ...p, x: p.x + dx, y: p.y + dy }] } }
    }
  }
  return { now: next, ids: out }
}

/** the same again in a row or a circle: how many there are in the end, and how far apart. in a circle the first one is at the top */
export type Again = { many: number; x: number; y: number; circle: boolean; far: number }
export function repeated(now: Now, ids: string[], r: Again): { now: Now; ids: string[] } {
  let next = now
  const out: string[] = []
  for (let i = 1; i < Math.min(60, r.many); i++) { const a = (i / r.many) * 2 * Math.PI, t = twice(next, ids, Math.round(r.circle ? Math.sin(a) * r.far : r.x * i), Math.round(r.circle ? (1 - Math.cos(a)) * r.far : r.y * i)); next = t.now; out.push(...t.ids) }
  return { now: next, ids: out }
}

// ---- groups ----

const freeGroup = (k: Kept, more: string[] = []) => { const all = new Set([...[...k.things, ...k.walls].flatMap((o) => o.group ?? []), ...Object.keys(k.groups ?? {}), ...more]); for (let i = 1; ; i++) if (!all.has(`g${i}`)) return `g${i}` }
/** a group with nobody in it is gone, and one alone needs none */
export function tidy(k: Kept): Kept {
  const count = new Map<string, number>()
  for (const { group: g } of [...k.things, ...k.walls]) if (g) count.set(g, (count.get(g) ?? 0) + 1)
  const lost = (g?: string) => !!g && count.get(g)! < 2, bare = <T extends { group?: string }>(o: T): T => { if (!lost(o.group)) return o; const { group: _, ...rest } = o; return rest as T }, { groups, ...rest } = k, left = Object.entries(groups ?? {}).filter(([g]) => (count.get(g) ?? 0) > 1)
  return { ...rest, ...(left.length && { groups: Object.fromEntries(left) }), things: k.things.map(bare), walls: k.walls.map(bare) }
}
export function grouped(now: Now, ids: string[]): Now {
  const { kept } = now, mine = [...kept.things, ...kept.walls].filter((o) => ids.includes(o.id))
  if (mine.length < 2) return now
  const id = freeGroup(kept), into = <T extends { id: string; group?: string }>(o: T): T => (ids.includes(o.id) ? { ...o, group: id } : o)
  return { ...now, kept: tidy({ ...kept, groups: { ...kept.groups, [id]: called('Group', Object.values(kept.groups ?? {})) }, things: kept.things.map(into), walls: kept.walls.map(into) }) }
}
export function ungrouped(now: Now, ids: string[]): Now {
  const { kept } = now, gone = new Set([...kept.things, ...kept.walls].flatMap((o) => (ids.includes(o.id) && o.group ? [o.group] : []))), out = <T extends { group?: string }>(o: T): T => { if (!o.group || !gone.has(o.group)) return o; const { group: _, ...rest } = o; return rest as T }
  return gone.size ? { ...now, kept: tidy({ ...kept, things: kept.things.map(out), walls: kept.walls.map(out) }) } : now
}

export function add(now: Now, t: Omit<Thing, 'id' | 'name'> & { name: string }): { now: Now; id: string } {
  const one: Thing = { ...t, id: free('t', now.kept.things), name: called(t.name, now.kept.things.map((o) => o.name)) }
  return { now: { ...now, kept: { ...now.kept, things: [...now.kept.things, one] } }, id: one.id }
}
export function addWall(now: Now, a: Area): { now: Now; id: string } {
  const id = free('w', now.kept.walls)
  return { now: { ...now, kept: { ...now.kept, walls: [...now.kept.walls, { id, ...inside(a, wideOf(now.kept)) }] } }, id }
}

/** how far something is turned round its middle, a thing or a piece of the place */
export const angleOf = (now: Now, id: string): number => (whatIs(id) === 'piece' ? now.place.shapes[Number(id.slice(1))]?.turn : thingOf(now, id)?.angle) ?? 0
export const turnedTo = (now: Now, id: string, deg: number): Now => (whatIs(id) === 'piece' ? pieceAt(now, id, ({ turn: _, ...s }) => (deg ? { ...s, turn: deg } : s)) : change(now, [id], { angle: deg || undefined }))

/** a plain box turns into a piece of the place, which gets painted with it and never moves, and the other way round */
export function intoPlace(now: Now, id: string, round = false): { now: Now; id: string } {
  const t = thingOf(now, id)
  if (!t) return { now, id }
  const shape = asPiece({ kind: round ? 'round' : 'box', x: 0, y: 0, w: 0, h: 0, color: t.color ?? '#69747c', name: t.name, ...(t.angle && { turn: t.angle }) }, { x: t.x - t.w / 2, y: t.y - t.h, w: t.w, h: t.h })
  return { now: { kept: without(now, [id]).kept, place: { ...now.place, shapes: [...now.place.shapes, shape] } }, id: `p${now.place.shapes.length}` }
}
export function outOfPlace(now: Now, id: string): { now: Now; id: string } {
  const p = pieces(now.place).find((o) => o.id === id)
  return p ? add(without(now, [id]), { kind: 'box', name: p.name, x: Math.round(p.x + p.w / 2), y: p.y + p.h, w: p.w, h: p.h, color: p.color, ...(p.turn && { angle: p.turn }) }) : { now, id }
}

/** another place in the list. over is the one right above it afterwards, and null is the top of the list */
export const sort = (now: Now, id: string, over: string | null): Now => ({ ...now, kept: placed(now.kept, id, over) })

export type Side = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'
export function lineUp(now: Now, ids: string[], how: Side, size: Size): Now {
  const all = ids.map((id) => [id, area(now, id, size)!] as const).filter(([, a]) => a), b = around(all.map(([, a]) => a))
  return all.reduce((next, [id, a]) => shift(next, [id],
    how === 'left' ? b.x - a.x : how === 'right' ? b.x + b.w - a.x - a.w : how === 'center' ? b.x + b.w / 2 - a.x - a.w / 2 : 0,
    how === 'top' ? b.y - a.y : how === 'bottom' ? b.y + b.h - a.y - a.h : how === 'middle' ? b.y + b.h / 2 - a.y - a.h / 2 : 0), now)
}
/** the same room between all of them, and the two at the ends stay */
export function spread(now: Now, ids: string[], way: 'x' | 'y', size: Size): Now {
  const len = way === 'x' ? 'w' : 'h', all = ids.map((id) => ({ id, a: area(now, id, size)! })).filter((o) => o.a).sort((p, q) => p.a[way] - q.a[way])
  if (all.length < 3) return now
  const b = around(all.map((o) => o.a)), room = (b[len] - all.reduce((n, o) => n + o.a[len], 0)) / (all.length - 1)
  let at = b[way], next = now
  for (const { id, a } of all) { next = shift(next, [id], way === 'x' ? at - a.x : 0, way === 'y' ? at - a.y : 0); at += a[len] + room }
  return next
}

// ---- lines that show when two are in a row ----

export type Guide = { x?: number; y?: number; from: number; to: number }
const across = (a: Area) => [a.x, a.x + a.w / 2, a.x + a.w], down = (a: Area) => [a.y, a.y + a.h / 2, a.y + a.h]
function nearest(mine: number[], theirs: number[], near: number): number {
  let best = Infinity
  for (const m of mine) for (const t of theirs) if (Math.abs(t - m) < Math.abs(best)) best = t - m
  return Math.abs(best) <= near ? best : 0
}
/** how much further it has to go to be in a row with something, and the lines to show then. xs and ys are the edges that move, all three of them when all of it does */
export function snap(a: Area, others: Area[], near: number, xs = [0, 1, 2], ys = [0, 1, 2]): { dx: number; dy: number; guides: Guide[] } {
  const dx = xs.length ? nearest(xs.map((i) => across(a)[i]), others.flatMap(across), near) : 0, dy = ys.length ? nearest(ys.map((i) => down(a)[i]), others.flatMap(down), near) : 0
  return { dx, dy, guides: guides({ ...a, x: a.x + dx, y: a.y + dy }, others, xs, ys) }
}
export function guides(a: Area, others: Area[], xs = [0, 1, 2], ys = [0, 1, 2]): Guide[] {
  const out = new Map<string, Guide>(), same = (p: number, r: number) => Math.abs(p - r) < 0.26
  const line = (key: string, g: Guide) => { const was = out.get(key); out.set(key, was ? { ...g, from: Math.min(was.from, g.from), to: Math.max(was.to, g.to) } : g) }
  for (const o of others) {
    for (const i of xs) for (const x of across(o)) if (same(across(a)[i], x)) line(`x${x}`, { x, from: Math.min(a.y, o.y), to: Math.max(a.y + a.h, o.y + o.h) })
    for (const i of ys) for (const y of down(o)) if (same(down(a)[i], y)) line(`y${y}`, { y, from: Math.min(a.x, o.x), to: Math.max(a.x + a.w, o.x + o.w) })
  }
  return [...out.values()]
}

/** pulling at a corner or an edge. gx and gy are -1 for left and top, 1 for right and bottom, and 0 when that side stays. with a ratio the shape of it stays */
export function pulled(a: Area, gx: number, gy: number, dx: number, dy: number, keep = false): Area {
  let l = a.x + (gx < 0 ? dx : 0), r = a.x + a.w + (gx > 0 ? dx : 0), t = a.y + (gy < 0 ? dy : 0), b = a.y + a.h + (gy > 0 ? dy : 0)
  if (keep) {
    const k = Math.max(4 / Math.min(a.w, a.h), gx && gy ? Math.max((r - l) / a.w, (b - t) / a.h) : gx ? (r - l) / a.w : (b - t) / a.h), w = a.w * k, h = a.h * k
    if (gx < 0) l = r - w; else if (gx > 0) r = l + w; else { l = a.x + (a.w - w) / 2; r = l + w }
    if (gy < 0) t = b - h; else { if (gy === 0) { b = a.y + a.h; t = b - h } else b = t + h }
  }
  // pulled over to the other side it turns around, like in every program
  return { x: Math.min(l, r), y: Math.min(t, b), w: Math.max(4, Math.abs(r - l)), h: Math.max(4, Math.abs(b - t)) }
}
