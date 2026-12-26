import type { Pt } from '../draw/lines.ts'
import { inside, offLine } from '../draw/lines.ts'
import { runOf } from '../landform.ts'
import type { Block } from '../plan.ts'
import { about, clamp, farOf, front, half, lucky, turnOf, wayTooBig } from './cuts.ts'
import type { Make } from './index.ts'

/** one deck from one corner to the other, so high over the water */
interface Deck { x0: number; y0: number; x1: number; y1: number; h: number; name: string }
/** wood gets old in another way in every place: grey in the cold, dark in the ash */
const WOOD: Record<string, string[]> = {
  snow: ['#a8928c', '#94828a', '#b39c92', '#9c8a90'], lava: ['#85605a', '#72524f', '#91695c', '#7b5856'], stone: ['#b0937a', '#9c8069', '#bb9d82', '#a58a72'], jungle: ['#a8845a', '#95724f', '#b48e62', '#9d7a55'],
}
const WAYS: Pt[] = [[1, 0], [0, 1], [-1, 0], [0, -1]]

/** no ground at all: decks on posts at a few heights, with stairs and little bridges between them. the higher ones are always further back */
export const stilts: Make = (p, start, b, plan, tall) => lucky(p, start, b, (luck) => {
  const { m, size, roll, spots, shore } = about(p, start, 7, luck), old = WOOD[plan.nature ?? ''], up = 1 + 0.75 * tall, low = 1.5, floor = half(low + 1.25 + 0.5 * tall)
  const middleOf = (d: Deck): Pt => [(d.x0 + d.x1) / 2, (d.y0 + d.y1) / 2]
  // the same spots are asked a lot, so every one of them is looked at only once
  const known = new Map<number, boolean>(), dry = (x: number, y: number) => { const k = Math.round(x * 2) * 4096 + Math.round(y * 2); let ok = known.get(k); if (ok === undefined) known.set(k, (ok = inside(p, x, y) && offLine(p, x, y, true) > 0.15)); return ok }
  const fits = (d: Deck) => {
    for (let x = d.x0; x < d.x1 + 0.9; x++) if (!dry(Math.min(x, d.x1), d.y0) || !dry(Math.min(x, d.x1), d.y1)) return false
    for (let y = d.y0; y < d.y1 + 0.9; y++) if (!dry(d.x0, Math.min(y, d.y1)) || !dry(d.x1, Math.min(y, d.y1))) return false
    return true
  }
  const apart = (d: Deck, e: Deck) => Math.max(d.x0 - e.x1, e.x0 - d.x1, d.y0 - e.y1, e.y0 - d.y1)
  /** a deck next to another one: on which side, how far away, how far along that side, and how big */
  const beside = (e: Deck, [a, c]: Pt, gap: number, slide: number, long: number, wide: number, h: number, name: string): Deck => {
    const [cx, cy] = middleOf(e), w = a ? long : wide, t = a ? wide : long, x = half(a > 0 ? e.x1 + gap : a < 0 ? e.x0 - gap - w : cx + slide - w / 2), y = half(c > 0 ? e.y1 + gap : c < 0 ? e.y0 - gap - t : cy + slide - t / 2)
    return { x0: x, y0: y, x1: x + w, y1: y + t, h, name }
  }
  // the ship lands on a low deck at the rim. it goes out to the front, on the left or on the right
  const at = turnOf(m, shore.q), out: Pt = Math.abs(at) < 0.3 ? (Math.abs(shore.out[0]) > Math.abs(shore.out[1]) ? [1, 0] : [0, 1]) : at > 0 ? [1, 0] : [0, 1]
  let land: Deck | null = null, least = Infinity
  for (const { q: [x, y] } of spots) {
    const d: Deck = { x0: half(x) - 3, y0: half(y) - 3, x1: half(x) + 3, y1: half(y) + 3, h: low, name: 'Landing' }
    if (!fits(d)) continue
    const v = farOf([x + out[0] * 3, y + out[1] * 3], start) - 0.25 * front([x, y])
    if (v < least) least = v, land = d
  }
  land ??= { x0: m[0] - 3, y0: m[1] - 3, x1: m[0] + 3, y1: m[1] + 3, h: low, name: 'Landing' }
  let [from, to]: Pt[] = [2.4, 9.5].map((k): Pt => [middleOf(land!)[0] + out[0] * k, middleOf(land!)[1] + out[1] * k])
  const sails = (d: Deck) => { for (let k = 0; k <= 8; k++) { const x = from[0] + ((to[0] - from[0]) * (k + 1)) / 7, y = from[1] + ((to[1] - from[1]) * (k + 1)) / 7; if (x > d.x0 - 2.5 && x < d.x1 + 2.5 && y > d.y0 - 2.5 && y < d.y1 + 2.5) return true } return false }
  const all: Deck[] = [land], links: Block[] = []
  /** the way between two decks: stairs when one is higher, and planks or a small bridge when both are as high */
  const join = (e: Deck, d: Deck, [a, c]: Pt, gap: number, k: number) => {
    const s = a ? (Math.max(e.y0, d.y0) + Math.min(e.y1, d.y1)) / 2 : (Math.max(e.x0, d.x0) + Math.min(e.x1, d.x1)) / 2, edge = a > 0 ? e.x1 : a < 0 ? e.x0 : c > 0 ? e.y1 : e.y0, spot = (o: number): Pt => (a ? [edge + a * o, s] : [s, edge + c * o]), wide = 3
    if (Math.abs(e.h - d.h) < 0.1) links.push(gap < 3.4 || roll(k) < 0.45 ? { kind: 'pier', along: [spot(0), spot(gap)], wide: 2.8, h: e.h, ...(old ? { color: old[1] } : {}) } : { kind: 'bridge', from: spot(-0.3), to: spot(gap + 0.3), wide: 2.8, arch: 0.8, color: old?.[3] ?? 'wood' })
    else { const run = runOf(Math.abs(e.h - d.h)), high = e.h > d.h ? 0 : gap, way = e.h > d.h ? 1 : -1; links.push({ kind: 'stairs', from: spot(high - way * 0.3), to: spot(high + way * (Math.max(run, gap + 0.4) - 0.3)), wide, color: old?.[3] ?? 'wood' }) }
  }
  // then the big one for the game, as close to the middle as it gets
  const inner: Pt = [-out[0], -out[1]], other: Pt[] = [inner, out[0] ? [0, -1] : [-1, 0], out[0] ? [0, 1] : [1, 0]]
  const big = clamp(size * 0.3, 9.5, 13.5), sides: Pt[] = [[Math.max(9, half(big)), Math.max(9, half(big * 0.88))], [Math.max(9, half(big * 0.9)), Math.max(9, half(big * 0.8))], [8.5, 8.5]]
  let main: { d: Deck; way: Pt; gap: number } | null = null, most = -Infinity
  for (const [k, [long, wide]] of sides.entries()) for (const way of other) for (const gap of [0, 3, 4.5, 6, 8, 11]) for (let slide = -8; slide <= 8; slide += 2) {
    const d = beside(land, way, gap, slide, long, wide, way[0] + way[1] < 0 ? floor : low, 'Big deck')
    if (!fits(d) || sails(d) || (way[0] ? Math.min(d.y1, land.y1) - Math.max(d.y0, land.y0) : Math.min(d.x1, land.x1) - Math.max(d.x0, land.x0)) < 3.4) continue
    const v = (gap || way[0] + way[1] > 0 ? 0 : -5) - 0.4 * k - 0.3 * farOf(middleOf(d), m) - 0.35 * Math.max(0, gap - 4) + (gap ? 0.6 : 0) + roll(80 + slide) * 0.6
    if (v > most) most = v, main = { d, way, gap }
  }
  const alone = !main
  if (main) all.push(main.d), join(land, main.d, main.way, main.gap, 90)
  else {
    // hardly any room, so the ship lands right at the big one
    for (let r = 9; r > 3 && !main; r--) {
      least = Infinity
      for (const { q: [x, y] } of spots) {
        const d: Deck = { x0: half(x - r / 2), y0: half(y - r / 2), x1: half(x - r / 2) + r, y1: half(y - r / 2) + r, h: low, name: 'Big deck' }, far = farOf([x, y], start)
        if (far < least && fits(d)) least = far, main = { d, way: inner, gap: 0 }
      }
    }
    if (!main) return [{ ...b, h: 1.5 }]
    const { d } = main, [cx, cy] = middleOf(d)
    all[0] = d
    ;[from, to] = [-0.6, 6.5].map((k): Pt => (out[0] ? [d.x1 + k, cy] : [cx, d.y1 + k]))
  }
  // and more of them, always where the most of his line is still empty
  const few = spots.filter((_, i) => i % Math.ceil(spots.length / 240) === 0)
  const room = (d: Deck) => few.reduce((n, { q: [x, y] }) => { const o = (e: Deck) => Math.max(e.x0 - x, x - e.x1, e.y0 - y, y - e.y1); return o(d) < 2.5 && all.every((e) => o(e) > 2.5) ? n + 1 : n }, 0) / few.length
  const many = Math.round(clamp(size / 6.5, 2, 6))
  for (let i = 0; i < many; i++) {
    let next: { d: Deck; e: Deck; way: Pt; gap: number } | null = null
    most = 0.02
    for (const [k, e] of all.entries()) for (const way of WAYS) for (const gap of [0, 3, 4.5, 6]) for (const slide of [-6, -4, -2, 0, 2, 4, 6]) {
      if (!k && way[0] === out[0] && way[1] === out[1]) continue
      const key = i * 31 + k * 7 + gap, long = half(5 + 3.5 * roll(key)), wide = half(5 + 3.5 * roll(key + 3)), back = way[0] + way[1] < 0, high = roll(i * 5 + 200) < (gap ? 0.62 : 2) ? half((e.h + (back ? up : -up)) * 1) : e.h, h = clamp(high, 1.5, floor + 2 * up)
      if (!gap && Math.abs(h - e.h) < 0.6) continue
      const d = beside(e, way, gap, slide, long, wide, h, 'Deck'), over = way[0] ? Math.min(d.y1, e.y1) - Math.max(d.y0, e.y0) : Math.min(d.x1, e.x1) - Math.max(d.x0, e.x0)
      if (over < 3.4 || all.some((q) => q !== e && apart(q, d) < 1.6) || sails(d) || !fits(d)) continue
      const v = room(d) * (0.8 + 0.4 * roll(key + slide * 3)) - gap * 0.002
      if (v > most) most = v, next = { d, e, way, gap }
    }
    if (!next) break
    all.push(next.d)
    join(next.e, next.d, next.way, next.gap, 300 + i)
  }
  // they weren't all built on the same day
  const deck = (d: Deck, i: number): Block => { const tint = (old ?? [undefined, '#b98d66', undefined, '#c98a58'])[Math.floor(roll(430 + i) * 4)], lies = (d.x1 - d.x0 > d.y1 - d.y0) !== (roll(400 + i) < 0.4), x = (d.x0 + d.x1) / 2, y = (d.y0 + d.y1) / 2; return { kind: 'pier', name: d.name, along: lies ? [[d.x0, y], [d.x1, y]] : [[x, d.y0], [x, d.y1]], wide: lies ? d.y1 - d.y0 : d.x1 - d.x0, h: d.h, ...(tint ? { color: tint } : {}) } }
  // the big one has a floor of its own for the game, with a walk on posts round the front of it
  // where stairs from the shore end on it, it's one floor up to the rim
  const frame = old ? 0 : 0.9, { d: g, way: w0, gap: g0 } = main!, bare = alone || g.h === low || g0 > 4 ? 0 : w0[0] ? 1 : 2, box = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], x = g.x1 - (bare === 1 ? 0 : 1.4), y = g.y1 - (bare === 2 ? 0 : 1.4)
  // nothing grows on decks, not even lamps. so a few of them stand in the back corners
  const lamps = all.filter((d) => d !== g && d.x1 - d.x0 > 4 && d.y1 - d.y0 > 4).slice(0, 5).map((d): Block => ({ kind: 'lamp', at: [d.x0 + 0.7, d.y0 + 0.7], h: 2.8 }))
  if (wayTooBig(all.map((d) => ({ p: box(d.x0, d.y0, d.x1, d.y1), h: d.h })))) return all.map((d): Block => ({ kind: 'plaza', shape: box(d.x0, d.y0, d.x1, d.y1), h: d.h }))
  return [
    { kind: 'beach', of: 'none' },
    { kind: 'plaza', name: 'Big deck', shape: box(g.x0, g.y0, x, y), h: g.h, top: 'wood', wall: old?.[1] ?? 'wood', slab: 1.4, rim: 0 },
    { kind: 'patch', name: 'Boards', shape: box(g.x0 + frame, g.y0 + frame, x - frame, y - frame), color: old?.[2] ?? '#c98f60', color2: old?.[0] ?? '#bd8357', pattern: roll(410) < 0.5 ? 'stripes' : 'stripes y', slab: 1.4 },
    ...(bare === 1 ? [] : [{ kind: 'pier', name: 'Edge', along: [[x + 0.7, g.y0], [x + 0.7, g.y1]] as Pt[], wide: 1.4, h: g.h, ...(old ? { color: old[0] } : {}) }]),
    ...(bare === 2 ? [] : [{ kind: 'pier', name: 'Edge', along: [[g.x0, y + 0.7], [x, y + 0.7]] as Pt[], wide: 1.4, h: g.h, ...(old ? { color: old[0] } : {}) }]),
    ...(alone ? all.slice(1) : [land, ...all.slice(2)]).map((d, i) => deck(d, i ? i - 1 : 9)), ...links, { kind: 'dock', from, to }, ...lamps,
  ]
})
