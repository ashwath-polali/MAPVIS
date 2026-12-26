import { BARK, LEAF, Wrong, color, mix, shades } from '../draw/colors.ts'
import type { Shades } from '../draw/colors.ts'
import type { Line, Pt } from '../draw/lines.ts'
import { along, curve, oval, strip } from '../draw/lines.ts'
import type { P3, Pen } from '../draw/pen.ts'
import { STEP, THING } from '../draw/space.ts'
import type { Draw, Stand } from './stand.ts'
import { hold } from './stand.ts'

type Grow = (t: Stand, foot: P3, h: number, c: Shades) => void

function trunk(pen: Pen, foot: P3, pts: Line, w: number) {
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]
    pen.card([[x0 - w, y0], [x0 + w, y0], [x1 + w * 0.7, y1], [x1 - w * 0.7, y1]], foot, BARK[1], 0.1)
    pen.card([[x0 + w * 0.1, y0], [x0 + w, y0], [x1 + w * 0.7, y1], [x1 + w * 0.1, y1]], foot, BARK[0], 0.12)
  }
}

const round: Grow = ({ pen, b }, foot, h, c) => {
  const r = ((b.wide ?? (h / STEP) * 0.62) * STEP) / 2 * 1.15, cy = -h + r * 0.8
  trunk(pen, foot, [[0, 1], [0, cy]], Math.max(1.4, r * 0.13))
  for (const [dx, dy, k, n] of [[0, 0.15, 1, 2], [-0.42, 0.1, 0.66, 2], [0.45, 0.16, 0.62, 1], [-0.1, -0.3, 0.72, 1], [0.3, -0.34, 0.56, 0], [0.02, -0.02, 0.4, 1], [0.52, 0, 0.34, 0]])
    pen.blot(dx * r, cy + dy * r, r * k, r * k * 0.82, foot, c[n], 0.6)
  pen.shade(foot[0], foot[1], foot[2] - cy / STEP, (r / STEP) * 0.8)
  // the shadow of the trunk, or the one of the crown lies on the grass like a puddle that belongs to nobody
  pen.pole(foot[0], foot[1], foot[2], foot[2] - cy / STEP, 0.22)
}

const potted: Grow = (t, foot, h, c) => {
  t.pen.drum(foot[0], foot[1], foot[2], foot[2] + 0.9, 0.55, 'terracotta', 0.8, 14)
  hold(t, oval(foot[0], foot[1], 0.8, 0.8, 12))
  round(t, [foot[0], foot[1], foot[2] + 0.7], h - 5, c)
}

const cypress: Grow = ({ pen, b }, foot, h, c) => {
  const w = ((b.wide ?? 1.3) * STEP) / 2
  pen.blot(0, -h * 0.5, w, h * 0.5, foot, c[2], 0.4)
  pen.blot(w * 0.32, -h * 0.5, w * 0.55, h * 0.42, foot, c[1], 0.5)
  pen.blot(w * 0.5, -h * 0.56, w * 0.28, h * 0.32, foot, c[0], 0.6)
  pen.shade(foot[0], foot[1], foot[2] + h / STEP / 2, 0.5, h / STEP / 2)
}

const palm: Grow = ({ pen, b }, foot, h, c) => {
  const lean = (b.lean ?? 1) * STEP, r = ((b.wide ?? 4) * STEP) / 2
  for (const [[x0, y0], [x1, y1]] of [[[0, 1], [lean * 0.4, -h * 0.5]], [[lean * 0.4, -h * 0.5], [lean, -h]]])
    pen.card([[x0 - 1.6, y0], [x0 + 1.6, y0], [x1 + 1.3, y1], [x1 - 1.3, y1]], foot, [150, 98, 66], 0.1)
  for (let k = 0; k < 8; k++) {
    const a = Math.PI * (-0.12 + (k / 7) * 1.24)
    const ex = lean + Math.cos(a) * r, ey = -h - Math.sin(a) * r * 0.52 + r * 0.22, mx = (lean + ex) / 2, my = -h - Math.sin(a) * r * 0.55 - 2
    pen.card([[lean, -h - 1.4], [mx, my - 1.8], [ex, ey + 2], [mx, my + 2.2], [lean, -h + 1.4]], foot, Math.cos(a) > 0.25 ? c[0] : Math.cos(a) > -0.3 ? c[1] : c[2], 0.5)
  }
  pen.shade(foot[0], foot[1], foot[2] + h / STEP, (r / STEP) * 0.6, 0.3)
}

const pine: Grow = ({ pen, b }, foot, h, c) => {
  const lean = (b.lean ?? -1.2) * STEP, w = ((b.wide ?? 3.8) * STEP) / 2
  trunk(pen, foot, [[0, 1], [lean * 0.35, -h * 0.5], [lean * 0.8, -h * 0.86]], 1.8)
  for (const [f, k] of [[0.52, 0.62], [0.72, 0.9], [0.92, 1]]) {
    const cx = lean * f * 1.1, cy = -h * f, r = w * k * (1.05 - 0.35 * (f - 0.5))
    pen.blot(cx, cy, r, r * 0.4, foot, c[2], 0.5)
    pen.blot(cx + r * 0.2, cy - r * 0.16, r * 0.72, r * 0.24, foot, c[0], 0.6)
  }
  pen.shade(foot[0], foot[1], foot[2] + (h / STEP) * 0.75, (w / STEP) * 0.8, 1)
}

const fir: Grow = ({ pen, b }, foot, h, c) => {
  const w = ((b.wide ?? (h / STEP) * 0.55) * STEP) / 2
  trunk(pen, foot, [[0, 1], [0, -h * 0.2]], 1.6)
  for (let k = 0; k < 4; k++) {
    const y0 = -h * (0.12 + k * 0.2), y1 = -h * (0.46 + k * 0.18), r = w * (1 - k * 0.22)
    pen.card([[-r, y0], [-r * 0.5, y0 + 2], [0, y0 + 3], [r * 0.5, y0 + 2], [r, y0], [0, y1]], foot, c[2], 0.4 + k * 0.05)
    pen.card([[r * 0.1, y0 + 3], [r * 0.5, y0 + 2], [r, y0], [0, y1]], foot, k < 3 ? c[1] : c[0], 0.42 + k * 0.05)
  }
  pen.shade(foot[0], foot[1], foot[2] + (h / STEP) * 0.5, (w / STEP) * 0.7, (h / STEP) * 0.4)
}

/** nothing but its trunk and a few branches, like after a fire */
const bare: Grow = ({ pen, b }, foot, h, c) => {
  const r = ((b.wide ?? (h / STEP) * 0.6) * STEP) / 2, arm = ([x0, y0]: Pt, [x1, y1]: Pt, w: number) => {
    pen.card([[x0 - w, y0], [x0 + w, y0], [x1 + w * 0.45, y1], [x1 - w * 0.45, y1]], foot, c[2], 0.1)
    pen.card([[x0 + w * 0.1, y0], [x0 + w, y0], [x1 + w * 0.45, y1], [x1, y1]], foot, c[1], 0.12)
  }
  arm([0, 1], [1, -h * 0.42], 2)
  arm([1, -h * 0.42], [-0.5, -h * 0.98], 1.5)
  arm([0.8, -h * 0.38], [r, -h * 0.72], 1.2)
  arm([r * 0.55, -h * 0.55], [r * 0.6, -h * 0.86], 0.9)
  arm([0.6, -h * 0.5], [-r * 0.9, -h * 0.8], 1.1)
  arm([-r * 0.45, -h * 0.65], [-r * 0.5, -h * 0.94], 0.8)
  pen.pole(foot[0], foot[1], foot[2], foot[2] + h / STEP, 0.3)
}

const willow: Grow = ({ pen, b, dice }, foot, h) => {
  const r = ((b.wide ?? 8) * STEP) / 2, cy = -h, c = LEAF[(b.color as string) ?? 'gold'] ?? shades(b.color!), dark = LEAF.teal[1]
  trunk(pen, foot, [[0, 1], [-1, -h * 0.5], [-1, -h]], 4)
  for (let i = 0; i < 11; i++) {
    const t = (i / 10) * 2 - 1, X = t * r, w = r * 0.17
    const top = cy - r * 0.42 * Math.sqrt(Math.max(0, 1 - t * t)), end = -7 - dice.uniform(0, 16) - (Math.abs(t) < 0.3 ? 6 : 0)
    const col = t < -0.4 ? LEAF.teal[2] : t < 0 ? dark : t < 0.5 ? c[1] : c[0]
    pen.card([[X - w * 0.8, top + 3], [X - w * 0.2, top - 2], [X + w * 0.7, top + 3], [X + w, (top + end) / 2], [X + w * 0.35, end - 9], [X + w * 0.1, end], [X - w * 0.4, end - 6], [X - w, (top + end) / 2]], foot, col, 0.5)
  }
  for (let i = 0; i < 6; i++) {
    const t = (i / 5) * 1.7 - 0.85
    pen.blot(t * r * 0.8, cy - r * 0.34 * Math.sqrt(1 - t * t) + 3, r * 0.3, r * 0.24, foot, t < 0 ? dark : c[1], 0.6)
  }
  pen.blot(r * 0.28, cy - r * 0.3, r * 0.36, r * 0.2, foot, c[0], 0.7)
  pen.shade(foot[0], foot[1], foot[2] + (h / STEP) * 0.8, (r / STEP) * 0.7, (h / STEP) * 0.4)
}

export const TREES: Record<string, { grow: Grow; h: number }> = {
  round: { grow: round, h: 4.6 }, cypress: { grow: cypress, h: 5.5 }, palm: { grow: palm, h: 5.5 }, pine: { grow: pine, h: 6 },
  willow: { grow: willow, h: 8 }, fir: { grow: fir, h: 6 }, bare: { grow: bare, h: 5 }, potted: { grow: potted, h: 4 },
}

export const tree: Draw = (t) => {
  const { b, x, y, z } = t, kind = b.of ?? 'round', make = TREES[kind], c = LEAF[(b.color as string) ?? (kind === 'bare' ? 'ash' : 'leaf')] ?? shades(b.color!)
  if (!make) throw new Wrong(`${b.name}: a tree is of round, cypress, palm, pine, willow, fir, bare or potted`)
  hold(t, kind === 'willow' ? oval(x, y, 0.8, 0.8, 10) : oval(x, y, 0.55, 0.55, 10))
  make.grow(t, [x, y, z], (b.h ?? make.h) * STEP, c)
}

export const bush: Draw = (t) => {
  const { pen, b, x, y, z } = t, r = ((b.wide ?? 2) * STEP) / 2, c = LEAF[(b.color as string) ?? 'leaf'] ?? shades(b.color!)
  hold(t, oval(x, y, (r / STEP) * 0.6, (r / STEP) * 0.6, 12))
  for (const [dx, dy, k, n] of [[0, -0.45, 1, 2], [-0.3, -0.62, 0.6, 1], [0.28, -0.72, 0.62, 0]]) pen.blot(dx * r, dy * r, r * k, r * k * 0.62, [x, y, z], c[n], 0.7)
}

/** a bed of flowers in a round, or along a line */
export const flowers: Draw = (t) => {
  const { pen, b, dice, x, y, z } = t, c = color(b.color ?? 'rose')
  const r = b.along ? (b.wide ?? 0.7) / 2 : (b.wide ?? 2.6) / 2
  const pts: Line = b.along ? along(curve(b.along, false), 0.34, false) : Array.from({ length: Math.trunc(20 * r * r + 6) }, () => [x, y])
  const k = pts.map(() => [dice.uniform(-1, 1), dice.uniform(-1, 1)]).map(([u, v]) => (Math.hypot(u, v) <= 1 ? [u * r, v * r] : [0, 0]))
  pts.map((p, i) => [p[0] + k[i][0], p[1] + k[i][1]])
    .sort((p, q) => p[0] + p[1] - (q[0] + q[1]))
    .forEach((p, i) => {
      const q = [p[0], p[1], z]
      pen.blot(0, -2, 3.4, 2.6, q, LEAF.teal[i % 3 ? 1 : 2], 0.3)
      if (i % 2) {
        const dx = dice.uniform(-1, 1), dy = -dice.uniform(3, 6)
        pen.blot(dx, dy, 2, 1.8, q, i % 5 ? c : mix(c, [255, 236, 220], 0.55), 0.5)
      }
    })
  hold(t, b.along ? strip(b.along, r * 2) : oval(x, y, r, r, 16))
}

export const hedge: Draw = (t) => {
  const { pen, b, dice, z } = t, p = strip(b.along!, b.wide ?? 0.9), h = b.h ?? 0.9
  pen.prism(p, z, z + h, [[140, 146, 74], [112, 126, 68], [40, 76, 74]])
  hold(t, p)
  if (b.color)
    for (const q of along(b.along!, 0.5, false)) {
      const dx = dice.uniform(-3, 3), dy = dice.uniform(-2, 2)
      pen.blot(dx, dy, 2.2, 1.9, [q[0], q[1], z + h], color(b.color), 0.5)
    }
}

export function stone(pen: Pen, x: number, y: number, z: number, w: number, h: number, c: Shades) {
  const foot = [x, y, z], dim = mix(c[2], [66, 60, 88], 0.5)
  pen.card([[-w, 0], [-w * 0.7, -h * 0.7], [-w * 0.1, -h], [w * 0.5, -h * 0.8], [w, 0], [w * 0.3, h * 0.25], [-w * 0.4, h * 0.25]], foot, dim, 0.6)
  pen.card([[-w * 0.1, -h], [w * 0.5, -h * 0.8], [w, 0], [w * 0.3, h * 0.25], [w * 0.1, -h * 0.3]], foot, c[1], 0.62)
  pen.card([[-w * 0.1, -h], [w * 0.5, -h * 0.8], [w * 0.45, -h * 0.55], [w * 0.02, -h * 0.66]], foot, c[0], 0.64)
}

/** a sharp piece of rock with a few flat faces, that leans a bit and has snow on top when somebody says so */
function crag(t: Stand) {
  const { pen, b, x, y, z } = t, w = (b.wide ?? 2) / 2, h = b.h ?? (b.wide ?? 2) * 1.1, seed = b.seed ?? Math.round((b.wide ?? 2) * 7 + h * 13), roll = (k: number) => { const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v) }
  const n = 5 + Math.floor(roll(1) * 3), turn = roll(2) * 6.28, lean = [(roll(3) - 0.5) * w * 0.9, (roll(4) - 0.5) * w * 0.9], stone = shades(b.color ?? 'rock'), c = [stone[0], stone[1], mix(stone[2], [70, 58, 88], 0.45)] as const
  const ring = (r: number, high: number, k: number): P3[] => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * 2 * Math.PI + (roll(10 + i) - 0.5) * 0.5, q = r * (0.78 + 0.44 * roll(k + i)); return [x + lean[0] * high + q * Math.cos(a), y + lean[1] * high + q * Math.sin(a), z + h * Math.min(1, high * (0.86 + 0.28 * roll(k + 40 + i)))] })
  const low = ring(w, 0, 20).map((p) => [p[0], p[1], z - 0.2]), mid = ring(w * 0.74, 0.55, 30), top = ring(w * 0.2, 1, 50), cap = b.cap ? shades(b.cap) : null
  for (const [a, e, white] of [[low, mid, false], [mid, top, !!cap]] as [P3[], P3[], boolean][])
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; for (const q of [[a[i], a[j], e[j]], [a[i], e[j], e[i]]]) pen.face(q, white ? cap! : c, THING, [(q[0][0] + q[1][0] + q[2][0]) / 3 - x - lean[0] * 0.5, (q[0][1] + q[1][1] + q[2][1]) / 3 - y - lean[1] * 0.5, 0.35 * w]) }
  pen.face(top, cap ?? c, THING, [0, 0, 1])
  hold(t, low.map((p): Pt => [p[0], p[1]]))
}

export const rock: Draw = (t) => {
  if (t.b.of === 'crag') return crag(t)
  const { pen, b, x, y, z } = t, r = ((b.wide ?? 1.8) * STEP) / 2
  stone(pen, x, y, z, r, (b.h ?? (b.wide ?? 1.8) * 0.6) * STEP, shades(b.color ?? 'rock'))
  hold(t, oval(x, y, (r / STEP) * 0.8, (r / STEP) * 0.8, 10))
}
