import type { Cells } from '../blocks/art.ts'

/** a part of the paper that somebody took up. `under` is the paper without it */
export interface Held { x: number; y: number; w: number; h: number; v: number[]; under: Cells }

/** everything that hangs together at one cell, whatever colors it has */
export function piece(cells: Cells, w: number, h: number, x: number, y: number): number[] {
  if (x < 0 || y < 0 || x >= w || y >= h || !cells[y * w + x]) return []
  const seen = new Set([y * w + x]), list = [y * w + x]
  for (let k = 0; k < list.length; k++) {
    const a = list[k] % w, b = Math.floor(list[k] / w)
    for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
      const i = (b + dy) * w + a + dx
      if (a + dx < 0 || a + dx >= w || b + dy < 0 || b + dy >= h || !cells[i] || seen.has(i)) continue
      seen.add(i)
      list.push(i)
    }
  }
  return list
}
/** everything that is drawn between two corners */
export function framed(cells: Cells, w: number, h: number, [ax, ay]: readonly number[], [bx, by]: readonly number[]): number[] {
  const out: number[] = []
  for (let y = Math.max(0, Math.min(ay, by)); y <= Math.min(h - 1, Math.max(ay, by)); y++) for (let x = Math.max(0, Math.min(ax, bx)); x <= Math.min(w - 1, Math.max(ax, bx)); x++) if (cells[y * w + x]) out.push(y * w + x)
  return out
}
/** takes some cells up */
export function taken(cells: Cells, w: number, list: number[]): Held | null {
  if (!list.length) return null
  const xs = list.map((i) => i % w), ys = list.map((i) => Math.floor(i / w)), x = Math.min(...xs), y = Math.min(...ys), wide = Math.max(...xs) - x + 1, high = Math.max(...ys) - y + 1
  const v = new Array<number>(wide * high).fill(0), under = cells.slice() as Cells
  list.forEach((i, k) => { v[(ys[k] - y) * wide + xs[k] - x] = cells[i]; under[i] = 0 })
  return { x, y, w: wide, h: high, v, under }
}
/** the paper with it on top */
export function laid(p: Held, w: number, h: number): Cells {
  const out = p.under.slice() as Cells
  p.v.forEach((c, i) => { const x = p.x + (i % p.w), y = p.y + Math.floor(i / p.w); if (c && x >= 0 && y >= 0 && x < w && y < h) out[y * w + x] = c })
  return out
}
export const flippedHeld = (p: Held): Held => ({ ...p, v: p.v.map((_, i) => p.v[Math.floor(i / p.w) * p.w + p.w - 1 - (i % p.w)]) })
/** a quarter turn round its middle */
export function turnedHeld(p: Held): Held {
  const v = new Array<number>(p.v.length).fill(0)
  p.v.forEach((c, i) => { const x = i % p.w, y = Math.floor(i / p.w); v[x * p.h + p.h - 1 - y] = c })
  return { ...p, x: Math.round(p.x + (p.w - p.h) / 2), y: Math.round(p.y + (p.h - p.w) / 2), w: p.h, h: p.w, v }
}
