import { flippedHeld, framed, laid, piece, taken, turnedHeld } from './held.ts'
import type { Held } from './held.ts'
import type { Cells } from '../blocks/art.ts'
import { MOST_COLORS } from '../blocks/art.ts'
import type { Board } from '../blocks/boards.ts'
import type { Cell, PadTool } from './pad.ts'
import { boxOf, flood, lettersOf, lineOf, mirrored, roundOf, straight, thick } from './pad.ts'

const LOWEST = 1, HIGHEST = 48, STEP = 8, rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
/** shapes that somebody pulls from one corner to the other */
const PULLED: PadTool[] = ['line', 'box', 'circle']
interface Typing { x: number; y: number; text: string }
type Down = { at: Cell; last: Cell; moved: boolean } & ({ way: 'draw' } | { way: 'text'; x: number; y: number } | { way: 'mirror' } | { way: 'held'; x: number; y: number } | { way: 'frame' } | { way: 'slide'; px: number; py: number })

/** somebody draws on a side that lies flat. it has the cells, the mouse and the picture, and the page around it only has buttons */
export class PadView {
  tool: PadTool = 'pencil'
  /** how thick a pencil is, and how big letters are */
  size = 1
  full = false
  color = '#343046'
  /** the line it's mirrored at, between two cells */
  mirror: number | null = null
  typing: Typing | null = null
  /** what somebody took up with the Move tool */
  held: Held | null = null
  hover: Cell | null = null
  cells: Cells
  colors: string[]
  zoom = 8
  x = 0
  y = 0
  /** the space bar is down */
  space = false
  board: Board
  /** after everything a button could show */
  changed: () => void = () => {}
  /** the cells are different. `more` belongs to the same stroke, and `rough` is while the mouse is still down */
  drew: (cells: Cells, colors: string[], more: boolean, rough: boolean) => void = () => {}
  /** undo and redo of the island go along with the ones in here */
  went: (way: 'undo' | 'redo') => void = () => {}
  private before: [Cells, string[]][] = []
  private after: [Cells, string[]][] = []
  private down: Down | null = null
  private was = new Map<number, number>()
  private base: [Cells, string[]] | null = null
  private pic: HTMLCanvasElement
  private image: ImageData
  private dirty = [0, 0, 0, 0]
  private asked = 0
  private told = 0
  private took = 0
  private sent = false
  readonly canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, board: Board) {
    this.canvas = canvas
    this.board = board
    this.cells = board.cells.slice()
    this.colors = [...board.colors]
    this.pic = document.createElement('canvas')
    this.pic.width = board.w
    this.pic.height = board.h
    this.image = new ImageData(board.w, board.h)
    for (let i = 0; i < this.cells.length; i++) this.dot(i)
    this.dirty = [0, 0, board.w, board.h]
  }

  get canUndo() { return this.before.length > 0 }
  get canRedo() { return this.after.length > 0 }
  get empty() { return !this.cells.some((c) => c > 0) }
  private get dots() { return devicePixelRatio || 1 }
  private get wide() { return this.canvas.clientWidth }
  private get high() { return this.canvas.clientHeight }

  // the picture

  private dot(i: number) {
    const { data } = this.image, { back } = this.board, c = this.cells[i], k = 4 * i
    if (c) { const [r, g, b] = rgb(this.colors[c - 1]); data[k] = r; data[k + 1] = g; data[k + 2] = b; data[k + 3] = back[k + 3] ? 255 : 70 }
    else for (let z = 0; z < 4; z++) data[k + z] = back[k + z]
  }
  private put(i: number, c: number) {
    if (this.cells[i] === c) return
    this.cells[i] = c
    this.dot(i)
    const x = i % this.board.w, y = (i - x) / this.board.w, d = this.dirty
    if (d[2] <= d[0]) this.dirty = [x, y, x + 1, y + 1]
    else { if (x < d[0]) d[0] = x; if (y < d[1]) d[1] = y; if (x >= d[2]) d[2] = x + 1; if (y >= d[3]) d[3] = y + 1 }
  }

  /** all of it in the middle, as big as it fits */
  whole() {
    const { w, h } = this.board, room = 28, fit = Math.min((this.wide - 2 * room) / w, (this.high - 2 * room) / h)
    this.zoom = Math.max(LOWEST, Math.min(HIGHEST, fit >= 1 ? Math.floor(fit) : fit))
    this.x = Math.round((this.wide - w * this.zoom) / 2)
    this.y = Math.round((this.high - h * this.zoom) / 2)
    this.again()
  }
  /** close to one cell. the ground opens like this */
  near(x: number, y: number, zoom: number) {
    this.zoom = zoom
    this.x = Math.round(this.wide / 2 - x * zoom)
    this.y = Math.round(this.high / 2 - y * zoom)
    this.again()
  }
  zoomBy(k: number, px = this.wide / 2, py = this.high / 2) {
    const to = Math.max(LOWEST, Math.min(HIGHEST, k > 1 ? Math.max(this.zoom + 1, Math.round(this.zoom * k)) : Math.min(this.zoom - 1, Math.round(this.zoom * k)))), s = to / this.zoom
    this.x = Math.round(px - (px - this.x) * s)
    this.y = Math.round(py - (py - this.y) * s)
    this.zoom = to
    this.again()
  }
  slide(dx: number, dy: number) {
    const { w, h } = this.board, hold = 60
    this.x = Math.max(hold - w * this.zoom, Math.min(this.wide - hold, this.x + dx))
    this.y = Math.max(hold - h * this.zoom, Math.min(this.high - hold, this.y + dy))
    this.again()
  }

  /** paints it with the next picture of the screen */
  again() {
    this.asked ||= requestAnimationFrame(() => { this.asked = 0; this.paint() })
  }
  stop() { cancelAnimationFrame(this.asked) }

  private paint() {
    const { canvas, dots, zoom, board: { w, h } } = this, W = Math.round(this.wide * dots), H = Math.round(this.high * dots), ctx = canvas.getContext('2d')!, [dx0, dy0, dx1, dy1] = this.dirty
    if (!W || !H) return
    if (canvas.width !== W || canvas.height !== H) (canvas.width = W), (canvas.height = H)
    if (dx1 > dx0) this.pic.getContext('2d')!.putImageData(this.image, 0, 0, dx0, dy0, dx1 - dx0, dy1 - dy0)
    this.dirty = [0, 0, 0, 0]
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#0b1a22'
    ctx.fillRect(0, 0, W, H)
    ctx.setTransform(dots, 0, 0, dots, 0, 0)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(this.pic, this.x, this.y, w * zoom, h * zoom)
    this.lines(ctx)
    const { hover, typing } = this, cell = ([x, y]: Cell, grow = 0) => ctx.fillRect(this.x + x * zoom - grow, this.y + y * zoom - grow, zoom + 2 * grow, zoom + 2 * grow)
    if (typing) {
      const { w: tw, h: th, cells } = lettersOf(typing.text, this.size)
      ctx.fillStyle = this.color
      for (const [x, y] of cells) cell([typing.x + x, typing.y + y])
      ctx.strokeStyle = '#8fdcc6'
      ctx.lineWidth = 1
      ctx.strokeRect(this.x + typing.x * zoom - 3.5, this.y + typing.y * zoom - 3.5, Math.max(2, tw + 1) * zoom + 7, th * zoom + 7)
      ctx.fillStyle = '#8fdcc6'
      ctx.fillRect(this.x + (typing.x + tw + (tw ? 1 : 0)) * zoom, this.y + typing.y * zoom, 2, th * zoom)
    } else if (this.held || this.down?.way === 'frame') {
      const d = this.down, r = d?.way === 'frame' ? { x: Math.min(d.at[0], d.last[0]), y: Math.min(d.at[1], d.last[1]), w: Math.abs(d.last[0] - d.at[0]) + 1, h: Math.abs(d.last[1] - d.at[1]) + 1 } : this.held!
      ctx.strokeStyle = '#8fdcc6'
      ctx.lineWidth = 2
      ctx.strokeRect(this.x + r.x * zoom - 3, this.y + r.y * zoom - 3, r.w * zoom + 6, r.h * zoom + 6)
    } else if (hover && !this.down && !this.space && this.tool !== 'text' && this.tool !== 'move') {
      const all = this.tool === 'fill' || this.tool === 'pick' ? [hover] : this.stamped([hover])
      ctx.fillStyle = 'rgba(255, 255, 255, .55)'
      for (const c of all) cell(c, 1)
      ctx.fillStyle = this.tool === 'eraser' ? '#0b1a22' : this.color
      for (const c of all) cell(c)
    } else if (hover && this.tool === 'text' && !this.down) {
      const { h: th } = lettersOf('A', this.size)
      ctx.fillStyle = '#8fdcc6'
      ctx.fillRect(this.x + hover[0] * zoom, this.y + (hover[1] - (th >> 1)) * zoom, 2, th * zoom)
    }
  }
  /** the grid, and a stronger line after every step of the island */
  private lines(ctx: CanvasRenderingContext2D) {
    const { zoom, board: { w, h } } = this, x0 = Math.max(0, Math.floor(-this.x / zoom)), x1 = Math.min(w, Math.ceil((this.wide - this.x) / zoom)), y0 = Math.max(0, Math.floor(-this.y / zoom)), y1 = Math.min(h, Math.ceil((this.high - this.y) / zoom))
    const up = (x: number) => ctx.fillRect(this.x + x * zoom, this.y + y0 * zoom, 1, (y1 - y0) * zoom), over = (y: number) => ctx.fillRect(this.x + x0 * zoom, this.y + y * zoom, (x1 - x0) * zoom, 1)
    for (const [each, color] of [[1, 'rgba(11, 26, 34, .14)'], [STEP, 'rgba(11, 26, 34, .32)']] as const) {
      if (zoom * each < 6) continue
      ctx.fillStyle = color
      for (let x = Math.ceil(x0 / each) * each; x <= x1; x += each) up(x)
      for (let y = Math.ceil(y0 / each) * each; y <= y1; y += each) over(y)
    }
    if (this.mirror === null) return
    ctx.fillStyle = '#f0bd5c'
    const x = Math.round(this.x + this.mirror * zoom)
    ctx.fillRect(x - 1, 0, 2, this.high)
    ctx.fillRect(x - 7, 0, 14, 14)
  }

  // the mouse

  private spot(e: { clientX: number; clientY: number }): [number, number] { const r = this.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  private cellAt(px: number, py: number): Cell { return [Math.floor((px - this.x) / this.zoom), Math.floor((py - this.y) / this.zoom)] }
  private stamped(cells: Cell[]): Cell[] { const all = thick(cells, this.size); return this.mirror === null ? all : mirrored(all, this.mirror) }
  private inside(i: number) { return this.board.back[4 * i + 3] > 0 }

  /** the number of a color in here. with too many of them it's the closest one there is */
  private numberOf(color: string): number {
    const i = this.colors.indexOf(color)
    if (i >= 0) return i + 1
    const used = new Set(this.cells), free = this.colors.findIndex((_, k) => !used.has(k + 1) && !this.before.length)
    if (free >= 0) return (this.colors[free] = color), free + 1
    if (this.colors.length < MOST_COLORS) return this.colors.push(color)
    const [r, g, b] = rgb(color), far = this.colors.map((c) => { const q = rgb(c); return (q[0] - r) ** 2 + (q[1] - g) ** 2 + (q[2] - b) ** 2 })
    return far.indexOf(Math.min(...far)) + 1
  }

  private start() { this.base = [this.cells.slice(), [...this.colors]]; this.was.clear(); this.sent = false }
  /** paints cells and remembers what was there */
  private lay(cells: Cell[], c: number) {
    const { w, h } = this.board
    for (const [x, y] of cells) {
      const i = y * w + x
      if (x < 0 || y < 0 || x >= w || y >= h || !this.inside(i)) continue
      if (!this.was.has(i)) this.was.set(i, this.cells[i])
      this.put(i, c)
    }
  }
  private back() { for (const [i, c] of this.was) this.put(i, c); this.was.clear() }
  /** the island shows it while somebody draws, as long as that is quick */
  private tell(done: boolean) {
    const now = performance.now()
    if (!done && (this.took > 12 || now - this.told < Math.max(50, this.took * 6))) return
    this.drew(this.cells, this.colors, this.sent, !done)
    this.sent = true
    this.told = performance.now()
    this.took = this.told - now
  }
  private end() {
    const base = this.base
    this.base = null
    if (!base || !this.cells.some((c, i) => c !== base[0][i])) {
      // it went there and back, so nothing is different
      if (this.sent) this.went('undo')
      return
    }
    this.before.push(base)
    if (this.before.length > 150) this.before.shift()
    this.after = []
    this.tell(true)
    this.changed()
  }

  pointerdown(e: PointerEvent) {
    const [px, py] = this.spot(e), at = this.cellAt(px, py), slide = e.button === 1 || e.button === 2 || this.space, near = this.mirror !== null && py < 16 && Math.abs(px - this.x - this.mirror * this.zoom) < 10
    this.canvas.setPointerCapture(e.pointerId)
    if (slide) return void (this.down = { way: 'slide', px, py, at, last: at, moved: false })
    if (near) return void (this.down = { way: 'mirror', at, last: at, moved: false })
    if (this.tool === 'move') return this.grab(at, e.altKey || e.ctrlKey || e.metaKey)
    if (e.altKey || this.tool === 'pick') return this.pick(at)
    if (this.tool === 'text') {
      const { typing } = this
      if (typing) {
        const { w, h } = lettersOf(typing.text, this.size)
        if (at[0] >= typing.x - 1 && at[0] <= typing.x + w + 1 && at[1] >= typing.y - 1 && at[1] <= typing.y + h) return void (this.down = { way: 'text', x: typing.x, y: typing.y, at, last: at, moved: false })
        return this.typed()
      }
      this.typing = { x: at[0], y: at[1] - (lettersOf('A', this.size).h >> 1), text: '' }
      this.again()
      return this.changed()
    }
    this.start()
    const c = this.tool === 'eraser' ? 0 : this.numberOf(this.color)
    if (this.tool === 'fill') {
      const { w, h } = this.board, list = [at, ...(this.mirror === null ? [] : [[2 * this.mirror - 1 - at[0], at[1]] as Cell])]
      for (const [x, y] of list) if (x >= 0 && y >= 0 && x < w && y < h && this.cells[y * w + x] !== c) this.lay(flood(this.cells, w, h, x, y, (i) => this.inside(i)), c)
      this.again()
      return this.end()
    }
    this.down = { way: 'draw', at, last: at, moved: false }
    this.lay(this.stamped(PULLED.includes(this.tool) ? this.shape(at, at) : [at]), c)
    this.again()
    this.changed()
  }
  /** takes up what is under the mouse, or pulls a frame over the empty paper */
  private grab(at: Cell, twice: boolean) {
    const { w, h } = this.board, on = this.held, inside = on && at[0] >= on.x && at[1] >= on.y && at[0] < on.x + on.w && at[1] < on.y + on.h
    if (!inside) this.held = taken(this.cells, w, piece(this.cells, w, h, ...at))
    if (this.held && twice) this.held = { ...this.held, under: this.cells.slice() as Cells }
    this.down = this.held ? { way: 'held', x: this.held.x, y: this.held.y, at, last: at, moved: false } : { way: 'frame', at, last: at, moved: false }
    if (this.held) this.start()
    this.again()
    this.changed()
  }
  /** lays the paper the way it is with what somebody holds */
  private lies() {
    const { w, h } = this.board, next = this.held ? laid(this.held, w, h) : this.cells, of = new Map<number, Cell[]>()
    next.forEach((c, i) => { if (c !== this.cells[i]) { const l = of.get(c) ?? []; l.push([i % w, Math.floor(i / w)]); of.set(c, l) } })
    for (const [c, list] of of) this.lay(list, c)
  }
  /** changes what somebody holds, as one step */
  private hold(to: Held | null, now?: Cells) {
    this.start()
    const old = this.held
    this.held = to ?? (old && { ...old, v: old.v.map(() => 0), under: now ?? old.under })
    this.lies()
    this.held = to
    this.end()
    this.again()
    this.changed()
  }
  mirrorHeld() { if (this.held) this.hold(flippedHeld(this.held)) }
  turnHeld() { if (this.held) this.hold(turnedHeld(this.held)) }
  dropHeld() { if (this.held) this.hold(null) }
  copyHeld() { if (this.held) this.hold({ ...this.held, x: this.held.x + 3, y: this.held.y + 3, under: this.cells.slice() as Cells }) }
  private shape(a: Cell, b: Cell): Cell[] {
    const { tool, full, size } = this
    return tool === 'line' ? lineOf(...a, ...b) : tool === 'box' ? boxOf(...a, ...b, full, size) : roundOf(...a, ...b, full, size)
  }
  /** how big the thing is that somebody is pulling */
  get pulled(): [number, number] | null { const d = this.down; return d?.way === 'draw' && PULLED.includes(this.tool) ? [Math.abs(d.last[0] - d.at[0]) + 1, Math.abs(d.last[1] - d.at[1]) + 1] : null }

  pointermove(e: PointerEvent) {
    const [px, py] = this.spot(e), at = this.cellAt(px, py), d = this.down, { w, h } = this.board
    if (!d) {
      const on = at[0] >= 0 && at[1] >= 0 && at[0] < w && at[1] < h ? at : null
      if (on?.[0] === this.hover?.[0] && on?.[1] === this.hover?.[1]) return
      this.hover = on
      return this.again()
    }
    if (d.way === 'slide') { this.slide(px - d.px, py - d.py); d.px = px; d.py = py; return }
    if (d.way === 'mirror') { this.mirror = Math.max(0, Math.min(w, Math.round((px - this.x) / this.zoom))); return this.again() }
    if (d.way === 'text') { if (this.typing) this.typing = { ...this.typing, x: d.x + at[0] - d.at[0], y: d.y + at[1] - d.at[1] }; return this.again() }
    if (d.way === 'frame') { d.last = at; return this.again() }
    if (d.way === 'held') {
      if (at[0] === d.last[0] && at[1] === d.last[1]) return
      d.last = at
      this.back()
      this.held = { ...this.held!, x: d.x + at[0] - d.at[0], y: d.y + at[1] - d.at[1] }
      this.lies()
      this.tell(false)
      return this.again()
    }
    const c = this.tool === 'eraser' ? 0 : this.numberOf(this.color)
    if (PULLED.includes(this.tool)) {
      const to = e.shiftKey ? straight(this.tool, ...d.at, ...at) : at
      if (to[0] === d.last[0] && to[1] === d.last[1]) return
      this.back()
      const cells = this.shape(d.at, to)
      this.lay(this.tool === 'line' ? this.stamped(cells) : this.mirror === null ? cells : mirrored(cells, this.mirror), c)
      d.last = to
      this.changed()
    } else {
      // a quick mouse skips cells, so every one on the way gets it too
      const all = e.getCoalescedEvents?.() ?? []
      for (const q of all.length ? all : [e]) {
        const to = e.shiftKey ? straight(this.tool, ...d.at, ...this.cellAt(...this.spot(q))) : this.cellAt(...this.spot(q))
        if (to[0] === d.last[0] && to[1] === d.last[1]) continue
        this.lay(this.stamped(lineOf(...d.last, ...to)), c)
        d.last = to
      }
    }
    this.hover = null
    this.tell(false)
    this.again()
  }
  pointerup() {
    const d = this.down
    this.down = null
    if (d?.way === 'draw' || d?.way === 'held') this.end()
    if (d?.way === 'frame') { const { w, h } = this.board; this.held = taken(this.cells, w, framed(this.cells, w, h, d.at, d.last)) }
    this.again()
    if (d) this.changed()
  }
  leave() { if (!this.down && this.hover) { this.hover = null; this.again() } }
  /** a wheel makes it bigger where the mouse is, and two fingers on a trackpad move it */
  wheel(e: WheelEvent) {
    const [px, py] = this.spot(e)
    if (e.ctrlKey) return this.zoomBy(e.deltaY < 0 ? 1.12 : 0.89, px, py)
    const now = performance.now(), pad = e.deltaMode === 0 && (e.deltaX !== 0 || Math.abs(e.deltaY) < 40 || now - this.slid < 160)
    if (!pad) return this.zoomBy(e.deltaY < 0 ? 1.25 : 0.8, px, py)
    this.slid = now
    this.slide(-e.deltaX, -e.deltaY)
  }
  private slid = 0

  // everything else

  /** takes the color of a cell, or of the side itself */
  private pick([x, y]: Cell) {
    const { w, h, back } = this.board, i = y * w + x
    if (x < 0 || y < 0 || x >= w || y >= h || (!this.cells[i] && !back[4 * i + 3])) return
    this.color = this.cells[i] ? this.colors[this.cells[i] - 1] : `#${[0, 1, 2].map((k) => back[4 * i + k].toString(16).padStart(2, '0')).join('')}`
    if (this.tool === 'pick') this.tool = 'pencil'
    this.again()
    this.changed()
  }
  use(tool: PadTool) { this.held = null; this.typed(); this.tool = tool; this.again(); this.changed() }
  dye(color: string) { this.color = color; if (this.tool === 'eraser' || this.tool === 'pick') this.tool = 'pencil'; this.again(); this.changed() }
  /** the letters somebody typed stay where they are */
  typed() {
    const { typing } = this
    this.typing = null
    if (typing?.text.trim()) {
      this.start()
      this.lay(lettersOf(typing.text, this.size).cells.map(([x, y]): Cell => [x + typing.x, y + typing.y]), this.numberOf(this.color))
      this.end()
    }
    this.again()
    this.changed()
  }
  mirrors(on: boolean) {
    const { w } = this.board, mid = Math.round((this.wide / 2 - this.x) / this.zoom)
    this.mirror = !on ? null : this.board.ground ? Math.max(1, Math.min(w - 1, mid)) : w / 2
    this.again()
    this.changed()
  }
  clear() {
    this.start()
    for (let i = 0; i < this.cells.length; i++) this.put(i, 0)
    this.again()
    this.end()
  }
  undo() { if (this.typing) { this.held = null; this.typing = null; this.again(); return this.changed() } this.go(this.before, this.after, 'undo') }
  redo() { this.held = null; this.go(this.after, this.before, 'redo') }
  private go(from: [Cells, string[]][], to: [Cells, string[]][], way: 'undo' | 'redo') {
    const old = !this.down && from.pop()
    if (!old) return
    to.push([this.cells.slice(), [...this.colors]])
    this.colors = [...old[1]]
    for (let i = 0; i < this.cells.length; i++) this.cells[i] = old[0][i]
    for (let i = 0; i < this.cells.length; i++) this.dot(i)
    this.dirty = [0, 0, this.board.w, this.board.h]
    this.went(way)
    this.again()
    this.changed()
  }

  /** a key somebody pressed. true when it did something in here */
  key(e: KeyboardEvent): boolean {
    const { typing } = this, cmd = e.ctrlKey || e.metaKey, k = e.key.toLowerCase()
    if (cmd && (k === 'z' || k === 'y')) return (k === 'y' || e.shiftKey ? this.redo() : this.undo()), true
    if (typing && !cmd) {
      if (e.key === 'Enter') this.typed()
      else if (e.key === 'Escape') this.typing = null
      else if (e.key === 'Backspace') typing.text = typing.text.slice(0, -1)
      else if (e.key.startsWith('Arrow')) (typing.x += e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0), (typing.y += e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0)
      else if (e.key.length === 1 && typing.text.length < 60) typing.text += e.key
      else return false
      this.again()
      this.changed()
      return true
    }
    if (this.tool === 'move' && !e.altKey) {
      if (cmd && k === 'a') return (this.held = taken(this.cells, this.board.w, framed(this.cells, this.board.w, this.board.h, [0, 0], [this.board.w, this.board.h]))), this.again(), this.changed(), true
      if (this.held) {
        if (cmd && k === 'd') return this.copyHeld(), true
        if (k === 'delete' || k === 'backspace') return this.dropHeld(), true
        if (k === 'escape') return (this.held = null), this.again(), this.changed(), true
        if (e.key.startsWith('Arrow')) { const by = e.shiftKey ? 8 : 1; return this.hold({ ...this.held, x: this.held.x + (e.key === 'ArrowLeft' ? -by : e.key === 'ArrowRight' ? by : 0), y: this.held.y + (e.key === 'ArrowUp' ? -by : e.key === 'ArrowDown' ? by : 0) }), true }
      }
    }
    if (cmd || e.altKey) return false
    const tool = ({ v: 'move', p: 'pencil', l: 'line', b: 'box', c: 'circle', f: 'fill', t: 'text', e: 'eraser', i: 'pick' } as Record<string, PadTool>)[k]
    if (tool) return this.use(tool), true
    if (k === 'm') return this.mirrors(this.mirror === null), true
    if (k === '0') return this.whole(), this.changed(), true
    if (k === '+' || k === '=') return this.zoomBy(1.25), this.changed(), true
    if (k === '-') return this.zoomBy(0.8), this.changed(), true
    if (/^[1-4]$/.test(k)) return (this.size = Number(k)), this.again(), this.changed(), true
    if (e.key.startsWith('Arrow')) return this.slide(e.key === 'ArrowLeft' ? 40 : e.key === 'ArrowRight' ? -40 : 0, e.key === 'ArrowUp' ? 40 : e.key === 'ArrowDown' ? -40 : 0), true
    return false
  }
}
