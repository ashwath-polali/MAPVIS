import { rough } from '../src/paint/rough.ts'
import { crc32, deflateSync, inflateSync } from 'node:zlib'

const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }
export interface Picture { w: number; h: number; rgba: Uint8Array }

/** how big a png is, or null when it isn't one */
export function sizeOf(b: Buffer): { w: number; h: number } | null {
  if (b.length < 33 || b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(4) !== 0x0d0a1a0a || b.toString('latin1', 12, 16) !== 'IHDR') return null
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20)
  return w > 0 && h > 0 ? { w, h } : null
}

/** how wide a webp is, or nothing when it isn't one */
export function wideOf(b: Buffer): number | null {
  if (b.length < 30 || b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return null
  const kind = b.toString('latin1', 12, 16)
  if (kind === 'VP8L') return 1 + (b.readUInt16LE(21) & 0x3fff)
  return kind === 'VP8X' ? 1 + b.readUIntLE(24, 3) : kind === 'VP8 ' ? b.readUInt16LE(26) & 0x3fff : null
}

/** the five ways a png says a row: what gets added to it, out of the pixel on the left, the one above and the one in the corner */
const NEAR = [
  () => 0, (l: number) => l, (_: number, u: number) => u, (l: number, u: number) => (l + u) >> 1,
  (l: number, u: number, c: number) => { const p = l + u - c, a = Math.abs(p - l), b = Math.abs(p - u), d = Math.abs(p - c); return a <= b && a <= d ? l : b <= d ? u : c },
]

/** a png row by row, the way it lies in the file. it stops with an error when the picture is broken or too big */
function rows(bytes: Uint8Array, each: (line: Uint8Array, y: number, is: { w: number; kind: number; depth: number; channels: number; colors: Buffer | null; clear: Buffer | null }) => void) {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), size = sizeOf(b)
  if (!size) throw new Error('not a png')
  const { w, h } = size, depth = b[24], kind = b[25], channels = CHANNELS[kind]
  if (w > 4096 || h > 4096 || b[28] || !channels || depth > 8) throw new Error('a png like that has no use here')
  const packed: Buffer[] = []
  let colors: Buffer | null = null, clear: Buffer | null = null
  for (let at = 8; at + 12 <= b.length;) {
    const n = b.readUInt32BE(at), name = b.toString('latin1', at + 4, at + 8), data = b.subarray(at + 8, at + 8 + n)
    if (name === 'PLTE') colors = data
    if (name === 'tRNS') clear = data
    if (name === 'IDAT') packed.push(data)
    if (name === 'IEND') break
    at += n + 12
  }
  const row = Math.ceil((w * channels * depth) / 8), step = Math.max(1, (channels * depth) >> 3), raw = inflateSync(Buffer.concat(packed), { maxOutputLength: (row + 1) * h })
  if (raw.length < (row + 1) * h) throw new Error('the png stops too early')
  let before = new Uint8Array(row), line = new Uint8Array(row)
  for (let y = 0; y < h; y++) {
    const from = y * (row + 1), near = NEAR[raw[from]]
    if (!near) throw new Error('the png is broken')
    for (let i = 0; i < row; i++) line[i] = raw[from + 1 + i] + near(i >= step ? line[i - step] : 0, before[i], i >= step ? before[i - step] : 0)
    each(line, y, { w, kind, depth, channels, colors, clear })
    ;[before, line] = [line, before]
  }
  return size
}

/** the first number of every pixel, which is all a mask has */
export function mask(b: Buffer): { w: number; h: number; data: Uint8Array } {
  const size = sizeOf(b)
  if (!size || size.w > 4096 || size.h > 4096) throw new Error('a png like that has no use as a mask')
  const data = new Uint8Array(size.w * size.h)
  rows(b, (line, y, { w, kind, depth, channels, colors }) => {
    const full = (1 << depth) - 1
    for (let x = 0; x < w; x++) {
      const bit = x * depth, v = depth === 8 ? line[x * channels] : (line[bit >> 3] >> (8 - depth - (bit & 7))) & full
      data[y * w + x] = kind === 3 ? colors?.[v * 3] ?? 0 : depth === 8 ? v : Math.round((v * 255) / full)
    }
  })
  return { ...size, data }
}

/** every pixel of a png as four numbers */
export function pixels(b: Uint8Array): Picture {
  const size = sizeOf(Buffer.from(b.buffer, b.byteOffset, b.byteLength))
  if (!size || size.w > 4096 || size.h > 4096) throw new Error('not a png that anybody can use')
  const rgba = new Uint8Array(size.w * size.h * 4)
  rows(b, (line, y, { w, kind, depth, channels: n, colors, clear }) => {
    if (depth !== 8) throw new Error('a png like that is new here')
    for (let x = 0; x < w; x++) {
      const v = line[x * n], to = (y * w + x) * 4
      if (kind === 3) rgba.set([colors![v * 3], colors![v * 3 + 1], colors![v * 3 + 2], clear?.[v] ?? 255], to)
      else if (n < 3) rgba.set([v, v, v, n === 2 ? line[x * 2 + 1] : 255], to)
      else rgba.set([v, line[x * n + 1], line[x * n + 2], n === 4 ? line[x * n + 3] : 255], to)
    }
  })
  return { ...size, rgba }
}

/** a png out of four numbers for every pixel. it's written the way pngjs does it in the engine, so the same picture is the same file */
export function png({ w, h, rgba }: Picture): Buffer {
  const part = (name: string, body: Buffer) => {
    const b = Buffer.alloc(body.length + 12)
    b.writeUInt32BE(body.length, 0)
    b.write(name, 4, 'latin1')
    body.copy(b, 8)
    b.writeUInt32BE(crc32(b.subarray(4, body.length + 8)), body.length + 8)
    return b
  }
  const head = Buffer.alloc(13), row = w * 4, raw = Buffer.alloc((row + 1) * h)
  head.writeUInt32BE(w, 0)
  head.writeUInt32BE(h, 4)
  head.set([8, 6], 8)
  for (let y = 0; y < h; y++) {
    const at = y * row, off = (way: number, x: number) => rgba[at + x] - NEAR[way](x >= 4 ? rgba[at + x - 4] : 0, y ? rgba[at + x - row] : 0, y && x >= 4 ? rgba[at + x - row - 4] : 0)
    let best = 0, least = Infinity
    for (let way = 0; way < 5; way++) {
      let sum = 0
      for (let x = 0; x < row; x++) sum += Math.abs(off(way, x))
      if (sum < least) [best, least] = [way, sum]
    }
    raw[y * (row + 1)] = best
    for (let x = 0; x < row; x++) raw[y * (row + 1) + 1 + x] = off(best, x)
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), part('IHDR', head), part('IDAT', deflateSync(raw, { chunkSize: 32 * 1024, level: 9, strategy: 3 })), part('IEND', Buffer.alloc(0))])
}

/** a picture on a bigger empty one */
export function onto(b: Uint8Array, side: number, x: number, y: number): Uint8Array {
  const from = pixels(b), rgba = new Uint8Array(side * side * 4)
  for (let j = 0; j < from.h; j++) rgba.set(from.rgba.subarray(j * from.w * 4, (j + 1) * from.w * 4), ((y + j) * side + x) * 4)
  return png({ w: side, h: side, rgba })
}

/** a drawing the way the painter gets it when it's only a sketch */
export const roughly = (b: Uint8Array): Uint8Array => png(rough(pixels(b)))
