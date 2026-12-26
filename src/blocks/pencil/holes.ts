import { STEP } from '../draw/space.ts'
import { roomOf } from '../exact.ts'
import type { Block } from '../plan.ts'
import type { Seen } from './rest.ts'
import { hitAt } from './rest.ts'

const half = (v: number, fine: boolean) => (fine ? Math.round(v * 20) / 20 : Math.round(v * 2) / 2) + 0, tidy = (v: number) => Math.round(v * 100) / 100 + 0, within = (v: number, a: number, z: number) => Math.min(z, Math.max(a, v))

/** the side of something that is under a pixel. `turn` is how far a wall there is turned, and null is a floor */
export interface Face { x: number; y: number; h: number; turn: number | null }
export function faceAt(v: Seen, px: number, py: number): Face | null {
  const mid = hitAt(v, px, py)
  if (!mid) return null
  const deep = (dx: number, dy: number) => { const q = hitAt(v, px + dx, py + dy); return q && q.piece === mid.piece ? q.x + q.y + q.h : null }
  // how fast it comes closer to the right and downwards says which way it looks
  const slope = (dx: number, dy: number) => { const all: number[] = []; for (const n of [1, 2, 3]) { const a = deep(-dx * n, -dy * n), z = deep(dx * n, dy * n); if (a !== null && z !== null) all.push(((z - a) * STEP) / (2 * n)) } return all.length ? all.sort((a, b) => a - b)[all.length >> 1] : 0 }
  const across = slope(1, 0), down = slope(0, 1), r = within(-across / 1.5, -0.95, 0.95)
  return { x: mid.x, y: mid.y, h: mid.h, turn: down > 1 ? null : Math.round(((Math.atan2(1 - r, 1 + r) * 180) / Math.PI - 90) / 15) * 15 + 0 }
}

/** the middle of a hole lies on the side it goes into, however thick that is */
function hole(shape: string, f: Face, [w, t]: [number, number], mid: [number, number], low: number, deep: number): Block {
  const turn = f.turn ?? 0, round = f.turn !== null && (shape === 'tube' || shape === 'cone'), k = (turn * Math.PI) / 180
  const part = round ? { shape, at: [tidy((-Math.sin(k) * deep) / 2), tidy((Math.cos(k) * deep) / 2), 0], size: [w, t, deep], roll: 90, ...(turn ? { turn } : {}), color: 'dark' } : { shape, at: [0, 0, 0], size: f.turn === null ? [w, t, deep] : [w, deep, t], ...(turn ? { turn } : {}), color: 'dark' }
  return { kind: 'model', hole: true, at: [tidy(mid[0]), tidy(mid[1])], z: tidy(low), parts: [part] } as Block
}

/** a hole that gets pulled open on whatever is under the mouse: into a wall, a cliff or the ground */
export function newHole(v: Seen, shape: string, [px, py]: readonly [number, number]): ((x: number, y: number, fine: boolean) => Block) | null {
  const f = faceAt(v, px, py)
  if (!f) return null
  return (x, y, fine) => {
    const a = (x - px) / STEP, b = (y - py) / STEP, small = Math.hypot(a, b) < 0.5
    if (f.turn === null) {
      const dx = small ? 3 : b + a / 2, dy = small ? 3 : b - a / 2, w = Math.max(0.5, half(Math.abs(dx), fine)), d = Math.max(0.5, half(Math.abs(dy), fine)), deep = within(Math.min(w, d) * 0.6, 1, 4)
      return hole(shape, f, [w, d], small ? [f.x, f.y] : [f.x + (Math.sign(dx) * w) / 2, f.y + (Math.sign(dy) * d) / 2], shape === 'ball' ? f.h - deep : f.h - deep, shape === 'ball' ? deep * 2 : deep + 0.3)
    }
    const o = ((f.turn + 90) * Math.PI) / 180, s = small ? 2 : -a / (Math.sin(o) + Math.cos(o)), up = small ? 2 : (s * (Math.cos(o) - Math.sin(o))) / 2 - b
    const w = Math.max(0.5, half(Math.abs(s), fine)), mid = small ? 0 : (Math.sign(s) * w) / 2, at: [number, number] = [f.x - Math.sin(o) * mid, f.y + Math.cos(o) * mid]
    let t = Math.max(0.5, half(Math.abs(up), fine)), low = small ? f.h - 1 : up < 0 ? f.h - t : f.h
    // a door goes down to the floor in front of it
    const floor = v.d.floor(at[0] + Math.cos(o) * 0.6, at[1] + Math.sin(o) * 0.6)
    if (floor !== null && Math.abs(low - floor) < 0.8) [t, low] = [t + low - floor, floor]
    return hole(shape, f, [w, tidy(t)], at, low, within(Math.min(w, t) * 1.6, 2.4, 9))
  }
}

/** a hole that hangs on the mouse slides over walls and floors, and turns with them */
export function slid(v: Seen, b: Block, px: number, py: number): Pick<Block, 'at' | 'z' | 'parts'> | null {
  const f = faceAt(v, px, py), one = b.parts?.length === 1 ? b.parts[0] : null, r = roomOf(b, 0), tall = r.z1 - r.z0
  if (!f) return null
  const wall = f.turn !== null && one && !one.tilt ? f.turn : null, was = one?.turn ?? 0, k = ((wall ?? was) - was) * (Math.PI / 180), [x, y] = one?.at ?? [0, 0]
  const parts = one && wall !== null && wall !== was ? [{ ...one, turn: wall || undefined, at: [tidy(x * Math.cos(k) - y * Math.sin(k)), tidy(x * Math.sin(k) + y * Math.cos(k)), one.at![2]] as [number, number, number] }] : b.parts
  return { at: [tidy(f.x), tidy(f.y)], z: tidy(f.h - (f.turn === null && one?.shape !== 'ball' ? tall - 0.3 : tall / 2)), parts }
}
