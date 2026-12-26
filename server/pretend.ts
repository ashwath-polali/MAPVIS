import { randomUUID } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { WAYS, type Order } from '../src/paint/orders.ts'
import { rough } from '../src/paint/rough.ts'
import type { Came, Painter } from './painter.ts'
import { pixels, png, type Picture } from './png.ts'

// for a laptop, where nothing gets painted and nothing costs anything. with a folder of paintings we already have it gives back the right one
// for a drawing it knows, and without one it gives back what it got, or a plain picture of the right size

const from64 = (v: any) => Buffer.from(v.base64, 'base64')

/** how much two pictures look the same, from 0 to 1. a drawing that was changed a little is still the same island */
function alike(a: Picture, b: Picture, far = 24): number {
  if (a.w !== b.w || a.h !== b.h) return 0
  let same = 0
  for (let i = 0; i < a.rgba.length; i += 4) if (Math.abs(a.rgba[i] - b.rgba[i]) + Math.abs(a.rgba[i + 1] - b.rgba[i + 1]) + Math.abs(a.rgba[i + 2] - b.rgba[i + 2]) < far) same++
  return same / (a.w * a.h)
}
/** a piece of a painting where what's in the middle of it has other colors, so somebody sees what gets changed for one generation */
function other(b: Buffer): Buffer {
  const p = pixels(b)
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (Math.hypot((x - p.w / 2) / p.w, (y - p.h / 2) / p.h) < 0.24) { const i = (y * p.w + x) * 4; [p.rgba[i], p.rgba[i + 2]] = [p.rgba[i + 2], p.rgba[i]] }
  return png(p)
}
/** a thing that hops, sways or falls over, so somebody sees that it moves. the first picture is the one it starts from */
function hopping(b: Buffer, many: number, ends: 'back' | 'round' | 'away'): Buffer[] {
  const p = pixels(b)
  return Array.from({ length: many + 1 }, (_, n) => {
    const t = n / many, up = ends === 'back' ? Math.round(Math.sin(Math.PI * t) * p.h * 0.12) : 0, lean = ends === 'round' ? Math.sin((2 * Math.PI * n) / 8) * 0.14 : ends === 'away' ? Math.min(1, t * 1.4) * 0.5 : 0, rgba = new Uint8Array(p.rgba.length)
    if (!n) return b
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const sx = x - Math.round((p.h * 0.93 - y) * lean), sy = y + up
      if (sx >= 0 && sx < p.w && sy < p.h) rgba.set(p.rgba.subarray((sy * p.w + sx) * 4, (sy * p.w + sx) * 4 + 4), (y * p.w + x) * 4)
    }
    return png({ ...p, rgba })
  })
}
/** a round thing in one color, with nothing round it or with a darker floor */
function plain(w: number, h: number, n: number, alone = true): Buffer {
  const rgba = new Uint8Array(w * h * 4), color = [[205, 122, 72], [92, 150, 140], [214, 176, 96], [150, 104, 140]][n % 4], r = Math.min(w, h) * 0.36
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const on = Math.hypot(x - w / 2, y - h / 2) < r
    if (on || !alone) rgba.set([...color.map((c) => (on ? c : c >> 1)), 255], (y * w + x) * 4)
  }
  return png({ w, h, rgba })
}

/**
 * painted: a folder with one folder for each island, and in it guide.png and island.png, stage-guide.png and game.png,
 * closer-1.png, closer-2.png and so on when it was painted again from close up,
 * and things, giant/skull, moves/soup_pot-boil, host, breathing/south, busy, face, cover and trophy with pictures in the order they came back
 */
export function pretend(takes = 4000, painted?: string): Painter & { sent: Order[] } {
  const jobs = new Map<string, { at: number; pictures: Buffer[] }>(), sent: Order[] = []
  const folders = painted && existsSync(painted) ? readdirSync(painted).map((f) => path.join(painted, f)) : []
  const all = (...p: string[]) => folders.map((f) => path.join(f, ...p)).filter((f) => existsSync(f)).map((f) => readdirSync(f).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map((n) => readFileSync(path.join(f, n))))[0]
  const drawn = (guide: Buffer, plan: string, picture: string) => {
    const g = pixels(guide), like = (f: string) => { const his = pixels(readFileSync(path.join(f, plan))); return Math.max(alike(g, his), plan === 'guide.png' ? alike(g, rough(his), 48) : 0) }, near = folders.filter((f) => existsSync(path.join(f, plan))).map((f) => [f, like(f)] as const).sort((a, b) => b[1] - a[1])[0]
    return near && near[1] > 0.6 ? readFileSync(path.join(near[0], picture)) : guide
  }
  /** the islands that were painted again from close up: the first painting, and the last of closer-1.png, closer-2.png and so on */
  const twice = folders.flatMap((f) => { const last = readdirSync(f).filter((n) => /^closer-\d+\.png$/.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1); return last && existsSync(path.join(f, 'island.png')) ? [[pixels(readFileSync(path.join(f, 'island.png'))), pixels(readFileSync(path.join(f, last)))] as const] : [] })
  const closer = (piece: Buffer): Buffer => {
    const p = pixels(piece), spots = Array.from({ length: 160 }, (_, i) => [(i * 97) % p.w, (i * 61 + 13) % p.h] as const)
    const like = (q: Picture, x: number, y: number, [a, b]: readonly [number, number]) => { const i = ((y + b) * q.w + x + a) * 4, k = (b * p.w + a) * 4; return Math.abs(q.rgba[i] - p.rgba[k]) + Math.abs(q.rgba[i + 1] - p.rgba[k + 1]) + Math.abs(q.rgba[i + 2] - p.rgba[k + 2]) < 20 }
    let best = { n: 0, x: 0, y: 0, of: null as Picture | null }
    for (const [first, last] of twice) for (let y = 0; y <= first.h - p.h; y += 1) for (let x = 0; x <= first.w - p.w; x += 1) {
      if ((x % 8 && x !== first.w - p.w) || (y % 8 && y !== first.h - p.h)) continue
      const n = spots.reduce((m, s) => m + (like(first, x, y, s) || like(last, x, y, s) ? 1 : 0), 0)
      if (n > best.n) best = { n, x, y, of: last }
    }
    if (best.of && best.n > spots.length * 0.8) { const rgba = new Uint8Array(p.w * p.h * 4); for (let y = 0; y < p.h; y++) rgba.set(best.of.rgba.subarray(((best.y + y) * best.of.w + best.x) * 4, ((best.y + y) * best.of.w + best.x + p.w) * 4), y * p.w * 4); return png({ w: p.w, h: p.h, rgba }) }
    // one that nobody painted yet gets lighter and darker dots, so somebody sees that it's new
    for (let i = 0; i < p.w * p.h; i++) { const [r, g, b] = p.rgba.subarray(i * 4); if (b > r + 90 && b > g + 70) continue; const k = 0.82 + (((Math.imul(i, 2654435761) >>> 16) % 100) / 100) * 0.4; for (const c of [0, 1, 2]) p.rgba[i * 4 + c] = Math.min(255, p.rgba[i * 4 + c] * k) }
    return png(p)
  }
  const picture = ({ route, body: b, part }: Order): Buffer[] => {
    const any = b as Record<string, any>
    if (route === 'generate-image-v2') return [any.image_size.width === 688 ? drawn(from64(any.reference_images[0].image), 'stage-guide.png', 'game.png') : drawn(from64(any.reference_images[0].image), 'guide.png', 'island.png')]
    if (route === 'create-image-pixen') {
      // a big thing has its name in front: big/ship in the folder of paintings, or a plain one
      // a giant thing out of somebody's words is the one in giant/skull whose name is in the words, and every other try is the next one
      if (part === 'giant/1') { const of = folders.flatMap((f) => (existsSync(path.join(f, 'giant')) ? readdirSync(path.join(f, 'giant')) : [])).find((w) => String(any.description).includes(w)), tries = of ? all('giant', of) : undefined; return [tries?.[(any.seed - 21) % tries.length] ?? plain(any.image_size.width, any.image_size.height, 1, true)] }
      const [n, name] = part.split('/').reverse(), had = name ? all('big', name) : all('cover')
      return [had?.[Number(n) - 1] ?? plain(any.image_size.width, any.image_size.height, Number(n), !!any.no_background)]
    }
    if (route === 'edit-image-pixen' && any.seed === undefined) return [other(from64(any.image))]
    // a square of an island from close up is the same piece of the island that was painted like that already
    if (route === 'edit-image-pixen' && String(any.description).startsWith('Paint this piece of an island')) return [String(any.description).includes('Very important') ? other(from64(any.image)) : closer(from64(any.image))]
    if (route === 'edit-image-pixen') return [all('face')?.[Number(part) - 1] ?? from64(any.image)]
    if (route === 'create-1-direction-object') return any.style_images ? all('trophy') ?? Array.from({ length: 16 }, (_, i) => plain(52, 52, i))
      : all('things') ?? Array.from({ length: 64 }, (_, i) => plain(42, 42, i))
    if (route === 'animate-pixminimax') {
      const still = from64(any.first_frame)
      if (part.includes('-') && !WAYS.some((w) => w === part)) return all('moves', part) ?? hopping(still, any.frame_count, any.last_frame ? 'back' : / again and again /.test(any.description) ? 'round' : 'away')
      return (any.frame_count === 24 ? all('busy') : all('breathing', String(any.direction))) ?? Array(any.frame_count + 1).fill(still)
    }
    return all('host') ?? Array.from({ length: 8 }, (_, i) => plain(80, 80, i))
  }
  return {
    real: false, sent,
    async send(_, order): Promise<Came> {
      sent.push(order)
      const job = randomUUID(), quick = order.route === 'create-image-pixen'
      if (quick) return { state: 'done', pictures: picture(order) }
      jobs.set(job, { at: Date.now() + takes * (order.part === 'style' ? 0.2 : 0.7 + Math.random() * 0.6), pictures: picture(order) })
      return { state: 'painting', job, ...(order.route.startsWith('create-character') && { person: randomUUID() }) }
    },
    async look(_, { job, person }): Promise<Came> {
      const j = jobs.get(job)
      if (!j) return { state: 'lost', say: 'The server was started again in the meantime, so this pretend painting is gone.' }
      return Date.now() < j.at ? { state: 'painting', job, person } : { state: 'done', pictures: j.pictures }
    },
  }
}
