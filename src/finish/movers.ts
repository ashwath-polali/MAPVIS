// what turns, wiggles or goes along a line on an island. it's kept as numbers next to the island: which pixels it is, the middle it turns around, how fast and which way.
// the painting stays one painting, and nobody has to paint another picture for it

type Two = [number, number]
export interface Mover {
  name: string
  /** what it is on the drawing */
  what: string
  does: 'turns' | 'wiggles' | 'goes'
  /** its middle on the picture */
  at: Two
  /** the side it's on. a wheel on a wall is no circle on the picture */
  side: Side
  /** seconds for one time round, or for one way along its line */
  every: number
  /** the other way round */
  back?: true
  line?: Two[]
  /** at the end of its line it starts over */
  round?: true
  /** its pixels, row by row: y, the first x and the last x */
  rows: number[]
}
export type Side = 'left' | 'right' | 'flat'
/** one step along both edges of a side, on the picture */
const SIDES: Record<Side, [number, number, number, number]> = { left: [8, 4, 0, -8], right: [-8, 4, 0, -8], flat: [8, 4, -8, 4] }

/** how the picture of it lies at some time: the four numbers of a turn, and how far it has gone */
export function pose(m: Mover, t: number): [a: number, b: number, c: number, d: number, x: number, y: number] {
  if (m.does === 'goes') {
    const l = m.line ?? []
    if (l.length < 2) return [1, 0, 0, 1, 0, 0]
    const k = t / m.every, u = m.round ? k % 1 : k % 2 < 1 ? k % 1 : 1 - (k % 1), [x, y] = along(l, m.round ? u : u * u * (3 - 2 * u))
    return [1, 0, 0, 1, x - l[0][0], y - l[0][1]]
  }
  const turn = 2 * Math.PI * (t / m.every), r = m.does === 'turns' ? turn * (m.back ? -1 : 1) : Math.sin(turn) * 0.12, c = Math.cos(r), s = Math.sin(r)
  if (m.does === 'wiggles') return [c, s, -s, c, 0, 0]
  // flat onto its side, round, and back onto the picture
  const [ux, uy, vx, vy] = SIDES[m.side], det = ux * vy - vx * uy, p = ux * c + vx * s, q = vx * c - ux * s, n = uy * c + vy * s, o = vy * c - uy * s
  return [(p * vy - q * uy) / det, (n * vy - o * uy) / det, (q * ux - p * vx) / det, (o * ux - n * vx) / det, 0, 0]
}
function along(l: Two[], u: number): Two {
  const long = l.slice(1).map((p, i) => Math.hypot(p[0] - l[i][0], p[1] - l[i][1]))
  let left = u * long.reduce((a, b) => a + b, 0)
  for (const [i, far] of long.entries()) {
    if (left <= far || i === long.length - 1) { const k = far ? Math.min(1, left / far) : 0; return [l[i][0] + (l[i + 1][0] - l[i][0]) * k, l[i][1] + (l[i + 1][1] - l[i][1]) * k] }
    left -= far
  }
  return l[0]
}

/** the pixels with this number. when there are several of the same thing, only the one somebody clicked */
export function rowsOf(whose: ArrayLike<number>, w: number, h: number, n: number, one?: { x: number; y: number } | null, more = 0): number[] {
  let is = (p: number) => whose[p] === n
  if (one) {
    const start = Math.round(one.y) * w + Math.round(one.x), had = new Uint8Array(w * h), next = [start]
    had[start] = 1
    // something thin in front of it doesn't cut it in two
    for (let i = 0; i < next.length; i++) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = (next[i] % w) + dx, y = Math.floor(next[i] / w) + dy, p = y * w + x
      if (x >= 0 && y >= 0 && x < w && y < h && !had[p] && whose[p] === n) { had[p] = 1; next.push(p) }
    }
    is = (p) => !!had[p]
  }
  // a painter doesn't stay inside the lines, so on a painting it's a bit bigger
  if (more) {
    const was = is, big = new Uint8Array(w * h)
    for (let p = 0; p < big.length; p++) if (was(p)) for (let dy = -more; dy <= more; dy++) for (let dx = -more; dx <= more; dx++) { const x = (p % w) + dx, y = Math.floor(p / w) + dy; if (x >= 0 && y >= 0 && x < w && y < h) big[y * w + x] = 1 }
    is = (p) => !!big[p]
  }
  const out: number[] = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!is(y * w + x)) continue
    const from = x
    while (x + 1 < w && is(y * w + x + 1)) x++
    out.push(y, from, x)
  }
  return out
}
export function boxOf(rows: number[]): [number, number, number, number] {
  let [x0, y0, x1, y1] = [1e9, 1e9, -1e9, -1e9]
  for (let i = 0; i < rows.length; i += 3) { y0 = Math.min(y0, rows[i]); y1 = Math.max(y1, rows[i]); x0 = Math.min(x0, rows[i + 1]); x1 = Math.max(x1, rows[i + 2]) }
  return [x0, y0, x1 + 1, y1 + 1]
}
/** the side something round is on, by how it leans on the picture. null when it isn't that clear */
export function sideBy(rows: number[]): Side | null {
  let n = 0, x = 0, y = 0, xx = 0, yy = 0, xy = 0
  for (let i = 0; i < rows.length; i += 3) for (let k = rows[i + 1]; k <= rows[i + 2]; k++) { const v = rows[i]; n++; x += k; y += v; xx += k * k; yy += v * v; xy += k * v }
  if (!n) return null
  const a = xx / n - (x / n) ** 2, b = yy / n - (y / n) ** 2, lean = (xy / n - (x * y) / n / n) / Math.sqrt(a * b || 1)
  return lean > 0.2 ? 'left' : lean < -0.2 ? 'right' : a > b * 2.4 ? 'flat' : null
}
export const isOn = (rows: number[], x: number, y: number) => { for (let i = 0; i < rows.length; i += 3) if (rows[i] === y && x >= rows[i + 1] && x <= rows[i + 2]) return true; return false }

/** takes all of them off the picture, and closes the holes with the colors around them. gives everybody's own pixels back.
 *  they come off together, or the boat's red would stay behind in the hole of the wheel in front of it */
export function takenOut(d: Uint8ClampedArray, w: number, h: number, all: number[][]): { pic: Uint8ClampedArray; box: [number, number, number, number] }[] {
  const gone = new Uint8Array(w * h)
  let left: number[] = []
  for (const rows of all) for (let i = 0; i < rows.length; i += 3) for (let p = rows[i] * w + rows[i + 1]; p <= rows[i] * w + rows[i + 2]; p++) if (!gone[p]) { gone[p] = 1; left.push(p) }
  const cuts = all.map((rows) => {
    const box = boxOf(rows), [x0, y0, x1, y1] = box, bw = x1 - x0, pic = new Uint8ClampedArray(bw * Math.max(0, y1 - y0) * 4)
    for (let i = 0; i < rows.length; i += 3) {
      const y = rows[i], to = ((y - y0) * bw - x0) * 4
      pic.set(d.subarray((y * w + rows[i + 1]) * 4, (y * w + rows[i + 2] + 1) * 4), to + rows[i + 1] * 4)
      // something else that moves stands in front of its middle there. it's whole behind it
      if (rows[i + 3] !== y) continue
      const a = rows[i + 2] + 1, b = rows[i + 4]
      if (!gone.subarray(y * w + a, y * w + b).every(Boolean)) continue
      for (let x = a; x < b; x++) { const q = (y * w + (x - a < b - x ? a - 1 : b)) * 4; pic.set(d.subarray(q, q + 4), to + x * 4) }
    }
    return { pic, box }
  })
  while (left.length) {
    const now: [number, number[]][] = [], later: number[] = []
    for (const p of left) {
      const x = p % w, near = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w].filter((q) => q >= 0 && q < w * h && !gone[q])
      if (near.length) now.push([p, near])
      else later.push(p)
    }
    if (!now.length) break
    // next to the water there's water behind it. everything else takes a color that's there already, a mix of two would look blurry
    const from = now.map(([p, near]) => (near.some((q) => d[q * 4 + 3] < 128) ? -1 : near[(Math.imul(p % w, 7) + Math.imul(Math.floor(p / w), 13)) % near.length]))
    now.forEach(([p], i) => { if (from[i] < 0) d.fill(0, p * 4, p * 4 + 4); else d.copyWithin(p * 4, from[i] * 4, from[i] * 4 + 4); gone[p] = 0 })
    left = later
  }
  return cuts
}

// ---- lamps ----

/** nothing means it's on all the time */
export type Lamp = 'blinks' | 'in turn'
/** when a lamp is lit: for how long, how often, and how late it starts */
export type Beat = { at: Two; on: number; every: number; from: number }
export function beats<T extends { name: string; at: Two }>(lamps: T[], how: Record<string, Lamp>): (T & Beat)[] {
  const row = lamps.filter((l) => how[l.name] === 'in turn').sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1]), one = 0.5
  return [...lamps.filter((l) => how[l.name] === 'blinks').map((l) => ({ ...l, on: 0.6, every: 1.2, from: 0 })), ...row.map((l, i) => ({ ...l, on: one, every: Math.max(2, row.length) * one, from: i * one }))]
}
export const isLit = (b: Beat, t: number) => (((t - b.from) % b.every) + b.every) % b.every < b.on
