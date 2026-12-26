// how far every pixel is from the nearest empty one, measured the way opencv does

const SIDE = 65536, DIAG = Math.round(1.4 * 65536), LONG = Math.round(2.1969 * 65536), MOST = 0x3fffffff

let kept = new Int32Array(0)

export function far(data: Uint8Array, w: number, h: number, scale = 1): Float32Array {
  const W = w + 4, size = W * (h + 4)
  if (kept.length < size) kept = new Int32Array(size)
  const t = kept
  t.fill(MOST, 0, size)
  for (let y = 0; y < h; y++) {
    let p = (y + 2) * W + 2, q = y * w
    for (let x = 0; x < w; x++, p++, q++) {
      if (!data[q]) {
        t[p] = 0
        continue
      }
      let v = t[p - 2 * W - 1] + LONG
      let k = t[p - 2 * W + 1] + LONG
      if (k < v) v = k
      k = t[p - W - 2] + LONG
      if (k < v) v = k
      k = t[p - W - 1] + DIAG
      if (k < v) v = k
      k = t[p - W] + SIDE
      if (k < v) v = k
      k = t[p - W + 1] + DIAG
      if (k < v) v = k
      k = t[p - W + 2] + LONG
      if (k < v) v = k
      k = t[p - 1] + SIDE
      if (k < v) v = k
      t[p] = v > MOST ? MOST : v
    }
  }
  const out = new Float32Array(w * h), one = scale / 65536
  for (let y = h - 1; y >= 0; y--) {
    let p = (y + 2) * W + 1 + w, q = y * w + w - 1
    for (let x = w - 1; x >= 0; x--, p--, q--) {
      let v = t[p]
      if (v > SIDE) {
        let k = t[p + 2 * W + 1] + LONG
        if (k < v) v = k
        k = t[p + 2 * W - 1] + LONG
        if (k < v) v = k
        k = t[p + W + 2] + LONG
        if (k < v) v = k
        k = t[p + W + 1] + DIAG
        if (k < v) v = k
        k = t[p + W] + SIDE
        if (k < v) v = k
        k = t[p + W - 1] + DIAG
        if (k < v) v = k
        k = t[p + W - 2] + LONG
        if (k < v) v = k
        k = t[p + 1] + SIDE
        if (k < v) v = k
        t[p] = v
      }
      out[q] = v * one
    }
  }
  return out
}
