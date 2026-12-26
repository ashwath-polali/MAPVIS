import { COLORS, LAWNS, color } from '../blocks/draw/colors.ts'
import type { Color } from '../blocks/plan.ts'

const two = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')
/** a color that nobody knows is a grey one, and never the end of the page */
export const hexOf = (c: Color): string => { try { return (typeof c === 'string' && c in LAWNS && !(c in COLORS) ? `#${LAWNS[c][1].map(two).join('')}` : `#${color(c).map(two).join('')}`) } catch { return '#9a8f97' } }
export const lawnHex = (c: string) => `#${LAWNS[c][1].map(two).join('')}`

/** colors in the order somebody looks for them, light ones first */
export const MANY = ['white', 'cream', 'sand', 'clay', 'stone', 'grey', 'slate', 'black', 'yellow', 'gold', 'brass', 'orange', 'terracotta', 'brick', 'red', 'rose', 'plum', 'purple', 'navy', 'blue', 'teal', 'glass', 'green', 'leaf', 'wood', 'dark', 'iron', 'light']
export const GROUND = Object.keys(LAWNS)

/** a color as its place in the rainbow, how strong and how light it is */
export function toHue(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), most = Math.max(r, g, b), d = most - Math.min(r, g, b)
  return [d ? (60 * (most === r ? (g - b) / d + 6 : most === g ? (b - r) / d + 2 : (r - g) / d + 4)) % 360 : 0, most ? d / most : 0, most]
}
export const fromHue = ([h, s, v]: [number, number, number]): string => `#${[5, 3, 1].map((n) => { const k = (n + h / 60) % 6; return two(Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))))) }).join('')}`
