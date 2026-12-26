import type { Line, Pt } from '../draw/lines.ts'
import { inside, middle, offLine } from '../draw/lines.ts'
import { cutter, rimOf, runOf } from '../landform.ts'
import type { Block } from '../plan.ts'
import { about, between, clamp, deepIn, dockAt, drawn, farOf, front, go, half, inRoom, inWay, landing, landsOn, lucky, nextTo, roomOn, turnOf, wayAt, wayTooBig } from './cuts.ts'
import type { Make } from './index.ts'

const DEG = Math.PI / 180

/** his outline as two rocks, a low one where he lands and a high one across from it, with the sea between them and a long bridge over it */
export const pair: Make = (p, start, b, plan, tall) => lucky(p, start, b, (luck) => {
  const a = about(p, start, 6, luck), { m, size, roll, spots, wave, cut, shore } = a, small = size < 31 || luck > 3, low = small ? 2.25 : 3.75, up = Math.min(11, size * 0.32) * tall
  // the water runs from the back to the front, never from side to side, because the low rock would hide it
  const dock = turnOf(m, shore.q) / DEG, side = Math.abs(dock) < 20 ? (roll(1) < 0.5 ? 1 : -1) : Math.sign(dock), to = wayAt(side * (small ? 46 : clamp(48 + 0.3 * Math.abs(dock) + 14 * roll(12), 48, 82)) * DEG), beside: Pt = [-to[1], to[0]]
  const gap = clamp(size * 0.12 - (small ? 0.5 : 0), 2.4, 5.4), along = (x: number, y: number) => (x - m[0]) * beside[0] + (y - m[1]) * beside[1], split = (x: number, y: number) => { const v = along(x, y); return (x - m[0]) * to[0] + (y - m[1]) * to[1] - size * (small ? 0.03 : 0.06) * Math.sin((v / size) * 7 + 6.3 * roll(2)) - 0.6 * Math.sin(v * 0.9 + 6.3 * roll(3)) }
  // the low one is the smaller one
  const share = small ? 0.53 + 0.05 * roll(4) : 0.4 + 0.1 * roll(4), order = spots.map(({ q }) => split(...q)).sort((x, y) => y - x), at = Math.min(order[Math.floor(order.length * share)], split(...shore.q) - gap - 4)
  const near = cut((x, y) => split(x, y) > at + gap * 0.9, 3), far = cut((x, y) => split(x, y) < at - gap * 1.1, 3)
  if (!near || !far) return [{ ...b, h: 2 }, dockAt(shore)]
  // the back of the high rock with its highest point
  const tip = go(middle(far), wayAt(Math.PI), 2)
  if (wayTooBig([{ p: near, h: low }, { p: far, h: low + 1.5 }, { p: [tip, go(tip, [1, 0], 1)], h: low + 3 + 2 * tall + up }])) return [{ kind: 'land', shape: near, h: low }, { kind: 'hill', shape: far, h: low + 3 + 2 * tall + up }]
  const onNear = cutter(near), onFar = cutter(far), coast: Block[] = small ? [{ ...b, shape: near, h: low }] : landing({ shore, roll, cut: onNear }, b, near, plan, low, 8)
  // the bridge starts on the floor over the shore and not down at the ship
  const inNear = deepIn(drawn(coast.find((q) => q.h === low)!.shape!)), inFar = deepIn(drawn(far)), m1 = middle(near), m2 = middle(far), links: Block[] = [], all: Block[] = [{ kind: 'beach', wide: 1.3 }], add = (kind: string, name: string, shape: Line | null, h: number, look: Partial<Block> = {}) => { if (shape) all.push({ kind, name, shape, h, ...look }) }
  // the bridge goes where both rocks have the most room behind its ends
  let best = -Infinity, ends: [Pt, Pt] = [m1, m2]
  for (let v = -0.42 * size; v < 0.42 * size; v += 1) {
    const o: Pt = [m[0] + beside[0] * v, m[1] + beside[1] * v], hits = (q: typeof inNear, sign: number) => { for (let t = -size; t < size; t += 0.25) { const x = o[0] + to[0] * t * sign, y = o[1] + to[1] * t * sign; if (q(x, y)) return [x, y] as Pt } return null }, e = hits(inNear, 1), z = hits(inFar, -1)
    if (!e || !z) continue
    const deep = (q: typeof inNear, u: Pt, k: number) => Math.min(4, q(...go(u, to, k)) || -4), long = farOf(e, z)
    const n = deep(inNear, e, 4) + deep(inFar, z, -4) - 0.12 * Math.abs(long - 11) - 0.05 * front(go(o, to, at)) - 0.3 * Math.max(0, 9 - farOf(e, shore.q))
    if (n > best) best = n, ends = [e, z]
  }
  // a bridge that is too steep is a wall, so it goes to a low step of the high one, and from there stairs go on
  const long = farOf(...ends), d: Pt = [(ends[1][0] - ends[0][0]) / long, (ends[1][1] - ends[0][1]) / long], mid = half(low + clamp(long * 0.28, 1.5, 3)), high = small ? mid : half(mid + 1.5 + 2 * tall)
  const bridge: Block = { kind: 'bridge', from: landsOn(inNear, ends[0], [-d[0], -d[1]]), to: landsOn(inFar, ends[1], d), wide: 3, arch: Math.max(1.2, half((mid - low) / 3 + 0.5)), ...(roll(5) < 0.6 ? { color: 'wood' } : {}) }
  links.push(bridge)
  for (const q of coast) (q.kind === 'stairs' ? links : all).push(q)
  /** the edge of the upper floor, and how high the floor lies that the rock stands on */
  const lip: Pt[] = []
  let ground = mid
  if (small) all.push({ ...b, shape: far, h: high })
  else {
    // the step goes along its side from the bridge to the front, so nobody looks at one big wall
    const t0 = turnOf(m2, ends[1]), t1 = -side * (8 + 34 * roll(6)) * DEG, deep = clamp(size * 0.16, 5.4, 6.8), from = Math.min(t0, t1) - 0.42, last = Math.max(t0, t1) + 0.42
    const step = (x: number, y: number, e: number, less = 0) => { const t = turnOf(m2, [x, y]), k = Math.min(t - from, last - t); return k > 0 && e < deep * (1 + 0.1 * wave(t * 2, 40)) - less }
    const main = onFar((x, y, e) => !step(x, y, e)), run = runOf(high - mid)
    // stairs go where they come down to the front, with room at both ends
    let top: { q: Pt; out: Pt } | null = null, most = -Infinity
    for (const e of main ? rimOf(main, 1) : []) {
      const z = go(e.q, e.out, run + 0.8), u = go(e.q, e.out, -3.4)
      if (front(e.out) < 0.1 || !inside(far, ...z) || offLine(far, ...z, true) < 1.3 || inside(main!, ...z) || offLine(main!, ...z, true) < 1.6 || !inside(main!, ...u) || nextTo([bridge], ...z, 3.4)) continue
      const n = 2 * front(e.out) + Math.min(3, offLine(far, ...z, true)) + Math.min(3, offLine(main!, ...u, true)) + 0.8 * Math.max(Math.abs(e.out[0]), Math.abs(e.out[1]))
      if (n > most) most = n, top = e
    }
    if (main && top) {
      add('land', 'Low step', far, mid)
      all.push({ ...b, shape: main, h: high })
      links.push({ kind: 'stairs', from: go(top.q, top.out, -0.9), to: go(top.q, top.out, run - 0.9), wide: 3.5 })
      lip.push(...rimOf(main, 1).map((e) => e.q).filter((q) => offLine(far, ...q, true) > 1.2))
      ground = high
    } else all.push({ ...b, shape: far, h: mid })
  }
  // a crowd stands on the low one, so rock stays away from there and doesn't hide it
  const crowd = roomOn(coast.find((q) => q.h === low)!.shape!, links, shore.q), stands = (x: number, y: number, high: number) => { for (let k = 0; k < high + 1; k += 1.5) if (inRoom(crowd, x - k, y - k)) return true; return false }
  // rock at the back of both of them, and small rocks in the sea
  const rock = (on: typeof onFar, c: Pt, turn: number, half0: number, thick: number, h: number, k: number, look: Partial<Block> = {}) => add('hill', look.side ? 'Peak' : 'Rock', on((x, y, e) => { const t = Math.abs(between(turn, turnOf(c, [x, y]))); return t < half0 && e > (look.side ? 1 : -1) && e < thick * (1 + 0.3 * wave(turnOf(c, [x, y]) * 2, k)) * Math.min(1, 0.35 + ((half0 - t) / half0) * 1.6) && !inWay(links, x, y, h - (on === onNear ? low : ground), 3) && (on === onNear ? !stands(x, y, h - low) : lip.every((q) => farOf(q, [x, y]) > 4.4)) }), half(h), look)
  const back = Math.PI + side * (18 + 40 * roll(8)) * DEG, big = clamp(size * 0.17, 3.4, 8)
  rock(onFar, m2, back, 78 * DEG, big, ground + up * 0.3, 20)
  rock(onFar, m2, back + side * 14 * DEG, 50 * DEG, big * 0.8, ground + up * 0.65, 23)
  rock(onFar, m2, back + side * 20 * DEG, 30 * DEG, big * 0.72, ground + up, 26)
  if (!small) rock(onNear, m1, Math.PI + side * 40 * DEG, 62 * DEG, big * 0.66, low + 2.5, 29), rock(onNear, m1, Math.PI + side * 62 * DEG, 34 * DEG, big * 0.5, low + 5 * tall, 32)
  return [...all, ...links, dockAt(shore)]
})
