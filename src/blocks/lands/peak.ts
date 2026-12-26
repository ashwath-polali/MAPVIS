import type { Line, Pt } from '../draw/lines.ts'
import { offLine } from '../draw/lines.ts'
import { runOf } from '../landform.ts'
import type { Block } from '../plan.ts'
import { about, cents, clamp, deepOf, dockAt, farOf, front, go, half, landing, lucky, nextTo, sandy, turnOf, wayAt, wayTooBig } from './cuts.ts'
import type { Make } from './index.ts'

const DEG = Math.PI / 180

/** one high mountain. its way starts at the floor in front, goes up around it in ledges and stairs, and ends on a floor on top or on a lookout halfway */
export const peak: Make = (p, start, b, plan, tall) => lucky(p, start, b, (luck) => {
  const a = about(p, start, 4, luck), { size, roll, spots, wave, cut, shore } = a, small = size < 27 || luck > 3, base = small ? 2.25 : 3.25, bare = sandy(plan) ? { top: 'rock' } : {}
  // it's a mountain, so it only gets a little lower when there's no room
  const height = 0.5 + 0.5 * tall, high = roll(3) < 0.6
  // the crowd stands near the dock, and the mountain is behind it
  let R = clamp(size * 0.36, 5.4, 16), c = a.m, q = a.m, most = -Infinity
  // the stairs from the shore end here, and there has to be room behind them
  const coast = small ? [] : landing(a, b, p, plan, base), first = coast.find((k) => k.kind === 'stairs'), up0 = first ? go(first.from!, [first.from![0] - (first.to as Pt)[0], first.from![1] - (first.to as Pt)[1]], 1.9 / farOf(first.from!, first.to as Pt)) : go(shore.q, shore.out, -4)
  const some = spots.filter((_, i) => i % Math.ceil(spots.length / 240) === 0), room = small ? 5 : 9.5
  for (const u of some) for (const v of some) {
    const far = farOf(u.q, v.q)
    const s = 3 * Math.min(v.deep, 6.3) - 5 * Math.max(0, R + 5.4 - far) - 0.3 * far + 0.5 * (front(v.q) - front(u.q)) - 0.12 * farOf(v.q, shore.q) - 0.8 * Math.max(0, room - farOf(v.q, shore.q)) + 1.1 * Math.min(u.deep, R * 0.75) + 0.4 * Math.min(farOf(u.q, shore.q), R + 5) - 3 * Math.max(0, R + 2.6 - farOf(u.q, up0))
    if (s > most) most = s, c = u.q, q = v.q
  }
  const at = turnOf(c, q), s = Math.abs(at) < 0.35 || luck > 2 ? (roll(1) < 0.5 ? 1 : -1) : at > 0 ? -1 : 1, wide = 4.2
  // the ledges need ground under them all the way round to the back
  const open = a.rim(c, () => 99, 0)
  R = clamp(Math.min(R, 1.1 * Math.min(...[-80, -50, -20, 10, 40, 70, 100, 125].map((t) => open(t * DEG * s)))), 5.2, 16)
  const rim = a.rim(c, (t) => R * (1 + 0.1 * wave(t, 20)), R * 0.62)
  // stairs that go up to the front show nobody their steps. so the first ledge lies in front, and from there the way goes round one side to the back
  const more = R > 12 && roll(2) < 0.55 ? 4 : R > 8.5 ? 3 : R > 6.6 ? 2 : 1, edges = more === 4 ? [-84, -8, 34, 72, 112] : more === 3 ? [-84, -6, 50, 108] : more === 2 ? [-86, 4, 100] : [-80, 80], up = (R > 10 ? 3.25 : 2.75) * (0.3 + 0.7 * height)
  const onTop = high && more > 1, edge = (k: number) => edges[k] * DEG, h = (k: number) => half((base + up * k) * 2) / 2, top = h(more + 1), summit = onTop ? top + Math.min(14 * height, R * 1.4) : h(more) + Math.min(17 * height, R * 1.7)
  if (wayTooBig([{ p, h: base }, { p: [0, 1, 2, 3].map((k) => go(c, wayAt(k * 90 * DEG), R * 0.3)), h: summit }])) return [{ kind: 'land', shape: p, h: base }, { kind: 'land', shape: [0, 1, 2, 3].map((k) => go(c, wayAt(k * 90 * DEG), R * 0.3)), h: summit }]
  const out = (t: number, k: number) => rim(t) - 0.8 * (k - 1), spot = (t: number, far: number): Pt => go(c, wayAt(t * s), far)
  /** the turn of a spot as the way goes, from the back on one side to the back on the other */
  const turn = (x: number, y: number) => { const t = turnOf(c, [x, y]) * s; return t < -140 * DEG ? t + 2 * Math.PI : t }
  const all: Block[] = [], links: Block[] = [], add = (kind: string, name: string, shape: Line | null, high: number, look: Partial<Block> = {}) => { if (shape) all.push({ kind, name, shape, h: high, ...look }) }
  /** straight sides like a real mountain. its tip is a tiny bit flat, about as wide as a foot */
  const tip = (name: string, shape: Line | null, high: number) => { if (shape) all.push({ kind: 'hill', name, shape, h: high, side: 'peak', tip: cents(1 - clamp(1.7 / Math.max(0.5, deepOf(shape) - 0.8), 0.15, 1)) }) }
  if (small) all.push({ ...b, shape: p, h: base })
  else for (const q of coast) (q.kind === 'stairs' ? links : all).push(q)
  // the first stairs go where there's the most room at their foot, away from the ones at the shore
  // and they come up before the next ones begin
  const stop = Math.max(edges[0] + 15, edges[1] - (more > 1 || onTop ? (runOf(up) + 2.9) / out(edge(1) * s, 1) / DEG : 16))
  let t0 = stop * DEG, best = -Infinity
  for (let t = edges[0] + 15; t <= stop; t += 3) {
    const r = out(t * DEG * s, 1), z = spot(t * DEG, r + runOf(up) + 1.4), n = 1.6 * Math.min(a.deep(...z), 5) + 0.5 * Math.min(farOf(z, shore.q), 13) - 0.02 * Math.abs(t + 40) - (nextTo(links, ...z, 4.4) ? 6 : 0)
    if (n > best) best = n, t0 = t * DEG
  }
  const r0 = out(t0 * s, 1), foot = spot(t0, r0 + 4)
  // hills lie round its foot, and nobody stands behind them
  const clear = (x: number, y: number) => farOf([x, y], q) > 7.4 + wave(turnOf(q, [x, y]), 40) && offLine([shore.q, q], x, y) > 4.4 && offLine([foot, q], x, y) > 3.6 && !nextTo(links, x, y, 3.4, 3.4)
  const hills = (from: number, to: number, high: number, deep: number, k: number) => add('hill', 'Hill', cut((x, y, d) => { if (d > deep * 1.4) return false; const t = turn(x, y) / DEG; return t > from && t < to && d < deep * (1 + 0.3 * wave(t * DEG * 2, k)) * Math.min(1, 0.35 + Math.min(t - from, to - t) / 30) && clear(x, y) }), half(high))
  const deep = clamp(size * 0.17, 3.4, 7.5)
  hills(38, 150, base + 2, deep, 44)
  if (!small) hills(58, 150, base + 4.5 * height, deep * 0.56, 47)
  hills(-140, -62, base + 2.5, deep * 1.06, 50)
  hills(150, 220, h(2), deep * 0.8, 53)
  for (let k = 1; k <= more; k++) add('land', 'Way up', cut((x, y) => {
    const far = farOf(c, [x, y])
    if (far > R * 1.2) return false
    const t = turn(x, y)
    return t >= edge(k - 1) && t <= edge(k) + 0.02 && far >= out(t * s, k) - wide - 2.6 && far <= out(t * s, k)
  }, 2), h(k))
  // rock closes the side where the way begins, and on some mountains it has a tip of its own
  const beside = (x: number, y: number, less = 0) => { const t = turn(x, y) / DEG, far = farOf(c, [x, y]); return (t < edges[0] + 2 || t > 205) && far < rim(t * DEG * s) * (0.97 + 0.05 * wave(t * DEG, 60)) - less }
  add('hill', 'Shoulder', cut((x, y) => beside(x, y), 2), half(h(1) + up * 1.3))
  if (roll(6) < 0.6) tip('Small peak', cut((x, y) => beside(x, y, 1.2) && farOf(c, [x, y]) > R * 0.42), half(h(1) + up * 1.3 + 8 * height))
  const inTop = (x: number, y: number, less = 0) => {
    const far = farOf(c, [x, y])
    if (far > R * 1.2) return false
    const t = turn(x, y), k = clamp(edges.findIndex((e) => t < e * DEG), 1, more)
    return t > edge(more) && t < 215 * DEG ? far < rim(t * s) - 1.6 - less : far < (t < edge(0) || t > 200 * DEG ? rim(t * s) - 2.2 : out(t * s, k) - wide) - less
  }
  /** how far a spot is on the way from one side of the top to the other: less than 0 is where the way comes up */
  const over = (x: number, y: number, t: number) => { const w = wayAt(t * DEG * s); return (x - c[0]) * w[0] + (y - c[1]) * w[1] }
  if (onTop) {
    // the last ledge goes over into the top. the highest rock stands on its other side, and in front of it is room for somebody
    add('land', 'Top', cut((x, y) => inTop(x, y), 2), top)
    add('hill', 'Peak', cut((x, y) => inTop(x, y) && over(x, y, 232) > R * 0.06 + 0.8 * wave(turnOf(c, [x, y]), 63)), half(top + 3 * height), bare)
    tip('Peak', cut((x, y) => inTop(x, y, 1.2) && over(x, y, 226) > R * 0.14), half(summit))
  } else {
    // the way ends on a lookout, and nobody gets up to the tip
    const look = (x: number, y: number) => { const t = turn(x, y) / DEG; return t > edges[more - 1] + 24 && t < 172 && farOf(c, [x, y]) > rim(t * DEG * s) - 8.4 }
    add('land', 'Lookout', cut((x, y) => { const t = turn(x, y), far = farOf(c, [x, y]); return t > edge(more - 1) + 20 * DEG && t < 176 * DEG && far < out(t * s, more) && far > rim(t * s) - 10 }, 2), h(more))
    add('hill', 'Mountain', cut((x, y) => inTop(x, y) && !look(x, y)), half(h(more) + 2.5 * height), bare)
    tip('Peak', cut((x, y) => inTop(x, y, 1.2) && !look(x, y) && farOf(c, [x, y]) < R * 0.72), half(summit))
  }
  for (let k = 1; k < more + (onTop ? 1 : 0); k++) {
    const t = edge(k), r = Math.min(out(t * s, k), k < more ? out(t * s, k + 1) : 99) - wide / 2, run = runOf(h(k + 1) - h(k))
    links.push({ kind: 'stairs', from: spot(t + 0.9 / r, r), to: spot(t - (run - 0.9) / r, r), wide: 3 })
  }
  links.push({ kind: 'stairs', from: spot(t0, r0 - 0.75), to: spot(t0, r0 - 0.75 + runOf(h(1) - base)), wide: 3.5 })
  return [...all, ...links, dockAt(shore)]
}, 2) // its ledges are narrow, and that is fine
