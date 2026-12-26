import type { Row } from './db.ts'
import { mask } from './png.ts'
import { middle } from './ring.ts'
import type { Spot } from './spots.ts'

// before a map can go into the game: can Thor stand where he starts, and can he walk to everything

const USED = new Set(['door', 'post', 'point'])

export interface Floor { w: number; h: number; stands(x: number, y: number): boolean; walk(x: number, y: number): Uint8Array }

/** the same rules as in the game: the floor is above 0, and a step can't be higher than the tolerance */
export function floor(levels: Buffer, map: Row): Floor {
  const { w, h, data } = mask(levels), most = Number(map.encoding?.stepTolerance ?? 10), hip = Number(map.character?.hip ?? 2)
  const stands = (x: number, y: number) => {
    if (x < hip || y < 0 || x >= w - hip || y >= h) return false
    const here = data[y * w + x]
    if (!here) return false
    for (let d = -hip; d <= hip; d++) { const v = data[y * w + x + d]; if (!v || Math.abs(v - here) > most) return false }
    return true
  }
  return {
    w, h, stands,
    walk(sx, sy) {
      const seen = new Uint8Array(w * h), next = new Int32Array(w * h)
      let from = 0, to = 0
      if (stands(sx, sy)) { seen[sy * w + sx] = 1; next[to++] = sy * w + sx }
      while (from < to) {
        const at = next[from++], x = at % w, y = (at - x) / w
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy, n = ny * w + nx
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[n] || Math.abs(data[n] - data[at]) > most || !stands(nx, ny)) continue
          seen[n] = 1
          next[to++] = n
        }
      }
      return seen
    },
  }
}

/** what's wrong with a finished map, in sentences for the person who made it */
export function problems(map: Row, levels: Buffer, scene: { w: number; h: number } | null, spots: Spot[]): string[] {
  let f: Floor
  try { f = floor(levels, map) } catch { return ["The picture that says where the floor is can't be read. Save it again on the page Finish."] }
  const out: string[] = []
  if (Number(map.w) !== f.w || Number(map.h) !== f.h) out.push("The floor isn't as big as the island. Save it again on Finish.")
  if (scene && (scene.w !== f.w || scene.h !== f.h)) out.push('The painting and the floor are not the same size. Save them again on the page Finish.')
  if (out.length) return out
  const spawn = spots.find((s) => s.kind === 'spawn'), at = spawn ? [spawn.x, spawn.y] : Array.isArray(map.spawn) ? map.spawn.map((n) => Math.round(Number(n))) : null
  if (!at || !at.every(Number.isFinite)) return ['Nothing says where Thor starts.']
  if (!f.stands(at[0], at[1])) return ["Thor can't stand where he starts, because there's no floor."]
  const walked = f.walk(at[0], at[1])
  for (const s of spots) {
    if (!USED.has(s.kind)) continue
    const r = Math.min(s.r || 14, 200), [cx, cy] = middle(s)
    let floorThere = false, reached = false
    for (let y = cy - r; y <= cy + r && !reached; y++) for (let x = cx - r; x <= cx + r && !reached; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r || !f.stands(x, y)) continue
      floorThere = true
      reached = !!walked[y * f.w + x]
    }
    if (!floorThere) out.push(`There's no floor at ${s.name}, so Thor can never use it.`)
    else if (!reached) out.push(`Thor can't walk to ${s.name} from where he starts.`)
    else if (s.stand && !f.stands(s.stand[0], s.stand[1])) out.push(`Thor should stand next to ${s.name}, but there's no floor in that place.`)
  }
  return out
}
