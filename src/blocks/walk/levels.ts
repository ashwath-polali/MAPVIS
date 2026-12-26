import type { Floors } from './floors.ts'

interface Part { level: number; h: number; link: boolean }

/** pieces of floor that hang together, each with a number of its own */
export function piecesOf(m: Uint8Array, w: number, h: number, least: number): { id: Uint8Array; first: number[]; size: number[] } {
  const id = new Uint8Array(w * h), first: number[] = [-1], size: number[] = [0], seen = new Uint8Array(w * h)
  for (let s = 0; s < m.length; s++) {
    if (!m[s] || seen[s]) continue
    const line = [s]
    seen[s] = 1
    for (let n = 0; n < line.length; n++) {
      const i = line[n], x = i % w
      for (let v = -1; v < 2; v++)
        for (let u = -1; u < 2; u++) {
          const k = i + v * w + u
          if (k < 0 || k >= m.length || x + u < 0 || x + u >= w || seen[k] || m[k] !== m[s]) continue
          seen[k] = 1
          line.push(k)
        }
    }
    if (line.length < least || first.length > 30) continue
    for (const i of line) id[i] = first.length
    first.push(s)
    size.push(line.length)
  }
  return { id, first, size }
}

/** the game knows four heights, and stairs only lead from one to the next. says if this island fits into that */
export function enoughLevels(f: Floors): boolean {
  const { w, h, bare, levels } = f, { id, first } = piecesOf(bare, w, h, 50)
  const parts: Part[] = first.map((s) => (s < 0 ? { level: 0, h: 0, link: false } : { level: bare[s], h: levels[bare[s]].h, link: !!levels[bare[s]].ends }))
  const row = new Uint32Array(w * h), many = new Map<number, number>()
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (id[y * w + x]) for (let u = Math.max(0, x - 3); u <= Math.min(w - 1, x + 3); u++) row[y * w + u] |= 1 << id[y * w + x]
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let bits = 0
      for (let v = Math.max(0, y - 3); v <= Math.min(h - 1, y + 3); v++) bits |= row[v * w + x]
      if (bits & (bits - 1)) many.set(bits, (many.get(bits) ?? 0) + 1)
    }
  const touch = (a: number, b: number) => {
    let n = 0
    for (const [bits, k] of many) if (bits & (1 << a) && bits & (1 << b)) n += k
    return n >= 8
  }
  const flat = parts.map((_, i) => i).filter((i) => i && !parts[i].link).sort((a, b) => parts[a].h - parts[b].h)
  const next: number[][] = [], apart: number[][] = [], same: number[][] = [], level = (a: number, b: number) => Math.abs(parts[a].h - parts[b].h) < 0.3
  parts.forEach((l, i) => {
    if (!l.link) return
    // a bridge can lead over a lower floor without going there
    const ends = flat.filter((q) => touch(i, q) && f.tied(l.level, parts[q].level))
    ends.forEach((a, k) => ends.slice(k + 1).forEach((b) => (level(a, b) ? same : next).push([a, b])))
  })
  flat.forEach((a, k) => flat.slice(k + 1).forEach((b) => touch(a, b) && (level(a, b) ? same : apart).push([a, b])))
  const got = new Map<number, number>()
  const fits = (i: number, v: number, pairs: number[][], ok: (d: number) => boolean) => pairs.every(([a, b]) => (a !== i && b !== i) || !got.has(a === i ? b : a) || ok(Math.abs(got.get(a === i ? b : a)! - v)))
  const go = (k: number): boolean => {
    if (k === flat.length) return true
    for (const v of [0, 1, 2, 3])
      if (fits(flat[k], v, next, (d) => d === 1) && fits(flat[k], v, apart, (d) => d > 0) && fits(flat[k], v, same, (d) => d === 0)) {
        got.set(flat[k], v)
        if (go(k + 1)) return true
        got.delete(flat[k])
      }
    return false
  }
  return go(0)
}
