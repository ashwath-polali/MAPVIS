// what's in a minigame and where: tool/stage.json. MAPVIS says what's there, and everything that happens in the game is python somebody writes himself.
// nothing in here knows a browser
import { nameFor } from '../names.ts'
import { readJobs, readRules, type Job, type Rules } from './jobs.ts'
import { COLORS, H, START, W, type Shape, type Stage } from '../../paint/stage.ts'
import { later } from '../../paint/years.ts'

/** the screen of a game, and the painting behind it that's a little bigger. the game counts from the upper left corner of its screen */
export const WIDE = 640, HIGH = 300, OFF = { x: 24, y: 42 }

/** the floor, a wall or a piece of the place: its upper left corner, and how wide and high it is */
export type Area = { x: number; y: number; w: number; h: number }
export type Wall = Area & { id: string; off?: boolean; held?: boolean; group?: string }
/** a light is there without a picture, for a lamp or a window that's painted */
export type Kind = 'thor' | 'who' | 'thing' | 'box' | 'words' | 'button' | 'bar' | 'rope' | 'light'
/** x and y are the middle of its feet, like in python */
export type Thing = {
  id: string
  /** what people call it, and python calls it nearly the same */
  name: string
  kind: Kind
  x: number
  y: number
  /** how big a plain box is, and how big its picture gets when somebody has painted it */
  w: number
  h: number
  color?: string
  /** the name of its picture. a box looks for one with its own name */
  look?: string
  /** a box that stays one, whatever got painted */
  plain?: boolean
  /** how big a picture is, 1 is the way it was painted */
  scale?: number
  angle?: number
  flip?: boolean
  depth?: 'floor' | 'air'
  move?: string
  text?: string
  size?: 1 | 2 | 3
  speed?: number
  /** nobody sees it on this page, but it's still in the game */
  off?: boolean
  /** the mouse goes through it */
  held?: boolean
  /** what it does, in Play it and in the python */
  does?: Job[]
  /** nobody sees it until something shows it */
  later?: boolean
  /** Thor stays on the ground when somebody presses space */
  still?: boolean
  /** words with a plate behind them */
  plate?: boolean
  /** the group it's in */
  group?: string
  /** how far its light goes, in a game that's dark */
  shines?: number
  /** Thor goes from square to square, one for every press */
  squares?: boolean
  /** the file and the line that puts it there, when the scene came out of the code of a finished game */
  code?: [string, number]
  /** the other end of a line, counted from x and y, and how far its middle hangs down */
  to?: [number, number]
  sag?: number
  /** the things its two ends are tied to. nothing is '' */
  tied?: [string, string]
}
/** squares on the floor. what falls, jumps and walks keeps to them. colors make a board out of it */
export type Grid = { across: number; down: number; colors?: [string, string] }
/** what's on the card of a game that's made in code: its title, how you play it, its keys, the points for its stars and what you learn about the school */
export interface Card { title: string; how: string; keys: [string, string][]; goals: (string | number)[]; school: string }
const cardOf = (d: any): Card => ({ title: String(d.title ?? ''), how: String(d.how ?? ''), school: String(d.school ?? ''), keys: Array.isArray(d.keys) ? d.keys.filter((k: unknown) => Array.isArray(k) && k.length === 2).map((k: unknown[]) => [String(k[0]), String(k[1])] as [string, string]) : [],
  goals: Array.isArray(d.goals) ? d.goals.filter((g: unknown) => typeof g === 'string' || Number.isFinite(g)).slice(0, 3) : [] })
export type Cut = [sheet: string, w: number, h: number, i: number, whole?: 1]
/** a row of the same picture between the back and the ground. y is its upper edge, and slow is how fast it goes along: 0 stays where it is and 1 goes with the ground */
export type Layer = { look: string; y: number; slow: number }
export type Kept = {
  v: 2
  /** how dark it is, from 0 to 1. only what shines can be seen then */
  dark?: number
  /** how fast the back of a long place goes along, everything over the line of its ground. it isn't there when all of it goes along */
  far?: number
  layers?: Layer[]
  /** it came out of the code of a finished game (scripts/scenes.py), so the code is where somebody changes it */
  code?: true
  /** pictures that are only a part of a file in art: which file, how big one is, the how manieth, and if the space around it stays */
  cuts?: Record<string, Cut>
  /** what a game that's made in code says about itself */
  card?: Card
  /** time, hearts and when it's over */
  rules?: Rules
  /** the names of the groups */
  groups?: Record<string, string>
  /** pictures somebody drew himself or took from his island. they're good enough to play with, and the painter can still paint them */
  drawn?: string[]
  /** one of the places every game can use, or nothing for a place of his own */
  scene?: string
  /** the school year whose own place that is. nothing is the one of year 1, and every year is in there until somebody gives it another one */
  stage?: number
  /** how many screens long it is. the view goes along with Thor */
  long?: number
  grid?: Grid
  /** a picture that lies on all of the ground, side by side */
  ground?: { look: string; scale?: number }
  /** where Thor can walk. null is all of the ground */
  floor: Area | null
  walls: Wall[]
  things: Thing[]
}

/** the places that come with the game: whose painting it is, and where the floor is */
export const PLACES: Record<string, { name: string; from: string; floor: [number, number, number, number] }> = {
  market: { name: 'Market', from: 'spanish', floor: [16, 240, 624, 294] },
  arena: { name: 'Arena', from: 'robotics', floor: [84, 150, 556, 258] },
  clubhouse: { name: 'Clubhouse', from: 'atc', floor: [10, 268, 410, 296] },
  deck: { name: 'Deck', from: 'band', floor: [16, 162, 624, 204] },
}

export const sized = (n: number, a: number, b: number) => Math.max(a, Math.min(b, Math.round(n)))
/** the ground of the place, as far as somebody can see it */
export const ground = (place: Stage, wide = WIDE): Area => { const y = sized(place.line - OFF.y + 8, 0, HIGH - 20); return { x: 16, y, w: wide - 32, h: HIGH - 8 - y } }
/** a game can be a few screens long */
export const LONGEST = 6
export const wideOf = (k: Kept) => WIDE * (k.long ?? 1)
/** the middle of every square, a bit further down so somebody stands on it */
export const squaresOf = (g: Grid, f: Area): { x: number; y: number }[] => Array.from({ length: g.across * g.down }, (_, i) => ({ x: Math.round(f.x + ((i % g.across) + 0.5) * (f.w / g.across)), y: Math.round(f.y + (Math.floor(i / g.across) + 0.7) * (f.h / g.down)) }))
/** the square under a spot */
export const squareAt = (g: Grid, f: Area, x: number, y: number) => ({ i: sized(((x - f.x) / f.w) * g.across - 0.5, 0, g.across - 1), j: sized(((y - f.y) / f.h) * g.down - 0.5, 0, g.down - 1) })
export const floorOf = (k: Kept, place: Stage): Area => {
  const own = k.scene && PLACES[k.scene]?.floor
  return k.floor ?? (own ? { x: own[0], y: own[1], w: own[2] - own[0] + wideOf(k) - WIDE, h: own[3] - own[1] } : ground(place, wideOf(k)))
}

/** what a game starts with, so nobody ever looks at an empty page */
export const FRESH: Kept = { v: 2, floor: null, walls: [], things: [{ id: 't1', name: 'Thor', kind: 'thor', x: WIDE / 2, y: 250, w: 16, h: 36 }] }

const num = (v: unknown, a: number, b: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? sized(v, a, b) : or)
const hex = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : undefined)
const text = (v: unknown, most: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, most) : undefined)
const area = (v: any): Area | null => (v && typeof v === 'object' && !Array.isArray(v) && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(v[k])) ? { x: num(v.x, 0, WIDE * LONGEST, 0), y: num(v.y, 0, HIGH, 0), w: num(v.w, 4, WIDE * LONGEST, 40), h: num(v.h, 4, HIGH, 20) } : null)
const KINDS: Kind[] = ['thor', 'who', 'thing', 'box', 'words', 'button', 'bar', 'rope', 'light']
/** how far a new light goes, and how big its dot is on the page */
export const LIGHT = { shines: 90, dot: 14 }
/** a number from 0 to 1 with two places, or nothing */
const part = (v: unknown, most: number) => (typeof v === 'number' && v >= 0 && v <= most ? Math.round(v * 100) / 100 : undefined)

/** the next free number behind a letter */
export function free(letter: string, all: { id: string }[]): string {
  return `${letter}${all.reduce((n, { id }) => Math.max(n, id.startsWith(letter) ? Number(id.slice(letter.length)) || 0 : 0), 0) + 1}`
}

function thing(v: any, id: string): Thing | null {
  const kind = KINDS.find((k) => k === v?.kind)
  if (!kind || !Number.isFinite(v.x) || !Number.isFinite(v.y)) return null
  const out: Thing = { id, kind, name: text(v.name, 40) ?? 'thing', x: num(v.x, -WIDE, (LONGEST + 1) * WIDE, 0), y: num(v.y, -HIGH, 2 * HIGH, 0), w: num(v.w, 2, 2 * WIDE, 40), h: num(v.h, 2, 2 * HIGH, 36) }
  const scale = typeof v.scale === 'number' && v.scale > 0 ? Math.min(20, v.scale) : 1, angle = num(v.angle, -360, 360, 0)
  return {
    ...out, ...(hex(v.color) && { color: v.color }), ...(text(v.look, 60) && { look: v.look }), ...(v.plain === true && { plain: true }), ...(scale !== 1 && { scale }), ...(angle && { angle }), ...(v.flip === true && { flip: true }),
    ...((v.depth === 'floor' || v.depth === 'air') && { depth: v.depth }), ...(text(v.move, 60) && { move: v.move }), ...(typeof v.text === 'string' && { text: v.text.slice(0, 200) }), ...([1, 2, 3].includes(v.size) && { size: v.size }),
    ...(Number.isFinite(v.speed) && { speed: num(v.speed, 10, 900, 150) }), ...(v.off === true && { off: true }), ...(v.held === true && { held: true }),
    ...(v.later === true && { later: true }), ...(v.still === true && { still: true }), ...(v.plate === true && { plate: true }), ...(text(v.group, 12) && { group: v.group }), ...((kind === 'light' || v.shines > 0) && { shines: num(v.shines, 4, WIDE, LIGHT.shines) }), ...(v.squares === true && { squares: true }), ...(Array.isArray(v.code) && typeof v.code[0] === 'string' && Number.isFinite(v.code[1]) && { code: [v.code[0], v.code[1]] as [string, number] }),
    ...(kind === 'rope' && { to: (Array.isArray(v.to) && v.to.length === 2 && v.to.every(Number.isFinite) ? [num(v.to[0], -WIDE * LONGEST, WIDE * LONGEST, 80), num(v.to[1], -HIGH, HIGH, 0)] : [80, 0]) as [number, number], ...(Number.isFinite(v.sag) && v.sag && { sag: num(v.sag, -300, 300, 0) }), ...(Array.isArray(v.tied) && v.tied.length === 2 && v.tied.some(Boolean) && { tied: v.tied.map((s: unknown) => (typeof s === 'string' ? s : '')) as [string, string] }) }), ...((jobs) => jobs.length > 0 && { does: jobs })(readJobs(v.does)),
  }
}

/** the file, also the way it was before the page had a list: spots with somebody on them, and boxes from corner to corner */
export function read(said: string | null): Kept {
  let d: any
  try { d = JSON.parse(said ?? 'null') } catch { return FRESH }
  if (!d || typeof d !== 'object') return FRESH
  if (Array.isArray(d.spots)) return before(d)
  const things: Thing[] = [], walls: Wall[] = []
  for (const v of Array.isArray(d.things) ? d.things.slice(0, 300) : []) { const t = thing(v, typeof v?.id === 'string' && !things.some((o) => o.id === v.id) ? v.id : free('t', things)); if (t) things.push(t) }
  for (const v of Array.isArray(d.walls) ? d.walls.slice(0, 100) : []) { const a = area(v); if (a) walls.push({ id: typeof v.id === 'string' && !walls.some((o) => o.id === v.id) ? v.id : free('w', walls), ...a, ...(v.off === true && { off: true }), ...(v.held === true && { held: true }), ...(text(v.group, 12) && { group: v.group }) }) }
  const drawn = Array.isArray(d.drawn) ? [...new Set((d.drawn as unknown[]).filter((n): n is string => typeof n === 'string' && /^[a-z0-9_]{1,60}$/.test(n)))].slice(0, 100) : []
  const rules = readRules(d.rules), groups = Object.fromEntries(Object.entries(Object(d.groups)).slice(0, 100).flatMap(([id, name]) => (text(name, 40) && [...things, ...walls].some((t) => t.group === id) ? [[id, String(name).trim().slice(0, 40)]] : [])))
  const cuts = Object.fromEntries(Object.entries(Object(d.cuts)).filter((e): e is [string, Cut] => Array.isArray(e[1]) && typeof e[1][0] === 'string' && [1, 2, 3].every((i) => Number.isFinite((e[1] as unknown[])[i]))))
  return { v: 2, ...(d.code === true && { code: true as const }), ...(Object.keys(cuts).length && { cuts }), ...(d.code === true && d.card && { card: cardOf(d.card) }), ...(PLACES[d.scene] && { scene: d.scene }), ...(later(d.stage) && { stage: d.stage }), ...(part(d.dark, 1) && { dark: part(d.dark, 1) }), ...(part(d.far, 0.95) !== undefined && { far: part(d.far, 0.95) }), ...layersOf(d.layers), ...(d.long > 1 && { long: num(d.long, 1, LONGEST, 1) }), ...(d.grid && Number.isFinite(d.grid.across) && { grid: { across: num(d.grid.across, 1, 40, 8), down: num(d.grid.down, 1, 20, 4), ...(Array.isArray(d.grid.colors) && d.grid.colors.length === 2 && d.grid.colors.every(hex) && { colors: d.grid.colors as [string, string] }) } }), ...(typeof d.ground?.look === 'string' && /^[a-z0-9_]{1,60}$/.test(d.ground.look) && { ground: { look: d.ground.look, ...(d.ground.scale > 0 && { scale: Math.max(0.1, Math.min(8, Math.round(d.ground.scale * 100) / 100)) }) } }), ...(rules && { rules }), ...(Object.keys(groups).length && { groups }), ...(drawn.length && { drawn }), floor: area(d.floor), walls, things }
}
function layersOf(all: unknown): Pick<Kept, 'layers'> {
  const layers = (Array.isArray(all) ? all : []).filter((l) => l && typeof l.look === 'string' && /^[a-z0-9_-]{1,60}$/.test(l.look)).slice(0, 8).map((l): Layer => ({ look: l.look, y: num(l.y, -HIGH, HIGH, 0), slow: part(l.slow, 1) ?? 0.5 }))
  return layers.length ? { layers } : {}
}
function before(d: any): Kept {
  const corners = (b: unknown): Area | null => (Array.isArray(b) && b.length === 4 && b.every(Number.isFinite) ? area({ x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] }) : null), things: Thing[] = []
  for (const q of d.spots.slice(0, 200)) {
    const { who, thing: what } = q.here ?? {}, kind: Kind = who ? (who === 'thor' ? 'thor' : 'who') : what ? 'thing' : 'box'
    const t = thing({ kind, name: String(q.name ?? 'spot').replaceAll('_', ' '), x: q.x, y: q.y, w: 32, h: 32, ...(kind === 'box' && { color: COLORS.teal }), look: who ?? what }, free('t', things))
    if (t) things.push(t)
  }
  return { v: 2, floor: corners(d.floor), walls: (Array.isArray(d.walls) ? d.walls : []).flatMap((b: unknown, i: number) => { const a = corners(b); return a ? [{ id: `w${i + 1}`, ...a }] : [] }), things }
}

// ---- names ----

/** a name nobody else in this game has: "lamp", then "lamp 2" */
export function called(said: string, taken: string[]): string {
  const bare = said.trim().replace(/\s+\d+$/, '') || 'thing', same = (a: string, b: string) => nameFor(a) === nameFor(b)
  if (!taken.some((t) => same(t, said))) return said.trim() || 'thing'
  for (let i = 2; ; i++) if (!taken.some((t) => same(t, `${bare} ${i}`))) return `${bare} ${i}`
}
/** what all of "lamp", "lamp 2" and "lamp 3" are, and what their picture is called */
export const base = (name: string) => nameFor(name.replace(/[\s_]+\d+$/, ''))
/** the picture a thing shows: the one it got, or one with its own name that somebody painted in the meantime */
export function lookOf(t: Thing, painted: Record<string, unknown>): string | null {
  if (t.kind === 'thor') return 'thor'
  if (t.kind === 'who' || t.kind === 'thing') return t.look ?? null
  if (t.kind !== 'box' || t.plain) return null
  return [nameFor(t.name), base(t.name)].find((n) => n in painted) ?? null
}

// ---- the place ----

/** the pieces of the drawing the painter gets, counted like the game counts */
/** where the picture of the place begins. a long game lays them next to each other from its left edge on */
export const offOf = (k: Pick<Kept, 'long'>) => ({ x: (k.long ?? 1) > 1 ? 0 : OFF.x, y: OFF.y })
export const pieces = (place: Stage, off = OFF): (Area & { id: string; name: string; color: string; kind: Shape['kind']; turn?: number })[] =>
  place.shapes.map((s, i) => ({ id: `p${i}`, name: s.name ?? (s.kind === 'round' ? 'round' : 'box'), color: s.color, kind: s.kind, x: s.x - off.x, y: s.y - off.y, w: s.w, h: s.h, ...(s.turn && { turn: s.turn }) }))
/** at least a bit of it stays on the painting, so nothing gets lost */
export const onPicture = (a: Area): Area => ({ w: sized(a.w, 4, W * 2), h: sized(a.h, 4, H * 2), x: sized(a.x, -OFF.x - a.w + 8, W - OFF.x - 8), y: sized(a.y, -OFF.y - a.h + 8, H - OFF.y - 8) })
export const inside = (a: Area, wide = WIDE): Area => { const w = sized(a.w, 4, wide), h = sized(a.h, 4, HIGH); return { w, h, x: sized(a.x, 0, wide - w), y: sized(a.y, 0, HIGH - h) } }
export const NEW_PLACE = START

// ---- lines ----

/** the bar a step fills: the one it names, itself when it is one, else the first one in the game */
export const barOf = (k: Kept, t: Thing, a: { to?: string }): string | undefined => a.to ?? (t.kind === 'bar' ? t.id : k.things.find((o) => o.kind === 'bar')?.id)

/** the points of a line that hangs, from one end to the other */
export const hangs = (x: number, y: number, tx: number, ty: number, sag = 0, many = 16): [number, number][] => Array.from({ length: many + 1 }, (_, i): [number, number] => { const k = i / many; return [x + (tx - x) * k, y + (ty - y) * k + sag * 4 * k * (1 - k)] })
/** a spot along a way with corners, from 0 at its start to 1 at its end */
export function along(way: [number, number][], part: number): [number, number] {
  const far = way.slice(1).map((p, i) => Math.hypot(p[0] - way[i][0], p[1] - way[i][1]))
  let left = part * far.reduce((a, b) => a + b, 0)
  for (let i = 0; i < far.length; i++) { if (left <= far[i]) { const k = far[i] ? left / far[i] : 1; return [way[i][0] + (way[i + 1][0] - way[i][0]) * k, way[i][1] + (way[i + 1][1] - way[i][1]) * k] } left -= far[i] }
  return way[way.length - 1]
}
