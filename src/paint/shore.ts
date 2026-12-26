// a beach comes back with shallow water around it, however often the words say there's none. the game has a sea of its own, so it goes away by itself

/** how many steps the shallow water goes in at most. the first beach came back up to 28 wide, and the shortest stream that ran into the sea was 80 long */
const REACH = 32
/** light and dark water, and neither the shade on a rock nor the ice on a wall */
function wet(r: number, g: number, b: number): boolean {
  if (b < g || b <= r) return false
  const least = Math.min(r, g), l = (b + least) / 510, s = (b - least) / 255 / (1 - Math.abs(2 * l - 1))
  return l >= 0.28 && l <= 0.72 && s >= 0.2 && (g - r) / (b - least) >= 0.27
}
/** what's left of a wave: nearly white, and never warm */
const foam = (r: number, g: number, b: number) => b >= r + 8 && g >= r && b + Math.min(r, g) > 300

/** the pixels of shallow water that hang on the open sea, and the bits of foam nothing holds any more. a stream runs a lot further into the island than that, so it stays */
export function shallow(d: Uint8ClampedArray, sea: Uint8Array, w: number, h: number): number[] {
  const far = new Uint16Array(w * h), all: number[] = []
  const each = (i: number, f: (j: number) => void) => { const x = i % w; if (x > 0) f(i - 1); if (x < w - 1) f(i + 1); if (i >= w) f(i - w); if (i < w * (h - 1)) f(i + w) }
  const go = (j: number, n: number) => { if (!sea[j] && !far[j] && wet(d[j * 4], d[j * 4 + 1], d[j * 4 + 2])) { far[j] = n; all.push(j) } }
  for (let i = 0; i < w * h; i++) if (sea[i]) each(i, (j) => go(j, 1))
  for (let k = 0; k < all.length; k++) each(all[k], (j) => go(j, far[all[k]] + 1))

  const stays = new Uint8Array(w * h)
  let last = all.filter((i) => far[i] > REACH)
  for (const i of last) stays[i] = 1
  for (let n = 0; n < REACH && last.length; n++) {
    const more: number[] = []
    for (const i of last) each(i, (j) => { if (far[j] && !stays[j]) { stays[j] = 1; more.push(j) } })
    last = more
  }

  // a few blue pixels on the edge of a rock are no water. smoke, leaves and ice have the open sea over them or next to them, and water has it under it
  const seen = new Uint8Array(w * h), out: number[] = [], gone = new Uint8Array(w * h), low: number[][] = [], high: [number[], number[]][] = []
  const take = (one: number[]) => { for (const j of one) { out.push(j); gone[j] = 1 } }
  for (const i of all) {
    if (seen[i] || stays[i]) continue
    const one = [i], sum = [0, 0, 0]
    let over = 0, under = 0
    seen[i] = 1
    for (let k = 0; k < one.length; k++) {
      const p = one[k]
      for (let c = 0; c < 3; c++) sum[c] += d[p * 4 + c]
      if (sea[p - w]) over++
      if (sea[p + w]) under++
      each(p, (j) => { if (far[j] && !stays[j] && !seen[j]) { seen[j] = 1; one.push(j) } })
    }
    if (one.length < 60) continue
    const color = sum.map((c) => c / one.length)
    if (under && under >= over) { take(one); low.push(color) } else high.push([one, color])
  }
  if (!out.length) return out
  // what lies behind the island goes as well, when it has the color of what lies in front of it
  for (const [one, color] of high) if (low.some((c) => c.reduce((n, v, k) => n + Math.abs(v - color[k]), 0) < 45)) take(one)

  // the lines of the waves lay between the shallow and the deep water, and they swim alone now. drops that fly off a wave never touched any of it, and they stay
  seen.fill(0)
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || sea[i] || gone[i]) continue
    const one = [i]
    let white = 0, by = false, thick = false
    seen[i] = 1
    for (let k = 0; k < one.length; k++) {
      const p = one[k], x = p % w
      if (foam(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]) || wet(d[p * 4], d[p * 4 + 1], d[p * 4 + 2])) white++
      let rim = false
      each(p, (j) => { if (gone[j]) by = rim = true; else if (sea[j]) rim = true; else if (!seen[j]) { seen[j] = 1; one.push(j) } })
      if (!rim) thick = true
      for (const j of [x > 0 ? p - w - 1 : -1, x < w - 1 ? p - w + 1 : -1, x > 0 ? p + w - 1 : -1, x < w - 1 ? p + w + 1 : -1]) if (j >= 0 && j < w * h && !seen[j] && !sea[j] && !gone[j]) { seen[j] = 1; one.push(j) }
    }
    if (by && one.length < 400 && (!thick || white > one.length * 0.8)) out.push(...one)
  }
  return out
}
