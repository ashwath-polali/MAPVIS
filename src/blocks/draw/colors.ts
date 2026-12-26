export type Rgb = readonly [number, number, number]
export type Shades = readonly [Rgb, Rgb, Rgb]

export const COLORS: Record<string, Rgb> = {
  cream: [255, 232, 196], white: [255, 243, 224], snow: [255, 240, 222], stone: [228, 186, 140], grey: [178, 160, 158], slate: [112, 106, 130],
  terracotta: [222, 128, 88], brick: [208, 106, 72], red: [208, 68, 58], roof: [236, 132, 72], orange: [240, 146, 76], gold: [255, 206, 108],
  brass: [242, 180, 90], yellow: [250, 216, 124], rose: [236, 104, 144], plum: [186, 92, 120], purple: [142, 88, 150], wood: [188, 120, 70],
  dark: [92, 68, 74], leaf: [150, 148, 66], green: [112, 136, 72], teal: [96, 164, 150], blue: [86, 134, 176], navy: [56, 70, 108],
  iron: [116, 106, 126], black: [52, 48, 70], sand: [246, 200, 140], clay: [240, 170, 112], glass: [156, 208, 204], rock: [214, 146, 100],
  light: [255, 210, 116], screen: [120, 214, 206],
}
export const DEEP: Rgb = [36, 48, 68]
export const SKY: Rgb = [26, 92, 255]
export const GLOW = COLORS.light
export const LAWNS: Record<string, Shades> = {
  grass: [[164, 156, 70], [134, 140, 68], [98, 122, 74]], moss: [[128, 144, 74], [98, 124, 74], [66, 100, 78]], sand: [[250, 208, 148], [242, 192, 134], [224, 170, 124]],
  dirt: [[206, 156, 108], [188, 136, 98], [160, 112, 90]], rock: [[226, 172, 128], [204, 150, 114], [172, 126, 108]], snow: [[255, 242, 226], [240, 222, 214], [206, 200, 214]],
  stone: [[240, 208, 164], [228, 190, 150], [206, 168, 138]], wood: [[214, 148, 88], [198, 132, 78], [178, 116, 72]],
}
export const WATER: Shades = [[206, 236, 224], [116, 184, 176], [66, 128, 140]]
export const LEAF: Record<string, Shades> = {
  leaf: [[166, 158, 72], [92, 122, 74], [42, 80, 76]], teal: [[130, 152, 92], [62, 112, 90], [34, 72, 80]], gold: [[226, 188, 92], [176, 140, 72], [92, 88, 74]],
  ash: [[128, 100, 100], [92, 70, 80], [54, 44, 64]],
  pink: [[255, 188, 190], [232, 122, 156], [150, 66, 112]], red: [[236, 132, 84], [190, 84, 66], [104, 52, 72]], white: [[255, 240, 220], [232, 206, 196], [150, 130, 156]],
}
export const BARK: readonly [Rgb, Rgb] = [[196, 128, 86], [92, 60, 58]]

export const mix = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]

export class Wrong extends Error {}

export function color(c: string | Rgb): Rgb {
  if (typeof c !== 'string') {
    if (c?.length === 3) return c
    throw new Wrong(`${JSON.stringify(c)} is not a color`)
  }
  if (c in COLORS) return COLORS[c]
  // the names of leaves are colors too
  if (c in LEAF) return LEAF[c][1]
  if (/^#[0-9a-f]{6}$/i.test(c)) return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as unknown as Rgb
  throw new Wrong(`"${c}" is not a color. use ${Object.keys(COLORS).join(', ')} or #rrggbb`)
}

/** on top, in the sun, in the shade */
export function shades(name: string | Rgb): Shades {
  const c = color(name)
  const most = Math.max(...c), loud = (most - Math.min(...c)) / Math.max(1, most)
  const dim = (v: number, p: number, q: number, r: number) => v * (p + (q - p) * loud) + r * (1 - loud)
  return [mix(c, [255, 240, 206], 0.26), c, [dim(c[0], 0.46, 0.62, 0), dim(c[1], 0.52, 0.5, 10), dim(c[2], 0.62, 0.52, 36)]]
}

/** what a floor of rock can have on top: something that grows or lies there, or any color */
export function lawnOf(top: string | Rgb = 'grass'): Shades {
  if (typeof top === 'string' && top in LAWNS) return LAWNS[top]
  const c = color(top)
  return [mix(c, [255, 244, 214], 0.2), c, mix(c, [62, 66, 104], 0.2)]
}

export const isShades = (c: string | Rgb | Shades): c is Shades => Array.isArray(c) && Array.isArray(c[0])
export const cap255 = (c: Rgb): Rgb => [Math.min(255, c[0]), Math.min(255, c[1]), Math.min(255, c[2])]
