import { isHole } from './holes.ts'
import { COLORS, color } from './draw/colors.ts'
import { pathOf } from './groups.ts'
import { touches } from './pencil/touch.ts'
import type { Block, Color, Part, Plan } from './plan.ts'
import { FLOORS } from './plan.ts'

/** one piece of a thing: its own name when it has one, how it looks and where it is. low and high are its corners in steps, with the height from the water */
export interface Bit { name?: string; part: Part; color: Color; low: [number, number, number]; high: [number, number, number] }
/** what counts as one thing: a group, shapes that touch, or a block by itself. who are the numbers of its blocks */
export interface Whole { who: number[]; name?: string; answers?: string; /** the biggest block of it */ block: Block; bits: Bit[] }

type P2 = [number, number]
const within = (b: Block, [x, y]: P2): boolean => {
  if (b.box) return x >= Math.min(b.box[0], b.box[2]) && x <= Math.max(b.box[0], b.box[2]) && y >= Math.min(b.box[1], b.box[3]) && y <= Math.max(b.box[1], b.box[3])
  if (Array.isArray(b.round)) return Math.hypot(x - b.round[0], y - b.round[1]) <= b.round[2]
  let odd = false
  const line = b.shape ?? []
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) { const [ax, ay] = line[i], [bx, by] = line[j]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd }
  return odd
}
/** how high the ground is at a spot, without drawing the island */
export const groundAt = (plan: Plan, at: P2): number => Math.max(0, ...plan.blocks.filter((b) => FLOORS.includes(b.kind) && !b.hidden && within(b, at)).map((b) => b.h ?? 0))
export const heightAt = (plan: Plan, b: Block): number => (b.at ? (b.z ?? groundAt(plan, b.at)) + (b.on ?? 0) : 0)

/** the corners of one piece, turned the way it stands */
function cornersOf(p: Part): [number, number, number, number, number, number] | null {
  if (p.size && p.at) {
    const [w, d, h] = p.size, [x, y, z] = p.at, t = ((p.turn ?? 0) * Math.PI) / 180, k = ((p.tilt ?? 0) * Math.PI) / 180, l = w * Math.abs(Math.cos(k)) + h * Math.abs(Math.sin(k)), up = h * Math.abs(Math.cos(k)) + w * Math.abs(Math.sin(k))
    const wide = (l * Math.abs(Math.cos(t)) + d * Math.abs(Math.sin(t))) / 2, deep = (l * Math.abs(Math.sin(t)) + d * Math.abs(Math.cos(t))) / 2, lean = (h * Math.sin(k)) / 2, cx = x + lean * Math.cos(t), cy = y + lean * Math.sin(t)
    return [cx - wide, cy - deep, z, cx + wide, cy + deep, z + up]
  }
  if (p.box) return p.box as [number, number, number, number, number, number]
  for (const q of [p.cylinder, p.cone]) if (q) return [q[0] - q[4], q[1] - q[4], q[2], q[0] + q[4], q[1] + q[4], q[3]]
  if (p.dome) { const [x, y, z, r, h = r] = p.dome; return [x - r, y - r, z, x + r, y + r, z + h] }
  if (p.ball) { const [x, y, z, r] = p.ball; return [x - r, y - r, z - r, x + r, y + r, z + r] }
  if (p.ring) { const [x, y, z, r] = p.ring; return [x - r, y - r, z, x + r, y + r, z + 0.3] }
  const line = p.beam ?? p.panel ?? (p.bulb ? [p.bulb] : null)
  if (!line) return null
  const all = (k: number) => line.map((q) => q[k])
  return [Math.min(...all(0)), Math.min(...all(1)), Math.min(...all(2)), Math.max(...all(0)), Math.max(...all(1)), Math.max(...all(2))]
}
export const sizeOfBit = (b: Bit): [number, number, number] => [0, 1, 2].map((k) => Math.max(0.05, b.high[k] - b.low[k])) as [number, number, number]
const bulk = (b: Bit) => sizeOfBit(b).reduce((n, v) => n * v, 1)

/** everything a block is built from */
export function bitsOf(plan: Plan, i: number, name: string | null = plan.blocks[i].name ?? null): Bit[] {
  const b = plan.blocks[i], [x, y] = b.at ?? [0, 0], z = heightAt(plan, b)
  return (b.parts ?? []).flatMap((part) => {
    const c = part.smoke ? null : cornersOf(part)
    return c ? [{ name: name ?? undefined, part, color: part.color ?? b.color ?? 'stone', low: [c[0] + x, c[1] + y, c[2] + z], high: [c[3] + x, c[4] + y, c[5] + z] } as Bit] : []
  })
}
/** how far some pieces go together */
export function around(bits: Bit[]) {
  const low = [0, 1, 2].map((k) => Math.min(...bits.map((b) => b.low[k]))) as [number, number, number], high = [0, 1, 2].map((k) => Math.max(...bits.map((b) => b.high[k]))) as [number, number, number]
  return { low, high, at: [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2] as P2, wide: high[0] - low[0], deep: high[1] - low[1], tall: high[2] - low[2] }
}

const shaped = (b: Block) => b.kind === 'model' && !!b.at && !b.hidden && !!b.parts?.some((p) => p.shape)

/** the names the page gives by itself say nothing */
const named = (n?: string) => (n && !/^(group|thing|hole|copy)( \d+)?$/i.test(n.trim()) ? n : undefined)

const known = new WeakMap<Block[], Whole[]>()
/** the island as the things somebody sees on it. a group is one thing, and so are shapes that touch, as long as nobody gave them different names */
export function wholes(plan: Plan): Whole[] {
  const old = known.get(plan.blocks)
  if (old) return old
  const { blocks } = plan, groups = new Map<string, number[]>(), loose: number[] = [], out: Whole[] = []
  blocks.forEach((b, i) => {
    if (b.hidden || (isHole(b) && !named(b.name))) return
    const [outer] = pathOf(plan, i)
    if (outer) groups.set(outer, [...(groups.get(outer) ?? []), i])
    else if (shaped(b)) loose.push(i)
    else out.push(single(plan, i))
  })
  for (const [id, who] of groups) {
    const g = plan.groups?.[id], bits = who.flatMap((i) => bitsOf(plan, i))
    out.push({ who, name: named(g?.name), answers: g?.answers ?? blocks[who.find((i) => blocks[i].answers) ?? who[0]].answers, block: biggest(plan, who), bits })
  }
  // shapes that touch: every one without a name belongs to the closest one that has a name, and a small one with a name up on a big one is a part of it
  const high = new Map(loose.map((i) => [i, heightAt(plan, blocks[i])])), near = new Map(loose.map((i) => [i, [] as number[]])), size = new Map(loose.map((i) => [i, bitsOf(plan, i).reduce((n, b) => n + bulk(b), 0)]))
  loose.forEach((a, k) => { for (const b of loose.slice(k + 1)) if (touches(blocks[a], high.get(a)!, blocks[b], high.get(b)!)) (near.get(a)!.push(b), near.get(b)!.push(a)) })
  const own = (i: number) => !!blocks[i].name?.trim(), up = (i: number) => high.get(i)! > groundAt(plan, blocks[i].at!) + 0.4
  const seeds = loose.filter((i) => own(i) && !(up(i) && near.get(i)!.some((k) => own(k) && size.get(i)! < size.get(k)! * 0.15))).sort((a, b) => size.get(b)! - size.get(a)!), of = new Map<number, number>(seeds.map((i) => [i, i])), line = [...seeds]
  const spread = () => { for (let i; (i = line.shift()) !== undefined; ) for (const k of near.get(i)!) if (!of.has(k)) (of.set(k, of.get(i)!), line.push(k)) }
  spread()
  for (const i of loose) if (!of.has(i)) (of.set(i, i), line.push(i), spread())
  let together = new Map<number, number[]>()
  const collect = () => { together = new Map(); for (const i of loose) together.set(of.get(i)!, [...(together.get(of.get(i)!) ?? []), i]) }
  collect()
  // nothing hangs in the air by itself. a ring in front of a backboard belongs to the closest thing, also when there's a gap
  for (let tries = loose.length; tries > 0; tries--) {
    let best: [number, number, number] | null = null
    const boxes = new Map([...together].map(([head, who]) => [head, around(who.flatMap((i) => bitsOf(plan, i)))]))
    for (const [head, who] of together) {
      if (own(head) || !who.every(up)) continue
      for (const [k, a] of boxes) {
        const b = boxes.get(head)!, gap = k === head ? Infinity : Math.hypot(...[0, 1, 2].map((q) => Math.max(0, a.low[q] - b.high[q], b.low[q] - a.high[q])))
        if (gap < 4 && (!best || gap < best[2])) best = [head, k, gap]
      }
    }
    if (!best) break
    for (const [i, h] of of) if (h === best[0]) of.set(i, best[1])
    collect()
  }
  for (const [head, who] of together) {
    if (who.length < 2) { out.push(single(plan, head)); continue }
    const name = own(head) ? blocks[head].name : undefined
    out.push({ who, name, answers: blocks[who.find((i) => blocks[i].answers) ?? head].answers, block: biggest(plan, who), bits: who.flatMap((i) => bitsOf(plan, i, blocks[i].name === name ? null : blocks[i].name)) })
  }
  out.sort((a, b) => a.who[0] - b.who[0])
  known.set(blocks, out)
  return out
}
function single(plan: Plan, i: number): Whole { const b = plan.blocks[i]; return { who: [i], name: b.name, answers: b.answers, block: b, bits: b.kind === 'model' ? bitsOf(plan, i, null) : [] } }
const biggest = (plan: Plan, who: number[]) => { const all = who.map((i) => ({ b: plan.blocks[i], n: bitsOf(plan, i).reduce((n, q) => n + bulk(q), 0) })); return all.sort((a, b) => b.n - a.n)[0].b }

// ---- what the painter calls it ----

/** the names of colors, the way a painter says them */
const SAID: Record<string, string> = { snow: 'white', stone: 'light brown', slate: 'blue grey', terracotta: 'terracotta', brick: 'brick red', roof: 'orange', brass: 'brass', rose: 'pink', plum: 'plum', wood: 'brown', dark: 'dark brown', leaf: 'olive green', iron: 'dark grey', sand: 'sand colored', clay: 'light orange', glass: 'pale blue', rock: 'light brown', light: 'warm yellow', screen: 'turquoise' }
export function colorSaid(c: Color): string {
  if (typeof c === 'string' && c in COLORS) return SAID[c] ?? c
  let rgb
  try { rgb = color(c as string) } catch { return typeof c === 'string' && !/^#/.test(c) ? c : 'grey' }
  const [r, g, b] = rgb, most = Math.max(r, g, b), least = Math.min(r, g, b), loud = most ? (most - least) / most : 0, dim = most < 110 ? 'dark ' : ''
  if (most < 45) return 'black'
  if (loud < 0.13) return most > 225 ? 'white' : most > 165 ? 'light grey' : most < 90 ? 'dark grey' : 'grey'
  const h = (60 * (most === r ? ((g - b) / (most - least) + 6) % 6 : most === g ? (b - r) / (most - least) + 2 : (r - g) / (most - least) + 4)) % 360
  if (h >= 12 && h < 48 && most < 200) return `${dim}brown`
  if (loud < 0.3 && h >= 20 && h < 70 && most > 215) return 'cream'
  const name = h < 14 || h >= 346 ? (loud < 0.45 && most > 190 ? 'pink' : 'red') : h < 42 ? 'orange' : h < 68 ? 'yellow' : h < 165 ? 'green' : h < 195 ? 'teal' : h < 255 ? 'blue' : h < 295 ? 'purple' : 'pink'
  return `${dim || (loud < 0.4 && most > 200 ? 'light ' : '')}${name}`
}

/** what a plain shape looks like, in one or two words */
export function shapeSaid(b: Bit): string {
  const [w, d, h] = sizeOfBit(b), flat = Math.min(w, d), wide = Math.max(w, d), { part } = b, s = part.shape ?? (part.box ? 'box' : part.cylinder ? 'tube' : part.cone ? 'cone' : part.dome ? 'dome' : part.ball ? 'ball' : part.ring ? 'ring' : part.beam ? 'rope' : part.panel ? 'panel' : 'lamp')
  if (s === 'box') return h > wide * 3 ? 'post' : flat < 0.8 && wide > flat * 4 && h > flat * 3 ? 'panel' : h < 0.8 && h < flat / 3 ? 'slab' : wide > flat * 3.5 && wide > h * 3.5 ? 'beam' : 'block'
  if (s === 'tube') return part.tilt && Math.abs(part.tilt) > 45 ? 'log' : h > wide * 2.6 ? 'pole' : h < wide / 4 ? 'disc' : 'cylinder'
  if (s === 'wedge') return 'ramp'
  if (s === 'rope') return wide > h * 2 ? 'pole' : 'bent pole'
  if (s === 'drawn') return part.flat ? 'flat sign' : 'figure'
  return s
}
