/** what somebody drew on one side of something. px has the cells row by row from the top: a letter for a color, a dot for nothing, and behind it how many of them */
export interface Art {
  w: number
  h: number
  colors: string[]
  px: string
  /** how a round thing was turned when somebody drew on it, so the drawing goes round with it */
  turn?: number
  tilt?: number
}
/** every cell of a drawing as a number: 0 is nothing, 1 is the first color */
export type Cells = Uint8Array

const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
/** so many colors fit on one side */
export const MOST_COLORS = LETTERS.length
/** no side gets more cells than this one way */
export const MOST_CELLS = 720

const known = new WeakMap<Art, Cells>()
/** the cells of a drawing. it's only read once */
export function cellsOf(art: Art): Cells {
  let out = known.get(art)
  if (out) return out
  out = new Uint8Array(art.w * art.h)
  let p = 0
  for (const [, letter, many] of art.px.matchAll(/([a-zA-Z.])(\d*)/g)) {
    const n = many ? Number(many) : 1, c = letter === '.' ? 0 : LETTERS.indexOf(letter) + 1
    if (c) out.fill(c, p, Math.min(out.length, p + n))
    p += n
  }
  known.set(art, out)
  return out
}

/** cells as something a plan can keep, without the colors nobody used. nothing when they're all empty */
export function artOf(cells: Cells, w: number, h: number, colors: string[], more: Pick<Art, 'turn' | 'tilt'> = {}): Art | undefined {
  const used = [...new Set(cells)].filter((c) => c > 0 && colors[c - 1]).sort((a, b) => a - b).slice(0, MOST_COLORS)
  if (!used.length) return undefined
  const now = new Uint8Array(256)
  used.forEach((c, i) => (now[c] = i + 1))
  let px = ''
  for (let i = 0; i < cells.length; ) {
    let n = i + 1
    while (n < cells.length && now[cells[n]] === now[cells[i]]) n++
    px += (now[cells[i]] ? LETTERS[now[cells[i]] - 1] : '.') + (n - i > 1 ? n - i : '')
    i = n
  }
  const art: Art = { w, h, colors: used.map((c) => colors[c - 1]), px, ...more }
  known.set(art, cells.map((c) => now[c]))
  return art
}

/** can it be drawn at all */
export function isArt(v: unknown): v is Art {
  const a = v as Art, whole = (n: unknown) => Number.isInteger(n) && (n as number) > 0 && (n as number) <= MOST_CELLS
  return !!a && typeof a === 'object' && whole(a.w) && whole(a.h) && Array.isArray(a.colors) && a.colors.length <= MOST_COLORS && a.colors.every((c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)) && typeof a.px === 'string' && a.px.length <= a.w * a.h * 2 && /^([a-zA-Z.]\d{0,6})*$/.test(a.px)
}

/** the same picture with more or fewer cells */
export function fitted(cells: Cells, w: number, h: number, toW: number, toH: number): Cells {
  if (w === toW && h === toH) return cells
  const out = new Uint8Array(toW * toH)
  for (let y = 0; y < toH; y++) for (let x = 0; x < toW; x++) out[y * toW + x] = cells[Math.floor(((y + 0.5) * h) / toH) * w + Math.floor(((x + 0.5) * w) / toW)]
  return out
}

/** the same picture with left and right the other way round */
export function mirrored(art: Art): Art {
  const { w, h, colors, px: _px, ...more } = art, was = cellsOf(art), out = new Uint8Array(was.length)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = was[y * w + w - 1 - x]
  return artOf(out, w, h, colors, more) ?? art
}

/** the same picture turned by so many quarters, clockwise */
export function quartered<T extends Uint8Array | Uint8ClampedArray | Int32Array>(cells: T, w: number, h: number, quarters: number): T {
  const n = ((quarters % 4) + 4) % 4, W = n % 2 ? h : w, H = n % 2 ? w : h
  if (!n) return cells
  const out = cells.slice() as T
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [a, b] = n === 1 ? [y, h - 1 - x] : n === 2 ? [w - 1 - x, h - 1 - y] : [w - 1 - y, x]
      out[y * W + x] = cells[b * w + a]
    }
  return out
}
