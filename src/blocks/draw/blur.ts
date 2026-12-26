const mirror = (i: number, n: number) => {
  while (i < 0 || i >= n) i = i < 0 ? -i : 2 * n - 2 - i
  return i
}

function weights(sigma: number, wide: number) {
  const r = wide >> 1, w = Array.from({ length: wide }, (_, i) => Math.exp((-0.5 * (i - r) ** 2) / (sigma * sigma)))
  const sum = w.reduce((a, b) => a + b, 0)
  return w.map((v) => v / sum)
}

/** one pass along the rows, written out as columns, so two of them make a whole blur */
function pass(a: Float32Array, w: number, h: number, k: number[]) {
  const r = k.length >> 1, out = new Float32Array(w * h), row = new Float64Array(w + 2 * r), half = Float64Array.from(k.slice(r))
  for (let y = 0; y < h; y++) {
    for (let i = 0; i < w + 2 * r; i++) row[i] = a[y * w + mirror(i - r, w)]
    for (let x = 0; x < w; x++) {
      const c = x + r
      let v = row[c] * half[0]
      for (let j = 1; j <= r; j++) v += (row[c - j] + row[c + j]) * half[j]
      out[x * h + y] = v
    }
  }
  return out
}

export function blur(a: Float32Array, w: number, h: number, sigma: number) {
  const k = weights(sigma, Math.round(sigma * 8 + 1) | 1)
  return pass(pass(a, w, h, k), h, w, k)
}

/** how much more than the picture the small one shows on every side, so its edges come out right */
const MORE = 36

/** a small blur along the rows that keeps only every fourth column, written out as columns */
function fewer(a: Float32Array, w: number, h: number, k: number[]) {
  const n = k.length, m = (w >> 2) + 2 * MORE, out = new Float32Array(m * h), by = Float64Array.from(k), at = Int32Array.from({ length: m * n }, (_, i) => mirror((Math.floor(i / n) - MORE) * 4 + (i % n) - (n >> 1), w))
  for (let y = 0; y < h; y++)
    for (let x = 0; x < m; x++) {
      let v = 0
      for (let j = 0; j < n; j++) v += a[y * w + at[x * n + j]] * by[j]
      out[x * h + y] = v
    }
  return out
}

/** the rows get four times as long again, along soft curves, written out as columns */
function longer(a: Float32Array, w: number, h: number) {
  const n = (w - 2 * MORE) * 4, out = new Float32Array(n * h)
  for (let x = 0; x < n; x++) {
    const p = (x >> 2) + MORE - 1, t = (x & 3) / 4, c = ((2 - t) * t - 1) * t * 0.5, d = ((3 * t - 5) * t * t + 2) * 0.5, e = ((4 - 3 * t) * t + 1) * t * 0.5, f = (t - 1) * t * t * 0.5
    for (let y = 0; y < h; y++) out[x * h + y] = a[y * w + p] * c + a[y * w + p + 1] * d + a[y * w + p + 2] * e + a[y * w + p + 3] * f
  }
  return out
}

/** a very wide blur of a square. it only has soft hills in it, so a quarter of the size is enough for most of the work */
function blurWide(a: Float32Array, n: number, sigma: number) {
  const m = (n >> 2) + 2 * MORE, k = weights(3, 25)
  return longer(longer(blur(fewer(fewer(a, n, n, k), n, m, k), m, m, Math.sqrt(sigma * sigma - 9) / 4), m, m), m, n)
}

/** blurred, with 0 as its middle and 1 as its spread */
export function calm(a: Float32Array, w: number, h: number, sigma: number) {
  const b = sigma > 24 && w === h && w % 4 === 0 ? blurWide(a, w, sigma) : blur(a, w, h, sigma)
  let sum = 0, off = 0
  for (const v of b) sum += v
  const mean = sum / b.length
  for (const v of b) off += (v - mean) ** 2
  const by = 1 / Math.sqrt(off / b.length)
  for (let i = 0; i < b.length; i++) b[i] = (b[i] - mean) * by
  return b
}

/** a black and white picture blurred, in the whole numbers opencv uses. only the edges in it need any work */
export function blurMask(m: Uint8Array, w: number, h: number, by = 5) {
  const r = Math.round(by * 3), n = 2 * r + 1, k = fixed(weights(by, n)), full = 255 * 256
  const rows = new Uint32Array(w * h), out = new Uint8Array(w * h), some = new Uint8Array(w), most = new Uint8Array(w)
  for (let y = 0; y < h; y++) {
    let ones = 0
    for (let j = -r; j < r; j++) ones += m[y * w + mirror(j, w)] ? 1 : 0
    for (let x = 0; x < w; x++) {
      ones += m[y * w + mirror(x + r, w)] ? 1 : 0
      if (ones === n) rows[y * w + x] = full
      else if (ones) {
        let v = 0
        for (let j = -r; j <= r; j++) if (m[y * w + mirror(x + j, w)]) v += k[j + r]
        rows[y * w + x] = v * 255
      }
      ones -= m[y * w + mirror(x - r, w)] ? 1 : 0
    }
  }
  const count = (y: number, by: number) => {
    for (let x = 0, p = mirror(y, h) * w; x < w; x++, p++) {
      if (rows[p]) some[x] += by
      if (rows[p] === full) most[x] += by
    }
  }
  for (let y = -r; y < r; y++) count(y, 1)
  for (let y = 0; y < h; y++) {
    count(y + r, 1)
    const at = Array.from({ length: n }, (_, j) => mirror(y + j - r, h) * w)
    for (let x = 0; x < w; x++) {
      if (!some[x]) continue
      if (most[x] === n) {
        out[y * w + x] = 255
        continue
      }
      let v = 0
      for (let j = 0; j < n; j++) v += rows[at[j] + x] * k[j]
      out[y * w + x] = Math.floor((v + 32768) / 65536)
    }
    count(y - r, -1)
  }
  return out
}

/** weights in 256ths that still add up to 256 */
function fixed(w: number[]) {
  const n = w.length, r = n >> 1, out = new Array<number>(n)
  let err = 0, sum = 0
  for (let i = 0; i < r; i++) {
    const want = w[i] * 256 + err, v = Math.round(want)
    err = want - v
    out[i] = out[n - 1 - i] = v
    sum += v
  }
  out[r] = 256 - 2 * sum
  return out
}
