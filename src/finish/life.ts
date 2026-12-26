import type { AliveJson } from './engine/play.js'
import type { Named } from './worker.ts'

// what moves and glows on an island, and how one part of it gets switched off without making everything again

const LISTS = ['sways', 'flows', 'lights', 'vents', 'fountains', 'loose', 'snow'] as const, ANIMALS = ['gulls', 'cats', 'pigeons'] as const, ALL = [...LISTS, ...ANIMALS]
/** where the animals live. it's the engine's, and the row on the ground comes last, for one that sits up on something */
type Homes = { gulls?: number[][]; cats?: number[][]; pigeons?: [number, number][][] }
export type Box = [number, number, number, number]
/** a place that somebody put there himself, the way the engine's life.json has it */
export type Place = { name: string; kind: string; hand?: true; x?: number; y?: number; outline?: [number, number][]; flow?: [number, number][]; far?: number; strong?: number; like?: string
  /** an animal, leaves or snow. small.ts says what they need */
  foot?: [number, number]; next?: [number, number]; to?: [number, number]; right?: number; spots?: [number, number][]; box?: Box; of?: Box; over?: [number, number][]; many?: number; every?: number }

/** the same island without what somebody switched off */
export function without(full: AliveJson, names: Named[], off: ReadonlySet<string>): AliveJson {
  if (!off.size) return full
  const gone = Object.fromEntries(ALL.map((k) => [k, new Set<number>()])) as Record<(typeof ALL)[number], Set<number>>
  for (const n of names) if (off.has(n.name)) for (const k of ALL) n[k]?.forEach((i) => gone[k].add(i))
  const left = <T>(of: T[] | undefined, k: (typeof ALL)[number]) => of?.filter((_, i) => !gone[k].has(i)), homes = full.homes as Homes | undefined
  return {
    ...full,
    // it's cut out of the painting, so it stays, and it only stops moving. lights count the ones before them too
    sways: full.sways.map((s, i) => (gone.sways.has(i) ? { ...s, way: [0], sheds: undefined } : s)),
    flows: full.flows.flatMap((f, i) => (!gone.flows.has(i) ? [f] : f.flag ? [{ ...f, parts: f.parts.map((p) => ({ ...p, cells: p.cells.slice(0, 1) })) }] : [])),
    lights: left(full.lights, 'lights')!, vents: left(full.vents, 'vents'), fountains: left(full.fountains, 'fountains'), loose: left(full.loose, 'loose'),
    ...(homes && { homes: { ...homes, ...Object.fromEntries(ANIMALS.flatMap((k) => (homes[k] ? [[k, left<unknown>(homes[k], k)]] : []))) } }),
    ...(gone.snow.size && { snow: undefined }),
  }
}

const EMPTY = { sways: [], flows: [], lights: [], vents: [], fountains: [], loose: [], glints: [], fireflies: [], homes: undefined, mists: undefined, snow: undefined }
/** an animal, sparks, leaves or snow, the way python writes them too */
function small(p: Place, full: AliveJson): Partial<AliveJson> | null {
  const { kind, x = 0, y = 0, foot, box } = p, row = foot ? [foot[1]] : []
  if (kind === 'cat') return { homes: { cats: [[x, y, p.right ?? 0, ...(p.to ?? [x, y]), ...row]] } satisfies Homes }
  // two spots for one bird, and it lands where he clicked
  if (kind === 'perch') return { homes: { gulls: [[x, y, ...row], [x, y, ...row]] } satisfies Homes }
  if (kind === 'pigeons' && p.spots) return { homes: { pigeons: [p.spots] } satisfies Homes }
  if (kind === 'embers') return { vents: [{ at: [x, y], kind: 'embers', every: p.every ?? 0.9 }] }
  if (kind === 'snow' && box) return { snow: box }
  if (kind !== 'leaves' || !p.over) return null
  // the closest tree that loses leaves has the right ones already
  type Sheds = { from: [number, number][]; cells: number[] }
  const all = [...full.sways.map((s) => s.sheds), ...(full.loose ?? [])].filter((s): s is Sheds => !!(s as Sheds | undefined)?.cells?.length && !!(s as Sheds).from.length), far = (s: Sheds) => Math.hypot(s.from[0][0] - x, s.from[0][1] - y)
  const tree = all.sort((a, b) => far(a) - far(b))[0], [[a, b], , [c, d]] = p.over
  return tree ? { loose: [{ from: Array.from({ length: 30 }, (_, i) => [Math.round(a + ((c - a) * ((i * 7) % 30)) / 29), Math.round(b + ((d - b) * ((i * 11) % 30)) / 29)]), cells: tree.cells, many: p.many }] } : null
}
/** only this one place, right away and without python. null when python has to do it */
export function quick(p: Place, full: AliveJson | null): AliveJson | null {
  if (!full || p.x === undefined || p.y === undefined) return null
  const mine = small(p, full)
  if (mine) return { ...full, ...EMPTY, still: [], ...mine } as AliveJson
  if (p.kind === 'smoke' || p.kind === 'steam') return { ...full, ...EMPTY, still: [], vents: [{ at: [p.x, p.y], kind: p.kind, every: p.kind === 'smoke' ? 0.5 : 0.35 }] } as AliveJson
  const twin = full.lights.find((l) => l.like === p.kind && l.glow !== undefined && l.on === undefined)
  if (!twin) return null
  const c = full.cells, k = twin.glow! * 6, cells = [...c, c[k], c[k + 1], c[k + 2], c[k + 3], c[k + 4] + p.x - twin.at[0], c[k + 5] + p.y - twin.at[1]]
  return { ...full, ...EMPTY, still: [], cells, lights: [{ at: [p.x, p.y], like: twin.like, glow: c.length / 6 }] } as AliveJson
}

/** the parts of an island that python hasn't named, because it was made before this page was */
export function named(full: AliveJson): Named[] {
  const { cells } = full
  const round = (parts: { cells: number[] }[]): Box => {
    const b: Box = [1e9, 1e9, -1e9, -1e9]
    for (const n of parts.flatMap((p) => p.cells)) {
      if (n < 0) continue
      const [w, h, x, y] = cells.slice(n * 6 + 2, n * 6 + 6)
      b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x + w); b[3] = Math.max(b[3], y + h)
    }
    return b
  }
  const at = ([x, y]: number[], r = 7): Box => [x - r, y - r, x + r, y + r]
  return [
    ...full.sways.map((s, i) => ({ name: `sway ${i}`, kind: 'tree', box: round(s.parts), sways: [i] })),
    ...full.flows.map((f, i) => ({ name: `flow ${i}`, kind: f.flag ? 'flag' : 'water', box: round(f.parts), flows: [i] })),
    ...full.lights.map((l, i) => ({ name: `light ${i}`, kind: l.like, box: at(l.at), lights: [i] })),
    ...(full.vents ?? []).map((v, i) => ({ name: `vent ${i}`, kind: v.kind, box: at(v.at), vents: [i] })),
  ].filter((n) => n.box[2] > n.box[0])
}

/** what it's called on the page */
export const wordFor = (kind: string) => WORDS[kind] ?? (/tree|pine|cypress|palm|willow/.test(kind) ? 'Tree' : 'It')
const WORDS: Record<string, string> = {
  waterfall: 'Waterfall', stream: 'Stream', pool: 'Pool', water: 'Water', pond: 'Pond', fountain: 'Fountain', lava: 'Lava', lavafall: 'Lava', cracks: 'Lava', beach: 'Waves',
  lamp: 'Lamp', bulb: 'Lamp', lantern: 'Lantern', fire: 'Fire', torch: 'Torch', candle: 'Candle', beacon: 'Beacon', floodlight: 'Floodlight', window: 'Window', dark: 'Window', screen: 'Screen', door: 'Door',
  glow: 'Glow', shine: 'Shine', globe: 'Shine', horn: 'Shine', chimney: 'Smoke', smoke: 'Smoke', steam: 'Steam', crater: 'Smoke', embers: 'Sparks', sparks: 'Sparks', welder: 'Sparks', spray: 'Spray', mist: 'Mist',
  crane: 'Crane', flag: 'Flag', banner: 'Banner', bunting: 'Flags', flags: 'Flags', awning: 'Awning', cloth: 'Cloth', wire: 'Wire', rope: 'Rope', bell: 'Bell', flowers: 'Flowers', cat: 'Cat', perch: 'Bird', pigeons: 'Pigeons', leaves: 'Leaves', snow: 'Snow',
}
