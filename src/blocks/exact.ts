import { mirrored } from './art.ts'
import { lowOf, standing } from './things/solids.ts'
import type { Pt } from './draw/lines.ts'
import { round, shifted } from './moved.ts'
import { spun } from './pencil/shapes.ts'
import type { Block, Part, Plan, Spot3 } from './plan.ts'
import { isFloor, isLaid, isLink, isThing } from './plan.ts'
import { grown } from './resized.ts'
import { across, sizeOf, tallOf, wideOf } from './sizes.ts'
import { tidied } from './tidied.ts'
import { cornersOf, middleOf, turned } from './turn.ts'

/** so many steps are as tall as Thor. every number somebody reads is in Thors */
export const THOR = 2
/** where something is and how big it is, in Thors. null when it doesn't have that */
export interface Numbers { x: number; y: number; up: number | null; wide: number | null; deep: number | null; high: number | null; turn: number | null; tilt: number | null; roll: number | null; top: number | null }
export type Which = keyof Numbers
export interface Room3 { x0: number; y0: number; x1: number; y1: number; z0: number; z1: number }

const fine = (v: number) => Math.round(v * 1000) / 1000 + 0
/** the one part of a shape, when it's only one */
export const only = (b?: Block): Part | null => (b?.kind === 'model' && b.parts?.length === 1 && b.parts[0].shape && b.parts[0].size ? b.parts[0] : null)

/** the outermost spots of a shape the way it really stands, tilted ones too, seen from its thing */
export function spotsOf(p: Part): Spot3[] {
  const go = standing({ ...p, at: p.at ?? [0, 0, 0] } as Parameters<typeof standing>[0], 0, 0, 0), round_ = ['tube', 'cone', 'dome', 'ball', 'ring'].includes(p.shape ?? ''), out: Spot3[] = []
  if (!round_) for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) for (const c of [0, 1]) out.push(go([a, b, c]))
  else for (let i = 0; i < 24; i++) {
    const t = (i / 24) * 2 * Math.PI, a = Math.cos(t) / 2, b = Math.sin(t) / 2
    if (p.shape === 'ball') for (const s of [-0.9, -0.5, 0, 0.5, 0.9, 1]) { const k = Math.sqrt(1 - s * s); out.push(go([a * k, b * k, 0.5 + s / 2])) }
    else for (const c of [0, 1]) { const k = c && (p.shape === 'cone' || p.shape === 'dome') ? (p.top ?? 0) : c ? (p.top ?? 1) : 1; out.push(go([a * k, b * k, c])) }
  }
  return out
}

/** the box round a block. z is how high it stands */
export function roomOf(b: Block, z: number): Room3 {
  const all: Pt[] = [], out = { z0: z, z1: z }
  if (b.kind === 'model' && b.at) {
    let top = -Infinity
    out.z1 = z + 0.5
    for (const p of b.parts ?? []) {
      if (p.size) {
        for (const [x, y, h] of spotsOf(p)) all.push([b.at[0] + x, b.at[1] + y]), top = Math.max(top, z + h)
      } else {
        const r = across({ ...b, parts: [p] }) / 2, tall = p.box?.[5] ?? p.cylinder?.[3] ?? (p.dome ? p.dome[2] + p.dome[3] : p.cone?.[3] ?? 1)
        all.push([b.at[0] - r, b.at[1] - r], [b.at[0] + r, b.at[1] + r])
        out.z1 = Math.max(out.z1, z + tall)
      }
    }
    if (top > -Infinity) out.z1 = b.parts!.some((p) => !p.size) ? Math.max(out.z1, top) : top
  } else if (b.at && !isFloor(b)) {
    const [w, d] = sizeOf(b) ?? [wideOf(b) ?? 1, wideOf(b) ?? 1]
    all.push([b.at[0] - w / 2, b.at[1] - d / 2], [b.at[0] + w / 2, b.at[1] + d / 2])
    out.z1 = z + (tallOf(b) ?? 1)
  } else {
    all.push(...cornersOf(b))
    if (isFloor(b)) out.z0 = 0, out.z1 = b.h ?? 0
  }
  const xs = all.length ? all.map((p) => p[0]) : [0], ys = all.length ? all.map((p) => p[1]) : [0]
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), ...out }
}
export const roomsOf = (all: Room3[]): Room3 => all.reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), z0: Math.min(a.z0, b.z0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1), z1: Math.max(a.z1, b.z1) }))

/** how far some loose things were turned while they were chosen together. a group keeps that itself */
export interface Spun { turn?: number; tilt?: number; roll?: number }

/** the numbers of what's chosen. `zs` is how high each of them stands and `floors` how high the ground under it is. up always counts from the water */
export function numbersOf(plan: Plan, which: number[], zs: number[], floors: number[], group: string | null, spun_: Spun = {}): Numbers {
  const all = which.map((i) => plan.blocks[i]), r = roomsOf(all.map((b, k) => roomOf(b, zs[k]))), [b] = all, p = all.length === 1 ? only(b) : null, t = (v?: number | null) => (v === undefined || v === null ? null : fine(v / THOR))
  const [x, y] = all.length === 1 ? middleOf(b) : [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2], tips = (group ? plan.groups?.[group] ?? {} : spun_) as Spun, base = { x: fine(x / THOR), y: fine(y / THOR), tilt: all.length > 1 ? tips.tilt ?? 0 : null, roll: all.length > 1 ? tips.roll ?? 0 : null, top: null }
  const lies = all.every((q) => (isLaid(q) && q.kind !== 'pier') || isLink(q)), up = lies ? null : fine((all.every(isFloor) ? Math.max(...zs) : Math.min(...all.flatMap((q, k) => (isFloor(q) || (isLaid(q) && q.kind !== 'pier') || isLink(q) ? [] : [zs[k]])))) / THOR)
  // a painted picture looks at us and stands straight
  if (p?.painted) return { ...base, up, wide: t(p.size![0]), deep: t(p.size![1]), high: t(p.size![2]), turn: null }
  if (p) return { ...base, up, wide: t(p.size![0]), deep: t(p.size![1]), high: t(p.size![2]), turn: round(p.turn ?? 0), tilt: round(p.tilt ?? 0), roll: round(p.roll ?? 0), top: ['tube', 'cone', 'box'].includes(p.shape!) ? Math.round((p.top ?? (p.shape === 'cone' ? 0 : 1)) * 100) : null }
  if (all.length > 1 || (b.kind === 'model' && b.parts)) return { ...base, up, wide: t(r.x1 - r.x0), deep: t(r.y1 - r.y0), high: t(r.z1 - r.z0), turn: all.length > 1 ? tips.turn ?? 0 : b.parts!.every((q) => q.shape) ? round(b.parts![0].turn ?? 0) : null }
  if (isFloor(b) || ((b.kind === 'patch' || b.kind === 'pool') && !b.along)) return { ...base, up, wide: t(r.x1 - r.x0), deep: t(r.y1 - r.y0), high: isFloor(b) ? t((b.h ?? 0) - floors[0]) : null, turn: null, top: isFloor(b) && b.side ? Math.round((1 - (b.tip ?? (b.side === 'peak' ? 1 : 0))) * 100) : null }
  if (strung(b)) return { ...base, up: null, wide: t(Math.hypot((b.to as Pt)[0] - b.from![0], (b.to as Pt)[1] - b.from![1])), deep: null, high: t(b.h ?? 6.5), turn: Math.round((Math.atan2((b.to as Pt)[1] - b.from![1], (b.to as Pt)[0] - b.from![0]) * 180) / Math.PI) }
  if (isLink(b) || isLaid(b) || !b.at) return { ...base, up, wide: t(wideOf(b)), deep: null, high: null, turn: null }
  const size = sizeOf(b)
  return { ...base, up, wide: t(size?.[0] ?? wideOf(b)), deep: t(size?.[1]), high: t(tallOf(b)), turn: null }
}

/** something that hangs from one end to the other, like a string of lights */
export const strung = (b: Block) => !isLink(b) && !isLaid(b) && !!b.from && Array.isArray(b.to)

type Turn3 = [number, number, number][]
const times = (a: Turn3, b: Turn3): Turn3 => a.map((r) => [0, 1, 2].map((k) => r[0] * b[0][k] + r[1] * b[1][k] + r[2] * b[2][k]) as Spot3) as Turn3
const rad = (d = 0) => (d * Math.PI) / 180, about_ = { z: (a: number): Turn3 => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]], y: (a: number): Turn3 => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]], x: (a: number): Turn3 => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]] }
/** the middle of a leaning shape, seen from its foot */
const heart = (p: Part): Spot3 => {
  const h = p.shape === 'ball' ? 0 : p.size![2] / 2, k = h * Math.cos(rad(p.roll)), v = -h * Math.sin(rad(p.roll)), lean = k * Math.sin(rad(p.tilt)), t = rad(p.turn)
  return [lean * Math.cos(t) - v * Math.sin(t), lean * Math.sin(t) + v * Math.cos(t), k * Math.cos(rad(p.tilt)) - lowOf(p as Parameters<typeof lowOf>[0])]
}
/** some things lean over together, one end up or one side up. what can only stand straight goes along and stays straight */
function tipped(all: Block[], zs: number[], way: 'tilt' | 'roll', degrees: number, turn: number, stands: boolean): { b: Block; z: number }[] {
  const r = roomsOf(all.map((b, k) => roomOf(b, zs[k]))), c: Spot3 = [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, (r.z0 + r.z1) / 2], m = times(times(about_.z(rad(turn)), about_[way === 'tilt' ? 'y' : 'x'](rad(degrees))), about_.z(rad(-turn)))
  const go = (p: Spot3): Spot3 => { const q = p.map((v, i) => v - c[i]); return m.map((row, i) => c[i] + row[0] * q[0] + row[1] * q[1] + row[2] * q[2]) as Spot3 }
  const out = all.map((b, n) => {
    if (!b.at) return { b, z: zs[n] }
    if (!b.parts?.every((p) => p.shape && p.size && !p.painted)) { const [x, y, z] = go([b.at[0], b.at[1], zs[n]]); return { b: { ...b, at: [fine(x), fine(y)] as Pt }, z } }
    const made = b.parts.map((p) => {
      const h = heart(p), a = p.at ?? [0, 0, 0], q = go([b.at![0] + a[0] + h[0], b.at![1] + a[1] + h[1], zs[n] + a[2] + h[2]]), w = times(m, times(times(about_.z(rad(p.turn)), about_.y(rad(p.tilt))), about_.x(rad(p.roll))))
      const deg = (v: number) => Math.round((v * 1800) / Math.PI) / 10 || undefined, now: Part = { ...p, tilt: deg(Math.asin(Math.max(-1, Math.min(1, -w[2][0])))), roll: deg(Math.atan2(w[2][1], w[2][2])), turn: deg(Math.atan2(w[1][0], w[0][0])) }, g = heart(now)
      return { p: now, at: [q[0] - g[0], q[1] - g[1], q[2] - g[2]] as Spot3 }
    }), low = Math.min(...made.map((q) => q.at[2])), [x, y] = made.length > 1 ? b.at : made[0].at, one = made.length === 1
    return { b: { ...b, at: [fine(x), fine(y)] as Pt, parts: made.map((q) => ({ ...q.p, at: one ? [0, 0, 0] : [fine(q.at[0] - x), fine(q.at[1] - y), fine(q.at[2] - low)] })) as Part[] }, z: low }
  })
  // round its middle. only what stands on the ground still stands on it
  if (!stands) return out
  const low = Math.min(...out.map((q) => q.z))
  return out.map((q) => ({ b: q.b, z: q.z - low + Math.min(...zs) }))
}

/** some things lean over round their own middle, by themselves in the air */
export const lean = (all: Block[], zs: number[], way: 'tilt' | 'roll', degrees: number) => tipped(all, zs, way, degrees, 0, false)

/** the same thing wider, deeper or higher, but not all of that. what isn't made of shapes grows as a whole */
function stretched(b: Block, [kx, ky, kz]: Spot3, about: Pt, floor: number): Block {
  const at = b.at && ([fine(about[0] + (b.at[0] - about[0]) * kx), fine(about[1] + (b.at[1] - about[1]) * ky)] as Pt)
  if (!b.parts?.every((p) => p.shape && p.size && !p.painted)) return { ...grown(b, Math.cbrt(kx * ky * kz), about, floor), ...(at ? { at } : {}) }
  return { ...b, at, parts: b.parts.map((p) => { const c = Math.cos(rad(p.turn)), s = Math.sin(rad(p.turn)), [w, d, h] = p.size!, [x, y, z] = p.at ?? [0, 0, 0]; return { ...p, at: [fine(x * kx), fine(y * ky), fine(z * kz)] as Spot3, size: [fine(w * Math.hypot(kx * c, ky * s)), fine(d * Math.hypot(kx * s, ky * c)), fine(h * kz)] as Spot3 } }) }
}

/** a block round a spot, so many degrees further. what can only stand straight goes round and stays straight */
export function turnedBy(b: Block, degrees: number, about: Pt): Block {
  if (degrees % 90 === 0) { let out = b; for (let i = 0; i < ((degrees / 90) % 4 + 4) % 4; i++) out = turned(out, about); return out }
  const a = (degrees * Math.PI) / 180, go = (p: Pt): Pt => [fine(about[0] + (p[0] - about[0]) * Math.cos(a) - (p[1] - about[1]) * Math.sin(a)), fine(about[1] + (p[0] - about[0]) * Math.sin(a) + (p[1] - about[1]) * Math.cos(a))]
  if (b.at) return { ...b, at: go(b.at), ...(b.parts?.every((p) => p.shape) ? { parts: spun(b.parts, degrees) } : {}) }
  if (b.shape || b.along) return { ...b, ...(b.shape ? { shape: b.shape.map(go) } : {}), ...(b.holes ? { holes: b.holes.map((h) => h.map(go)) } : {}), ...(b.along ? { along: b.along.map(go) } : {}) }
  const m = middleOf(b), to = go(m)
  return shifted(b, to[0] - m[0], to[1] - m[1])
}

/** the plan with one of the numbers changed. it always starts from the plan before somebody pulled, so a long pull never adds up */
export function withNumber(plan: Plan, which: number[], along: Set<number>, zs: number[], floors: number[], group: string | null, key: Which, v: number, lock = false, spun_: Spun = {}): Plan {
  const now = numbersOf(plan, which, zs, floors, group, spun_), all = which.map((i) => plan.blocks[i]), one = all.length === 1 ? all[0] : null, p = one && only(one), old = now[key], mine = new Set(which)
  const each = (f: (b: Block, k: number) => Block) => ({ ...plan, blocks: plan.blocks.map((b, i) => (mine.has(i) ? tidied(f(b, which.indexOf(i))) : b)) })
  if (old === null) return plan
  if (key === 'x' || key === 'y') {
    const by = (v - old) * THOR, go: Pt = key === 'x' ? [by, 0] : [0, by]
    return { ...plan, blocks: plan.blocks.map((b, i) => (mine.has(i) || along.has(i) ? shifted(b, ...go) : b)) }
  }
  if (key === 'up') {
    // what stands on a floor that goes up goes up with it anyway
    const by = (v - old) * THOR, lifted = all.filter(isFloor).map((b) => b.h ?? 0)
    return each((b, k) => (isFloor(b) || b.kind === 'pier' ? { ...b, h: Math.max(0.5, fine((isFloor(b) ? b.h ?? 0 : zs[k]) + by)) } : isLaid(b) || isLink(b) || !b.at || lifted.some((h) => Math.abs(h - floors[k]) < 0.05) ? b : { ...b, z: undefined, on: fine(zs[k] + by - floors[k]) || undefined }))
  }
  const lifts = all.some((b) => (b.on ?? 0) !== 0 || b.z !== undefined)
  const r = roomsOf(all.map((b, k) => roomOf(b, zs[k]))), about: Pt = one ? middleOf(one) : [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2]
  if (key === 'turn' && !(one && strung(one))) {
    if (one) return each((b) => ({ ...b, parts: p ? [{ ...p, turn: v % 360 || undefined }] : spun(b.parts!, v - old) }))
    const next = { ...plan, blocks: plan.blocks.map((b, i) => (mine.has(i) || along.has(i) ? tidied(turnedBy(b, v - old, about)) : b)) }
    return group ? { ...next, groups: { ...next.groups, [group]: { ...next.groups![group], turn: ((v % 360) + 360) % 360 || undefined } as { name: string } } } : next
  }
  if ((key === 'tilt' || key === 'roll') && !p) {
    const now_ = tipped(all, zs, key, v - old, (group ? (plan.groups?.[group] as Spun)?.turn : spun_.turn) || 0, !lifts), next = each((_, k) => ({ ...now_[k].b, z: undefined, on: fine(now_[k].z - floors[k]) || undefined }))
    return group ? { ...next, groups: { ...next.groups, [group]: { ...next.groups![group], [key]: v || undefined } as { name: string } } } : next
  }
  if (one && strung(one)) {
    const [a, z] = [one.from!, one.to as Pt], k = v / Math.max(0.01, old), t = rad(v - old), spin = ([x, y]: Pt): Pt => [fine(about[0] + (x - about[0]) * Math.cos(t) - (y - about[1]) * Math.sin(t)), fine(about[1] + (x - about[0]) * Math.sin(t) + (y - about[1]) * Math.cos(t))], far = ([x, y]: Pt): Pt => [fine(about[0] + (x - about[0]) * k), fine(about[1] + (y - about[1]) * k)]
    if (key === 'turn') return each((b) => ({ ...b, from: spin(a), to: spin(z) }))
    return each((b) => (key === 'high' ? { ...b, h: Math.max(0.5, fine(v * THOR)), ...(b.h2 === undefined ? {} : { h2: Math.max(0.5, fine(b.h2 + (v - old) * THOR)) }) } : key === 'wide' ? { ...b, from: far(a), to: far(z) } : b))
  }
  if (key === 'top' && one && isFloor(one)) return each((b) => ({ ...b, tip: Math.max(0, Math.min(1, 1 - v / 100)) }))
  if (p && one) {
    if (key === 'tilt' || key === 'roll') return each((b, n) => {
      const next = { ...p, [key]: v || undefined }, a = heart(p), z = heart(next), at = [fine(b.at![0] + a[0] - z[0]), fine(b.at![1] + a[1] - z[1])] as Pt
      return { ...b, at, parts: [next], ...(lifts ? { z: undefined, on: fine(zs[n] - floors[n] + a[2] - z[2]) || undefined } : {}) }
    })
    if (key === 'top') return each((b) => ({ ...b, parts: [{ ...p, top: Math.max(0, v / 100) }] }))
    const of = ['wide', 'deep', 'high'].indexOf(key), all_ = v / Math.max(0.01, old), size = (lock || (p.painted && key !== 'deep') ? p.size!.map((q) => Math.max(0.1, fine(q * all_))) : [...p.size!]) as Spot3
    size[of] = Math.max(0.1, v * THOR)
    return each((b) => ({ ...b, parts: [{ ...p, size }] }))
  }
  const k = v / Math.max(0.01, old)
  if (!one || one.kind === 'model') {
    // a thing out of many pieces grows as one, and what stands on something in it goes up with it
    const low = Math.min(...zs), k3: Spot3 = lock ? [k, k, k] : [key === 'wide' ? k : 1, key === 'deep' ? k : 1, key === 'high' ? k : 1]
    // its size never changes where it is
    if (one) return each((b) => ({ ...(lock ? grown(b, k, about, floors[0]) : stretched(b, k3, about, floors[0])), at: b.at, z: b.z, on: b.on }))
    return each((b, n) => { const g = lock ? grown(b, k, about, floors[n]) : stretched(b, k3, about, floors[n]); return !one && isThing(b) ? { ...g, z: undefined, on: fine(low + (zs[n] - low) * k3[2] - floors[n]) || undefined } : g })
  }
  if (isFloor(one) || one.kind === 'patch' || one.kind === 'pool') {
    if (key === 'high') return each((b) => ({ ...b, h: Math.max(0.5, fine(floors[0] + v * THOR)) }))
    const [kx, ky] = key === 'wide' ? [k, 1] : [1, k], go = (q: Pt): Pt => [fine(about[0] + (q[0] - about[0]) * kx), fine(about[1] + (q[1] - about[1]) * ky)]
    return each((b) => ({ ...b, ...(b.box ? { box: [...go([b.box[0], b.box[1]]), ...go([b.box[2], b.box[3]])] as Block['box'] } : {}), ...(b.shape ? { shape: b.shape.map(go) } : {}), ...(b.holes ? { holes: b.holes.map((h) => h.map(go)) } : {}), ...(Array.isArray(b.round) ? { round: [b.round[0], b.round[1], fine(b.round[2] * kx), fine((b.round[3] ?? b.round[2]) * ky)] } : {}) }))
  }
  if (key === 'high') return each((b) => ({ ...b, h: Math.max(0.5, fine(v * THOR)) }))
  const size = sizeOf(one)
  return each((b) => (size && !isLink(b) ? { ...b, size: (key === 'wide' ? [Math.max(0.5, v * THOR), size[1]] : [size[0], Math.max(0.5, v * THOR)]) as Pt } : { ...b, wide: Math.max(0.2, fine(v * THOR)) }))
}

/** the picture of a painted thing the other way round, with its outline */
export const mirroredPart = (p: Part): Part => ({ ...p, art: Object.fromEntries(Object.entries(p.art ?? {}).map(([k, a]) => [k, mirrored(a)])), ...(p.line ? { line: p.line.map(([u, k]): Pt => [fine(1 - u), k]).reverse() } : {}) })
const swap = ([x, y, ...more]: number[]) => [y, x, ...more], other: Record<string, string> = { x: 'y', y: 'x', left: 'back', back: 'left' }
function flippedPart(p: Part): Part {
  const out: Part = { ...p }
  for (const k of ['cylinder', 'cone', 'dome', 'ball', 'ring'] as const) if (p[k]) out[k] = swap(p[k]!)
  for (const k of ['at', 'bulb', 'smoke'] as const) if (p[k]) out[k] = swap(p[k]!) as Spot3
  for (const k of ['beam', 'panel'] as const) if (p[k]) out[k] = p[k]!.map((q) => swap(q) as Spot3)
  if (p.box) out.box = [p.box[1], p.box[0], p.box[2], p.box[4], p.box[3], p.box[5]]
  if (p.shape && !p.painted) out.turn = ((90 - (p.turn ?? 0)) % 360) || undefined
  return p.painted ? mirroredPart(out) : out
}
/** the other way round along one side of the ground: x runs to the lower right and y to the lower left */
export function flippedAlong(b: Block, way: 'x' | 'y', [cx, cy]: Pt): Block {
  const go = (p: Pt): Pt => (way === 'x' ? [fine(2 * cx - p[0]), p[1]] : [p[0], fine(2 * cy - p[1])]), line = (l: Pt[]) => l.map(go).reverse(), out: Block = { ...b }
  const part = (p: Part): Part => {
    const q: Part = { ...p }, side = (v: number[]) => (way === 'x' ? [-v[0], ...v.slice(1)] : [v[0], -v[1], ...v.slice(2)]), turn = way === 'x' ? 180 - (p.turn ?? 0) : -(p.turn ?? 0)
    for (const k of ['cylinder', 'cone', 'dome', 'ball', 'ring'] as const) if (p[k]) q[k] = side(p[k]!)
    for (const k of ['at', 'bulb', 'smoke'] as const) if (p[k]) q[k] = side(p[k]!) as Spot3
    for (const k of ['beam', 'panel'] as const) if (p[k]) q[k] = p[k]!.map((v) => side(v) as Spot3)
    if (p.box) q.box = way === 'x' ? [-p.box[3], p.box[1], p.box[2], -p.box[0], p.box[4], p.box[5]] : [p.box[0], -p.box[4], p.box[2], p.box[3], -p.box[1], p.box[5]]
    if (p.shape && !p.painted) q.turn = ((turn % 360) + 360) % 360 || undefined, q.roll = p.roll ? -p.roll : undefined
    return p.painted ? mirroredPart(q) : q
  }
  if (b.at) out.at = go(b.at)
  if (b.parts) out.parts = b.parts.map(part)
  if (b.box) { const [p, q] = [go([b.box[0], b.box[1]]), go([b.box[2], b.box[3]])]; out.box = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])] }
  if (Array.isArray(b.round)) out.round = [...go([b.round[0], b.round[1]]), ...b.round.slice(2)]
  if (b.shape) out.shape = line(b.shape)
  if (b.holes) out.holes = b.holes.map(line)
  if (b.along) out.along = b.along.map(go)
  if (b.from) out.from = go(b.from)
  if (Array.isArray(b.to)) out.to = go(b.to)
  return tidied(out)
}

/** the left arm as a right arm: left and right on the screen change places, round a spot */
export function flipped(b: Block, [cx, cy]: Pt): Block {
  const go = (p: Pt): Pt => [fine(cx + p[1] - cy), fine(cy + p[0] - cx)], line = (l: Pt[]) => l.map(go).reverse(), out: Block = { ...b }
  if (b.at) out.at = go(b.at)
  if (b.parts) out.parts = b.parts.map(flippedPart)
  if (b.size) out.size = [b.size[1], b.size[0]]
  for (const k of ['ridge', 'door', 'faces'] as const) if (typeof b[k] === 'string') out[k] = other[b[k]!] ?? b[k]!
  if (b.kind === 'flag') out.to = b.to === 'left' ? 'right' : 'left'
  if (b.box) out.box = [...go([b.box[0], b.box[1]]), ...go([b.box[2], b.box[3]])] as Block['box']
  if (Array.isArray(b.round)) out.round = [...go([b.round[0], b.round[1]]), b.round[3] ?? b.round[2], b.round[2]]
  if (b.shape) out.shape = line(b.shape)
  if (b.holes) out.holes = b.holes.map(line)
  if (b.along) out.along = b.along.map(go)
  if (b.from) out.from = go(b.from)
  if (Array.isArray(b.to)) out.to = go(b.to)
  return tidied(out)
}
