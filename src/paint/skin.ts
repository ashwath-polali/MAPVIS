// the painter makes somebody's skin lighter than the words say. a darker one is free: only the colors of the face change, in every picture of
// them, and hair, beard and clothes stay what they are. nothing in here knows a browser

export interface Pix { width: number; height: number; data: Uint8ClampedArray }
/** the skin in one picture: its lightest big color, and all the others */
export interface Skin { main: number[]; colors: number[][] }

/** there are so many darker ones, and the last one is what the painter itself takes when somebody's skin is dark brown */
export const DARKER = 4
const DARKEST = [136, 82, 56]
const like = (r: number, g: number, b: number) => r > 118 && r > g + 22 && g > b + 8 && r - b >= 42 && g - b < 1.35 * (r - g)
const light = (c: number[]) => c[0] + c[1] + c[2]

/**
 * the skin in the middle of somebody's head, in the picture where they look at you. a coat can have a color like that too, so nothing else counts.
 * a portrait is only a head with shoulders. null is somebody who is as dark as it gets already, or who has no face, like a robot
 */
export function skinOf(p: Pix, portrait = false): Skin | null {
  const { width: w, height: h, data: d } = p, there = (i: number) => d[i * 4 + 3] > 127
  let x0 = w, y0 = h, x1 = 0, y1 = 0
  for (let i = 0; i < w * h; i++) if (there(i)) { const x = i % w, y = (i - x) / w; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1) }
  const tall = y1 - y0, mid = (x0 + x1) / 2, [from, to, side] = portrait ? [0.25, 0.72, 0.2] : [0.1, 0.4, 0.125], many = new Map<number, number>()
  for (let y = Math.floor(y0 + from * tall); y < y0 + to * tall; y++) for (let x = Math.max(0, Math.floor(mid - side * tall)); x <= Math.min(w - 1, mid + side * tall); x++) {
    const i = (y * w + x) * 4
    if (there(i / 4) && like(d[i], d[i + 1], d[i + 2])) { const c = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; many.set(c, (many.get(c) ?? 0) + 1) }
  }
  const all = [...many].map(([c, n]) => ({ c: [c >> 16, (c >> 8) & 255, c & 255], n })), sum = all.reduce((n, a) => n + a.n, 0)
  if (sum < 10) return null
  // a beard and the shade on the neck are in there too, so it's the lightest one that isn't only a few pixels
  const main = (all.filter((a) => a.n >= sum * 0.1).sort((a, b) => light(b.c) - light(a.c))[0] ?? all.sort((a, b) => b.n - a.n)[0]).c
  return main[0] <= DARKEST[0] + 14 ? null : { main, colors: all.map((a) => a.c) }
}

/** what a step does to a color, from 0, which is nothing, to DARKER */
const by = (skin: Skin, step: number) => skin.main.map((c, i) => Math.min(1, DARKEST[i] / c) ** (step / DARKER))
export const tone = (skin: Skin, step: number): number[] => by(skin, step).map((k, i) => Math.round(skin.main[i] * k))

/** the same picture with darker skin */
export function darker(p: Pix, skin: Skin, step: number): Pix {
  const data = new Uint8ClampedArray(p.data), k = by(skin, step)
  if (step > 0) for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2]
    // the other sides have a few colors that the front doesn't have, so close to one of them is enough
    if (data[i + 3] > 127 && like(r, g, b) && skin.colors.some((c) => Math.abs(c[0] - r) + Math.abs(c[1] - g) + Math.abs(c[2] - b) <= 18)) for (let j = 0; j < 3; j++) data[i + j] = Math.round(data[i + j] * k[j])
  }
  return { width: p.width, height: p.height, data }
}
