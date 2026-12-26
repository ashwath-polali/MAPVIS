import { guessed } from '../blocks/nature.ts'
import { watcher } from '../blocks/ask.ts'
import type { Pt } from '../blocks/draw/lines.ts'
import type { Hands } from '../blocks/hands.ts'
import type { Found } from '../blocks/helper.ts'
import type { Plan } from '../blocks/plan.ts'
import { shot } from './shot.ts'
import { claim } from './claim.ts'
import type { Desk } from './desk.ts'
import { savePast } from './past.ts'
import type { Ring } from './rings.ts'
import { factsOf, isDone, movedRings, ringsOf } from './rings.ts'
import type { Picked } from './tools.ts'
import { START } from './tools.ts'
import { View } from './view.ts'

/** an island on the page: what is shown of it, and that nothing of it gets lost */
export class OnPage {
  canvas: HTMLCanvasElement
  hands: Hands
  desk: Desk
  view: View
  picked: Picked = START
  /** runs when the panels beside the island have something new to show */
  changed: () => void = () => {}
  found: (found: Found) => void = () => {}
  protected old = true
  protected seen: Plan
  /** every answer of the idea that can stand on the island, and the ones that are whole sentences */
  protected rings: Ring[] = []
  facts: string[] = []
  /** what the island is made of when nobody picked it, from the words of the idea */
  guess = 'lawn'
  /** how many blocks of the file couldn't be drawn from the start */
  protected failed = 0
  /** a thing from the shelf hangs on the mouse */
  protected hanging = false
  /** how long nothing has changed */
  protected quiet = 0
  /** and how long nobody has changed the island itself */
  protected idle = 9
  protected glide: { from: Pt; by: Pt; since: number } | null = null
  protected watch = watcher((f) => this.found(f))
  protected off = new AbortController()
  /** somebody who may not build can still look and walk around */
  protected may = true
  /** there is something new that undo has to know after a reload */
  protected past = 0

  constructor(canvas: HTMLCanvasElement, sea: HTMLElement, desk: Desk, covered?: View['covered']) {
    const { plan } = desk.hands
    this.canvas = canvas
    this.desk = desk
    this.hands = desk.hands
    this.view = new View(canvas, sea, this.hands)
    this.cover(covered)
    this.picked = { ...START, tool: 'move' }
    this.seen = plan
    this.failed = desk.hands.drawing.failed
    this.hands.changed = () => this.told()
    desk.picture = () => this.picture()
  }

  allow(may: boolean) { this.may = may }

  /** how much of the window has something else on it */
  cover(covered?: View['covered']) { this.view.covered = covered }

  /** idea.json, so its answers can wait on the ocean until somebody drew them */
  idea(file: string | null) {
    const { id } = this.hands.plan
    this.rings = ringsOf(file, id, movedRings(id))
    this.guess = guessed(file ?? '') ?? 'lawn'
    this.facts = factsOf(file)
    this.wait(false)
    this.changed()
  }

  /** looks which answers are drawn. those go away, and with `slow` somebody can see it */
  protected wait(slow: boolean) {
    const { view } = this, open = this.rings.filter((r) => !isDone(r, this.hands.plan))
    if (slow) view.gone.push(...view.rings.filter((r) => !open.includes(r)).map((r) => ({ r, since: 0 })))
    view.rings = open
    this.old = true
  }

  end() {
    this.hands.done()
    this.hands.inSteps = false
    this.keepPast()
    this.off.abort()
    this.watch.end()
  }

  /** two tabs with the same island: the second one goes on with a copy */
  protected claimed() {
    if (this.desk.asks) claim(this.hands.plan.key!, () => {
      this.desk.apart()
      this.seen = this.hands.plan
      this.past = 1
      this.claimed()
    })
  }

  /** the picture in the list is this one from now on. a helper makes it */
  protected shown() {
    const { store } = this.desk, { plan, drawing } = this.hands
    shot(this.hands.pixels, drawing.bounds, 176, 116, (pic) => store.show(plan.key!, pic))
  }
  /** a small picture for the list */
  protected picture() {
    return this.view.small(176, 116)
  }

  /** undo works after a reload too */
  protected keepPast() {
    if (!this.past) return
    this.past = 0
    const { before, after } = this.hands.past
    void savePast({ tab: this.desk.tab, when: Date.now(), before, plan: this.hands.plan, after })
    if (this.hands.plan.blocks.length && !this.hands.wentBack) this.shown()
  }

  protected told() {
    this.old = true
    this.quiet = 0
    if (this.hands.busy || this.hands.plan !== this.seen) this.idle = 0
    // as long as a picture is on its way, the panels wait for it
    if (this.hands.busy || this.hands.working) return
    if (this.desk.told()) {
      this.failed = this.hands.drawing.failed
      this.found({ hints: [], goals: [] })
      this.view.thor = null
      this.idle = 9
      this.fit()
      this.picked = { ...this.picked, tool: 'move', thing: null, shape: null, cut: false }
      this.claimed()
      if (this.hands.plan.blocks.length && !this.hands.wentBack) this.shown()
    }
    if (this.hands.plan !== this.seen) {
      this.past = 1
      this.view.hint = null
      this.wait(this.seen.key === this.hands.plan.key)
      this.watch.ask((this.seen = this.hands.plan))
    }
    this.changed()
  }

  /** a line the exact picture can't be made of is taken back. what was broken in the file already stays */
  protected exact() {
    if (this.hands.finish()) this.checks = true
  }
  /** the exact picture is on its way */
  protected checks = false
  protected checked() {
    const { hands } = this
    this.checks = false
    this.old = true
    if (hands.drawing.failed > this.failed) hands.undo()
    this.failed = hands.drawing.failed
  }

  /** whatever goes wrong with one line, the island stays as it was */
  protected safely(f: () => void) {
    const { plan } = this.hands
    try {
      f()
    } catch (e) {
      console.error(e)
      this.hands.cancel()
      if (this.hands.plan !== plan) this.hands.all(plan.blocks)
    }
  }

  paintSoon() { this.old = true }

  protected size() {
    const r = this.canvas.getBoundingClientRect()
    this.canvas.width = Math.round(r.width * devicePixelRatio)
    this.canvas.height = Math.round(r.height * devicePixelRatio)
    this.old = true
  }

  protected fit() {
    this.glide = null
    this.view.fit()
  }

  get gliding() { return !!this.glide }
}
