// one step is 8 pixels. x runs to the lower right, y to the lower left, and h goes up from the water

export const STEP = 8
export const TOP = 1, SIDE = 2, THING = 3
export const PAPER = { w: 1048, h: 960, cx: 524, cy: 480 }

const unit = (v: number[]) => v.map((k) => k / Math.hypot(...v)) as [number, number, number]
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

export const SUN = unit([0.42, -1, 0.62])
/** how many cells of the map of the sun go into a step */
export const FINE_SUN = 7
export const AWAY = unit(cross([0, 0, 1], SUN))
export const OVER = cross(SUN, AWAY) as [number, number, number]

/** the pixel on the paper a spot lands on */
export const atX = (x: number, y: number) => PAPER.cx + (x - y) * STEP
export const atY = (x: number, y: number, h = 0) => PAPER.cy + ((x + y) * STEP) / 2 - h * STEP

/** the spot on a floor of height h that lies under a pixel */
export function under(px: number, py: number, h = 0): [number, number] {
  const a = (px - PAPER.cx) / STEP, b = ((py - PAPER.cy) / STEP + h) * 2
  return [(b + a) / 2, (b - a) / 2]
}

export interface Rect { x0: number; y0: number; x1: number; y1: number }
export const nothing = (): Rect => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity })
export const isEmpty = (r: Rect) => r.x1 <= r.x0 || r.y1 <= r.y0
export const both = (a: Rect, b: Rect): Rect => ({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) })
export const around = (a: Rect, b: Rect): Rect => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) })
export const wider = (r: Rect, n: number): Rect => both({ x0: r.x0 - n, y0: r.y0 - n, x1: r.x1 + n, y1: r.y1 + n }, { x0: 0, y0: 0, x1: PAPER.w, y1: PAPER.h })
