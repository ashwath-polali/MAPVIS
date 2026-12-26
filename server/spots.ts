import type { Row } from './db.ts'
import { list } from './names.ts'
import { broken, line, No } from './no.ts'

// the spots of a map. the old mapvis called them anchors, and they have the same names, kinds and rules, so old maps and old python keep working

export const SPOT_KINDS = ['point', 'region', 'door', 'post', 'spawn', 'trigger'] as const
const WAYS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
const NAME = /^[a-z][a-z0-9_]{0,47}$/

export interface Spot {
  name: string
  kind: (typeof SPOT_KINDS)[number]
  x: number
  y: number
  r?: number
  /** left, top, right, bottom */
  rect?: [number, number, number, number]
  poly?: [number, number][]
  /** where Thor stands when he uses it */
  stand?: [number, number]
  /** how far the light on the ground is from the spot. newer ones have that in meta */
  ring?: [number, number]
  /** a door: the map behind it, and the spot he comes out at */
  to?: string
  toAnchor?: string
  /** the thing it's on */
  placement?: string
  facing?: string
  /** what a player reads */
  label?: string
  meta?: Row
}

/** the closest name that works in Python */
export function nameFor(said: string) {
  const n = said.normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^([0-9])/, 'a$1').slice(0, 48).replace(/_+$/, '')
  return n || 'spot'
}

export function rightSpots(v: unknown): Spot[] {
  const seen = new Set<string>()
  return list(v, 300, 'The spots').map((s) => {
    if (!s || typeof s !== 'object') throw broken('A spot has to have a name, a kind, x and y.')
    const said = line(s.name, 80, 'The name of a spot', true)
    if (!NAME.test(said)) throw new No(422, 'name', `Python can't use "${said}" as a name. ${nameFor(said)} works.`, { name: said, try: nameFor(said) })
    if (seen.has(said)) throw new No(422, 'name', `Two spots are called ${said}, and Python has to know which one you mean.`, { name: said, try: `${said.slice(0, 44)}_2` })
    seen.add(said)
    if (!SPOT_KINDS.includes(s.kind)) throw new No(422, 'spot', `${said} has to be one of these: ${SPOT_KINDS.join(', ')}.`, { name: said })
    const whole = (n: unknown, what: string) => {
      if (typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > 20_000) throw new No(422, 'spot', `${what} of ${said} has to be a number.`, { name: said })
      return Math.round(n)
    }
    const pair = (p: unknown, what: string): [number, number] => {
      if (!Array.isArray(p) || p.length !== 2) throw new No(422, 'spot', `${what} of ${said} needs an x and a y.`, { name: said })
      return [whole(p[0], what), whole(p[1], what)]
    }
    const out: Spot = { name: said, kind: s.kind, x: whole(s.x, 'x'), y: whole(s.y, 'y') }
    if (s.r != null) out.r = Math.max(0, whole(s.r, 'The size'))
    if (s.rect != null) {
      if (!Array.isArray(s.rect) || s.rect.length !== 4) throw new No(422, 'spot', `The box of ${said} needs left, top, right and bottom.`, { name: said })
      const [a, b, c, d] = s.rect.map((n: unknown) => whole(n, 'The box'))
      out.rect = [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]
    }
    if (s.poly != null) {
      const poly = list(s.poly, 400, `The outline of ${said}`).map((p) => pair(p, 'The outline'))
      // two points are a line, and nobody can ever stand inside a line
      if (poly.length > 2) out.poly = poly
    }
    if (s.stand != null) out.stand = pair(s.stand, 'The place to stand')
    if (s.ring != null) out.ring = pair(s.ring, 'The light')
    if (s.to) {
      if (typeof s.to !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,59}$/.test(s.to)) throw new No(422, 'spot', `${said} leads to a map with a name that can't be one.`, { name: said })
      out.to = s.to
    }
    if (s.toAnchor) {
      if (typeof s.toAnchor !== 'string' || !NAME.test(s.toAnchor)) throw new No(422, 'spot', `${said} comes out at a spot with a name that can't be one.`, { name: said })
      out.toAnchor = s.toAnchor
    }
    if (s.placement) out.placement = line(String(s.placement), 80, `The thing ${said} is on`)
    if (s.facing) {
      if (!WAYS.includes(s.facing)) throw new No(422, 'spot', `${said} can only look ${WAYS.join(', ')}.`, { name: said })
      out.facing = s.facing
    }
    if (s.label || s.label === '') out.label = line(s.label, 120, `What players read at ${said}`)
    if (s.meta != null) {
      const text = JSON.stringify(s.meta)
      if (typeof s.meta !== 'object' || Array.isArray(s.meta) || text.length > 8000) throw new No(422, 'spot', `There's too much written down with ${said}.`, { name: said })
      if (/\\u(0000|d[89a-f])/i.test(text)) throw new No(422, 'spot', `There's a letter written down with ${said} that no program can read.`, { name: said })
      if (Object.keys(s.meta).length) out.meta = s.meta
    }
    return out
  })
}

/** the way the game wants them. it finds out if somebody is inside a shape by its box, so a shape always goes with one. a box somebody drew stays, also when it isn't exactly round the shape */
export function forTheGame(spots: Spot[]): Spot[] {
  return spots.map(({ rect, poly, ...s }) => {
    const want = s.meta?.shape
    if (poly && want !== 'circle' && !(want === 'rect' && rect)) {
      if (rect) return { ...s, poly, rect }
      const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1])
      return { ...s, poly, rect: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }
    }
    return rect && want !== 'circle' ? { ...s, rect } : s
  })
}
