import type { Spot } from '../../server/client.ts'
import { floorNear, type Pt } from './engine/play.js'

// where Thor stands when he uses a spot. the numbers are the ones the engine works with

/** how close he has to be to something, and to somebody he talks to */
export const REACH = 14
const TALKS = 11
/** next to somebody, in the order the engine tries it, and where Thor looks then */
const SIDES = [[13, 7, 'north-west'], [-13, 7, 'north-east'], [0, 12, 'north'], [0, -11, 'south']] as const
const WAYS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east']
const FLAT = 0.72
/** further away than this the game doesn't believe that he uses it from there */
const FAR = 90

/** everything about a spot that depends on where it is */
export function put(q: Pick<Spot, 'placement' | 'meta'>, p: Pt, stands: (x: number, y: number) => boolean): Pick<Spot, 'x' | 'y' | 'r' | 'stand' | 'facing' | 'meta'> {
  let x = Math.round(p.x), y = Math.round(p.y)
  const { ring: _, ...more } = q.meta ?? {}, bag = (ring?: [number, number]) => { const meta = { ...more, ...(ring && { ring }) }; return Object.keys(meta).length ? meta : undefined }
  const room = (a: number, b: number) => [-2, 0, 2].every((d) => stands(a - 1, b + d) && stands(a + 1, b + d))
  const side = q.placement ? SIDES.find(([a, b]) => room(x + a, y + b)) : undefined
  if (!q.placement && stands(x, y)) return { x, y, r: REACH, stand: [x, y], facing: undefined, meta: bag() }
  const at = side ? { x: x + side[0], y: y + side[1] } : floorNear({ x, y }, (a, b) => stands(a, b) && Math.hypot(a - x, b - y) > (q.placement ? 8 : 0), FLAT, 120)
  if (!at) return { x, y, r: q.placement ? TALKS : REACH, stand: undefined, facing: undefined, meta: bag() }
  let a = Math.round(at.x) - x, b = Math.round(at.y) - y
  const much = Math.hypot(a, b / FLAT)
  // the top of a tower is too far up, so the spot slides down until he gets to it
  if (much > FAR) { const k = 1 - FAR / much; [x, y, a, b] = [x + Math.round(a * k), y + Math.round(b * k), a - Math.round(a * k), b - Math.round(b * k)] }
  // the game offers E inside a ring around the spot, and that has to be where he stands
  const ring: [number, number] = [Math.round(a * 0.75), Math.round(b * 0.75)], r = Math.ceil(Math.max(q.placement ? TALKS : REACH, Math.hypot(a, b) * 0.25 + 3, Math.hypot(a, b / FLAT) - 48))
  return { x, y, r, stand: [x + a, y + b], facing: side?.[2] ?? WAYS[(Math.round(Math.atan2(-b / FLAT, -a) / (Math.PI / 4)) + 8) % 8], meta: bag(ring) }
}

/** the host is called what it says on the Idea page, until somebody gives the spot another name */
export const called = (spots: Spot[], host?: string): Spot[] => spots.map((q) => (host && q.name === 'host' && /^(the )?host$/i.test(q.label ?? 'host') ? { ...q, label: host } : q))

/** the spots somebody has and the ones python found, in one list. laid is where the drawing or python put them the last time, and what was there before and isn't any more was taken away */
export function joined(has: Spot[], found: Spot[], laid: Record<string, [number, number]>, before: string[], gets?: (x: number, y: number) => boolean): Spot[] {
  const mine = has.map((p) => {
    const a = found.find((q) => q.name === p.name), was = laid[p.name]
    if (a && was && was[0] === p.x && was[1] === p.y) return { ...p, x: a.x, y: a.y, r: a.r, stand: a.stand, facing: a.facing, meta: a.meta, ...(a.placement && { placement: a.placement }) }
    // what somebody put there himself stays. he can do that before python knows who stands there
    const q = a?.placement && !p.placement ? { ...p, placement: a.placement, meta: p.meta ?? a.meta } : p
    // and Thor gets another place next to it when there is no floor any more, or when he never had one next to somebody
    return gets && (q.stand ? !gets(...q.stand) : q.placement) ? { ...q, ...put(q, q, gets) } : q
  })
  return [...mine, ...found.filter((a) => !has.some((p) => p.name === a.name) && !before.includes(a.name))]
}

type Asset = { id: string; name?: string; x: number; y: number; srcAt?: unknown; framesAt?: unknown; dirsAt?: unknown; looks?: Partial<Asset>[] }
type Assets = { assets?: Asset[] }
/** a new painting makes the host and the rowboat again. everybody else who was on the island stays, with the pictures he has. false when nobody else was there */
export function stay(of: Assets, had: Assets | null): boolean {
  const left = (had?.assets ?? []).filter((a) => a.id !== 'skiff' && !of.assets?.some((b) => b.id === a.id))
  // where he was in the big picture isn't right in the new one, so his own files get loaded
  const alone = ({ srcAt: _, framesAt: __, dirsAt: ___, ...a }: Partial<Asset>): Partial<Asset> => ({ ...a, ...(a.looks && { looks: a.looks.map(alone) }) })
  if (left.length) of.assets = [...(of.assets ?? []), ...(left.map(alone) as Asset[])]
  return left.length > 0
}
/** the file of who stands where. every number has its own line, so git over at the islands shows who moved */
export const byLine = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`

/** everybody stands where his spot is. false when they all did already */
export function follow(of: Assets, spots: Spot[]): boolean {
  let moved = false
  for (const a of of.assets ?? []) {
    const q = spots.find((s) => s.placement && (s.placement === a.id || s.placement === a.name))
    if (!q || (Math.round(a.x) === q.x && Math.round(a.y) === q.y)) continue
    ;[a.x, a.y] = [q.x, q.y]
    moved = true
  }
  return moved
}
