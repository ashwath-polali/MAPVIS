import { mapvis, Nope, type Spot } from '../../server/client.ts'
import { read, write } from '../blocks/file.ts'
import type { Plan } from '../blocks/plan.ts'
import { brushed, footOf, hidesOf, laidOver, nameFor, swaying, takenOff, type Behind, type Brushed, type Foot } from './behind.ts'
import { beats, boxOf, isOn, rowsOf, sideBy, type Lamp, type Mover, type Side } from './movers.ts'
import { inFront, floorFrom, near as nearest, ramp, smoother, whole as together } from './floors.ts'
import { GROUNDS, Paint, patches, unpatched, type Ground, type Patch, type Shape } from './brush.ts'
import type { AliveJson } from './engine/play.js'
import { rich } from '../paint/rich.ts'
import { standing, standsNow } from '../paint/people.ts'
import { askEarly, type Asked, type Early } from './early.ts'
import { further } from './further.ts'
import { GRAY, grayPic, STANDS } from './gray.ts'
import { standIn, whoStands } from './standin.ts'
import { jobs, looksAt, rang, type Busy, type Held, type Job } from './going.tsx'
import { named, quick, without, wordFor, type Place } from './life.ts'
import { single, small, type On, type Small } from './small.ts'
import { rests } from './news.ts'
import { byLine, called, follow, joined, REACH, stay } from './put.ts'
import { moving } from './plays.ts'
import { keepWork, workOf } from './shelf.ts'
import { paper, Stage, type Pt } from './stage.ts'
import type { Walked, Walks } from './floor.worker.ts'
import type { Ask, Found, Named, Say } from './worker.ts'
import { floorOf, type Fine, type Row, type Stairs } from './wrong.ts'

// everything the Finish page knows about one island: what python found, what somebody changed, and what has to be made again

/** what was made the last time, and out of what. nobody waits for python when it's still true */
type Kept = { painting: string; drawing: string; fix: string; topped?: true; life: string; names: Named[]; off: string[]; found: Found; fine?: Fine[]; gave?: string[]; laid?: Record<string, [number, number]>; moves?: Mover[]; lamps?: Record<string, Lamp>; /** how many of the plates are python's own. the ones after them are what somebody brushed */ plates?: number; /** nobody has painted the ground himself, so it's the one of the drawing */ ground?: 'drawn'; /** which pictures of the host are on the map */ host?: string; /** where on its paper the island lay */ origin?: [number, number] }
type Life = { drop?: string[]; add?: Place[]; change?: Record<string, object> }
type OwnPlan = Plan & { fix?: { walk?: Shape[]; block?: Shape[]; stairs?: Stairs } & Brushed & Record<string, unknown>; life?: Life }
export type Wrong = { why: 'memory' | 'offline' | 'python' | 'build' | 'paint' | 'big'; say: string }
export const STEPS = ['painting', 'floor', 'hides', 'alive'] as const
const CALM = 1_800

const sum = (of: string | Uint8Array) => {
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < of.length; i++) {
    const c = typeof of === 'string' ? of.charCodeAt(i) : of[i]
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  return ((a ^ (b >>> 15)) >>> 0).toString(36) + ((b ^ (a >>> 13)) >>> 0).toString(36)
}
const json = async <T>(b: Blob | null): Promise<T | null> => (b ? (JSON.parse(await b.text()) as T) : null)
const saved = (v: unknown) => `${JSON.stringify(v)}\n`

/** the red of a picture, which is all a plane has */
/** how big the island is, also when nobody is looking at it */
const sizeOf = async (s: { w: number; h: number } | null, pic: Blob) => s ?? createImageBitmap(pic).then(({ width: w, height: h }) => ({ w, h }))
async function dataOf(b: Blob): Promise<ImageData> {
  const pic = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), c = paper(pic.width, pic.height), x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(pic, 0, 0)
  return x.getImageData(0, 0, c.width, c.height)
}
export async function plane(b: Blob): Promise<Uint8Array> {
  const { data, width, height } = await dataOf(b)
  return Uint8Array.from({ length: width * height }, (_, i) => data[i * 4])
}
/** and a plane as a picture, the way the engine writes one */
export async function planePng(v: Uint8Array, w: number, h: number): Promise<Blob> {
  const c = paper(w, h), d = new ImageData(w, h)
  for (let i = 0; i < v.length; i++) d.data.set([v[i], v[i], v[i], 255], i * 4)
  c.getContext('2d')!.putImageData(d, 0, 0)
  return new Promise((ok) => c.toBlob((b) => ok(b!), 'image/png'))
}

/** another painting, and not the same one with something small mended on it. what somebody did to the floor of the old one doesn't fit this one */
async function another(was: Blob, now: Blob): Promise<boolean> {
  const small = async (b: Blob) => { const pic = await createImageBitmap(b), x = paper(96, 96).getContext('2d', { willReadFrequently: true })!; x.drawImage(pic, 0, 0, 96, 96); return x.getImageData(0, 0, 96, 96).data }
  const [a, b] = await Promise.all([small(was), small(now)])
  let on = 0, off = 0
  for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 200) { on++; if ([0, 1, 2].reduce((n, k) => n + Math.abs(a[i + k] - b[i + k]), 0) > 60) off++ }
  return off > on * 0.3
}

/** what python found while nobody looked. the next one who opens the page sees it light up */
const unseen = new Set<string>()
/** what an island is made out of, besides what somebody changed on this page. spots and life belong to the same file and don't change the painting */
const drawnOf = (plan: OwnPlan | null, made: Plan | null) => (plan ? sum(JSON.stringify({ ...(made ?? plan), fix: undefined, life: undefined, spots: undefined })) : '')
let ours: Promise<string> | undefined
/** which python this is. work of an older one starts over */
const version = () => (ours ??= fetch('/py/from.json').then((r) => r.text()).then(sum, () => ''))

type Undo = { walk: Paint; block: Paint; behind: Behind[]; front: Paint; stairs?: Stairs; corners: Stairs; ground: Uint8Array; off: string[]; add: Place[]; levels: Uint8Array | null; moves: Mover[]; lamps: Record<string, Lamp>; own: boolean }

/** one island python works at. the page looks at it, and it goes on when the page is gone */
/** what never moves, whatever it's made of */
const FROZEN = /\b(frozen|ice|icy|iced|frost\w*|snow\w*)\b/i
/** stairs somebody pulled himself. python doesn't know them, so the page makes them */
const OWN = /^by hand \d+$/
/** these lie on the ground, and nobody walks into them */
const FLOORED = ['land', 'hill', 'ledge', 'plaza', 'quay', 'beach', 'path', 'patch', 'line', 'stairs', 'bridge', 'dock', 'pier', 'pool', 'stream']
/** nobody who lights one of them means all of them */
const GROWS = ['tree', 'bush', 'flowers', 'hedge', 'rock', 'fence', 'land', 'hill', 'ledge', 'path', 'patch', 'line', 'beach', 'plaza', 'quay', 'pier', 'bridge', 'dock']

/** the picture an island has right now. one that was made out of an older drawing isn't it any more, and nobody has to wait for the new one */
export async function nowPic(page: Pick<Held, 'file' | 'map'>): Promise<{ pic: Blob | null; plan: Plan | null; origin?: [number, number]; old: boolean; big: boolean }> {
  const { file, map } = page, [text, scene, raw, kept, guide] = await Promise.all([file('plan.json').then((b) => b?.text()), file('map/scene.png'), file('drafts/island.png'), json<Kept>(await file('tool/finish.json')), json<{ origin?: [number, number] }>((await file('drafts/guide.json')) ?? (await file('guide.json')))])
  const plan = text ? (read(text) as OwnPlan) : null, gray = !raw && !!plan?.blocks.length && (!scene || !!map.files[GRAY])
  if (gray && kept?.drawing !== drawnOf(plan, null)) { const g = await grayPic(plan!); return { pic: g.pic, plan, origin: g.guide.origin, old: true, big: !!g.big } }
  if (raw && scene && kept && kept.painting !== sum(new Uint8Array(await raw.arrayBuffer()))) return { pic: raw, plan, origin: guide?.origin, old: true, big: false }
  return { pic: scene ?? raw, plan, origin: guide?.origin, old: !scene, big: false }
}

export class Finish implements Job {
  page: Held
  told: () => void = () => {}
  /** the island on the page, or null while he's somewhere else */
  stage: Stage | null = null
  plan: OwnPlan | null = null
  names: Named[] = []
  off = new Set<string>()
  add: Place[] = []
  walk = new Paint(1, 1)
  block = new Paint(1, 1)
  /** what somebody brushed because Thor walks behind it, and where nothing ever covers him */
  behind: Behind[] = []
  front = new Paint(1, 1)
  /** that brush is down, and this is what it went over so far */
  private sweep: { on: boolean; m: Uint8Array; from: Pt } | null = null
  /** something that sways goes behind him as a whole, until python has cut it along the brush */
  private loose = false
  ground: Uint8Array = new Uint8Array(1)
  mostly: Ground | null = null
  found: Found = { say: [], note: [], narrow: [] }
  /** what somebody has looked at, and it's good the way it is */
  fine: Fine[] = []
  /** where Thor gets off the ship */
  lands: Pt | null = null
  /** what turns, wiggles or goes along a line */
  moves: Mover[] = []
  /** the lamps that don't just stay on */
  lamps: Record<string, Lamp> = {}
  /** somebody has painted the ground himself */
  private own = false
  /** the floor before anybody changed it, and the stairs somebody pulled over it */
  private base: Uint8Array | null = null
  private ramped: Stairs = {}
  busy: Busy | null = null
  wrong: Wrong | null = null
  /** python knows this island now, so a change takes a moment. 'life' is only what moves, and not the floor */
  awake: false | 'life' | 'all' = false
  heap = 0
  took: Record<string, number> = {}
  private full: AliveJson | null = null
  private sheet: Blob | null = null
  private raw: Blob | null = null
  private guide: (NonNullable<Extract<Ask, { do: 'open' }>['guide']> & { edges?: number }) | null = null
  /** what's on the picture. somebody can go on building after the painting, and on it there are plants at the edges that nobody put there */
  private built: Plan['blocks'] | null = null
  private sums = { painting: '', drawing: '' }
  /** nobody has painted him, so it's one of the students */
  private stands = ''
  private worker: Worker | null = null
  /** and the one that walks over the finished floor */
  private legs: Worker | null = null
  private undos: Undo[] = []
  private redos: Undo[] = []
  private island: { extras?: Record<string, unknown> } & Record<string, unknown> = {}
  private timer = 0
  private waits: 'floor' | 'alive' | null = null
  private asked = 0
  private one = new Map<number, string>()
  /** what somebody drew and python hasn't made yet, so it can be seen until then */
  coming = new Map<string, Place>()
  /** the spots python has found already. one of them that isn't there any more was taken away by somebody */
  private gave: string[] = []
  /** where python has put them. one that is still there goes along when python finds a better place for it */
  private laid: Record<string, [number, number]> = {}
  private closed = false
  /** what the drawing knows by itself, long before python is done */
  drawn: Early | null = null
  /** the floor is only the one of the drawing so far. somebody can walk and paint on it, and python's own takes its place */
  guess = false

  /** what python has found and the server doesn't have yet, for somebody who comes back */
  private seen: { picture?: [Blob, boolean]; floor?: [Uint8Array, Pt | undefined]; hides?: [Uint8Array, number[]] } = {}
  private known = false
  private visit = 0

  private constructor(page: Held) { this.page = page }

  /** the one python is still at, or a new one. with another painting or another drawing everything starts over */
  static async of(page: Held): Promise<Finish> {
    const old = jobs.get(page.map.id) as Finish | undefined
    if (old && !old.closed && (await old.fits(page).catch(() => true))) return old
    old?.end()
    return new Finish(page)
  }

  /** the spots want a floor too. so it gets made without anybody looking at it */
  static async quietly(page: Held) {
    const job = await Finish.of(page)
    if (job.stage || job.works || job.known || job.other || !job.builds) return job
    try { await job.look() } catch (e) { console.error(e) }
    if (!job.stage && !job.works) job.end()
    return job
  }
  /** what's saved by now, so nothing somebody just did gets lost */
  hears(page: Held) { this.page = page }

  private async fits({ file, map }: Held) {
    const [text, made, raw] = await Promise.all([file('plan.json').then((b) => b?.text()), json<Plan>(await file('drafts/plan.json')), file('drafts/island.png')]), plan = text ? (read(text) as OwnPlan) : null
    return (raw ? sum(new Uint8Array(await raw.arrayBuffer())) : `gray ${drawnOf(plan, null)}`) === this.sums.painting && drawnOf(plan, raw ? made : null) === this.sums.drawing && Finish.hostOf(map) === this.hosted && sum(JSON.stringify(plan?.fix ?? {})) === this.fixed && sum(JSON.stringify(plan?.life ?? {})) === this.lived
  }

  /** somebody else builds it right now, so python doesn't start here too */
  get other() { const h = this.page.map.hand; return h && !h.mine ? h.nick : '' }
  get builds() { return this.page.map.may.includes('build') }
  get canUndo() { return this.undos.length > 0 }
  get canRedo() { return this.redos.length > 0 }
  /** python has something to do, or will in a moment */
  get works() { return !this.closed && !this.wrong && !!(this.busy || this.due || this.waits || this.legs || this.looks) }

  /** somebody opens the page, or comes back to it */
  async enter(page: Held, told: () => void, host: HTMLElement, sea: HTMLElement, covered: Stage['covered']) {
    const no = ++this.visit, stage = await Stage.open(host, sea)
    if (no !== this.visit || this.closed) return stage.close()
    stage.covered = covered
    ;[this.page, this.told, this.stage] = [page, told, stage]
    try {
      await (this.known ? this.again() : this.look())
    } catch (e) {
      console.error(e)
      // the internet only gets the blame when it's really gone
      this.wrong = { why: (e instanceof Nope && !e.status) || !navigator.onLine ? 'offline' : 'python', say: (e as Error).message }
    }
    this.tell()
  }

  /** he goes somewhere else. python stays as long as it has something to do */
  leave() {
    this.visit++
    this.told = () => {}
    this.stage?.close()
    this.stage = null
    if (!this.works) this.end()
  }

  /** python is still at it, and what it has already comes back on the page */
  private async again() {
    const { picture, floor, hides } = this.seen
    this.island = (await json<any>(await this.page.file('island.json'))) ?? {}
    if (picture) await this.stage?.paint(...picture)
    if (hides || this.byHand) await this.stage?.hides(...this.covers)
    if (floor) this.stage?.floor(...floor, !this.guess && unseen.delete(this.page.map.id))
    if (this.drawn) this.stage?.glows(this.drawn.shines, this.drawn.light)
    await this.show()
  }

  private tell() { this.told(); rang() }

  /** the painting in numbers, so a floor can be looked for in it. a gray island has none */
  private paint: Uint8ClampedArray | null = null
  private async showPicture(png: Blob, sky = false) {
    this.seen.picture = [png, sky]
    this.paint = this.raw ? (await dataOf(png)).data : null
    await this.stage?.paint(png, sky)
  }
  private showFloor(levels: Uint8Array, start: Pt | undefined, reveal: boolean) {
    this.seen.floor = [levels, start ?? this.seen.floor?.[1]]
    if (start) this.lands = start
    if (this.stage) this.stage.floor(levels, start, reveal)
    else if (reveal) unseen.add(this.page.map.id)
  }
  private async showHides(plane: Uint8Array, rows: number[], reveal = false) {
    plane = inFront(plane, this.drawn)
    this.seen.hides = [plane, rows]
    await this.stage?.hides(...this.covers, reveal)
  }
  private get byHand() { return this.behind.length > 0 || this.front.mask.some(Boolean) }
  /** what hides him: python's own, and over it what somebody brushed */
  private get covers(): [Uint8Array, number[]] {
    const { w, h } = this.walk, [plane, rows] = this.seen.hides ?? [new Uint8Array(w * h), []]
    return laidOver(plane, rows, this.behind, this.front.mask, w)
  }
  /** every pixel that hides him right now, and the brush in his hand counts already */
  get covering(): Uint8Array {
    const out = this.covers[0].slice(), s = this.sweep
    if (s) for (let p = 0; p < out.length; p++) if (s.m[p]) out[p] = s.on ? 255 : 0
    return out
  }
  /** the two files the game reads it out of. nothing as long as there's no map */
  private async covered(is?: Blob): Promise<Record<string, Blob>> {
    const [plane, rows] = this.covers, png = await planePng(plane, this.walk.w, this.walk.h), info = await json<Record<string, unknown>>(is ?? (await this.page.file('map/map.json')))
    return info ? { 'map/occluders.png': png, 'map/map.json': new Blob([saved({ ...info, occluders: rows.map((baseline, i) => ({ id: i + 1, baseline })) })], { type: 'application/json' }) } : {}
  }

  /** what is there already, and what still has to be made */
  private async look() {
    const { file } = this.page, s = this.stage, id = this.page.map.id
    let own: any
    const [plan, made, guide, raw, scene, kept, mine, levels, hides, info] = await Promise.all([
      file('plan.json').then((b) => b?.text() ?? null), json<Plan>(await file('drafts/plan.json')), json<any>((await file('drafts/guide.json')) ?? (await file('guide.json'))), file('drafts/island.png'), file('map/scene.png'), json<Kept>(await file('tool/finish.json')), json<any>(await file('island.json')),
      file('map/levels.png'), file('map/occluders.png'), json<any>(await file('map/map.json'))])
    if (this.stage !== s) return
    own = mine
    this.plan = plan ? (read(plan) as OwnPlan) : null
    ;[this.guide, this.raw, this.island] = [guide, raw, own ?? {}]
    // nobody painted it yet, so its drawing is the painting for now
    const gray = !raw && !!this.plan?.blocks.length && (!scene || !!this.page.map.files[GRAY]), drew = gray ? drawnOf(this.plan, null) : ''
    this.gray = gray
    let big = false
    if (gray) { const g = await grayPic(this.plan!); [this.raw, this.guide, big] = [g.pic, g.guide, !!g.big] }
    const drawn = this.plan && (gray ? this.plan : { ...this.plan, ...(made && { blocks: made.blocks, spots: made.spots, edges: made.edges }) })
    this.built = drawn && (this.guide?.edges ? rich(drawn).blocks : drawn.blocks)
    if (this.stage !== s) return
    if (this.plan && this.raw) this.sums = gray ? { painting: `gray ${drew}`, drawing: drew } : { painting: sum(new Uint8Array(await this.raw.arrayBuffer())), drawing: drawnOf(this.plan, made) }
    const may = this.builds && !this.other && !this.rests, at = this.guide?.origin, was = kept?.origin, moved = !!(may && this.raw && at && was && (at[0] !== was[0] || at[1] !== was[1]))
    // a picture from before isn't the island anymore, and its floor doesn't belong on the new one
    const old = moved || (gray ? kept?.drawing !== drew : may && !!this.raw && !!kept && !!this.sums && kept.painting !== this.sums.painting), pic = scene && !old ? scene : this.raw
    if (this.stage !== s) return
    if (!pic) return void (this.wrong = { why: this.plan ? 'paint' : 'build', say: '' })
    await this.showPicture(pic, pic !== scene)
    // nobody can paint it like that, so there's no floor to look for. he sees what sticks out and makes it fit right here
    if (big) { this.stage?.outside(); return void (this.wrong = { why: 'big', say: '' }) }
    if (moved) own = await this.goesAlong(at![0] - was![0], at![1] - was![1], own, kept!, info)
    const { w, h } = await sizeOf(s, pic)
    this.walk = new Paint(w, h, this.plan?.fix?.walk)
    this.block = new Paint(w, h, this.plan?.fix?.block)
    ;[this.behind, this.front] = [brushed(this.plan?.fix, w, h), new Paint(w, h, this.plan?.fix?.front)]
    this.add = this.plan?.life?.add ?? []
    this.ground = unpatched((own?.extras?.patches ?? []) as Patch[], w, h)
    this.mostly = own?.extras?.ground ?? null
    this.hosted = kept?.host ?? Finish.hostOf(this.page.map)
    if (kept) [this.names, this.found, this.fine, this.off, this.gave, this.laid] = [kept.names, kept.found, kept.fine ?? [], new Set(kept.off), kept.gave ?? [], kept.laid ?? {}]
    if (kept) [this.moves, this.lamps, this.topped] = [kept.moves ?? [], kept.lamps ?? {}, !!kept.topped]
    this.own = kept?.ground !== 'drawn' && (this.ground.some(Boolean) || !!this.mostly)
    if (drawn && this.guide?.origin) void this.knows({ plan: { ...drawn, edges: this.plan?.edges } as Plan, w, h, origin: this.guide.origin }, info?.spawn)
    const news = !!(levels && info) && unseen.delete(id)
    if (levels && info?.spawn && !old) {
      const rows: number[] = hides ? (info.occluders ?? []).map((o: { baseline: number }) => o.baseline) : []
      if (rows.length || this.byHand) await this.showHides(...takenOff(rows.length ? await plane(hides!) : new Uint8Array(w * h), rows, kept?.plates ?? rows.length))
      this.showFloor(await plane(levels), { x: info.spawn[0], y: info.spawn[1] }, news)
    }
    const full = await json<AliveJson>((await file('tool/alive.json')) ?? (await file('map/alive.json'))), sheet = await file('map/alive.webp')
    if (full && sheet && !old) {
      ;[this.full, this.sheet] = [full, sheet]
      if (!this.names.length) this.names = named(full)
      await this.show()
      if (news) this.shown = 0
    }
    if (!this.plan || !this.raw) return void this.check()
    if (this.stage !== s) return
    this.known = true
    if (!this.builds || this.other || this.rests) return
    if (scene && !gray && kept?.painting !== this.sums.painting && !kept?.origin && this.plan.fix && (await another(scene, this.raw))) {
      this.plan = { ...this.plan, fix: { ...this.plan.fix, walk: undefined, block: undefined, stairs: undefined } }
      ;[this.walk, this.block, this.behind, this.front, this.fine] = [new Paint(w, h), new Paint(w, h), [], new Paint(w, h), []]
      this.savePlan()
      this.change({ 'plan.json': write(this.plan) })
    }
    // the floor of a map with strokes from before has lost whatever was behind a wall, so python looks at that painting once more
    const lost = !this.topped && (this.walk.mask.includes(1) || this.block.mask.includes(1) || Object.keys(this.pulled).length > 0)
    const same = !!kept && !!levels && !old && !lost && kept.drawing === this.sums.drawing && kept.fix === this.fixed && this.hostIs(kept)
    if (!same) this.run(!levels || old)
    // somebody closed the page before what moves was there. nothing moves on it yet, so it starts right away and says so
    // it's only a job once python has its files, and until then nobody may think there's nothing to do and close it
    else if (!this.full) { if (!(await this.back()) && !this.closed) this.run() }
    // or he changed it somewhere else
    else if (kept.life !== this.lived) this.soon('alive')
    else void this.check()
  }

  /** where Thor walks in the drawing, what shines and what is the same thing twice */
  private async knows(of: Asked, spawn?: [number, number]) {
    const e = await askEarly(of), at = this.page.map.spots.find((q) => q.kind === 'spawn') ?? (spawn && { x: spawn[0], y: spawn[1] }) ?? (e?.start && { x: e.start[0], y: e.start[1] })
    if (!e || this.closed) return
    this.drawn = e
    this.stage?.glows(e.shines, e.light)
    void this.standing(e.spots)
    const mine = this.builds && !this.other && !this.rests
    // the ground is what the floor on Build is made of, until somebody paints it himself
    if (mine && !this.own && e.grounds.length === this.ground.length && e.grounds.some((v, i) => v !== this.ground[i])) { this.ground = e.grounds.slice(); this.saveGround() }
    const hid = this.seen.hides, open = hid && inFront(hid[0], e)
    if (mine && hid && open !== hid[0]) { this.seen.hides = [open!, hid[1]]; this.keep({ 'map/occluders.png': await planePng(this.covers[0], this.walk.w, this.walk.h) }); await this.showHides(open!, hid[1]) }
    if (!this.seen.floor) { this.guess = true; this.showFloor(this.whole(e.levels), at || undefined, false) }
    else if (mine && this.stage?.levels && !this.guess) {
      // a floor from before that python has missed
      const was = this.stage.levels, now = this.whole(was), more = !this.topped && now.some((v, i) => !v !== !was[i])
      if (more) this.stage.levels = now
      if (more || (hid && open !== hid[0])) void this.saveFloor()
    }
    this.tell()
  }
  /** the host and the game are drawn already, so nobody waits for python to see their spots. it only puts them exactly where they belong */
  private async standing(drawn: Early['spots']) {
    const host = await this.hostName(), { map } = this.page
    if (!this.builds || this.other || this.rests || this.closed) return
    this.laid = { ...Object.fromEntries(drawn.map((a) => [a.name, [a.x, a.y] as [number, number]])), ...this.laid }
    const more = drawn.filter((a) => !map.spots.some((p) => p.name === a.name) && !this.gave.includes(a.name)).map((a): Spot => ({ ...a, kind: 'post', r: REACH, ...(a.name === 'host' && { placement: 'host' }) }))
    if (!more.length) return
    this.gave = [...this.gave, ...more.map((a) => a.name)]
    this.change({}, called([...map.spots, ...more], host))
  }
  private async hostName() { return (await json<{ host?: { name?: string } }>(await this.page.file('idea.json')).catch(() => null))?.host?.name?.trim() }
  /** the name of whatever is drawn here, or right next to it */
  private thingAt(x: number, y: number) {
    const { drawn: e } = this, w = this.seen.floor && this.stage ? this.stage.w : this.walk.w
    if (e) for (let r = 0; r < 6; r++) for (const [dx, dy] of [[0, r], [r, 0], [-r, 0], [0, -r]]) { const n = e.names[(e.whose[Math.round(y + dy) * w + Math.round(x + dx)] ?? 0) - 1]; if (n) return n }
    return null
  }
  /** the same spot on every copy of the thing somebody clicked. fifteen torches are one click */
  private twins(p: Omit<Place, 'name'>): Omit<Place, 'name'>[] {
    const { x, y } = p as { x?: number; y?: number }, n = x === undefined || y === undefined ? null : this.thingAt(x, y)
    if (!n || n.at.length < 2 || n.at.length > 40 || GROWS.includes(n.kind) || single(p.kind)) return []
    const far = (a: number[]) => Math.hypot(a[0] - x!, a[1] - y!), own = n.at.reduce((a, b) => (far(b) < far(a) ? b : a)), { w, h } = this.walk
    return n.at.filter((a) => a !== own).map((a) => ({ ...p, x: x! + a[0] - own[0], y: y! + a[1] - own[1] })).filter((q) => q.x > 0 && q.y > 0 && q.x < w && q.y < h && !this.add.some((o) => { const t = o as unknown as { kind: string; x?: number; y?: number }; return t.kind === p.kind && Math.hypot((t.x ?? -99) - q.x, (t.y ?? -99) - q.y) < 5 }))
  }

  /** the painting came, or somebody built on, and the island lies somewhere else on its paper. everything he put there by hand goes along, and gets saved right away */
  private async goesAlong(dx: number, dy: number, own: any, kept: Kept, info: any) {
    const f = further(dx, dy), plan = this.plan!, { map } = this.page, patches = own?.extras?.patches as Patch[] | undefined, dock = own?.extras?.dock as [number, number] | undefined, pier = info?.meta?.pier as [number, number] | undefined
    this.plan = { ...plan, ...(plan.fix && { fix: f.fix(plan.fix) }), ...(plan.life?.add && { life: { ...plan.life, add: f.life(plan.life.add) } }) }
    const next = patches || dock ? { ...own, extras: { ...own.extras, ...(patches && { patches: f.patches(patches) }), ...(dock && { dock: f.p(dock) }) } } : own, old: Kept = { ...kept, origin: this.guide!.origin, fine: kept.fine?.map(([x, y, say]) => [x + dx, y + dy, say]), moves: kept.moves?.map((m) => ({ ...m, at: f.p(m.at), ...(m.line && { line: m.line.map(f.p) }), rows: m.rows.map((v, i) => v + (i % 3 ? dx : dy)) })), laid: Object.fromEntries(Object.entries(kept.laid ?? {}).map(([n, p]) => [n, f.p(p)])) }
    Object.assign(kept, old)
    if (next) this.island = next
    this.change({
      'plan.json': write(this.plan), 'tool/finish.json': saved(old), ...(next !== own && { 'island.json': saved(next) }),
      ...(info && { 'map/map.json': saved({ ...info, ...(info.paths && { paths: info.paths.map((w: { points: [number, number][] }) => ({ ...w, points: w.points.map(f.p) })) }), ...(info.hand && info.spawn && { spawn: f.p(info.spawn) }), ...(pier && { meta: { ...info.meta, pier: f.p(pier) } }) }) }),
    }, f.spots(map.spots))
    return next
  }

  private get fixed() { return sum(JSON.stringify(this.plan?.fix ?? {})) }
  private get lived() { return sum(JSON.stringify(this.plan?.life ?? {})) }

  // ---- python ----

  /** everything from the start. fresh when nothing can be seen of it yet */
  run(fresh = true) {
    this.waits = null
    this.wake(fresh)
    const w = this.worker
    // somebody who starts it twice only gets it once
    this.hosted = Finish.hostOf(this.page.map)
    void Promise.all([this.host(), this.key().then((key) => workOf(this.page.map.id, key))]).then(([host, was]) => { if (this.worker === w) this.ask({ do: 'open', id: this.page.map.slug, plan: this.clean(), guide: this.guide, raw: this.raw!, drawn: null, host, was }) })
    this.tell()
  }
  /** nobody has seen this island move yet, so the page says what it's doing */
  fresh = true

  /** nobody painted it yet, and everything is made out of the drawing */
  gray = false
  /** out of what python makes the floor. what somebody painted on it comes later, so it isn't in here */
  private async key() { return [await version(), this.sums.painting, this.sums.drawing, sum(JSON.stringify((this.plan?.fix as { shift?: object } | undefined)?.shift ?? {}))].join(' ') }

  private wake(fresh: boolean) {
    // it needs 300 MB for one island. another one goes on where it was when somebody opens it again
    for (const j of [...jobs.values()]) if (j !== this) j.end()
    jobs.set(this.page.map.id, this)
    // as long as nothing moves on it, somebody has to read what it's doing
    ;[this.awake, this.fresh, this.busy, this.wrong, this.owes] = [false, fresh || !this.full, { step: 0, part: 0 }, null, 0]
    this.worker?.terminate()
    const w = (this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
    w.onmessage = (e: MessageEvent<Say>) => void this.heard(e.data).catch(console.error)
    w.onerror = () => this.broke({ why: 'memory', say: '' })
  }

  /** only what moves, on an island that was made before. false when something of it isn't there */
  private async back(): Promise<boolean> {
    const { files } = this.page.map, places = await this.page.file('tool/places.json')
    if (!places) return false
    const got: Record<string, Blob> = { 'places.json': places }
    for (const n of Object.keys(files)) if (/^map\//.test(n) && !/alive/.test(n)) got[n] = (await this.page.file(n))!
    if (this.closed) return true
    this.waits = null
    this.wake(false)
    this.busy!.step = 3
    this.ask({ do: 'back', id: this.page.map.slug, plan: this.clean(), files: got })
    this.tell()
    return true
  }

  /** the host as he stands on the island, in the names the engine has for his pictures */
  private async host(): Promise<Record<string, Blob>> {
    const out: Record<string, Blob> = {}, { files } = this.page.map
    this.stands = ''
    for (const n of Object.keys(files)) {
      const still = /^drafts\/host\/([a-z-]+)\.png$/.exec(n), moves = /^drafts\/host\/breathing\/([a-z-]+)-(\d+)\.png$/.exec(n)
      const as = moves ? `host/animations/breathing/${moves[1]}/frame_${moves[2].padStart(3, '0')}.png` : still && !still[1].startsWith('busy') ? `host/rotations/${still[1]}.png` : null, b = as && (await this.page.file(n))
      if (as && b) out[as] = b
    }
    // the people next to him are made the same way, and each of them has a folder of his own
    for (const { placement: id } of standing(this.page.map)) for (const n of Object.keys(files).filter((f) => f.startsWith(`drafts/${id}/`))) {
      const [, way, k] = /\/(?:breathing\/)?((?:north|south|east|west)(?:-(?:east|west))?)(?:-(\d+))?\.png$/.exec(n) ?? [], b = way && (await this.page.file(n))
      if (b) out[`people/${id}/${k ? `animations/breathing/${way}/frame_${k.padStart(3, '0')}` : `rotations/${way}`}.png`] = b
    }
    if (!files['drafts/host/south.png']) {
      const idea = await json<{ host?: { looks?: string } }>(await this.page.file('idea.json')).catch(() => null), who = whoStands(this.page.map.id, idea?.host?.looks), pic = await standIn(who, this.page.file)
      if (pic) [out['host/rotations/south.png'], this.stands] = [pic, who]
    }
    return out
  }
  /** which pictures of him there are now. when they're others than on the map, he has to go onto it again */
  private static hostOf({ files, spots }: Held['map']) { return [['drafts/host/south.png', 'drafts/host/breathing/south-0.png'].map((n) => files[n]?.sha ?? '').join(' ').trim() || 'nobody', standsNow({ files, spots })].join(' ').trim() }
  private hostIs(kept: Kept) {
    const { files } = this.page.map, now = Finish.hostOf(this.page.map)
    // an island from before this was written down only gets a new one when there's none at all
    return kept.host === undefined ? !!files['map/assets/host/south-0.png'] : kept.host === now
  }

  /** the people next to the host, the way python wants them */
  private folk() { const all = standing(this.page.map).map((q) => ({ id: q.placement!, at: [q.x, q.y], label: q.label ?? q.name.replaceAll('_', ' '), r: q.r ?? 22 })); return all.length ? all : undefined }

  private ask(a: Ask) {
    if (a.do !== 'one') this.owes++
    this.worker?.postMessage(a)
  }
  /** the plan for python. the people and things of an island that was finished before are on its map already */
  private clean() { return { ...JSON.parse(JSON.stringify({ ...this.plan, ...(this.built && { blocks: this.built }) })), people: this.folk(), things: undefined, ...(this.plan?.fix?.stairs && { fix: { ...this.plan.fix, stairs: Object.fromEntries(Object.entries(this.plan.fix.stairs).filter(([n]) => !OWN.test(n))), own: this.pulled } }) } as Plan }
  /** the stairs he pulled himself, where python saw none */
  private get pulled(): Stairs { return Object.fromEntries(Object.entries(this.plan?.fix?.stairs ?? {}).filter(([n]) => OWN.test(n))) }
  private broke(wrong: Wrong) {
    this.worker?.terminate()
    this.all = false
    ;[this.worker, this.busy, this.awake, this.wrong, this.owes] = [null, null, false, wrong, 0]
    this.coming.clear()
    this.tell()
    if (!this.stage) this.end()
  }

  private async heard(m: Say) {
    if (this.closed) return
    const { busy } = this
    if (m.is === 'kept') return void this.key().then((key) => keepWork(this.page.map.id, key, m.state))
    if (m.is === 'loading' && busy) busy.part = m.part
    if (m.is === 'python') { this.took.python = m.ms; if (busy) busy.part = 1 }
    if (m.is === 'painting') { await this.showPicture(m.png); if (busy) busy.step = 1 }
    if (m.is === 'floor') {
      this.found_ = m.levels
      // somebody went on painting in the meantime, so what he did stays until it's looked at again
      if (this.waits !== 'floor') { this.guess = false; this.showFloor(this.whole(m.levels), m.spots.spawn && { x: m.spots.spawn[0], y: m.spots.spawn[1] }, this.fresh) }
      if (busy) busy.step = 2
    }
    if (m.is === 'hides') { await this.showHides(m.plane, m.rows, this.fresh); if (busy) busy.step = 3 }
    if (m.is === 'map') {
      this.took[busy ? 'fit' : 'floor'] = m.ms
      this.found = m.found
      this.all = true
      if (this.waits === 'floor') delete m.files['map/levels.png']
      const hides = m.files['map/occluders.png'] && (await plane(m.files['map/occluders.png'])), open = hides && inFront(hides, this.drawn)
      if (this.byHand) Object.assign(m.files, await this.covered(m.files['map/map.json']))
      else if (open && open !== hides) m.files['map/occluders.png'] = await planePng(open, this.walk.w, this.walk.h)
      const { w, h } = this.walk, floor = m.files['map/levels.png'] && (await plane(m.files['map/levels.png'])), now = floor && this.whole(this.found_ ?? floor)
      if (floor && now) {
        this.topped = true
        if (now.some((v, i) => v !== floor[i])) m.files['map/levels.png'] = await planePng(now, w, h)
        // python moves a spot off a pier it doesn't know. he stands there, so it stays where it was drawn
        this.found = { ...this.found, say: this.found.say.filter((q) => { const at = /^he can't stand at (.+) \((-?\d+),(-?\d+)\), so it went/.exec(q), on = at && now[+at[3] * w + +at[2]]; if (on) this.stood[at[1].replace(/[ -]/g, '_')] = [+at[2], +at[3]]; return !on }) }
      }
      // python takes the painted light off the lamps at the very end. what moves was cut out of that painting, and on any other one it stands still
      const scene = m.files['map/scene.png'], was = this.seen.picture?.[0], of = async (b: Blob) => sum(new Uint8Array(await b.arrayBuffer()))
      if (scene && (!was || (await of(scene)) !== (await of(was)))) await this.showPicture(scene)
      await this.gotMap({ ...m.files, 'tool/places.json': new Blob([m.places], { type: 'application/json' }) })
    }
    if (m.is === 'alive') {
      ;[this.took.alive, this.heap] = [m.ms, m.heap]
      const had = new Set(this.names.map((n) => n.name))
      ;[this.full, this.sheet, this.names] = [JSON.parse(m.json), m.sheet, m.names]
      this.names = this.names.filter((n) => n.name)
      // a frozen river lies still until somebody says something else
      for (const n of this.names) { const on = this.thingAt((n.box[0] + n.box[2]) / 2, (n.box[1] + n.box[3]) / 2); if (!had.has(n.name) && !/by-hand/.test(n.name) && (on?.still || FROZEN.test(`${n.name} ${on?.name ?? ''}`))) this.off.add(n.name) }
      this.off = new Set([...this.off].filter((n) => this.names.some((q) => q.name === n)))
      if (!this.waits) this.loose = false
      await this.show(true)
      if (this.waits !== 'alive') for (const p of this.add) { this.coming.delete(p.name); this.stage?.drop(p.name) }
      if (this.fresh && busy) { if (this.stage) this.shown = 0; else unseen.add(this.page.map.id) }
      ;[this.busy, this.awake, this.fresh, this.owes] = [null, this.all ? 'all' : 'life', false, Math.max(0, this.owes - 1)]
      this.keep({ 'map/alive.webp': m.sheet })
      if (this.waits) this.soon(this.waits)
      // the next answer is on its way, and only the last one counts
      else if (!this.due) await this.check()
      if (!this.stage && !this.works) return void this.over()
    }
    if (m.is === 'one') {
      const name = this.one.get(m.no)
      this.one.delete(m.no)
      if (name) this.coming.delete(name)
      if (name && this.add.some((p) => p.name === name)) {
        if (m.many) await this.stage?.add(name, JSON.parse(m.json), m.sheet)
        else this.empty = name
      }
    }
    if (m.is === 'wrong') {
      if (m.why === 'python' && this.awake) {
        console.warn(m.say)
        if (m.of !== 'one') {
          this.owes = Math.max(0, this.owes - 1)
          this.found = { ...this.found, say: [...this.found.say, `python: ${m.say}`] }
          this.keep()
        }
      }
      else this.broke({ why: m.why, say: m.say })
    }
    this.tell()
  }

  /** everything is made and nobody is on this page. it goes to the server right away, and the memory is free again */
  private async over() {
    const { page } = this, { id } = page.map
    this.end()
    await page.save().catch(() => {})
    // he went home meanwhile, so somebody else may build now
    if (!looksAt(id)) await mapvis.dropPencil(id).catch(() => {})
  }
  private all = false
  /** spots python has moved away, and Thor can stand there after all */
  private stood: Record<string, [number, number]> = {}
  /** how many answers python still owes. until the last one is here, what moves isn't the newest */
  private owes = 0
  private get due() { return this.owes > 0 }
  /** it's about to walk over the floor */
  private looks = false
  /** seconds since what moves was found, for the rings that show it. null when nobody has to see it */
  shown: number | null = null
  /** a place that python didn't find anything at */
  empty: string | null = null

  private async gotMap(files: Record<string, Blob>) {
    const { map } = this.page, info = (await json<{ w: number; h: number; anchors?: Spot[]; paths?: unknown[]; spawn: [number, number] }>(files['map/map.json']))!, old = await json<Record<string, unknown>>(await this.page.file('map/map.json')), people = await json<Parameters<typeof follow>[0]>(files['map/assets.json'] ?? null), here = people && stay(people, await json(await this.page.file('map/assets.json')))
    const next = { ...info, anchors: undefined, ...(old?.paths ? { paths: old.paths } : {}), ...(old?.meta ? { meta: { ...(old.meta as object), ...(info as { meta?: object }).meta, /** the ship lies at the dock of the drawing, until somebody pulled it away */ ...((old as { hand?: boolean }).hand && (old.meta as { pier?: Pt }).pier && { pier: (old.meta as { pier?: Pt }).pier }) } } : {}) }
    if (old?.spawn && (old as { hand?: boolean }).hand) Object.assign(next, { spawn: old.spawn, hand: true })
    this.lands = { x: next.spawn[0], y: next.spawn[1] }
    for (const a of info.anchors ?? []) { const at = this.stood[a.name]; if (at) [a.x, a.y] = at }
    const all = info.anchors ?? [], levels = this.waits === 'floor' ? undefined : this.seen.floor?.[0], floor = levels && floorOf(levels, info.w, info.h, next.spawn)
    const host = await this.hostName(), spots = called(joined(map.spots, all, this.laid, this.gave, floor ? floor.gets : undefined), host)
    this.gave = [...new Set([...this.gave, ...all.map((a) => a.name)])]
    this.laid = Object.fromEntries(all.map((a) => [a.name, [a.x, a.y]]))
    if (people && (follow(people, spots) || here)) files['map/assets.json'] = new Blob([byLine(people)], { type: 'application/json' })
    Object.assign(files, await moving((n) => this.page.file(n), map.files, spots, files))
    this.keep({ ...files, 'map/map.json': saved(next), ...(this.gray ? { [GRAY]: saved({ drawing: this.sums.drawing }) } : map.files[GRAY] && { [GRAY]: null }), ...(this.stands ? { [STANDS]: saved({ who: this.stands }) } : map.files[STANDS] && { [STANDS]: null }) }, saved(spots) !== saved(map.spots) ? spots : undefined)
  }

  /** saves what's new, and out of what it was made */
  private keep(files: Record<string, string | Blob | null> = {}, spots?: Spot[]) {
    if (!this.builds) return
    const more: Record<string, string> = {}
    if (this.full && this.names.length) {
      more['tool/alive.json'] = saved(this.full)
      more['map/alive.json'] = saved(this.game())
    }
    this.change({ ...more, 'tool/finish.json': saved(this.kept), ...files }, spots)
  }
  private hosted = ''
  private get kept(): Kept {
    return {
      ...this.sums, fix: this.waits === 'floor' ? 'new' : this.fixed, ...(this.topped && { topped: true as const }), names: this.names, off: [...this.off], found: this.found, ...(this.fine.length && { fine: this.fine }), gave: this.gave, laid: this.laid, ...(this.byHand && this.seen.hides && { plates: this.seen.hides[1].length }), ...(this.moves.length && { moves: this.moves }), ...(Object.keys(this.lamps).length && { lamps: this.lamps }), ...(!this.own && { ground: 'drawn' as const }), host: this.hosted, ...(this.guide?.origin && { origin: this.guide.origin }),
      // it's only done when what moves is there too
      life: this.waits || this.busy || this.due ? 'new' : this.lived,
    }
  }
  /** somebody or python has changed this island since it was opened */
  private changed = false
  private change(files: Record<string, string | Blob | null>, spots?: Spot[]) {
    this.changed = true
    this.page.change(files, spots)
  }

  /** one that's in the game stays exactly like that when somebody only looks at it */
  private get rests() { return !this.changed && rests(this.page.map) }

  /** he walks over the finished floor with the walking of the game, all by himself, and the list says where something isn't right */
  private async check() {
    if (!this.builds || this.other || this.rests) return
    this.looks = true
    try { await this.walkOver() } finally { this.looks = false }
    this.tell()
  }
  private async walkOver() {
    const [info, scene, levels, hides] = await Promise.all(['map.json', 'scene.png', 'levels.png', 'occluders.png'].map((n) => this.page.file(`map/${n}`)))
    if (!info || !scene || !levels || this.closed) return
    const of = (await Promise.all([levels, hides].map(async (b) => (b ? sum(new Uint8Array(await b.arrayBuffer())) : '')))).join(' ')
    if (this.found.walk?.of === of) return
    this.legs?.terminate()
    const w = (this.legs = new Worker(new URL('./floor.worker.ts', import.meta.url), { type: 'module' }))
    const done = (got?: Walked) => {
      w.terminate()
      if (this.legs !== w) return
      this.legs = null
      if (got) {
        const at = (l: Walked['wrong']) => l.map((p): [number, number, string] => [p.x, p.y, p.say])
        this.took.walk = got.ms
        this.found = { ...this.found, walk: { of, wrong: at(got.wrong), look: at(got.look) } }
        // an island that lies there with its yes stays exactly like that when somebody only looks at it
        if (this.changed || !this.page.map.reviews.some((r) => r.what === 'game' && r.still)) this.change({ 'tool/finish.json': saved(this.kept) })
      }
      this.tell()
      if (!this.stage && !this.works) void this.over()
    }
    w.onmessage = ({ data }: MessageEvent<Walked>) => { if (data.broke) console.error(data.broke); done(data.broke ? undefined : data) }
    w.onerror = (e) => { console.warn(e.message); done() }
    w.postMessage({ 'map.json': info, 'scene.png': scene, 'levels.png': levels, ...(hides && { 'occluders.png': hides }) } satisfies Walks)
  }
  /** what it said about this spot isn't true any more, because somebody has painted there */
  private forget(at: Pt, r: number) {
    const { walk } = this.found, stay = ([x, y]: [number, number, string]) => Math.hypot(x - at.x, y - at.y) > r + 5
    if (walk && ![...walk.wrong, ...walk.look].every(stay)) this.found = { ...this.found, walk: { of: '', wrong: walk.wrong.filter(stay), look: walk.look.filter(stay) } }
  }

  private savePlan() {
    if (!this.plan) return
    const { plan } = this, life: Life = { ...plan.life, add: this.add }, fix: NonNullable<OwnPlan['fix']> = { ...plan.fix, walk: this.walk.list(), block: this.block.list(), hide: hidesOf(plan.fix?.hide, this.behind, this.walk.w, this.walk.h), front: this.front.list() }
    if (!life.add?.length) delete life.add
    if (!fix.walk?.length) delete fix.walk
    if (!fix.block?.length) delete fix.block
    if (!fix.hide?.length) delete fix.hide
    if (!fix.front?.length) delete fix.front
    if (!fix.stairs) delete fix.stairs
    this.plan = { ...plan, fix, life }
    if (!Object.keys(fix).length) delete this.plan.fix
    if (!Object.keys(life).length) delete this.plan.life
  }

  /** python makes it exact when nobody has changed anything for a moment */
  private soon(what: 'floor' | 'alive') {
    this.waits = this.waits === 'floor' || what === 'floor' ? 'floor' : 'alive'
    clearTimeout(this.timer)
    jobs.set(this.page.map.id, this)
    this.timer = window.setTimeout(() => {
      if (this.closed || !this.waits || this.busy) return
      if (!this.raw || !this.plan) return void (this.waits = null)
      const now = this.waits
      if (now === 'floor' ? this.awake === 'all' : this.awake) {
        this.waits = null
        // what sways is cut along what hides him, so python needs the newest of that
        if (now === 'alive' && this.loose) return void this.covered().then((files) => this.ask({ do: 'life', plan: this.clean(), files }))
        return this.ask({ do: now === 'floor' ? 'floor' : 'life', plan: this.clean() })
      }
      if (now === 'floor') return this.run(false)
      void this.back().then((ok) => ok || this.run(false))
    }, CALM)
  }

  // ---- what somebody changes ----

  /** everything somebody can change, the way it is right now */
  private asIs(): Undo {
    const { walk, block, behind, front, ground, off, add, stage, moves, lamps, own } = this
    return { walk: walk.copy(), block: block.copy(), behind, front: front.copy(), stairs: this.plan?.fix?.stairs, corners: this.stairs, ground: ground.slice(), off: [...off], add: [...add], levels: stage?.levels?.slice() ?? null, moves, lamps, own }
  }
  private step() {
    this.undos.push(this.asIs())
    this.redos = []
    if (this.undos.length > 25) this.undos.shift()
  }

  undo() { this.jump(this.undos, this.redos) }
  redo() { this.jump(this.redos, this.undos) }
  private jump(from: Undo[], to: Undo[]) {
    const s = this.stage, u = s && from.pop()
    if (!u || !s) return
    to.push(this.asIs())
    const pulled = u.stairs !== this.plan?.fix?.stairs, moved = u.walk.mask.some((v, i) => v !== this.walk.mask[i]) || u.block.mask.some((v, i) => v !== this.block.mask[i]), other = u.add.length !== this.add.length, hid = u.behind !== this.behind || u.front.mask.some((v, i) => v !== this.front.mask[i])
    if (hid) this.moved(u.behind, u.front)
    for (const p of this.add) if (!u.add.includes(p)) { this.coming.delete(p.name); s.drop(p.name) }
    const ground = u.ground.some((v, i) => v !== this.ground[i])
    ;[this.walk, this.block, this.ground, this.off, this.add, this.moves, this.lamps, this.own] = [u.walk, u.block, u.ground, new Set(u.off), u.add, u.moves, u.lamps, u.own]
    if (ground) this.saveGround()
    // the corners jump back right away. python only says the same a few seconds later
    if (pulled && this.plan) [this.plan, this.found] = [{ ...this.plan, fix: { ...this.plan.fix, stairs: u.stairs } }, { ...this.found, stairs: u.corners }]
    this.savePlan()
    if ((moved || pulled) && u.levels) { s.levels = u.levels; void this.saveFloor() }
    else { void this.show(); this.save() }
    if (hid) void this.saveHides()
    if (other) this.soon('alive')
    this.tell()
  }

  /** the brush goes down */
  start() { this.step() }

  /** where the stairs and bridges are on the painting. where somebody pulled them counts, also before python has seen it */
  get stairs(): Stairs { const { stairs = {} } = this.found, own = this.plan?.fix?.stairs; return { ...Object.fromEntries(Object.entries(stairs).map(([n, q]) => [n, own?.[n] ?? q])), ...Object.fromEntries(Object.entries(own ?? {}).filter(([n]) => OWN.test(n))) } }
  /** stairs where there were none. gives their name */
  newStairs(q: Stairs[string]): string {
    let n = 1
    while (this.plan?.fix?.stairs?.[`by hand ${n}`]) n++
    this.pull(`by hand ${n}`, q)
    return `by hand ${n}`
  }
  /** somebody has a corner of the stairs in his hand */
  pull(name: string, corners: Stairs[string]) {
    const [x, y] = [0, 1].map((k) => corners.reduce((n, p) => n + p[k], 0) / corners.length)
    this.forget({ x, y }, Math.max(...corners.map((p) => Math.hypot(p[0] - x, p[1] - y))) + 8)
    if (this.plan) this.plan = { ...this.plan, fix: { ...this.plan.fix, stairs: { ...this.plan.fix?.stairs, [name]: corners.map(([x, y]) => [Math.round(x * 2) / 2, Math.round(y * 2) / 2]) } } }
  }
  /** nothing's wrong there. somebody has looked at it, and the game gets looked at once more before it's in */
  good(r: Row) {
    this.fine = [...this.fine, ...(r.marks ?? []).map((m): Fine => [Math.round(m.x), Math.round(m.y), r.say])]
    this.change({ 'tool/finish.json': saved(this.kept) })
    this.tell()
  }

  /** a round spot of floor, wall or ground. it shows right away */
  brush(at: Pt, r: number, with_: 'floor' | 'wall' | 'behind' | 'front' | Ground | 'none') {
    if (with_ === 'behind' || with_ === 'front') return this.sweeps(at, r, with_ === 'behind')
    const { stage: s, walk, block } = this, k = GROUNDS.indexOf(with_ as Ground) + 1
    if (!s?.colors || (!s.levels && (with_ === 'floor' || with_ === 'wall'))) return
    const { w, h, colors } = s, levels = s.levels!
    if (with_ === 'floor' || with_ === 'wall') this.forget(at, r)
    for (let y = Math.max(0, Math.ceil(at.y - r)); y <= Math.min(h - 1, at.y + r); y++)
      for (let x = Math.max(0, Math.ceil(at.x - r)); x <= Math.min(w - 1, at.x + r); x++) {
        const p = y * w + x
        if ((x - at.x) ** 2 + (y - at.y) ** 2 > r * r || colors[p * 4 + 3] < 128) continue
        if (with_ === 'floor') {
          if (!levels[p]) { walk.set(p, true); levels[p] = this.near(x, y) }
          if (block.mask[p]) block.set(p, false)
        } else if (with_ === 'wall') {
          if (walk.mask[p]) walk.set(p, false)
          if (levels[p]) { block.set(p, true); levels[p] = 0 }
        } else this.ground[p] = k
      }
  }

  // ---- what he walks behind ----

  private sweeps(at: Pt, r: number, on: boolean) {
    const { stage: s } = this, { w, h } = this.walk
    if (!s?.colors) return
    this.sweep ??= { on, m: new Uint8Array(w * h), from: at }
    for (let y = Math.max(0, Math.ceil(at.y - r)); y <= Math.min(h - 1, at.y + r); y++) for (let x = Math.max(0, Math.ceil(at.x - r)); x <= Math.min(w - 1, at.x + r); x++) if ((x - at.x) ** 2 + (y - at.y) ** 2 <= r * r && s.colors[(y * w + x) * 4 + 3] > 127) this.sweep.m[y * w + x] = 1
  }
  /** the brush for it went up. it goes on with the thing it started on, and anywhere else it's a new one with a foot of its own */
  private async sweptOver() {
    const { sweep, front } = this, { w, h } = this.walk
    this.sweep = null
    if (sweep && !sweep.m.some(Boolean)) return void this.undos.pop()
    if (sweep) {
      const { on, m, from } = sweep, at = Math.round(from.y) * w + Math.round(from.x), size = m.reduce((n, v) => n + v, 0), next = front.copy()
      let all = this.behind
      for (let p = 0; p < m.length; p++) if (m[p]) { if (!on) next.set(p, true); else if (next.mask[p]) next.set(p, false) }
      if (on) {
        const both = all.map((q) => ({ q, n: m.reduce((n, v, p) => n + (v && q.on[p] ? 1 : 0), 0) })).sort((a, b) => b.n - a.n)[0], old = all.findLast((q) => q.on[at]) ?? (both?.n > size * 0.2 ? both.q : undefined)
        const mask = m.map((v, p) => (v || old?.on[p] ? 1 : 0)), [plane, rows] = laidOver(...(this.seen.hides ?? [new Uint8Array(w * h), []] as [Uint8Array, number[]]), all.filter((q) => q !== old), next.mask, w)
        const foot = footOf(mask, plane, rows, w), piece: Behind = old?.pulled ? { ...old, on: mask, foot: [[foot[0][0], old.foot[0][1]], [foot[1][0], old.foot[1][1]]] } : { name: old?.name ?? nameFor(all), on: mask, foot }
        all = [...all.filter((q) => q !== old), piece]
      } else all = all.flatMap((q) => { if (!q.on.some((v, p) => v && m[p])) return [q]; const left = q.on.map((v, p) => (m[p] ? 0 : v)); return left.reduce((n, v) => n + v, 0) > 11 ? [{ ...q, on: left }] : [] })
      this.moved(all, next)
    }
    this.savePlan()
    await this.saveHides()
    this.tell()
  }
  /** what's his now. when something sways there, python has to cut that again */
  private moved(behind: Behind[], front: Paint) {
    const sways = this.stage?.sways, was = this.covers[0]
    ;[this.behind, this.front] = [behind, front]
    const now = this.covers[0]
    if (sways && now.some((v, p) => sways[p] && v !== was[p])) this.loose = true
  }
  /** he has its foot in his hand. it only ever goes up and down */
  foot(name: string, [a, b]: [number, number][]) {
    this.behind = this.behind.map((q) => (q.name === name ? { ...q, pulled: true as const, foot: [[q.foot[0][0], Math.round(a[1])], [q.foot[1][0], Math.round(b[1])]] as Foot } : q))
  }
  private async saveHides() {
    await this.stage?.hides(...this.covers)
    if (this.loose) { await this.show(); this.soon('alive') }
    else if (!this.waits && !this.busy) { clearTimeout(this.timer); this.timer = window.setTimeout(() => void this.check(), CALM) }
    const files = await this.covered()
    this.keep({ ...(this.plan && { 'plan.json': write(this.plan) }), ...files })
  }

  /** how high the floor next to here is */
  private near(x: number, y: number): number { return nearest(this.stage!.levels!, this.walk.w, this.walk.h, x, y) }

  /** more floor around a spot he hardly fits through, but never over something that stands there */
  wider(at: Pt, r = 11): boolean {
    const { stage: s, walk, block, drawn: e } = this, more: number[] = []
    if (!s?.levels || !s.colors) return false
    const { w, h, levels, colors } = s
    for (let y = Math.max(0, Math.ceil(at.y - r)); y <= Math.min(h - 1, at.y + r); y++) for (let x = Math.max(0, Math.ceil(at.x - r)); x <= Math.min(w - 1, at.x + r); x++) {
      const p = y * w + x, on = e?.names[(e.whose[p] ?? 0) - 1]
      if ((x - at.x) ** 2 + (y - at.y) ** 2 > r * r || colors[p * 4 + 3] < 128 || levels[p] || (on && !GROWS.includes(on.kind))) continue
      more.push(p)
    }
    // something stands there, so more floor doesn't help
    if (!more.length) return false
    this.start()
    this.forget(at, r)
    for (const p of more) {
      if (block.mask[p]) block.set(p, false)
      walk.set(p, true)
      levels[p] = this.near(p % w, Math.floor(p / w))
    }
    this.found = { ...this.found, narrow: this.found.narrow.filter(([x, y]) => Math.hypot(x - at.x, y - at.y) > r), say: this.found.say.map((q) => (/^the way is hardly wide enough/.test(q) ? q.replace(/(\d+),(\d+)/g, (m, x, y) => (Math.hypot(+x - at.x, +y - at.y) > r ? m : '')) : q)) }
    this.tell()
    void this.done('floor')
    return true
  }

  /** what python found in the painting, without anything that somebody painted or pulled */
  private found_: Uint8Array | null = null
  /** the floor of a map gets everything on top only once. after that it's in there, and laying it over again would move something every time the page opens */
  private topped = false
  /** the floor with everything on top of it. it has to start from what was found, and not from a floor that has the strokes already */
  private whole(found: Uint8Array): Uint8Array {
    const { w, h } = this.walk, { levels, bare, ramped } = together(found, w, h, { drawn: this.drawn, paint: this.paint, stairs: this.pulled, walk: this.walk.mask, block: this.block.mask, start: this.lands ?? this.seen.floor?.[1] ?? null })
    ;[this.base, this.ramped] = [bare, ramped]
    return levels
  }
  /** his own stairs go where he has pulled them, and the floor under the old place is back */
  private ramps() {
    const levels = this.stage?.levels, { w, h } = this.walk, own = Object.entries(this.pulled)
    if (!levels || !own.length) return
    for (const [n, q] of own) {
      const old = this.ramped[n]
      if (old === q) continue
      if (old && this.base) { const xs = old.map((p) => p[0]), ys = old.map((p) => p[1]); for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(h - 1, Math.max(...ys)); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= Math.min(w - 1, Math.max(...xs)); x++) levels[y * w + x] = this.base[y * w + x] }
      if (ramp(levels, w, h, q)) this.ramped[n] = q
    }
    for (let p = 0; p < levels.length; p++) if (this.block.mask[p]) levels[p] = 0
  }

  /** one click fills a whole floor up to its edge. false when there's no floor */
  fill(at: Pt, with_: Ground | 'none'): boolean {
    const s = this.stage, all = s?.levels ? floorFrom(s.levels, s.w, s.h, at.x, at.y, this.ground) : []
    for (const p of all) this.ground[p] = GROUNDS.indexOf(with_ as Ground) + 1
    return all.length > 0
  }

  /** what something is that stands here, with its number */
  private stands_(x: number, y: number, far: number): number {
    const e = this.drawn, { w, h } = this.walk
    if (e) for (let r = 0; r <= far; r++) for (const [dx, dy] of [[0, -r], [0, r], [r, 0], [-r, 0], [r, -r], [-r, -r]]) { const a = Math.round(x + dx), b = Math.round(y + dy), n = a >= 0 && b >= 0 && a < w && b < h ? e.whose[b * w + a] : 0; if (n && !FLOORED.includes(e.names[n - 1].kind)) return n }
    return 0
  }
  /** a mark on the island is a button, and this is what it does. false when somebody has to do it by hand */
  mends({ x, y, says }: { x: number; y: number; says: string }): boolean {
    if (/^(Too narrow|A hole)$/.test(says)) return this.wider({ x, y })
    if (/^(Gets stuck|A rough edge)$/.test(says)) return this.smooth({ x, y })
    if (says === 'Floor too?') return this.wider({ x, y }, 15)
    if (/^(No stairs here|Here|Looks wrong)$/.test(says)) { this.wall({ x, y }, 8); return true }
    return false
  }
  private smooth(at: Pt): boolean {
    const { stage: s, drawn: e } = this
    if (!s?.levels || !s.colors) return false
    const { levels, colors, w, h } = s, all = smoother(levels, w, h, at, 16, (p) => { const on = e?.names[(e.whose[p] ?? 0) - 1]; return colors[p * 4 + 3] >= 128 && (!on || GROWS.includes(on.kind)) })
    // when its edge is smooth already, he only needs more room
    if (!all.size) return this.wider(at)
    this.start()
    this.forget(at, 16)
    for (const [p, on] of all) this.put_(p, on)
    this.tell()
    void this.done('floor')
    return true
  }
  private put_(p: number, on: boolean) {
    const { walk, block } = this, levels = this.stage!.levels!, { w } = this.walk
    if (on) { if (block.mask[p]) block.set(p, false); if (!levels[p]) { walk.set(p, true); levels[p] = this.near(p % w, Math.floor(p / w)) } }
    else { if (walk.mask[p]) walk.set(p, false); if (levels[p]) { block.set(p, true); levels[p] = 0 } }
  }
  private wall(at: Pt, r: number, is: (p: number) => boolean = () => true) {
    const { w, h } = this.walk
    this.start()
    this.forget(at, r)
    for (let y = Math.max(0, Math.ceil(at.y - r)); y <= Math.min(h - 1, at.y + r); y++) for (let x = Math.max(0, Math.ceil(at.x - r)); x <= Math.min(w - 1, at.x + r); x++) if ((x - at.x) ** 2 + (y - at.y) ** 2 <= r * r && is(y * w + x)) this.put_(y * w + x, false)
    this.tell()
    void this.done('floor')
  }
  /** he walks around whatever stands there, because its foot is no floor any more */
  around(at: Pt) {
    const e = this.drawn, levels = this.stage?.levels, n = this.stands_(at.x, at.y, 14)
    if (!levels) return
    let on = 0
    if (e && n) for (let p = 0; p < levels.length; p++) if (e.whose[p] === n && levels[p] && Math.hypot((p % this.walk.w) - at.x, Math.floor(p / this.walk.w) - at.y) < 32) on++
    if (e && n && on > 12) this.wall(at, 32, (p) => e.whose[p] === n)
    else this.wall(at, 7)
  }

  /** the brush went up again */
  async done(what: 'floor' | 'ground' | 'behind') {
    if (what === 'behind') return this.sweptOver()
    if (what === 'ground') { this.own = true; this.saveGround(); return this.save() }
    this.ramps()
    this.savePlan()
    await this.saveFloor()
  }

  private async saveFloor() {
    const s = this.stage!, levels = s.levels!
    this.showFloor(levels, undefined, false)
    this.legs?.terminate()
    this.legs = null
    if (this.plan && this.raw) this.soon('floor')
    else { clearTimeout(this.timer); this.timer = window.setTimeout(() => void this.check(), CALM) }
    this.keep({ ...(this.plan && { 'plan.json': write(this.plan) }), ...(!this.guess && { 'map/levels.png': await planePng(levels, s.w, s.h) }) })
  }

  private saveGround() {
    const { w, h } = this.walk, extras: Record<string, unknown> = { ...this.island.extras, patches: patches(this.ground, w, h) }
    if (!(extras.patches as Patch[]).length) delete extras.patches
    if (this.mostly) extras.ground = this.mostly
    this.island = { ...this.island, extras }
    this.change({ 'island.json': saved(this.island) })
  }

  /** what the ground is made of wherever nobody painted anything */
  most(g: Ground) { this.mostly = g; this.own = true; this.saveGround(); this.tell() }

  /** answered is when python has just said what it knows */
  private async show(answered = false) {
    const s = this.stage
    if (s) { s.movers = this.moves; s.beats = beats(this.lit, this.lamps) }
    if (!this.full) return s?.again()
    await s?.life(this.still(without(this.moving, this.names, this.off)), this.sheet)
    // whatever python hasn't heard about yet goes on moving until it has
    if (s && (this.waits === 'alive' || (!answered && this.due))) for (const p of this.add) {
      const now = this.names.some((n) => n.name === p.name) ? null : quick(p, this.full)
      if (now) await s.add(p.name, now, this.sheet)
    }
  }
  /** every lamp that's on, and where it hangs */
  private get lit() { return this.names.filter((n) => n.lights?.length && !this.off.has(n.name)).map((n) => ({ name: n.name, at: [(n.box[0] + n.box[2]) / 2, (n.box[1] + n.box[3]) / 2] as [number, number], of: n.lights! })) }
  /** python lets boats rock and trees sway. what turns or goes along by hand doesn't do that as well, or there would be two of it */
  private still(j: AliveJson): AliveJson {
    if (!this.moves.length) return j
    const gone = new Set<number>()
    for (const n of this.names) if (n.sways?.length) for (const m of this.moves) {
      const [a, b, c, d] = n.box, [x0, y0, x1, y1] = boxOf(m.rows), over = Math.max(0, Math.min(c, x1) - Math.max(a, x0)) * Math.max(0, Math.min(d, y1) - Math.max(b, y0))
      if (over > (c - a) * (d - b) * 0.6 && over > (x1 - x0) * (y1 - y0) * 0.3) n.sways.forEach((i) => gone.add(i))
    }
    return gone.size ? { ...j, sways: j.sways.filter((_, i) => !gone.has(i)) } : j
  }
  private get moving(): AliveJson { return this.loose ? swaying(this.full!, ...this.covers, this.seen.hides?.[1].length ?? 0, this.front.mask, this.walk.w) : this.full! }
  /** what the game reads: nothing that's off, the lamps with their beat, and whatever turns */
  private game(): AliveJson {
    const full = this.moving, all = beats(this.lit, this.lamps), lights = all.length ? full.lights.map((l, i) => { const b = all.find((q) => q.of.includes(i)); return b ? { ...l, beat: [b.on, b.every, b.from] } : l }) : full.lights
    return { ...this.still(without({ ...full, lights }, this.names, this.off)), ...(this.moves.length && { movers: this.moves }) } as AliveJson
  }

  /** a lamp is on, off, blinks, or they go on one after the other */
  lamp(name: string, how: 'on' | 'off' | Lamp) {
    this.step()
    const { [name]: _, ...rest } = this.lamps
    this.lamps = how === 'on' || how === 'off' ? rest : { ...rest, [name]: how }
    if (how === 'off') this.off.add(name)
    else this.off.delete(name)
    void this.show()
    this.save()
    this.tell()
  }

  // ---- what turns, wiggles and goes along ----

  /** its pixels, for a light around it before somebody clicks */
  thing(p: Pt): { what: string; rows: number[]; side?: Side } | null {
    const e = this.drawn, { w, h } = this.walk, n = this.stands_(p.x, p.y, 2)
    if (!e || !n) return null
    const it = e.names[n - 1], many = it.at.length > 1
    if (many || this.hovers?.n !== n) this.hovers = { n, rows: rowsOf(e.whose, w, h, n, many && e.whose[Math.round(p.y) * w + Math.round(p.x)] === n ? p : null, this.gray ? 0 : 2) }
    return { what: it.name, rows: this.hovers!.rows, side: it.side }
  }
  private hovers: { n: number; rows: number[] } | null = null
  /** the one that already moves here */
  moverAt(p: Pt) { return this.moves.findLast((m) => isOn(m.rows, Math.round(p.x), Math.round(p.y))) }
  lets(p: Pt, does: Mover['does'], line?: [number, number][]): Mover | null {
    const old = this.moverAt(p), it = old ? null : this.thing(p)
    if (!old && !it) return null
    this.step()
    const [x0, y0, x1, y1] = boxOf(old?.rows ?? it!.rows), long = line ? line.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - line[i][0], q[1] - line[i][1]), 0) : 0
    let n = 1
    while (this.moves.some((m) => m.name === `mover ${n}`)) n++
    const every = does === 'goes' ? Math.max(1.5, Math.round(long / 12) / 2) : does === 'turns' ? 6 : 2
    const m: Mover = old ? { ...old, does, every, ...(line && { line }) } : { name: `mover ${n}`, what: it!.what, does, at: [Math.round(x0 + x1) / 2, Math.round(y0 + y1) / 2], side: sideBy(it!.rows) ?? it!.side ?? 'left', every, ...(line && { line }), rows: it!.rows }
    this.moves = [...this.moves.filter((q) => q !== old), m]
    void this.show()
    this.save()
    this.tell()
    return m
  }
  /** another middle, another speed, the other way. live is while somebody still pulls */
  sets(name: string, more: Partial<Mover>, live = false) {
    if (!live) this.step()
    this.moves = this.moves.map((m) => (m.name === name ? { ...m, ...more } : m))
    if (this.stage) this.stage.movers = this.moves
    if (!live) this.save()
    this.tell()
  }
  /** he let go of it */
  keeps() { this.save(); this.tell() }
  stops(name: string) {
    this.step()
    this.moves = this.moves.filter((m) => m.name !== name)
    void this.show()
    this.save()
    this.tell()
  }
  private save() { this.keep(this.plan ? { 'plan.json': write(this.plan) } : {}) }

  /** a tap: it stops, or it goes on again */
  flip(name: string) {
    this.step()
    const own = this.add.find((p) => p.name === name)
    if (own) return this.take(name)
    if (!this.off.delete(name)) this.off.add(name)
    void this.show()
    this.save()
    this.tell()
  }

  /** what somebody put there himself goes away again */
  private take(name: string) {
    this.add = this.add.filter((p) => p.name !== name)
    this.coming.delete(name)
    this.stage?.drop(name)
    const n = this.names.find((q) => q.name === name)
    if (n) { this.off.add(name); void this.show() }
    this.savePlan()
    this.save()
    this.soon('alive')
    this.tell()
  }

  /** what's on the island where somebody clicks, for an animal or for leaves */
  private get on(): On {
    const s = this.stage!, { w, h } = this.walk, { levels } = s, [plane, rows] = this.seen.hides ?? [], is = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h
    return {
      w, h, solid: (x, y) => s.solid({ x, y }), floor: (x, y) => (is(x, y) && levels?.[y * w + x]) || 0, row: (x, y) => (is(x, y) && plane && rows?.[plane[y * w + x] - 1]) || 0,
      trees: this.names.filter((n) => n.sways?.length && wordFor(n.kind) === 'Tree').map((n) => n.box),
    }
  }
  /** the place where his leaves or his snow come down, corner by corner */
  reach(name: string): [number, number][] | null {
    const p = this.add.find((q) => q.name === name), [a, b, c, d] = p?.box ?? [0, 0, 0, 0]
    return p?.over ?? (p?.kind === 'snow' && p.box ? [[a, b], [c, b], [c, d], [a, d]] : null)
  }
  /** a cat, a bird, pigeons, sparks, leaves or snow. from is where he clicked, and to is where he let go */
  puts(way: Small, from: Pt, to: Pt) {
    const p = this.stage && small(way, [from.x, from.y], [to.x, to.y], this.on)
    if (p) return void this.put(p)
    this.empty = way
    this.tell()
  }

  /** something new that moves or glows. it's there at once, and python makes it nicer */
  async put(p: Omit<Place, 'name'>) {
    this.step()
    this.empty = null
    // the game knows one place where it snows
    if (p.kind === 'snow') for (const q of this.add.filter((q) => q.kind === 'snow')) { this.add = this.add.filter((o) => o !== q); this.stage?.drop(q.name); if (this.names.some((n) => n.name === q.name)) { this.off.add(q.name); void this.show() } }
    const all = [p, ...this.twins(p)].map((p) => {
      let n = 1
      while (this.add.some((q) => q.name === `${p.kind}-by-hand-${n}`) || this.names.some((q) => q.name === `${p.kind}-by-hand-${n}`)) n++
      const place: Place = { ...p, name: `${p.kind}-by-hand-${n}` }
      this.add = [...this.add, place]
      return place
    })
    this.savePlan()
    for (const place of all) {
      const now = quick(place, this.full)
      if (!now) this.coming.set(place.name, place)
      if (now) await this.stage?.add(place.name, now, this.sheet)
      else if (this.awake) { const no = ++this.asked; this.one.set(no, place.name); this.ask({ do: 'one', place, no }) }
    }
    this.soon('alive')
    this.save()
    this.tell()
    return all[0]
  }

  /** python stops. what it has so far is in this browser, and it goes on there the next time */
  end() {
    this.closed = true
    clearTimeout(this.timer)
    this.worker?.terminate()
    this.legs?.terminate()
    this.stage?.close()
    ;[this.worker, this.stage] = [null, null]
    if (jobs.get(this.page.map.id) === this) jobs.delete(this.page.map.id)
    rang()
  }
}
