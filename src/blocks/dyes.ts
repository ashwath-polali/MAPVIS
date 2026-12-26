import { color } from './draw/colors.ts'
import type { Block, Color, Part } from './plan.ts'
import { settingsOf } from './settings.ts'

const same = (a: Color | undefined, b: Color) => a === b || (Array.isArray(a) && Array.isArray(b) && a.every((v, i) => v === b[i])), DYES = ['color', 'cap', 'ribs'] as const

/** the parts of a thing with their own color, also when only the thing says it */
const partsOf = (b: Block): Part[] => (b.parts ?? []).map((p) => (p.color ? p : { ...p, color: b.color ?? 'stone' }))

type Drawn = NonNullable<Block['art']>
const artsOf = (b: Block) => [b.art, ...(b.parts ?? []).map((p) => p.art)].flatMap((a) => Object.values(a ?? {}))
const inked = (art: Drawn | undefined, from: Color, to: Color) => art && typeof to === 'string' ? Object.fromEntries(Object.entries(art).map(([k, a]) => [k, a.colors.some((c) => same(c, from)) ? { ...a, colors: a.colors.map((c) => (same(c, from) ? hexed(to) : c)) } : a])) as Drawn : art
const hexed = (c: string) => (c.startsWith('#') ? c : `#${color(c).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`)

/** every color that some blocks have, in the order they come */
export function colorsOf(blocks: Block[]): Color[] {
  const out: Color[] = [], add = (c: unknown) => c && c !== true && !out.some((o) => same(o, c as Color)) && out.push(c as Color)
  for (const b of blocks) {
    if (b.parts) for (const p of partsOf(b)) DYES.forEach((k) => add(p[k]))
    else for (const s of settingsOf(b)) if (s.as === 'color') add(b[s.key] ?? s.usual)
    // what somebody drew on it has colors too
    for (const a of artsOf(b)) a.colors.forEach(add)
  }
  return out
}

/** the same block with one of its colors changed everywhere */
export function dyed(b: Block, from: Color, to: Color): Block {
  if (b.parts) {
    const { color: _, ...rest } = b
    return { ...rest, ...(b.art && { art: inked(b.art, from, to) }), parts: partsOf(b).map((p) => ({ ...p, ...(p.art && { art: inked(p.art, from, to) }), ...Object.fromEntries(DYES.filter((k) => same(p[k], from)).map((k) => [k, to])) })) }
  }
  return { ...b, ...(b.art && { art: inked(b.art, from, to) }), ...Object.fromEntries(settingsOf(b).filter((s) => s.as === 'color' && same((b[s.key] ?? s.usual) as Color, from)).map((s) => [s.key, to])) }
}
