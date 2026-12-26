import { leans } from './lean.ts'
import { through } from '../holes.ts'
import type { Drawing } from '../drawing.ts'
import type { Piece } from '../pieces.ts'
import { Mask, fillPoly } from '../draw/fill.ts'
import type { Pt } from '../draw/lines.ts'
import { even, inside } from '../draw/lines.ts'
import { LIP, WALK, WET } from '../draw/sheet.ts'
import type { Rect } from '../draw/space.ts'
import { PAPER, SIDE, STEP, TOP, atX, atY, both, under } from '../draw/space.ts'
import { NATURAL } from '../plan.ts'

/** floor of one height, or one set of stairs, a bridge or a dock */
export interface Level { id: number; h: number; name: string; who: number; ends?: [number, number] }

const LOW = ['flowers', 'hedge', 'bush'], THIN = ['lamp', 'lights', 'flag', 'floodlight', 'bunting']
const TALL = 24, HALF = 4

/** the part of the paper with the island on it, and for every pixel of it what he'd walk on and what is in his way */
export class Floors {
  d: Drawing
  r: Rect
  w: number
  h: number
  levels: Level[] = [{ id: 0, h: 0, name: 'nothing', who: 0 }]
  /** the level of every pixel that is floor, with or without something on it */
  bare: Uint8Array
  /** the same without what is in his way or hidden */
  on: Uint8Array
  /** the block that stands on a pixel, or right next to it */
  solid: Int16Array
  /** the pixels that are only right next to a block */
  close: Uint8Array
  /** how high he stands at every pixel, 25 for each step and more than 0. stairs go up a bit with every pixel */
  high: Uint16Array
  private ties = new Set<number>()
  /** how high he stands on things that aren't ground */
  private lifts = new Map<number, number>()

  constructor(d: Drawing) {
    this.d = d
    const r = both(d.bounds, { x0: 0, y0: 0, x1: PAPER.w, y1: PAPER.h })
    this.r = r.x1 > r.x0 ? r : { x0: 0, y0: 0, x1: 1, y1: 1 }
    this.w = this.r.x1 - this.r.x0
    this.h = this.r.y1 - this.r.y0
    this.bare = new Uint8Array(this.w * this.h)
    this.solid = new Int16Array(this.w * this.h)
    this.close = new Uint8Array(this.w * this.h)
    this.ground()
    this.bridgeRims()
    this.joinFloors()
    this.closeGaps()
    this.on = this.bare.slice()
    for (const p of d.pieces) if (!p.b.walk) this.stand(p)
    for (let i = 0; i < this.on.length; i++) if (this.solid[i]) this.on[i] = 0
    this.hide()
    this.high = this.heights()
    this.evened()
  }

  /** the place of a pixel of the paper in here, or -1 */
  at(px: number, py: number) {
    const x = Math.round(px) - this.r.x0, y = Math.round(py) - this.r.y0
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : y * this.w + x
  }

  /** is it the top of a thing. he gets onto a low one with one step */
  private stepped(l: Level) { return this.d.pieces.some((p) => p.who === l.who && !!p.b.walk) || this.d.piers.some((b) => b.who === l.who) }
  /** can he step from one level to another */
  tied(a: number, b: number) { return a === b || this.ties.has(a * 256 + b) }

  /** a small gap between two things he can walk on, or between one and the ground, doesn't stop him. he goes up or down a bit in there */
  private closeGaps() {
    const { bare, w, h, levels, lifts } = this, step = levels.map((l) => l.id > 0 && this.stepped(l)), was = bare.slice(), far = 6
    if (!step.some((v) => v)) return
    let [x0, y0, x1, y1] = [w, h, 0, 0]
    for (let i = 0; i < was.length; i++) if (step[was[i]]) { const x = i % w, y = (i - x) / w; x0 = Math.min(x0, x), x1 = Math.max(x1, x), y0 = Math.min(y0, y), y1 = Math.max(y1, y) }
    const high = (i: number) => lifts.get(i) ?? levels[was[i]].h
    for (let y = Math.max(far, y0 - far); y < Math.min(h - far, y1 + far); y++) for (let x = Math.max(far, x0 - far); x < Math.min(w - far, x1 + far); x++) {
      const i = y * w + x
      if (was[i]) continue
      let best = 99, level = 0, lift = 0
      for (const by of [w, 1, w + 1, w - 1]) {
        let a = 1, b = 1
        while (a <= far && !was[i - a * by]) a++
        if (a > far) continue
        while (b <= far && !was[i + b * by]) b++
        if (b > far || a + b >= best) continue
        const [p, q] = [was[i - a * by], was[i + b * by]]
        if (!step[p] && !step[q]) continue
        const hp = high(i - a * by), hq = high(i + b * by)
        if (Math.abs(hp - hq) > 0.85) continue
        best = a + b
        level = a <= b ? p : q
        lift = hp + ((hq - hp) * a) / (a + b)
      }
      if (level) bare[i] = level, lifts.set(i, lift)
    }
  }

  /** where two things he can walk on lie almost as high, the lower one is a step. so a ramp that ends a little under the planks still brings him up */
  private evened() {
    const { w, h, high, on, levels } = this, thing = levels.map((l) => l.id > 0 && this.stepped(l)), far = 25 * 0.85
    if (!thing.some((v) => v)) return
    const rise = new Map<number, number>()
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      if (!on[i]) continue
      for (const k of [i + 1, i + w, i + 2, i + 2 * w]) {
        if (k >= on.length || !on[k] || on[k] === on[i] || !(thing[on[i]] || thing[on[k]])) continue
        const by = high[k] - high[i]
        if (Math.abs(by) <= 10 || Math.abs(by) > far) continue
        const low = by > 0 ? i : k
        rise.set(low, Math.max(rise.get(low) ?? 0, Math.abs(by)))
      }
    }
    // the step gets lower with every pixel away from it, so he goes up evenly
    let line = [...rise]
    for (let n = 0; n < 8 && line.length; n++) {
      const next = new Map<number, number>()
      for (const [i, by] of line) for (const k of [i - 1, i + 1, i - w, i + w]) {
        if (!on[k] || on[k] !== on[i] || by - 6 <= 0 || (rise.get(k) ?? 0) >= by - 6) continue
        rise.set(k, by - 6)
        next.set(k, by - 6)
      }
      line = [...next]
    }
    for (const [i, by] of rise) high[i] += by
  }

  private heights() {
    const { w, h, r, on, levels } = this, { near } = this.d.ground, out = new Uint16Array(w * h), links = new Map(this.d.joins.map((q) => [q.b.who, q]))
    for (let i = 0; i < on.length; i++) {
      if (!on[i]) continue
      const l = levels[on[i]], q = links.get(l.who)
      let high = l.h
      if (this.lifts.has(i)) high = this.lifts.get(i)!
      if (q) {
        const px = (i % w) + r.x0, py = Math.floor(i / w) + r.y0, a = (px + 0.5 - PAPER.cx) / STEP, down = (py + 0.5 - PAPER.cy) / STEP
        const [x, y] = q.b.from!, [u, v] = q.b.to as Pt, dx = u - x, dy = v - y, long = Math.max(1e-6, dx * dx + dy * dy), up = q.to - q.from
        // on stairs he goes up evenly and not step by step, or the way he looks for would end at a high step
        const first = ((a / 2 - x) * dx - (a / 2 + y) * dy) / long, each = (dx + dy) / 2 / long, flat = 0.5 - up * each
        const k = q.b.kind === 'stairs' && flat > 0.1 ? (down + q.from + up * first) / flat : ((near[py * PAPER.w + px] + down) * 2) / 3
        high = q.from + up * Math.min(1, Math.max(0, first + each * k))
      }
      out[i] = 100 + Math.round(high * 25)
    }
    return out
  }

  private ground() {
    const { near, part, flag, who } = this.d.ground, { r, w, h } = this, found = new Map<string, Level>()
    const links = new Map([...this.d.joins.map((q) => [q.b.who, { b: q.b, ends: [q.from, q.to] }] as const), ...[...this.d.docks, ...this.d.piers].map((b) => [b.who, { b, ends: [NaN, NaN] }] as const)])
    const soft = new Set(this.d.blocks.filter((b) => NATURAL.includes(b.kind)).map((b) => b.who))
    for (let y = 0; y < h; y++) {
      const v = (y + r.y0 + 0.5 - PAPER.cy) / STEP
      for (let x = 0; x < w; x++) {
        const p = (y + r.y0) * PAPER.w + x + r.x0
        if (part[p] !== TOP || !(flag[p] & WALK) || flag[p] & WET || (flag[p] & LIP && !soft.has(who[p]))) continue
        const link = links.get(who[p]), high = near[p] - ((near[p] + v) * 2) / 3, key = link ? `link ${who[p]}` : String(Math.round(high * 4))
        let l = found.get(key)
        if (!l) {
          const b = link?.b ?? this.d.blocks.find((q) => q.who === who[p])
          l = { id: this.levels.length, h: high, name: b?.name ?? 'the beach', who: who[p] }
          if (link) l.ends = Number.isNaN(link.ends[0]) ? [high, high] : [link.ends[0], link.ends[1]]
          found.set(key, l)
          this.levels.push(l)
        }
        this.bare[y * w + x] = l.id
      }
    }
    // the top of a thing that he can walk on is a floor too, also when it goes up like a ramp
    for (const { b, s, who: mine } of this.d.pieces) {
      if (!b.walk || this.levels.length > 250) continue
      const sw = s.x1 - s.x0, sheet = this.d.sheet, l: Level = { id: this.levels.length, h: 0, name: b.name ?? 'thing', who: mine }, tall = (x: number, y: number) => { const k = (y - s.y0) * sw + x - s.x0; if (x < s.x0 || x >= s.x1 || y < s.y0 || y >= s.y1 || !s.part[k]) return NaN; return s.near[k] - ((s.near[k] + (y + 0.5 - PAPER.cy) / STEP) * 2) / 3 }
      let low = Infinity, high = -Infinity
      for (let y = Math.max(s.y0, r.y0); y < Math.min(s.y1, r.y1); y++) for (let x = Math.max(s.x0, r.x0); x < Math.min(s.x1, r.x1); x++) {
        const z = tall(x, y)
        if (Number.isNaN(z) || sheet.who[y * PAPER.w + x] !== mine) continue
        const i = (y - r.y0) * w + x - r.x0
        // the ground behind its side isn't somewhere he can walk
        if (!leans(sheet, y * PAPER.w + x)) { this.bare[i] = 0; continue }
        this.bare[i] = l.id
        this.lifts.set(i, z)
        low = Math.min(low, z)
        high = Math.max(high, z)
      }
      if (high < low) continue
      l.h = high
      l.ends = [low, high]
      this.levels.push(l)
    }
    // stairs can end right on a dock too, so two of those are joined where they have the same height
    const ends = (l: Level) => l.ends ?? [l.h]
    for (const a of this.levels) for (const b of this.levels) if (a.id && b.id && a !== b && (a.ends || b.ends) && ends(a).some((e) => ends(b).some((q) => Math.abs(e - q) < (this.stepped(a) || this.stepped(b) ? 0.85 : 0.3)))) this.ties.add(a.id * 256 + b.id)
  }

  /** the stone rim between some stairs and their floor doesn't stop him */
  private bridgeRims() {
    const { bare, w, h, r } = this, was = bare.slice(), { part } = this.d.ground
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x
        if (was[i] || !part[(y + r.y0) * PAPER.w + x + r.x0]) continue
        let link = 0, floor = 0
        for (let v = Math.max(0, y - 5); v <= Math.min(h - 1, y + 5); v++)
          for (let u = Math.max(0, x - 5), k = v * w + u; u <= Math.min(w - 1, x + 5); u++, k++) {
            const q = was[k]
            if (!q) continue
            if (this.levels[q].ends) link ||= q
            else floor ||= q
          }
        if (link && floor && this.tied(link, floor)) bare[i] = link
      }
  }

  /** the rim between two floors of about the same height doesn't stop him either */
  private joinFloors() {
    const { bare, w, h, r, levels } = this, was = bare.slice(), { part, flag } = this.d.ground
    const floor = (p: number) => part[p] === TOP && (flag[p] & (WALK | WET)) === WALK
    // a step this low shows up to three pixels of its side
    const step = (p: number) => part[p] === SIDE && [1, 2, 3].some((k) => floor(p - k * PAPER.w)) && [1, 2, 3].some((k) => floor(p + k * PAPER.w))
    const first = (i: number, by: number) => was[i + by] || was[i + 2 * by] || was[i + 3 * by] || was[i + 4 * by] || was[i + 5 * by]
    for (let y = 5; y < h - 5; y++)
      for (let x = 5; x < w - 5; x++) {
        const i = y * w + x, p = (y + r.y0) * PAPER.w + x + r.x0
        if (was[i] || !(floor(p) || step(p))) continue
        for (const by of [w, 1, w + 1, w - 1]) {
          const a = levels[first(i, by)], b = levels[first(i, -by)]
          if (!a.id || !b.id || a.ends || b.ends || Math.abs(a.h - b.h) >= 0.3) continue
          bare[i] = a.id
          break
        }
      }
  }

  private stand(p: Piece) {
    if (!p.solid.length || p.who < 0) return
    // a hole that starts at the floor is a door
    const doors = this.d.pieces.filter((h) => h.front && h.z <= p.z + 0.6 && through(h, p)).flatMap((h) => h.open ?? []).filter((q) => q.length > 2)
    const { r, w } = this, put = (x: number, y: number, beside = false) => {
      const i = this.at(x, y)
      if (i < 0 || (beside && this.solid[i])) return
      if (doors.length) { const [a, b] = under(x + 0.5, y + 0.5, p.z); if (doors.some((q) => inside(q, a, b))) return }
      this.close[i] = beside ? 1 : 0
      this.solid[i] = p.who
    }
    for (const q of p.solid) {
      const pts = q.map((a): Pt => [atX(a[0], a[1]), atY(a[0], a[1], p.z)]), x0 = Math.floor(Math.min(...pts.map((a) => a[0]))) - 1, y0 = Math.floor(Math.min(...pts.map((a) => a[1]))) - 1
      const m = new Mask(Math.ceil(Math.max(...pts.map((a) => a[0]))) - x0 + 2, Math.ceil(Math.max(...pts.map((a) => a[1]))) - y0 + 2)
      fillPoly(m, pts.flatMap((a) => [even(a[0]) - x0, even(a[1]) - y0]))
      for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.data[y * m.w + x]) {
        put(x + x0, y + y0)
        for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) put(x + x0 + u, y + y0 + v, true)
      }
    }
    if (LOW.includes(p.b.kind)) for (let y = p.s.y0, i = 0; y < p.s.y1; y++) for (let x = p.s.x0; x < p.s.x1; x++, i++) if (p.s.part[i] && x >= r.x0 && y >= r.y0 && x - r.x0 < w) put(x, y)
  }

  /** floor where nearly all of him would be behind something is no floor */
  private hide() {
    const { r, w, h, on } = this, low = new Int16Array(w * h), { who } = this.d.sheet
    for (const p of this.d.pieces) {
      if (p.who < 0 || THIN.includes(p.b.kind)) continue
      const front = new Float64Array(w).fill(NaN)
      for (const q of p.solid.length ? p.solid : p.over)
        q.forEach((a, i) => {
          const b = q[(i + 1) % q.length], ax = atX(a[0], a[1]) - r.x0, ay = atY(a[0], a[1], p.z) - r.y0, bx = atX(b[0], b[1]) - r.x0, by = atY(b[0], b[1], p.z) - r.y0
          for (let x = Math.max(0, Math.ceil(Math.min(ax, bx))); x <= Math.min(w - 1, Math.max(ax, bx)); x++) {
            const y = Math.abs(bx - ax) < 1e-6 ? Math.max(ay, by) : ay + ((by - ay) * (x - ax)) / (bx - ax)
            if (!(front[x] >= y)) front[x] = y
          }
        })
      let first = front.findIndex((v) => v === v)
      if (first < 0) continue
      const last = front.findLastIndex((v) => v === v)
      for (let x = 0; x < w; x++) if (front[x] !== front[x]) front[x] = x < first ? front[first] : x > last ? front[last] : front[x - 1]
      for (let y = Math.max(p.s.y0, r.y0); y < Math.min(p.s.y1, r.y1); y++)
        for (let x = Math.max(p.s.x0, r.x0); x < Math.min(p.s.x1, r.x1); x++) if (who[y * PAPER.w + x] === p.who) low[(y - r.y0) * w + x - r.x0] = Math.round(front[x - r.x0])
      first = 0
    }
    const cover = new Float64Array(w)
    for (let y = TALL; y < h; y++) {
      let any = false
      for (let x = 0; x < w; x++) {
        let n = 0
        if (this.bare[y * w + x] || this.bare[y * w + Math.min(w - 1, x + HALF)] || this.bare[y * w + Math.max(0, x - HALF)]) {
          any = true
          for (let v = y - TALL; v <= y; v++) if (low[v * w + x] > y) n++
        }
        cover[x] = n / (TALL + 1)
      }
      if (!any) continue
      for (let x = 0; x < w; x++) {
        if (!on[y * w + x]) continue
        let s = 0
        for (let u = -HALF; u <= HALF; u++) s += cover[Math.min(w - 1, Math.max(0, x + u))]
        if (s / (2 * HALF + 1) > 0.7) on[y * w + x] = 0
      }
    }
  }
}
