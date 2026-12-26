import { SHADE, WARM } from '../blocks/draw/evening.ts'
import { bright, type Time } from '../ui/bright.ts'
import { sticksOut } from './early.ts'
import { isLit, pose, takenOut, type Beat, type Mover } from './movers.ts'
import { frameAt, type Film } from './plays.ts'
import { Act, Application, Container, Graphics, ImageSource, Plates, Rectangle, Sprite, Texture, canStand, defaultCfg, floorNear, moving, wayTo, type Alive, type AliveJson, type MapSize, type MaskDoc, type Pt } from './engine/play.js'

export type { Pt }
/** how tall Thor is on an island, and where he is on his sheet: eight ways, and in each of them six pictures of a walk and then eight of a run. he covers so much ground in one round of it */
const THOR = 16.2, CELL = { w: 72, h: 78, tall: 67 }, RUN = { first: 6, many: 8, long: 26 }, WAYS = ['1,0', '1,1', '0,1', '-1,1', '-1,0', '-1,-1', '0,-1', '1,-1']
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5, 6, 8], TEAL = [143, 220, 198], RED = [240, 149, 122]

export type Guest = { id: string; pic: HTMLCanvasElement; person: boolean; x: number; y: number; does?: 'cheers' | 'dances' | 'jogs' | 'chats'; /** what it does all day */ film?: Film | null }
/** how tall people are in the pictures of a game, which is what the size of a thing goes by */
const IN_A_GAME = 67, /** how tall people are on an island that wants Thor 27 pixels tall. he's drawn smaller than they are, and that's how the game does it too */ PERSON = 27 * 0.77

export const paper = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h })
const ink = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!
/** where somebody's feet are in his picture, as a share of its height, and how many pixels his hair is above them */
export function bodyOf(c: HTMLCanvasElement) {
  const { width: w, height: h } = c, { data } = ink(c).getImageData(0, 0, w, h), row = (y: number) => data.subarray(y * w * 4, (y + 1) * w * 4).some((v, i) => i % 4 === 3 && v > 100)
  let foot = h, head = 0
  while (foot > 1 && !row(foot - 1)) foot--
  while (head < foot - 1 && !row(head)) head++
  return { foot: foot / h, tall: foot - head }
}
const texture = (c: HTMLCanvasElement | ImageBitmap) => {
  const t = new Texture({ source: new ImageSource({ resource: c }) })
  t.source.scaleMode = 'nearest'
  return t
}
type Visitor = Guest & { t: Texture; /** the pictures of its move, and the strip they're cut out of */ cells: Texture[]; strip?: Film['strip']; foot: number; scale: number; tall: number; act: InstanceType<typeof Act> | null; s: Sprite | null }
/** which picture something that moves all day has right now. while it takes a break it's the still one */
function films(v: Visitor, clock: number) {
  const { film, s } = v
  if (!s || s.destroyed || (!film && !v.strip)) return
  if (film?.strip !== v.strip) {
    s.texture = v.t
    v.cells.forEach((c, i) => c.destroy(!i))
    v.strip = film?.strip
    const w = film ? film.strip.width / film.many : 0, source = film && texture(film.strip).source
    v.cells = source ? Array.from({ length: film.many }, (_, i) => new Texture({ source, frame: new Rectangle(i * w, 0, w, film.strip.height) })) : []
  }
  const n = film ? frameAt(film, clock) : null
  s.texture = n === null ? v.t : v.cells[n]
  s.anchor.set(0.5, n === null ? v.foot : 1)
}

/** an island the way the game shows it: what moves moves, and Thor walks where somebody clicks */
export class Stage {
  zoom = 2
  x = 256
  y = 256
  /** what the panels cover: left, top, right and bottom */
  covered: [number, number, number, number] = [180, 84, 20, 90]
  w = 512
  h = 512
  levels: Uint8Array | null = null
  thor: Pt | null = null
  /** called when the view moved, so the names go along */
  moved = () => {}
  /** every step he takes, for its sound */
  step = (_at: Pt) => {}
  /** every frame, for rings and brushes */
  each = (_dt: number) => {}
  colors: Uint8ClampedArray | null = null
  json: AliveJson | null = null
  private blob: Blob | null = null
  private turn = 0
  readonly host: HTMLElement
  private sea: HTMLElement
  private app = new Application()
  private world = new Container()
  private painting = new Sprite(Texture.EMPTY)
  private halo = new Sprite(Texture.EMPTY)
  private low = new Container()
  private high = new Container()
  /** in the evening every lamp shines a second time, because it's darker around it */
  private shine = new Container({ blendMode: 'add' })
  private things = new Container()
  /** the floor, the brush and everything else that is only here to be seen while somebody works */
  private over = new Sprite(Texture.EMPTY)
  private sheet = paper(512, 512)
  private marks = new Graphics()
  private hero = new Container()
  private body = new Sprite(Texture.EMPTY)
  private frames: Texture[][] = []
  private plates: Plates | null = null
  private alive: Alive | null = null
  private extra = new Map<string, Alive>()
  private mask: { plane: Uint8Array; rows: number[] } | null = null
  /** the pixels of everything that moves by itself. they aren't on the painting any more */
  sways: Uint8Array | null = null
  private visit: Visitor[] = []
  private clock = 0
  private folk: { id: string; t: Texture; x: number; y: number; scale: number; foot: number; tall: number }[] = []
  private bodies = new Map<string, Sprite>()
  private path: Pt[] = []
  private gone = 0
  private way = 2
  /** the light the island is played in, as long as its picture is one by day */
  when?: Time
  private evening = 0
  private show: { t: number; kind: 'floor' | 'hides'; from: Pt } | null = null
  private closed = false
  private k = 2
  /** what turns, wiggles or goes along its line, and the lamps that don't just stay on */
  movers: Mover[] = []
  beats: Beat[] = []
  private turning: { name: string; s: Sprite; x: number; y: number; low: number }[] = []
  private bulbs: { all: Sprite[]; x: number; y: number }[] = []
  private time = 0
  /** a light edge round Thor in the evening, so nobody loses him */
  private rim = new Sprite(Texture.EMPTY)
  private rims: Texture[][] = []
  private pad: Graphics
  private seen = 0
  /** how strong the paint of the floor is shown while nobody uses the brush */
  floorAlpha = 0

  private constructor(host: HTMLElement, sea: HTMLElement) {
    this.host = host
    this.sea = sea
    this.pad = new Graphics().ellipse(0, 0, 4.7, 1.6).fill({ color: 0x1c2036, alpha: 0.36 })
  }

  static async open(host: HTMLElement, sea: HTMLElement): Promise<Stage> {
    const s = new Stage(host, sea), { app } = s
    await app.init({ width: 64, height: 64, backgroundAlpha: 0, antialias: false, preference: 'webgl', autoDensity: false, resolution: 1 })
    host.prepend(app.canvas)
    Object.assign(app.canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', touchAction: 'none' })
    s.things.sortableChildren = true
    s.over.alpha = 0
    s.world.addChild(s.halo, s.painting, s.warm, s.glow, s.low, s.over, s.pad, s.things, s.shine, s.high, s.marks)
    app.stage.addChild(s.world)
    s.pad.alpha = 0
    const thor = new Image()
    thor.src = '/thor.png'
    await thor.decode()
    const all = texture(await createImageBitmap(thor))
    s.frames = WAYS.map((_, r) => Array.from({ length: RUN.first + RUN.many }, (_, i) => new Texture({ source: all.source, frame: new Rectangle(i * CELL.w, r * CELL.h, CELL.w, CELL.h) })))
    // the same pictures one pixel bigger and all in the color of a lamp
    const e = paper(thor.width, thor.height), g = ink(e)
    for (const [x, y] of [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, 2], [2, -2], [-2, -2]]) g.drawImage(thor, x, y)
    g.globalCompositeOperation = 'source-in'
    g.fillStyle = '#ffdfa6'
    g.fillRect(0, 0, e.width, e.height)
    const edge = texture(e)
    s.rims = s.frames.map((row, r) => row.map((_, i) => new Texture({ source: edge.source, frame: new Rectangle(i * CELL.w, r * CELL.h, CELL.w, CELL.h) })))
    for (const b of [s.rim, s.body]) { b.anchor.set(0.5, 74 / 78); b.scale.set(THOR / CELL.tall) }
    s.body.alpha = s.rim.alpha = 0
    s.hero.addChild(s.rim, s.body)
    s.things.addChild(s.hero)
    app.ticker.maxFPS = 60
    app.ticker.add((t) => s.frame(Math.min(0.05, t.deltaMS / 1000)))
    s.size()
    return s
  }

  get dots() { return devicePixelRatio }
  get canvas() { return this.app.canvas }

  size() {
    const w = innerWidth * this.dots, h = innerHeight * this.dots
    // whole pixels first, and then the browser makes all of it a little smaller
    this.k = Math.max(1, Math.ceil(this.zoom))
    this.app.renderer.resize(Math.ceil((w / this.zoom) * this.k), Math.ceil((h / this.zoom) * this.k))
    this.canvas.style.width = this.canvas.style.height = '100%'
    this.look()
  }

  /** puts the world where the view says */
  look() {
    const { k, world } = this, w = this.app.renderer.width, h = this.app.renderer.height
    world.scale.set(k)
    world.position.set(Math.round(w / 2 - this.x * k), Math.round(h / 2 - this.y * k))
    const [x0, y0] = this.toScreen(0, 0)
    this.sea.style.setProperty('--x', `${x0}px`)
    this.sea.style.setProperty('--y', `${y0}px`)
    this.sea.style.setProperty('--z', `${this.zoom / this.dots}`)
    this.moved()
  }

  toScreen(x: number, y: number): [number, number] { return [((x - this.x) * this.zoom) / this.dots + innerWidth / 2, ((y - this.y) * this.zoom) / this.dots + innerHeight / 2] }
  toPaper(sx: number, sy: number): Pt { return { x: ((sx - innerWidth / 2) * this.dots) / this.zoom + this.x, y: ((sy - innerHeight / 2) * this.dots) / this.zoom + this.y } }

  /** the whole island in the part of the window that is free, as big as it goes */
  fit(b = this.box()) {
    const [l, t, r, m] = this.covered.map((v) => v * this.dots), w = innerWidth * this.dots - l - r, h = innerHeight * this.dots - t - m
    this.zoom = Math.max(0.5, Math.min(6, Math.floor(Math.min(w / (b[2] - b[0] + 12), h / (b[3] - b[1] + 12)) * 4) / 4))
    this.x = (b[0] + b[2]) / 2 - (l - r) / 2 / this.zoom
    this.y = (b[1] + b[3]) / 2 - (t - m) / 2 / this.zoom
    this.size()
  }

  zoomAt(sx: number, sy: number, up: boolean) {
    const p = this.toPaper(sx, sy), z = up ? ZOOMS.find((v) => v > this.zoom) : [...ZOOMS].reverse().find((v) => v < this.zoom)
    if (!z) return
    this.x = p.x - ((p.x - this.x) * this.zoom) / z
    this.y = p.y - ((p.y - this.y) * this.zoom) / z
    this.zoom = z
    this.size()
  }

  /** a mouse wheel and two fingers that pinch go closer, and two fingers that slide move the view */
  wheel(e: WheelEvent) {
    e.preventDefault()
    if (!e.ctrlKey && (e.deltaX !== 0 || (e.deltaMode === 0 && Math.abs(e.deltaY) < 40))) return this.pan(-e.deltaX, -e.deltaY)
    this.rolled = Math.sign(this.rolled) === Math.sign(e.deltaY) ? this.rolled + e.deltaY : e.deltaY
    if (Math.abs(this.rolled) < (e.ctrlKey ? 14 : e.deltaMode ? 1 : 40)) return
    this.zoomAt(e.clientX, e.clientY, this.rolled < 0)
    this.rolled = 0
  }
  private rolled = 0

  pan(dx: number, dy: number) {
    this.x = Math.max(-40, Math.min(this.w + 40, this.x - (dx * this.dots) / this.zoom))
    this.y = Math.max(-40, Math.min(this.h + 40, this.y - (dy * this.dots) / this.zoom))
    this.look()
  }

  /** the box round what is painted */
  box(): [number, number, number, number] {
    const { colors: c, w, h } = this
    if (!c) return [0, 0, w, h]
    let x0 = w, y0 = h, x1 = 0, y1 = 0
    for (let y = 0, i = 3; y < h; y++) for (let x = 0; x < w; x++, i += 4) if (c[i]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
    return x1 > x0 ? [x0, y0, x1, y1] : [0, 0, w, h]
  }

  solid(p: Pt) { const { colors: c, w, h } = this, x = Math.round(p.x), y = Math.round(p.y); return !!c && x >= 0 && y >= 0 && x < w && y < h && c[(y * w + x) * 4 + 3] > 127 }

  // ---- what it shows ----

  /** the painting. sky takes off the blue the painter leaves round an island, until python has done it better */
  async paint(blob: Blob, sky = false) {
    const pic = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), first = !this.colors, c = paper(pic.width, pic.height), x = ink(c)
    x.drawImage(pic, 0, 0)
    pic.close()
    if (this.closed) return
    const d = x.getImageData(0, 0, c.width, c.height)
    if (sky) dry(d)
    ;[this.w, this.h, this.colors] = [c.width, c.height, d.data]
    this.sheet = paper(c.width, c.height)
    // what hangs on the island can't be hung up twice
    if (this.json) await this.life(this.json, this.blob)
    else this.repaint()
    this.water()
    if (first) this.fit()
  }

  /** the light water round the island */
  private water() {
    const { w, h, colors } = this, far = 40, c = paper(w + far * 2, h + far * 2), m = paper(w, h), a = ink(m), d = new ImageData(w, h)
    for (let i = 0; i < w * h; i++) if (colors![i * 4 + 3]) d.data.set([150, 222, 208, 255], i * 4)
    a.putImageData(d, 0, 0)
    const g = ink(c)
    g.filter = 'blur(12px)'
    for (const k of [0.4, 0.5]) { g.globalAlpha = k; g.drawImage(m, far, far) }
    g.filter = 'blur(2px)'
    g.globalAlpha = 0.5
    g.drawImage(m, far, far + 2)
    this.swap(this.halo, texture(c))
    this.halo.position.set(-far, -far)
  }

  private swap(s: Sprite, t: Texture) {
    // somebody may have gone to another page in the meantime
    if (this.closed) return t.destroy(true)
    const old = s.texture
    s.texture = t
    if (old !== Texture.EMPTY) old.destroy(true)
  }

  /** something else moves now */
  again() { this.repaint() }

  /** the painting without what moves, in front of it everything he can walk behind, and what moves in between. all of it goes up together */
  private repaint() {
    const { w, h, colors, alive } = this
    if (!colors || this.closed) return
    const bare = alive?.clean(colors, w, h) ?? null, c = paper(w, h), pic = bare?.picture ?? new ImageData(new Uint8ClampedArray(colors), w, h), out = takenOut(pic.data, w, h, this.movers.map((m) => m.rows)), cuts = this.movers.map((m, i) => ({ m, ...out[i] }))
    // what he walks behind is cut out of the picture too, and there it's gone as well
    const gone = cuts.length ? (bare?.gone.slice() ?? new Uint8Array(w * h)) : bare?.gone
    for (const { m } of cuts) for (let i = 0; i < m.rows.length; i += 3) gone!.fill(1, m.rows[i] * w + m.rows[i + 1], m.rows[i] * w + m.rows[i + 2] + 1)
    this.sways = bare?.gone ?? null
    ink(c).putImageData(pic, 0, 0)
    this.swap(this.painting, texture(c))
    this.things.removeChild(this.hero)
    for (const s of this.things.removeChildren()) if (!s.destroyed) s.destroy()
    for (const c of [this.low, this.high]) c.removeChildren()
    this.plates = null
    if (this.mask) {
      const map: MapSize = { w, h, occluders: this.mask.rows.map((baseline, i) => ({ id: i + 1, baseline })) }
      this.plates = new Plates(this.mask.plane, map)
      for (const o of map.occluders!) this.plates.cut(o, this.things, colors, { make: (cv) => texture(cv) }, gone)
    }
    if (alive && bare) {
      alive.hang(this.things, this.plates, 27)
      this.low.addChild(alive.ground)
      this.high.addChild(alive.air)
    }
    this.turning = cuts.filter(({ m }) => m.rows.length).map(({ m, pic: own, box: [x0, y0, x1, y1] }) => {
      const cut = paper(x1 - x0, y1 - y0)
      ink(cut).putImageData(new ImageData(own as Uint8ClampedArray<ArrayBuffer>, x1 - x0, y1 - y0), 0, 0)
      const s = this.things.addChild(new Sprite(texture(cut)))
      return { name: m.name, s, x: x0, y: y0, low: y1 }
    })
    this.spin(0)
    for (const f of this.folk) {
      const s = this.things.addChild(new Sprite(f.t))
      s.anchor.set(0.5, f.foot)
      s.scale.set(f.scale)
      s.position.set(f.x, f.y)
      s.zIndex = f.y
      this.bodies.set(f.id, s)
    }
    this.seat()
    this.things.addChild(this.hero)
    this.lamps()
    this.dark(true)
  }

  private lamps() {
    for (const s of this.shine.removeChildren()) s.destroy()
    this.bulbs = []
    for (const a of [this.alive, ...this.extra.values()])
      for (const g of (a?.ground.children ?? []).filter((c) => c.blendMode === 'add').flatMap((c) => c.children) as Sprite[]) {
        const s = new Sprite(g.texture)
        s.position.set(g.x, g.y)
        this.shine.addChild(s)
        this.bulbs.push({ all: [g, s], x: g.x + g.texture.width / 2, y: g.y + g.texture.height / 2 })
      }
  }

  floor(levels: Uint8Array, start?: Pt, reveal = true) {
    if (this.closed) return
    this.levels = levels
    const doc = this.doc()!, cfg = this.cfg
    this.colorFloor()
    const at = floorNear(this.thor ?? start ?? { x: this.w / 2, y: this.h / 2 }, (x, y) => canStand(doc, cfg, x, y), cfg.yScale, 400)
    if (at) this.thor = at
    this.path = []
    if (reveal && start) this.show = { t: 0, kind: 'floor', from: start }
  }

  /** the people who live here */
  async people(of: { id: string; pic: Blob; x: number; y: number; scale: number }[]) {
    const all = await Promise.all(of.map(async ({ pic, ...more }) => {
      const b = await createImageBitmap(pic), c = paper(b.width, b.height)
      ink(c).drawImage(b, 0, 0)
      const { foot, tall } = bodyOf(c)
      return { ...more, t: texture(c), foot, tall: tall * more.scale }
    }))
    if (this.closed) return
    this.folk = all
    if (this.json) await this.life(this.json, this.blob)
    else this.repaint()
  }

  /** how many pixels of the map somebody's hair is above his feet */
  tall(id?: string) { return this.folk.find((q) => q.id === id)?.tall ?? this.visit.find((q) => q.id === id)?.tall ?? 0 }

  /** who and what python brings to the spots. the map doesn't have them, so they only stand here to be looked at */
  guests(of: Guest[]) {
    if (this.closed) return
    const had = this.visit
    this.visit = of.map((g, i) => {
      const was = had.find((v) => v.id === g.id && v.pic === g.pic && v.does === g.does)
      if (was) return Object.assign(was, { x: g.x, y: g.y, film: g.film })
      const { foot, tall } = bodyOf(g.pic), scale = g.person ? PERSON / tall : PERSON / IN_A_GAME
      return { ...g, t: texture(g.pic), cells: [], foot, scale, tall: tall * scale, act: g.does ? new Act(g.does, i % 2 === 0) : null, s: null }
    })
    for (const v of had) if (!this.visit.includes(v)) { v.s?.destroy(); v.cells.forEach((c, i) => c.destroy(!i)); v.t.destroy(true) }
    this.seat()
  }

  private seat() {
    for (const v of this.visit) {
      if (!v.s || v.s.destroyed) { v.s = this.things.addChild(new Sprite(v.t)); v.s.anchor.set(0.5, v.foot); v.s.scale.set(v.scale) }
      v.s.position.set(v.x, v.y)
      v.s.zIndex = v.y
    }
  }

  /** they cheer, dance, jog and chat in here too. there's only one picture of each, so somebody who dances only turns from one side to the other */
  private act(dt: number) {
    this.clock += dt
    for (const v of this.visit) films(v, this.clock)
    for (const v of this.visit) {
      if (!v.act || !v.s || v.s.destroyed) continue
      const m = v.act.frame(dt, this.clock), up = m.beat === null ? m.up : Math.abs(Math.sin(m.beat * Math.PI * 2)) * 0.07
      v.s.position.set(v.x + m.aside * PERSON, v.y - up * PERSON)
      v.s.scale.set(v.scale * (m.turn < 0 ? -1 : 1), v.scale * (m.low ? 0.96 : 1))
    }
  }

  /** somebody takes one of them along to another place */
  move(id: string, x: number, y: number) {
    const f = this.folk.find((q) => q.id === id), s = this.bodies.get(id)
    if (f) [f.x, f.y] = [x, y]
    if (s && !s.destroyed) { s.position.set(x, y); s.zIndex = y }
  }

  /** a hung up island can't be hung up twice, so what moves is opened again whenever something behind it changes */
  async hides(plane: Uint8Array, rows: number[], reveal = false) {
    if (this.closed) return
    this.mask = rows.length ? { plane, rows } : null
    if (reveal) this.show = { t: 0, kind: 'hides', from: { x: this.w / 2, y: this.h } }
    if (this.json) await this.life(this.json, this.blob)
    else this.repaint()
  }

  /** everything that moves by itself */
  async life(json: AliveJson | null, sheet: Blob | null) {
    const no = ++this.turn, a = json && sheet ? await moving(json, sheet) : null
    if (this.closed || no !== this.turn) return a?.close()
    const old = [this.alive, ...this.extra.values()]
    this.alive = a
    this.json = json
    this.blob = sheet
    this.extra.clear()
    this.repaint()
    for (const e of old) e?.close()
  }

  /** one more thing, right away. everything gets made together later */
  async add(name: string, json: AliveJson, sheet: Blob | null) {
    this.drop(name)
    if (!sheet) return
    const a = await moving(json, sheet, !Object.keys(json.homes ?? {}).length)
    if (this.closed) return a.close()
    a.hang(this.things, this.plates, 27)
    // leaves wait for the next gust of wind, and whoever just put them there wants to see some now
    for (const of of json.loose ?? []) for (let i = 0; i < 9; i++) (a as unknown as { due: { wait: number; of: unknown }[] }).due.push({ wait: 0.15 + i * 0.3, of })
    this.extra.set(name, a)
    this.low.addChild(a.ground)
    this.high.addChild(a.air)
    this.lamps()
    this.dark(true)
  }

  drop(name: string) {
    const a = this.extra.get(name)
    if (!a) return
    this.extra.delete(name)
    this.low.removeChild(a.ground)
    this.high.removeChild(a.air)
    a.close()
    this.lamps()
  }

  // ---- the floor and other paint on top ----

  get cfg() { return { ...defaultCfg(), speed: 66, charH: THOR } }

  doc(): MaskDoc | null {
    const { levels: lvl, w: W, h: H } = this
    if (!lvl) return null
    const inB = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H, idx = (x: number, y: number) => Math.round(y) * W + Math.round(x)
    return { W, H, lvl, hits: new Uint8Array(0), spawn: [0, 0], inB, idx, lvlAt: (x, y) => { const a = Math.round(x), b = Math.round(y); return inB(a, b) ? lvl[b * W + a] : 0 }, markHit: () => {} }
  }

  /** puts something on the sheet that lies over the painting, one rgba for every pixel */
  cover(of: (p: number) => ArrayLike<number> | null, alpha = 1) {
    if (this.closed) return
    const { w, h, sheet } = this, d = new ImageData(w, h)
    for (let i = 0; i < w * h; i++) { const c = of(i); if (c) d.data.set(c, i * 4) }
    ink(sheet).putImageData(d, 0, 0)
    this.fresh()
    this.over.alpha = alpha
  }

  private fresh() { this.swap(this.over, texture(cloned(this.sheet))) }

  /** where he walks. a line round it, so its edge can be seen on anything */
  colorFloor(red?: Uint8Array | null) {
    const { levels: v, w } = this
    if (!v) return
    this.cover((p) => {
      if (red?.[p]) return [...RED, 190]
      if (!v[p]) return null
      const edge = !v[p - 1] || !v[p + 1] || !v[p - w] || !v[p + w], stairs = v[p] % 20 !== 0
      return stairs ? [240, 189, 92, edge ? 255 : (p % w + Math.floor(p / w)) % 3 ? 90 : 190] : [...TEAL, edge ? 255 : 84]
    }, this.floorAlpha)
  }

  set paintAlpha(v: number) { this.floorAlpha = v; if (!this.show) this.over.alpha = v }

  draw(f: (g: Graphics) => void) { this.marks.clear(); f(this.marks) }

  // ---- Thor ----

  /** where he goes. false when there is no floor anywhere near */
  walk(to: Pt): boolean {
    const doc = this.doc()
    if (!doc || !this.thor) return false
    const { pts } = wayTo(doc, this.cfg, this.thor, to, { reach: 3, step: 3 })
    this.path = pts.slice(1)
    return pts.length > 1
  }

  /** a step by the keys */
  private keys = { x: 0, y: 0 }
  push(x: number, y: number) { this.keys = { x, y }; if (x || y) this.path = [] }

  private go(dt: number) {
    const { thor, hero, body, cfg } = this
    if (!thor) return
    const at = { ...thor }
    let left = cfg.speed * 1.3 * dt, dx = 0, dy = 0
    const { x: kx, y: ky } = this.keys
    if (kx || ky) {
      const doc = this.doc()!, l = Math.hypot(kx, ky), nx = thor.x + (kx / l) * left, ny = thor.y + (ky / l) * left * cfg.yScale, on = doc.lvlAt(thor.x, thor.y)
      const ok = (x: number, y: number) => canStand(doc, cfg, x, y) && Math.abs(doc.lvlAt(x, y) - on) <= cfg.near
      if (ok(nx, ny)) [thor.x, thor.y] = [nx, ny]
      else if (ok(nx, thor.y)) thor.x = nx
      else if (ok(thor.x, ny)) thor.y = ny
      dx = kx
      dy = ky
    }
    while (left > 0 && this.path.length) {
      const p = this.path[0], ax = p.x - thor.x, ay = (p.y - thor.y) / cfg.yScale, far = Math.hypot(ax, ay)
      if (far <= left) { thor.x = p.x; thor.y = p.y; this.path.shift(); left -= far; dx = ax; dy = ay; continue }
      thor.x += (ax / far) * left
      thor.y += (ay / far) * left * cfg.yScale
      dx = ax
      dy = ay
      left = 0
    }
    const far = Math.hypot(thor.x - at.x, (thor.y - at.y) / cfg.yScale)
    if (dx || dy) {
      const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)), x = Math.round(Math.cos((a * Math.PI) / 4)), y = Math.round(Math.sin((a * Math.PI) / 4))
      this.way = WAYS.indexOf(`${x},${y}`)
    }
    // the ground he covered picks the picture, so his feet don't slide. each foot comes down once in a round
    const foot = Math.floor((this.gone * 2) / RUN.long)
    this.gone = far ? this.gone + far : 0
    if (far && Math.floor((this.gone * 2) / RUN.long) !== foot) this.step(thor)
    const frame = this.gone ? RUN.first + (Math.floor((this.gone / RUN.long) * RUN.many) % RUN.many) : 0
    body.texture = this.frames[this.way][frame]
    this.rim.texture = this.rims[this.way][frame]
    body.alpha = 1
    hero.position.set(Math.round(thor.x), Math.round(thor.y))
    hero.zIndex = thor.y
    this.pad.position.set(Math.round(thor.x), Math.round(thor.y))
    this.pad.alpha = 1
  }

  get walking() { return this.path.length > 0 || !!(this.keys.x || this.keys.y) }

  // ---- every frame ----

  private frame(dt: number) {
    if (this.closed) return
    const w = this.app.renderer.width / this.k, h = this.app.renderer.height / this.k, view = { x: this.x - w / 2, y: this.y - h / 2, w, h }
    this.go(dt)
    this.spin(dt)
    for (const a of [this.alive, ...this.extra.values()]) a?.frame(dt, view, this.thor, this.walking)
    if (this.thor) this.plates?.frame(dt, this.thor, THOR)
    if (this.show) this.reveal(dt)
    this.act(dt)
    this.each(dt)
    this.dark()
  }

  /** wheels turn, and lamps blink */
  private spin(dt: number) {
    this.time += dt
    for (const q of this.turning) {
      const m = this.movers.find((o) => o.name === q.name)
      if (!m || q.s.destroyed) continue
      const [a, b, c, d, x, y] = pose(m, this.time)
      q.s.pivot.set(m.at[0] - q.x, m.at[1] - q.y)
      q.s.position.set(m.at[0] + x, m.at[1] + y)
      q.s.scale.set(Math.hypot(a, b), Math.hypot(c, d))
      q.s.skew.set(Math.atan2(c, d), Math.atan2(b, a))
      // what lies flat is under everybody's feet, and a cart that comes closer gets in front of him
      q.s.zIndex = m.side === 'flat' ? 0 : q.low + y
    }
    for (const b of this.beats) for (const l of this.bulbs) if (Math.hypot(l.x - b.at[0], l.y - b.at[1]) < 12) for (const s of l.all) if (!s.destroyed) s.visible = isLit(b, this.time)
  }

  /** the floor lights up from the dock on, so everybody sees what was found */
  private reveal(dt: number) {
    const s = this.show!, { w, h, levels, mask } = this, long = s.kind === 'floor' ? 1.5 : 0.9
    s.t += dt
    const k = Math.min(1, s.t / long), far = Math.hypot(w, h) * k
    this.over.alpha = s.t < long ? 1 : Math.max(this.floorAlpha, 1 - (s.t - long) / 0.8)
    if (s.t < long) {
      const c = ink(this.sheet), d = new ImageData(w, h)
      for (let i = 0; i < w * h; i++) {
        const on = s.kind === 'floor' ? levels![i] : mask?.plane[i]
        if (!on) continue
        const off = far - Math.hypot((i % w) - s.from.x, (Math.floor(i / w) - s.from.y) * 1.4)
        if (off > 0) d.data.set([...(s.kind === 'floor' ? TEAL : [240, 189, 92]), off < 26 ? 235 : 105], i * 4)
      }
      c.putImageData(d, 0, 0)
      this.fresh()
    } else if (this.over.alpha <= this.floorAlpha) {
      this.show = null
      if (levels) this.colorFloor()
    }
  }

  /** lava and everything else that shines by itself. in the evening it stays as bright as it is, and lights what's around it */
  private glow = new Sprite(Texture.EMPTY)
  glows(of: Uint8Array, light?: Uint8Array) {
    const { w, h, colors } = this
    if (!this.closed && colors && this.when && light?.length === w * h) this.warms(light, this.when)
    if (this.closed || !colors || of.length !== w * h || !of.some(Boolean)) return
    const d = new ImageData(w, h), c = paper(w, h), g = ink(c), one = paper(w, h)
    for (let i = 0; i < of.length; i++) if (of[i]) d.data.set([colors[i * 4], colors[i * 4 + 1], colors[i * 4 + 2], 255], i * 4)
    ink(one).putImageData(d, 0, 0)
    g.globalAlpha = 0.5
    g.filter = 'blur(7px)'
    g.drawImage(one, 0, 0)
    g.filter = 'none'
    g.globalAlpha = 1
    g.drawImage(one, 0, 0)
    this.swap(this.glow, texture(c))
    this.glow.alpha = this.evening
  }
  /** the warm spots under the lamps. what lies under it is dark already, so together it's the same picture as on Build */
  private warm = new Sprite({ texture: Texture.EMPTY, blendMode: 'add' })
  private warms(light: Uint8Array, time: Time) {
    const { w, h } = this, colors = this.colors!, d = new ImageData(w, h), c = paper(w, h), more = SHADE[time].map((s, k) => (WARM[k] - s / 255) / 255)
    for (let i = 0; i < light.length; i++) if (light[i] && colors[i * 4 + 3] > 127) d.data.set([colors[i * 4] * more[0] * light[i], colors[i * 4 + 1] * more[1] * light[i], colors[i * 4 + 2] * more[2] * light[i], 255], i * 4)
    ink(c).putImageData(d, 0, 0)
    this.swap(this.warm, texture(c))
    this.warm.alpha = this.evening
  }
  /** what sticks out of the paper of a painting gets red */
  outside() {
    const out = sticksOut(this.w, this.h), c = this.colors!
    this.cover((p) => (out(p) && c[p * 4 + 3] > 127 ? [...RED, 170] : null))
  }
  /** nothing lies over the picture any more */
  bare() { this.cover(() => null, 0) }

  private shade: readonly number[] = SHADE.evening
  /** in the evening everything gets darker but the lights */
  private dark(now = false) {
    const to = this.when && !bright.on ? 1 : 0, was = this.evening
    if (this.when) this.shade = SHADE[this.when], this.sea.classList.toggle('night', this.when === 'night')
    if (Math.abs(to - was) > 0.002) this.evening += (to - was) * 0.08
    else if (!now && this.seen++ % 30) return
    const k = this.evening, blue = (much: number) => (k < 0.01 ? 0xffffff : this.shade.reduce((n, s) => (n << 8) | Math.round(255 + (s - 255) * k * much), 0)), tint = blue(1)
    this.painting.tint = this.halo.tint = tint
    // he stands out, also where it's black
    this.body.tint = blue(0.4)
    this.rim.alpha = k * 0.9
    for (const s of this.things.children) if (s !== this.hero) s.tint = tint
    for (const a of [this.alive, ...this.extra.values()]) for (const s of a?.ground.children ?? []) if (s.blendMode !== 'add') s.tint = tint
    this.shine.alpha = k
    this.glow.alpha = this.warm.alpha = k
    this.sea.parentElement!.style.setProperty('--dusk', String(k))
  }

  close() {
    this.closed = true
    this.app.ticker.stop()
    for (const a of [this.alive, ...this.extra.values()]) a?.close()
    this.app.destroy({ removeView: true }, { children: true })
  }
}

const cloned = (c: HTMLCanvasElement) => { const o = paper(c.width, c.height); ink(o).drawImage(c, 0, 0); return o }

/** takes the blue off, from the edge of the paper to the island */
export function dry(d: ImageData) {
  const { width: w, height: h, data: c } = d, blue = (i: number) => c[i * 4 + 2] > 170 && c[i * 4 + 2] > c[i * 4] + 90 && c[i * 4 + 2] > c[i * 4 + 1] + 70
  const line: number[] = [], seen = new Uint8Array(w * h), add = (i: number) => { if (!seen[i] && (blue(i) || !c[i * 4 + 3])) { seen[i] = 1; line.push(i) } }
  for (let x = 0; x < w; x++) { add(x); add((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { add(y * w); add(y * w + w - 1) }
  while (line.length) {
    const i = line.pop()!, x = i % w
    c[i * 4 + 3] = 0
    if (x) add(i - 1)
    if (x < w - 1) add(i + 1)
    if (i >= w) add(i - w)
    if (i < w * (h - 1)) add(i + w)
  }
  // and the same blue where it shines through a crane or a railing
  const all = [0, 0, 0]
  let n = 0
  for (let i = 0; i < w * h; i++) if (seen[i] && blue(i)) { n++; for (let k = 0; k < 3; k++) all[k] += c[i * 4 + k] }
  if (n) for (let i = 0; i < w * h; i++) if (c[i * 4 + 3] && [0, 1, 2].every((k) => Math.abs(c[i * 4 + k] - all[k] / n) < 24)) c[i * 4 + 3] = 0
}
