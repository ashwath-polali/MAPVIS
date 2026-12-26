// the same random numbers numpy gives for the same seed

const TWO32 = 4294967296
const M0 = 0x9fccf645, M1 = 0x4385df64, M2 = 0x1fc65da4, M3 = 0x2360ed05

function high(a: number, b: number) {
  const al = a & 0xffff, ah = a >>> 16, bl = b & 0xffff, bh = b >>> 16
  const lh = al * bh
  const mid = ah * bl + ((al * bl) >>> 16) + (lh & 0xffff)
  return (ah * bh + (lh >>> 16) + Math.floor(mid / 65536)) >>> 0
}
const low = (a: number, b: number) => Math.imul(a, b) >>> 0

function pool(seed: number) {
  let k = 0x43b0d7e5
  const hash = (v: number) => {
    v = (v ^ k) >>> 0
    k = low(k, 0x931e8875)
    v = low(v, k)
    return (v ^ (v >>> 16)) >>> 0
  }
  const p = [hash(seed), hash(0), hash(0), hash(0)]
  for (let a = 0; a < 4; a++)
    for (let b = 0; b < 4; b++)
      if (a !== b) {
        const r = (low(0xca01f9dd, p[b]) - low(0x4973f715, hash(p[a]))) >>> 0
        p[b] = (r ^ (r >>> 16)) >>> 0
      }
  return p
}

function words(seed: number) {
  const p = pool(seed)
  let k = 0x8b51f9dd
  return Array.from({ length: 8 }, (_, i) => {
    let v = (p[i % 4] ^ k) >>> 0
    k = low(k, 0x58f38ded)
    v = low(v, k)
    return (v ^ (v >>> 16)) >>> 0
  })
}

const R = 3.6541528853610088
const KI = new Float64Array(256), WI = new Float64Array(256), FI = new Float64Array(256)
{
  const m = 2 ** 52, v = 0.004928673233974658
  let dn = R, tn = R
  const f = (x: number) => Math.exp(-0.5 * x * x), q = v / f(dn)
  KI[0] = Math.floor((dn / q) * m)
  WI[0] = q / m
  WI[255] = dn / m
  FI[0] = 1
  FI[255] = f(dn)
  for (let i = 254; i > 0; i--) {
    dn = Math.sqrt(-2 * Math.log(v / dn + f(dn)))
    KI[i + 1] = Math.floor((dn / tn) * m)
    tn = dn
    FI[i] = f(dn)
    WI[i] = dn / m
  }
}

export type DiceState = readonly [number, number, number, number, number, number]

export class Dice {
  private s0 = 0
  private s1 = 0
  private s2 = 0
  private s3 = 0
  private i0: number
  private i1: number
  private i2: number
  private i3: number
  private kept = -1
  private lo = 0
  private hi = 0

  constructor(seed: number) {
    const w = words(seed)
    const [a0, a1, a2, a3] = [w[2], w[3], w[0], w[1]]
    const [c0, c1, c2, c3] = [w[6], w[7], w[4], w[5]]
    this.i0 = ((c0 << 1) | 1) >>> 0
    this.i1 = ((c1 << 1) | (c0 >>> 31)) >>> 0
    this.i2 = ((c2 << 1) | (c1 >>> 31)) >>> 0
    this.i3 = ((c3 << 1) | (c2 >>> 31)) >>> 0
    this.step()
    let t = this.s0 + a0
    this.s0 = t >>> 0
    t = this.s1 + a1 + (t >= TWO32 ? 1 : 0)
    this.s1 = t >>> 0
    t = this.s2 + a2 + (t >= TWO32 ? 1 : 0)
    this.s2 = t >>> 0
    t = this.s3 + a3 + (t >= TWO32 ? 1 : 0)
    this.s3 = t >>> 0
    this.step()
  }

  get state(): DiceState {
    return [this.s0, this.s1, this.s2, this.s3, this.kept, 0]
  }

  set state(s: DiceState) {
    ;[this.s0, this.s1, this.s2, this.s3, this.kept] = s
  }

  private step() {
    const { s0, s1, s2, s3 } = this
    let t = low(s0, M0) + this.i0
    this.s0 = t >>> 0
    t = high(s0, M0) + low(s0, M1) + low(s1, M0) + this.i1 + Math.floor(t / TWO32)
    this.s1 = t >>> 0
    t = high(s0, M1) + high(s1, M0) + low(s0, M2) + low(s1, M1) + low(s2, M0) + this.i2 + Math.floor(t / TWO32)
    this.s2 = t >>> 0
    t = high(s0, M2) + high(s1, M1) + high(s2, M0) + low(s0, M3) + low(s1, M2) + low(s2, M1) + low(s3, M0) + this.i3 + Math.floor(t / TWO32)
    this.s3 = t >>> 0
  }

  private next() {
    this.step()
    let lo = this.s0 ^ this.s2, hi = this.s1 ^ this.s3
    const r = this.s3 >>> 26
    if (r & 32) [lo, hi] = [hi, lo]
    const k = r & 31
    this.lo = (k ? (lo >>> k) | (hi << (32 - k)) : lo) >>> 0
    this.hi = (k ? (hi >>> k) | (lo << (32 - k)) : hi) >>> 0
  }

  private half() {
    if (this.kept >= 0) {
      const v = this.kept
      this.kept = -1
      return v
    }
    this.next()
    this.kept = this.hi
    return this.lo
  }

  random() {
    this.next()
    return (this.hi * 2097152 + (this.lo >>> 11)) / 9007199254740992
  }

  uniform(a: number, b: number) {
    return a + (b - a) * this.random()
  }

  uniforms(a: number, b: number, n: number) {
    return Array.from({ length: n }, () => this.uniform(a, b))
  }

  /** whole numbers from a up to b, without b */
  integer(a: number, b: number) {
    const n = b - a
    if (n <= 1) return a
    let v = this.half(), left = low(v, n)
    if (left < n) {
      const least = (TWO32 - n) % n
      while (left < least) {
        v = this.half()
        left = low(v, n)
      }
    }
    return a + high(v, n)
  }

  floats(n: number) {
    const out = new Float32Array(n)
    for (let i = 0; i < n; i++) out[i] = (this.half() >>> 8) / 16777216
    return out
  }

  normal(): number {
    for (;;) {
      this.next()
      const at = this.lo & 0xff
      const minus = (this.lo >>> 8) & 1
      const bits = (this.hi % 0x20000000) * 8388608 + (this.lo >>> 9)
      const x = (minus ? -1 : 1) * bits * WI[at]
      if (bits < KI[at]) return x
      if (at === 0) {
        const down = Math.floor(bits / 256) % 2
        for (;;) {
          const xx = -Math.log1p(-this.random()) / R, yy = -Math.log1p(-this.random())
          if (yy + yy > xx * xx) return down ? -(R + xx) : R + xx
        }
      }
      if ((FI[at - 1] - FI[at]) * this.random() + FI[at] < Math.exp(-0.5 * x * x)) return x
    }
  }
}
