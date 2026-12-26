import type { Line, Pt } from '../draw/lines.ts'
import { offLine } from '../draw/lines.ts'
import { runOf } from '../landform.ts'
import type { Block } from '../plan.ts'
import { about, between, clamp, deepIn, dockAt, drawn, farOf, go, half, inWay, lucky, sandy, turnOf, wayAt, wayTooBig } from './cuts.ts'
import type { Make } from './index.ts'

const DEG = Math.PI / 180, ROUND = 2 * Math.PI

/** land round a lagoon that opens to the sea. it goes up from the dock to a high side, and out in the water is something to walk to */
export const ring: Make = (p, start, b, plan, tall) => lucky(p, start, b, (luck) => {
  const a = about(p, start, 5, luck), { m, size, roll, wave, cut, shore } = a, small = size < 30 || luck > 1
  // the lagoon lies a little to the front, so the high side has room behind it
  const c = go(m, wayAt(Math.PI), -size * 0.03), reach = a.rim(c, () => 99, 0), dock = turnOf(c, shore.q), wide = clamp(size * 0.2, 4.6, 7.4)
  // the sea comes in next to the dock, on the side where somebody sees it
  const ways = [dock + 88 * DEG, dock - 88 * DEG].map((t) => between(0, t)), open = Math.abs(Math.abs(ways[0]) - Math.abs(ways[1])) < 50 * DEG ? ways[roll(1) < 0.5 ? 0 : 1] : ways.reduce((x, y) => (Math.abs(x) < Math.abs(y) ? x : y)), s = between(open, dock) > 0 ? 1 : -1
  const mouth = clamp(size * 0.115, 3.6, 5.4), into = wayAt(open), beside: Pt = [-into[1], into[0]]
  /** how far round the lagoon a spot is: 0 where the sea comes in, then the dock, and 1 on the other side of the water */
  const turn = (x: number, y: number) => { const t = between(open, turnOf(c, [x, y])) * s; return (t < 0 ? t + ROUND : t) / ROUND }, back = (t: number) => open + t * ROUND * s
  const wet = (x: number, y: number) => { const u = (x - c[0]) * into[0] + (y - c[1]) * into[1], v = (x - c[0]) * beside[0] + (y - c[1]) * beside[1]; return u > 0 && Math.abs(v + 0.7 * Math.sin(u * 0.5 + 6 * roll(7))) < mouth + 0.05 * u }
  // the crowd stands on the wide part, right behind the dock. stairs that go up to the front show nobody their steps, so the way only goes up as long as it goes to the back
  const at = clamp(Math.abs(between(open, dock)) / ROUND, 0.16, 0.34), ahead = Math.max(0, between(open, 0) * s) / ROUND, up1 = small ? 0 : Math.max(at + 0.055, ahead + 0.01), behind = (() => { const t = between(open, Math.PI) * s; return (t < 0 ? t + ROUND : t) / ROUND })(), up2 = Math.min(Math.max(at + 0.3 + 0.05 * roll(2), up1 + 0.22), behind - 0.025), down = Math.max(up2 + 0.2, 0.78 + 0.05 * roll(3)), crowd = small ? at - 0.01 : (up1 + up2) / 2 + 0.01, broad = Math.max(10.6, wide * 1.55)
  const bump = (t: number, k: number, w: number) => Math.exp(-(((t - k) / w) ** 2)), thick = (t: number) => Math.min(size * 0.37, wide * (1 + 0.12 * wave(t * 4, 20)) + (broad - wide) * bump(t, crowd, 0.12) + wide * 0.35 * bump(t, (up2 + down) / 2, 0.14))
  // and there it's round, so a crowd always has room
  const round = clamp(size * 0.25, 6.8, 7.2), place = go(c, wayAt(back(crowd)), Math.max(0, reach(back(crowd)) - round + 0.4))
  const on = (x: number, y: number, d: number) => { const t = turn(x, y); return (!wet(x, y) || farOf(place, [x, y]) < round - 0.6) && (farOf(place, [x, y]) < round || d < thick(t) || farOf(c, [x, y]) > reach(turnOf(c, [x, y])) - thick(t)) }
  const whole = cut(on, 3)
  if (!whole) return [{ ...b, h: 2 }]
  const low = small ? 2 : 1.75, h1 = small ? 2 : half(3 + 1.5 * tall), h2 = half(h1 + 1 + (size < 26 ? 1 : 2.5) * tall), h3 = small ? low : h1 - 0.5, up = Math.min(13, size * 0.36) * tall, high = whole.filter((q) => { const t = turn(...q); return t > up2 && t < down })
  if (wayTooBig([{ p: whole, h: low }, ...(high.length ? [{ p: high, h: h2 + up }] : [])])) return [{ kind: 'land', shape: whole, h: low }, ...(high.length > 2 ? [{ kind: 'hill', shape: high, h: h2 + up } as Block] : [])]
  const all: Block[] = [], links: Block[] = []
  const add = (kind: string, name: string, shape: Line | null, h: number, look: Partial<Block> = {}) => { if (shape) all.push({ kind, name, shape, h, ...look }) }
  /** where the land is this way round: how far its inner and its outer edge are from the middle of the lagoon */
  const deep = deepIn(drawn(whole)), dry = (x: number, y: number) => deep(x, y) > 0
  const band = (t: number): [number, number] => { const w = wayAt(back(t)); let r = 60; while (r > 0 && !dry(c[0] + w[0] * r, c[1] + w[1] * r)) r -= 0.25; const far = r; while (r > 0 && dry(c[0] + w[0] * r, c[1] + w[1] * r)) r -= 0.25; return [r, far] }
  const mid = (t: number, k = 0.5): Pt => { const [i, o] = band(t); return go(c, wayAt(back(t)), i + (o - i) * k) }
  const part = (from: number, to: number, more = (_x: number, _y: number, _d: number) => true) => cut((x, y, d) => { const t = turn(x, y); return t >= from && t < to && on(x, y, d) && more(x, y, d) }, 2)
  const bands = Array.from({ length: 101 }, (_, k) => band(k / 100))
  /** stairs along the ring. t is where they begin, and way says to which side they go down */
  const flight = (t: number, way: number, rise: number, k = 0.5) => { const run = runOf(rise), q = mid(t, k), r = farOf(q, c), z = mid(t + (way * run) / r / ROUND, k), long = farOf(q, z) || 1, d: Pt = [(z[0] - q[0]) / long, (z[1] - q[1]) / long]; links.push({ kind: 'stairs', from: go(q, d, -0.9), to: go(q, d, run - 0.9), wide: 3.5 }) }
  if (!small) flight(up1, -1, h1 - low)
  const inner = [0.36, 0.5, 0.36, 0.5, 0.6, 0.44][luck] ?? 0.4
  flight(up2, -1, h2 - h1, inner)
  flight(down, 1, h2 - h3, inner)
  // little sand, or it would lie all over the lagoon
  all.push({ kind: 'beach', wide: 1.1 }, { ...b, shape: part(0, small ? up2 + 0.05 : up1 + 0.06) ?? whole, h: low, ...(sandy(plan) && !small ? { top: 'sand' } : {}) })
  if (!small) add('land', 'Floor', part(up1, up2 + 0.05), h1)
  add('land', 'High side', part(up2 - 0.004, down + 0.004), h2)
  add('land', 'Other side', part(down - 0.02, 1), h3)
  // rock along the outside of the high part. it runs out at both ends, and there's always room to walk in front of it and round the stairs
  /** would rock that is so much higher stand in front of the way along the lagoon */
  const hides = (x: number, y: number, high: number) => { for (let k = 1; k <= high; k++) { const u = x - k, v = y - k; if (dry(u, v) && farOf(c, [u, v]) - bands[clamp(Math.round(turn(u, v) * 100), 0, 100)][0] < 4) return true } return false }
  const rock = (from: number, to: number, deep: number, h: number, k: number, room = 4.4) => add('hill', 'Rock', part(from, to, (x, y, d) => {
    const t = turn(x, y), r = farOf(c, [x, y]) - bands[clamp(Math.round(t * 100), 0, 100)][0]
    return d < deep * (1 + 0.35 * wave(t * 9, k)) * Math.min(1, 0.3 + (Math.min(t - from, to - t) / (to - from)) * 4) && r > room && !hides(x, y, h - h2) && !inWay(links, x, y, h - h2)
  }), half(h))
  rock(up2 - 0.01, down + 0.015, 4, h2 + up * 0.28, 30)
  rock(up2 + 0.02, down - 0.01, 3.5, h2 + up * 0.62, 33, 5)
  rock(up2 + 0.05 + 0.1 * roll(4), up2 + 0.22 + 0.1 * roll(4), 3.1, h2 + up, 36, 5.6)
  // out on the water is a small rock with a bridge, or a pier with room at its end
  const water = a.spots.filter(({ q }) => !dry(...q)).map(({ q, deep }) => ({ q, far: Math.min(offLine(whole, ...q, true), deep + 2) })).reduce((x, y) => (y.far > x.far ? y : x), { q: c, far: 0 }), near = at - 0.02 - 0.05 * roll(8)
  const w = wayAt(back(near)), edge = go(c, w, band(near)[0] + 0.45), far = farOf(edge, water.q), d: Pt = [(water.q[0] - edge[0]) / far, (water.q[1] - edge[1]) / far]
  if (water.far > 6.8 && roll(9) < 0.55) {
    const r = Math.min(4.8, water.far - 3.2)
    all.push({ kind: 'land', name: 'Rock in the water', shape: Array.from({ length: 9 }, (_, i): Pt => { const t = (i / 9) * ROUND; return go(water.q, wayAt(t), r * (1 + 0.16 * wave(t, 70))) }), h: 2.5 })
    links.push({ kind: 'bridge', from: go(edge, d, -0.3), to: go(water.q, d, 0.9 - r), wide: 2.8, arch: 0.8, color: 'wood' })
  } else if (water.far > 3) {
    const r = Math.min(3.2, water.far - 1.6)
    links.push({ kind: 'pier', along: [go(edge, d, -0.8), go(water.q, d, -r + 0.2)], wide: 2.6, h: low + 0.25 }, { kind: 'pier', name: 'Pier', along: [go(water.q, d, -r), go(water.q, d, r)], wide: 2 * r, h: low + 0.25 })
  }
  return [...all, ...links, dockAt(shore)]
})
