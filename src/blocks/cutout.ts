import type { Cells } from './art.ts'
import { artOf, cellsOf, fitted } from './art.ts'
import type { Board } from './boards.ts'
import { color, mix } from './draw/colors.ts'
import type { Block, Part } from './plan.ts'

/** so many cells are a step */
const PER = 8
/** how thick a board is that somebody drew */
const THICK = 0.6

/** a clean sheet, a bit wider than Thor is tall four times. whatever gets drawn on it stands on the island as a board of its own */
export function cleanSheet(w = 80, h = 64): Board {
  const back = new Uint8ClampedArray(w * h * 4)
  // squares like in every picture editor: there's nothing here yet. no rock and no ground has their color
  for (let i = 0; i < w * h; i++) back.set((((i % w) >> 2) + (Math.floor(i / w) >> 2)) & 1 ? [128, 172, 178, 255] : [118, 162, 170, 255], 4 * i)
  return { spot: null, name: 'Your own', w, h, back, cells: new Uint8Array(w * h), colors: [], quarter: 0, side: null }
}

/** everything that hangs together, also over a corner, the biggest first */
export function pieces(cells: Cells, w: number, h: number): number[][] {
  const seen = new Uint8Array(cells.length), out: number[][] = []
  for (let from = 0; from < cells.length; from++) {
    if (!cells[from] || seen[from]) continue
    const all: number[] = [], line = [from]
    seen[from] = 1
    for (let i; (i = line.pop()) !== undefined; ) {
      all.push(i)
      const x = i % w, y = (i - x) / w
      for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) { const k = b * w + a; if (cells[k] && !seen[k]) (seen[k] = 1), line.push(k) }
    }
    out.push(all)
  }
  return out.sort((a, b) => b.length - a.length)
}

/** the line around some cells, along their edges. it starts at the upper left one and keeps them on its right */
export function edgeOf(on: (x: number, y: number) => boolean, x0: number, y0: number): [number, number][] {
  const ways = [[1, 0], [0, 1], [-1, 0], [0, -1]], out: [number, number][] = []
  let x = x0, y = y0, way = 0
  for (let n = 0; n < 20000; n++) {
    // the cells in front of a corner, left and right of the way
    const [dx, dy] = ways[way], cell = (side: 0 | 1): [number, number] => [x + (dx > 0 || (dx === 0 && (dy > 0 ? side === 0 : side === 1)) ? 0 : -1), y + (dy > 0 || (dy === 0 && (dx > 0 ? side === 1 : side === 0)) ? 0 : -1)]
    const left = on(...cell(0)), right = on(...cell(1)), turn = left ? 3 : right ? 0 : 1
    if (turn) { out.push([x, y]); way = (way + turn) % 4 }
    if (turn === 3 || turn === 1) { if (out.length > 1 && x === x0 && y === y0 && way === 0) break }
    x += ways[way][0]
    y += ways[way][1]
    if (x === x0 && y === y0 && out.length > 2) { const l = out[0]; if (l[0] !== x0 || l[1] !== y0) out.unshift([x0, y0]); break }
  }
  return out
}

/** how much of its room a drawing fills before it is a sign, and how thick a line has to be before it can swell */
const SIGN = 0.86, THIN = 1.7
const round = (v: number) => Math.round(v * 10000) / 10000
/** it looks at us, into the light */
const FACING = 315

/** a drawing as something that stands on the island. a figure becomes a body with its picture on both sides, and a sign or thin words stay flat. `per` cells of the sheet are one step */
export function cutout(cells: Cells, w: number, h: number, colors: string[], at: [number, number], name?: string, per = PER): Block | null {
  const parts = cutParts(cells, w, h, colors, per)
  return parts && ({ kind: 'model', ...(name ? { name } : {}), at, parts: faced(parts, FACING), paper: [w, h] } as Block)
}

function cutParts(cells: Cells, w: number, h: number, colors: string[], per: number): Part[] | null {
  const all = pieces(cells, w, h).filter((p, i) => !i || p.length > 3).slice(0, 12)
  if (!all.length) return null
  const box = (p: number[]) => { const xs = p.map((i) => i % w), ys = p.map((i) => Math.floor(i / w)); return [Math.min(...xs), Math.min(...ys), Math.max(...xs) + 1, Math.max(...ys) + 1] }, whole = box(all.flat())
  return all.map((p): Part => {
    const [x0, y0, x1, y1] = box(p), W = x1 - x0, H = y1 - y0, mine = new Set(p), own = new Uint8Array(W * H), many = new Map<number, number>()
    for (const i of p) { own[(Math.floor(i / w) - y0) * W + (i % w) - x0] = cells[i]; many.set(cells[i], (many.get(cells[i]) ?? 0) + 1) }
    const main = colors[[...many].sort((a, b) => b[1] - a[1])[0][0] - 1], darker = (k: number) => `#${mix(color(main), [34, 30, 48], k).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
    const top = Math.min(...p.filter((i) => Math.floor(i / w) === y0).map((i) => i % w)), line = edgeOf((x, y) => x >= 0 && y >= 0 && x < w && y < h && mine.has(y * w + x), top, y0)
    const rim = p.filter((i) => !mine.has(i - 1) || !mine.has(i + 1) || !mine.has(i - w) || !mine.has(i + w)).length, flat = p.length / (W * H) > SIGN || p.length / Math.max(1, rim) < THIN
    return { shape: 'drawn', ...(flat ? { flat: true } : {}), at: [round(((x0 + x1) / 2 - w / 2) / per), 0, round((whole[3] - y1) / per)], size: [W / per, flat ? THICK : Math.max(THICK, Math.min(8, (Math.min(W, H) / per) * 0.55)), H / per], line: line.map(([x, y]) => [round((x - x0) / W), round(1 - (y - y0) / H)]), color: flat ? darker(0.35) : main, cap: flat ? main : darker(0.14), art: { front: artOf(own, W, H, colors) } } as Part
  })
}
/** parts that look down to the left, turned round the middle of them */
const faced = (parts: Part[], turn: number): Part[] => { const t = (turn * Math.PI) / 180; return parts.map((p) => ({ ...p, ...(turn ? { turn } : {}), at: [round(p.at![0] * Math.cos(t)), round(p.at![0] * Math.sin(t)), p.at![2]] })) }
/** how many cells are one step of it, across and up. it stays the same cells however big somebody pulled it */
const perOf = (p: Part): [number, number] => [p.art!.front.w / p.size![0], p.art!.front.h / p.size![2]]

/** something that somebody drew goes back on its own sheet, so he can go on with it. nothing when it's something else */
export function uncut(b: Block): Board | null {
  const all = b.kind === 'model' ? (b.parts ?? []) : [], turn = all[0]?.turn ?? 0, t = (turn * Math.PI) / 180
  if (!all.length || !all.every((p) => p.shape === 'drawn' && !p.painted && !p.lies && p.art?.front && p.at && p.size && (p.turn ?? 0) === turn)) return null
  const [per, up] = perOf(all[0]), spots = all.map((p) => { const x = p.at![0] * Math.cos(t) + p.at![1] * Math.sin(t), [pw, , ph] = p.size!; return { p, x0: x - pw / 2, x1: x + pw / 2, z0: p.at![2], z1: p.at![2] + ph } })
  const half = Math.max(...spots.map((s) => Math.max(Math.abs(s.x0), Math.abs(s.x1)))), high = Math.max(...spots.map((s) => s.z1)), least: [number, number] = [2 * Math.ceil(half * per), Math.ceil(high * up)], own = b.paper as [number, number] | undefined
  const sheet = cleanSheet(Math.min(480, Math.max(own?.[0] ?? 80, own ? least[0] : least[0] + 16)), Math.min(480, Math.max(own?.[1] ?? 64, own ? least[1] : least[1] + 8))), { w, h, cells, colors } = sheet
  for (const { p, x0, x1, z0, z1 } of spots) {
    const art = p.art!.front, pw = Math.max(1, Math.round((x1 - x0) * per)), ph = Math.max(1, Math.round((z1 - z0) * up)), mine = fitted(cellsOf(art), art.w, art.h, pw, ph), left = Math.round(w / 2 + x0 * per), top = Math.round(h - z1 * up)
    const to = art.colors.map((c) => { const i = colors.indexOf(c); return i >= 0 ? i + 1 : colors.push(c) })
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) { const c = mine[y * pw + x], X = x + left, Y = y + top; if (c && X >= 0 && Y >= 0 && X < w && Y < h) cells[Y * w + X] = to[c - 1] }
  }
  return sheet
}

/** the same thing with another picture on it. where it is, how big, how thick and which way it looks stays. the lower edge of the sheet is the floor, but `stands` is for a new one that always stands on it */
export function recut(b: Block, cells: Cells, w: number, h: number, colors: string[], stands = false): Block | null {
  const old = b.parts!, first = old[0], [per, up] = perOf(first), now = cutParts(cells, w, h, colors, per), turn = first.turn ?? 0
  if (!now) return null
  let low = 0
  while (!stands && low < h && !cells.subarray((h - 1 - low) * w, (h - low) * w).some((c) => c > 0)) low++
  const k = per / up, middle = (p: Part) => [p.at![0], p.at![2]]
  const put = faced(now.map((p) => ({ ...p, at: [p.at![0], 0, round((p.at![2] + low / per) * k)] as [number, number, number], size: [p.size![0], p.size![1], p.size![2] * k] as [number, number, number] })), turn)
  return { ...b, paper: [w, h], parts: put.map((p) => {
    const q = old.reduce((best, o) => (Math.hypot(middle(o)[0] - middle(p)[0], middle(o)[1] - middle(p)[1]) < Math.hypot(middle(best)[0] - middle(p)[0], middle(best)[1] - middle(p)[1]) ? o : best), first), { flat: _f, ...rest } = p
    // a new one is still finding its shape. one that somebody changed keeps how thick it is
    return stands ? p : { ...rest, ...(q.flat ? { flat: true } : {}), size: [p.size![0], q.size![1], p.size![2]], ...(q.tilt ? { tilt: q.tilt } : {}), ...(q.roll ? { roll: q.roll } : {}), ...(q.lit ? { lit: true } : {}) }
  }) } as Block
}
