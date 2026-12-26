// the place where the game happens, drawn flat: a wall, a floor, and boxes and round shapes with a color and a name. the painter gets a picture of it
import { head, isMany, says } from './first.ts'

export interface Shape { kind: 'box' | 'round'; x: number; y: number; w: number; h: number; color: string; name?: string; /** so many degrees round its middle */ turn?: number }
export interface Stage { /** how far down the floor starts */ line: number; wall: string; floor: string; shapes: Shape[]; /** it's water and nobody stands on it */ wet?: boolean }

export const W = 688, H = 384
/** what they're called in the words, so the drawing and the words say the same */
export const COLORS: Record<string, string> = {
  cream: '#e3d3ae', 'light wood': '#d6a05c', 'dark wood': '#7d4c2d', 'dark red': '#9c4338', orange: '#ea8a4b', gold: '#f2c55f', green: '#5f9449', 'dark green': '#2c5342',
  teal: '#2f918b', blue: '#4683c6', 'dark blue': '#20365a', plum: '#70426d', 'light gray': '#aab3b7', gray: '#69747c', black: '#20232b', white: '#f4f1e6',
}
const SUN = /\b(sun|moon)\b/i
export const START: Stage = { line: 168, wall: COLORS.cream, floor: COLORS['light wood'], shapes: [] }
const colorOf = (hex: string) => Object.keys(COLORS).find((c) => COLORS[c] === hex) ?? ''

const num = (v: unknown, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, Math.round(v))) : null)
const hex = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null)
/** drafts/stage.json. what makes no sense is left out */
export function readStage(text: string | null): Stage | null {
  let d: Record<string, unknown>
  try { d = Object(JSON.parse(text ?? 'null')) } catch { return null }
  if (!Array.isArray(d.shapes)) return null
  const shapes = d.shapes.slice(0, 200).flatMap((s): Shape[] => {
    const x = num(s?.x, -W, W), y = num(s?.y, -H, H), w = num(s?.w, 2, W * 2), h = num(s?.h, 2, H * 2), color = hex(s?.color), turn = num(s?.turn, -360, 360)
    return x === null || y === null || w === null || h === null || !color ? [] : [{ kind: s.kind === 'round' ? 'round' : 'box', x, y, w, h, color, ...(typeof s.name === 'string' && s.name.trim() && { name: s.name.trim().slice(0, 40) }), ...(turn && { turn }) }]
  })
  return { line: num(d.line, 0, H) ?? START.line, wall: hex(d.wall) ?? START.wall, floor: hex(d.floor) ?? START.floor, shapes, ...(d.wet === true && { wet: true }) }
}

const BLUE = [COLORS.teal, COLORS.blue, COLORS['dark blue']], WET = /\b(water|sea|ocean|river|lake|bay|waves?)\b/i
/** a blue floor in a place with water in its words. blue mats in a gym are no water */
export const wet = (s: Stage, words: string): Stage => (!s.wet && BLUE.includes(s.floor) && WET.test(words) ? { ...s, wet: true } : s)

/** a spot the way a shape sees it that's turned round its middle */
const seen = (b: Shape, x: number, y: number): [number, number] => {
  if (!b.turn) return [x, y]
  const a = (-b.turn * Math.PI) / 180, cx = b.x + b.w / 2, cy = b.y + b.h / 2, dx = x - cx, dy = y - cy
  return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)]
}
/** everything a shape could touch, also when it's turned */
export function reach(b: Shape): { x: number; y: number; w: number; h: number } {
  if (!b.turn) return { x: b.x, y: b.y, w: b.w, h: b.h }
  const a = (b.turn * Math.PI) / 180, w = Math.abs(b.w * Math.cos(a)) + Math.abs(b.h * Math.sin(a)), h = Math.abs(b.w * Math.sin(a)) + Math.abs(b.h * Math.cos(a))
  return { x: Math.floor(b.x + (b.w - w) / 2), y: Math.floor(b.y + (b.h - h) / 2), w: Math.ceil(w) + 1, h: Math.ceil(h) + 1 }
}

/** the picture of it, one pixel after the other, so it's the same in every browser */
export function flat(s: Stage): Uint8ClampedArray {
  const out = new Uint8ClampedArray(W * H * 4).fill(255), rgb = (c: string, k = 1) => [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * k)), dot = (x: number, y: number, c: number[]) => { if (x >= 0 && y >= 0 && x < W && y < H) out.set(c, (y * W + x) * 4) }
  const wall = rgb(s.wall), floor = rgb(s.floor), seam = rgb(s.floor, 0.9), foot = rgb(s.wall, 0.78)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) dot(x, y, y < s.line - 3 ? wall : y < s.line ? foot : floor)
  // a few lines on the floor, so the painter sees how it lies
  const deep = H - s.line, water = !!s.wet && BLUE.includes(s.floor)
  if (!water) {
    for (let y = s.line; y < H; y++) for (let k = -14; k <= 14; k++) { const x = Math.round(W / 2 + k * (26 + (84 * (y - s.line)) / Math.max(1, deep))); dot(x, y, seam) }
    for (const k of [0.1, 0.25, 0.47, 0.76]) for (let x = 0; x < W; x++) dot(x, Math.round(s.line + deep * k), seam)
  }
  // with those lines the sea would be a floor of tiles, so it gets small waves that grow toward the front
  const crest = rgb(s.floor, 1.2).map((v) => Math.min(255, v + 12))
  for (let row = 0, y = s.line + 4; water && y < H; row++) {
    const far = (y - s.line) / Math.max(1, deep), long = Math.round(8 + 46 * far), gap = Math.round(18 + 74 * far), thick = 1 + Math.round(2 * far)
    for (let k = 0, x = -((row * 37) % (long + gap)); x < W; k++, x += long + gap + ((row * 13 + k * 29) % 19)) for (let i = 0; i < long; i++) {
      const up = y - Math.round(1.6 * thick * Math.sin((Math.PI * i) / long))
      for (let j = 0; j < thick; j++) dot(x + i, up + j, crest)
      dot(x + i, up + thick, seam)
    }
    y += 5 + Math.round(24 * far)
  }
  for (const b of s.shapes) {
    const inner = rgb(b.color), edge = rgb(b.color, 0.78), rx = b.w / 2, ry = b.h / 2, on = (x: number, y: number, less: number) => (b.kind === 'box' ? x >= b.x + less && y >= b.y + less && x < b.x + b.w - less && y < b.y + b.h - less : ((x + 0.5 - b.x - rx) / Math.max(1, rx - less)) ** 2 + ((y + 0.5 - b.y - ry) / Math.max(1, ry - less)) ** 2 <= 1)
    // the sun goes down behind the sea and not in front of it
    const end = SUN.test(b.name ?? '') ? s.line : H
    const r = reach(b)
    for (let y = Math.max(0, r.y); y < Math.min(end, r.y + r.h); y++) for (let x = Math.max(0, r.x); x < Math.min(W, r.x + r.w); x++) {
      const [u, v] = b.turn ? seen(b, x + 0.5, y + 0.5).map((q) => q - 0.5) : [x, y]
      if (on(u, v, 0)) dot(x, y, on(u, v, 2) ? inner : edge)
    }
  }
  return out
}

/** which one is under a point. the one in front wins */
export function hit(s: Stage, px: number, py: number): number {
  for (let i = s.shapes.length - 1; i >= 0; i--) { const b = s.shapes[i], [x, y] = seen(b, px, py); if (b.kind === 'box' ? x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h : ((x - b.x - b.w / 2) / (b.w / 2)) ** 2 + ((y - b.y - b.h / 2) / (b.h / 2)) ** 2 <= 1) return i }
  return -1
}

// ---- the drawing and the words ----

const upper = (t: string) => t.slice(0, 1).toUpperCase() + t.slice(1)
const LOOKS = new RegExp(`\\b(${Object.keys(COLORS).join('|')}|red|brown|wooden|stone|glass|steel|brick|silver|yellow|pink|purple)\\b`, 'i')
/** "a dark wood shelf", and only "a red door" when it's called that */
function called(s: Shape): string {
  const name = s.name!.toLowerCase().replace(/^(a|an|the|some)\s+/, ''), all = `${LOOKS.test(name) ? '' : `${colorOf(s.color)} `}${name}`.trim()
  return isMany(name) ? all : `${/^[aeiou]/.test(all) ? 'an' : 'a'} ${all}`
}
/** where it is, the way somebody says it */
export function spot(s: Stage, b: Shape): string {
  const c = b.x + b.w / 2, low = b.y + b.h, deep = H - s.line, d = low <= s.line + deep * 0.22 ? 'at the back' : low >= s.line + deep * 0.72 ? 'in front' : '', side = b.w > W * 0.75 ? '' : c < W * 0.36 ? 'on the left' : c > W * 0.64 ? 'on the right' : 'in the middle'
  return [d, side].filter(Boolean).join(' ') || 'in the middle'
}
/** the shapes with a name that the words don't say */
export const unsaid = (s: Stage, text: string): Shape[] => s.shapes.filter((b, i) => b.name && !says(text, b.name) && s.shapes.findIndex((o) => o.name === b.name) === i)
/** a sentence about one of them, with what somebody said about how it looks */
export function told(s: Stage, b: Shape, said = ''): string {
  const many = isMany(b.name!) || s.shapes.filter((o) => o.name === b.name).length > 1, is = many ? 'are' : 'is', start = `${upper(spot(s, b))} ${is} `, it = many ? 'They are' : 'It is'
  if (!said) return `${start}${many && !isMany(b.name!) ? called(b).replace(/^an? /, 'a few ').replace(/([^s])$/, '$1s') : called(b)}.`
  if (/^(an?|the|one|two|three|four|five|six|some)\s/.test(said) && says(said, b.name!)) return `${start}${said}.`
  if (/^(with|made|of|full|on|in|under|over|from|that)\b/.test(said)) return `${start}${called(b)} ${said}.`
  return `${told(s, b)} ${/^(it|they|its|their|the)\b/.test(said) ? upper(said) : `${it} ${said}`}.`
}
/** the words with the new color, when they say the old one */
export const recolored = (text: string, b: Shape, color: string): string => (b.name && colorOf(b.color) ? text.replace(new RegExp(`\\b(an?\\s+)?${colorOf(b.color)} (?=${b.name.toLowerCase().replace(/[^a-z0-9 ]/g, '.')}\\b)`, 'gi'), (_, a?: string) => `${a ? (/^[aeiou]/.test(colorOf(color)) ? 'an ' : 'a ') : ''}${colorOf(color)} `) : text)

const HUES: [RegExp, string][] = [[/\b(blue[ -]green|green[ -]blue|bluish green|greenish blue)\b/, 'teal'], [/\b(dark|deep) blue|navy\b/, 'dark blue'], [/\bblue\b/, 'blue'], [/\b(red|brick)\b/, 'dark red'], [/\bteal|turquoise\b/, 'teal'], [/\bdark green|hedge|tree|fir\b/, 'dark green'], [/\bgreen|grass|lawn\b/, 'green'], [/\b(purple|plum|violet)\b/, 'plum'], [/\b(gold|golden|brass|yellow)\b/, 'gold'], [/\b(orange|copper|bronze)\b/, 'orange'], [/\bwhite|paper\b/, 'white'], [/\b(black|iron|curtain)\b/, 'black'], [/\b(silver|steel|metal|stone|concrete)\b/, 'light gray'], [/\bgr[ae]y\b/, 'gray'], [/\b(dark wood|brown|shel(f|ves)|bench(es)?|tables?|desks?|doors?|counters?|crates?|pianos?)\b/, 'dark wood'], [/\bwood(en)?\b/, 'light wood'], [/\bwindows?|glass|sky\b/, 'orange']]
/** what's everywhere at the back is the whole wall, and what lies everywhere is the ground. nobody wants a box of sky */
const AIR = /^(sky|skies|sunset|sunrise|sea|ocean|water|clouds|fog|mist|space|air)$/
const EARTH: [RegExp, string][] = [[/\b(sea|ocean|water|lake|river|pool)\b/, 'teal'], [/\b(snow|ice)\b/, 'white'], [/\b(sand|beach|desert)\b/, 'cream'], [/\b(grass|lawn|field|meadow|turf)\b/, 'green'], [/\b(dirt|mud|earth)\b/, 'dark wood'], [/\b(stone|rock|concrete|asphalt|tiles?)\b/, 'light gray']]
/** the colors somebody says for the ground and the wall behind it, as long as nobody picked any. what stands there only ever comes from the Game page */
export function tinted(s: Stage, where: string, said: string): Stage {
  const low = said.toLowerCase().replace(/[.!?].*$/, '').replace(/^(there (is|are)|it's|its)\s+/, '').replace(/^(a|an|the|some)\s+/, ''), name = head(low), side = where === 'floor' ? 'floor' : where === 'back' && AIR.test(name) ? 'wall' : null
  if (!side || s[side] !== START[side]) return s
  // the color somebody says, and otherwise the one it always has. the same one twice would hide where the ground begins
  const color = COLORS[HUES.slice(0, -1).find(([r]) => r.test(low.replace(/\s+(with|and)\b.*$/, '')))?.[1] ?? EARTH.find(([r]) => r.test(low))?.[1] ?? (side === 'wall' ? (/\bnight\b/.test(low) ? 'dark blue' : 'orange') : '')]
  return !color || color === s[side] ? s : { ...s, [side]: color === s[side === 'wall' ? 'floor' : 'wall'] ? COLORS['dark blue'] : color }
}
