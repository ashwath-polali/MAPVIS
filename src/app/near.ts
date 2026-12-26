/** the room an island needs here, with its name under it */
const ROOM = { w: 860, h: 600 }

/** in the game the islands lie far apart, because people sail there. on this page they come close together, and only which one is next to which stays about the same. the ones that somebody builds gather in the middle */
export function close<T extends { x: number; y: number; map: unknown }>(all: T[]): T[] {
  const n = all.length, middle = (k: 'x' | 'y') => all.reduce((s, q) => s + q[k], 0) / Math.max(1, n), mx = middle('x'), my = middle('y'), p = all.map((q) => [(q.x - mx) * 0.4, (q.y - my) * 0.4])
  for (let round = 0; round < 320; round++) {
    if (round < 220) p.forEach((q, i) => { const k = all[i].map ? 0.955 : 0.985; q[0] *= k; q[1] *= k })
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      const dx = (p[b][0] - p[a][0]) / ROOM.w, dy = (p[b][1] - p[a][1]) / ROOM.h, d = Math.hypot(dx, dy)
      if (d >= 1) continue
      const by = (1 - d) / 2, x = (d ? dx / d : 1) * by * ROOM.w, y = (d ? dy / d : 0) * by * ROOM.h
      p[a][0] -= x
      p[a][1] -= y
      p[b][0] += x
      p[b][1] += y
    }
  }
  return all.map((q, i) => ({ ...q, x: p[i][0], y: p[i][1] }))
}
