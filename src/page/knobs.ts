import type { Handle } from '../blocks/handles.ts'

/** a handle on the screen. small things have theirs further out, so that the mouse can hit each of them */
export interface Knob { h: Handle; x: number; y: number; r: number }

/** the numbers that go with a knob, see exact.ts */
export const KEYS: Record<string, 'wide' | 'deep' | 'high' | 'turn' | 'up'> = { gx: 'wide', gy: 'deep', gz: 'high', tall: 'high', gturn: 'turn', gspin: 'turn', glift: 'up' }
export const SAYS: Record<string, string> = { gx: 'Wider', gy: 'Deeper', gz: 'Taller', gturn: 'Turn', gspin: 'Turn', glift: 'Off the ground', gsize: 'Bigger', gmid: 'The middle', tall: 'Higher', k0: 'Bigger', k1: 'Bigger', k2: 'Bigger', k3: 'Bigger' }
/** how far these are from the middle of short stairs or a short bridge, so that the mouse can take each of them */
const ENDS: Record<string, number> = { from: 48, to: 48, wide: 40 }
/** the box round the chosen things on the screen */
export interface Round { x0: number; y0: number; x1: number; y1: number }

/** never more than five, and every one of them outside of the thing, so it can always be grabbed in its middle. `size` is how big the picture is */
export function knobsOf(handles: Handle[], toScreen: (x: number, y: number) => [number, number], box: Round | null, [w, h]: [number, number]): Knob[] {
  const g = (id: string) => handles.find((q) => q.id === id), from = g('from'), to = g('to'), mid = from && to && toScreen((from.x + to.x) / 2, (from.y + to.y) / 2)
  const at = (id: string): [number, number] | null => {
    if (!box) return null
    const cx = (box.x0 + box.x1) / 2, low = box.y1 - Math.min(40, (box.y1 - box.y0) * 0.3)
    const all: Record<string, [number, number]> = {
      gz: [cx, box.y0 - 22], tall: [cx, box.y0 - 22], gx: [box.x1 + 20, low], gy: [box.x0 - 20, low], glift: [cx, box.y1 + 22], gturn: [Math.max(box.x1 + 18, cx + 44), box.y0 - 12], gsize: [cx, box.y0 - 22], gspin: [cx, box.y0 - 30],
      k0: [box.x0 - 9, box.y0 - 9], k1: [box.x1 + 9, box.y0 - 9], k2: [box.x1 + 9, box.y1 + 9], k3: [box.x0 - 9, box.y1 + 9],
    }
    const p = all[id]
    return p ? [Math.max(18, Math.min(w - 18, p[0])), Math.max(18, Math.min(h - 18, p[1]))] : null
  }
  return handles.filter((q) => !['gt', 'gtilt', 'gjoin'].includes(q.id)).map((q) => {
    let [x, y] = at(q.id) ?? toScreen(q.x, q.y)
    const small = q.look === 'corner' || q.look === 'add'
    if (mid && ENDS[q.id]) {
      const dx = x - mid[0], dy = y - mid[1], far = Math.hypot(dx, dy)
      if (far > 1 && far < ENDS[q.id]) [x, y] = [mid[0] + (dx * ENDS[q.id]) / far, mid[1] + (dy * ENDS[q.id]) / far]
    }
    return { h: q, x, y, r: q.look === 'add' ? 4 : q.look === 'size' ? 5 : small ? 6 : 11 }
  })
}

type Pen = CanvasRenderingContext2D
const arrow = (c: Pen, x: number, y: number, dx: number, dy: number) => {
  c.moveTo(x - dx * 6, y - dy * 6)
  c.lineTo(x + dx * 6, y + dy * 6)
  for (const s of [1, -1]) {
    c.moveTo(x + dx * 7 * s, y + dy * 7 * s)
    c.lineTo(x + (dx * 3 - dy * 3.5) * s, y + (dy * 3 + dx * 3.5) * s)
    c.moveTo(x + dx * 7 * s, y + dy * 7 * s)
    c.lineTo(x + (dx * 3 + dy * 3.5) * s, y + (dy * 3 - dx * 3.5) * s)
  }
}
const round = (c: Pen, x: number, y: number, from: number, to: number) => {
  c.moveTo(x + Math.cos(from) * 6.5, y + Math.sin(from) * 6.5)
  c.arc(x, y, 6.5, from, to)
  const ex = x + Math.cos(to) * 6.5, ey = y + Math.sin(to) * 6.5, tx = -Math.sin(to), ty = Math.cos(to)
  c.moveTo(ex + ty * 4 - tx * 3, ey - tx * 4 - ty * 3)
  c.lineTo(ex, ey)
  c.lineTo(ex - ty * 4 - tx * 3, ey + tx * 4 - ty * 3)
}

/** a dark round button with a sign on it that says which way it goes */
export function paintKnob(c: Pen, { h, x, y, r: big }: Knob, near: boolean, scale: number) {
  let r = big
  c.save()
  c.translate(Math.round(x), Math.round(y))
  c.scale(scale, scale)
  if (h.look === 'foot') {
    // a ring that lies on the ground
    for (const [w, color] of [[7, '#14212a'], [3.4, near ? '#f0bd5c' : '#fff6dc']] as const) {
      c.beginPath()
      c.ellipse(0, 0, 15, 7.5, 0, 0, 7)
      c.lineWidth = w
      c.strokeStyle = color
      c.stroke()
    }
    return c.restore()
  }
  if (h.look === 'size') {
    // a corner is a small square, like everywhere
    c.fillStyle = near ? '#f0bd5c' : '#f7ead0'
    c.strokeStyle = '#14212a'
    c.lineWidth = 2
    c.fillRect(-r, -r, r * 2, r * 2)
    c.strokeRect(-r, -r, r * 2, r * 2)
    return c.restore()
  }
  if (r === 11) c.scale(0.8, 0.8), r = 14
  c.beginPath()
  c.arc(0, 0, near ? r + 2 : r, 0, 7)
  c.fillStyle = near ? '#f0bd5c' : r < 10 ? '#f7ead0' : '#14212aee'
  c.fill()
  c.lineWidth = 2
  c.strokeStyle = r < 10 ? '#14212a' : near ? '#fff3cf' : '#b98a4e'
  c.stroke()
  if (r >= 10) {
    c.beginPath()
    c.strokeStyle = near ? '#2b1a0b' : '#f7ead0'
    c.lineWidth = 2.4
    c.lineCap = 'round'
    c.lineJoin = 'round'
    if (h.look === 'turn') round(c, 0, 0, -2.4, 2)
    else if (h.look === 'tilt') round(c, 0, 3, -2.9, -0.5)
    else if (h.look === 'lift') {
      arrow(c, 0, -2, 0, 1)
      c.moveTo(-6, 8)
      c.lineTo(6, 8)
    } else if (h.look === 'join') {
      c.arc(-3.2, 0, 4.4, 0, 7)
      c.moveTo(7.6, 0)
      c.arc(3.2, 0, 4.4, 0, 7)
    } else if (h.look === 'wide') arrow(c, 0, 0, 1, 0)
    else if (h.look === 'side') arrow(c, 0, 0, h.id === 'gy' ? -0.87 : 0.87, 0.5)
    else if (h.look === 'end') arrow(c, 0, 0, 1, 0)
    else if (h.look === 'mid') { c.moveTo(-7, 0); c.lineTo(7, 0); c.moveTo(0, -7); c.lineTo(0, 7) }
    else arrow(c, 0, 0, 0, 1)
    c.stroke()
  }
  c.restore()
}
