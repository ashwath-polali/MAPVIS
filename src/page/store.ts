import type { Plan } from '../blocks/plan.ts'

/** one island in the list of this browser */
export interface Saved { key: string; name: string; when: number; picture?: string }
/** where things stay when the page is closed. the browser's own, or a plain map in a test */
export interface Shelf { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

const LIST = 'mapvis.islands', ONE = 'mapvis.island.', NOW = 'mapvis.now', FIRST = 'mapvis.island', TAKEN = 'mapvis.taken'
export const MOST = 20
export const newKey = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

/** the last islands somebody drew on this laptop */
export class Store {
  private shelf: Shelf
  private tab: Shelf
  private clock: () => number
  private safe = { now: true, list: true }

  /** `tab` only belongs to one tab, so two of them never write over each other */
  constructor(shelf: Shelf, tab: Shelf = shelf, clock: () => number = Date.now) {
    this.shelf = shelf
    this.tab = tab
    this.clock = clock
  }

  /** the browser has no room left for the island that is open */
  get full() { return !this.safe.now && !this.safe.list }

  private get<T>(key: string, or: T, from = this.shelf): T {
    try {
      return JSON.parse(from.getItem(key) ?? 'null') ?? or
    } catch {
      return or
    }
  }

  /** writes it down, and takes the oldest islands away when there is no room. the one that is open always stays */
  private set(key: string, v: unknown, open?: string): boolean {
    const text = JSON.stringify(v)
    for (;;)
      try {
        this.shelf.setItem(key, text)
        return true
      } catch {
        const old = this.list().filter((s) => s.key !== open).pop()
        if (!old || key === LIST) return false
        this.drop(old.key)
      }
  }

  private drop(key: string) {
    this.shelf.removeItem(ONE + key)
    this.shelf.setItem(LIST, JSON.stringify(this.list().filter((s) => s.key !== key)))
  }

  /** the newest one first */
  list(): Saved[] { return this.get<Saved[]>(LIST, []).sort((a, b) => b.when - a.when) }
  has(key?: string) { return !!key && this.shelf.getItem(ONE + key) !== null }
  load(key: string): Plan | null { return this.get<Plan | null>(ONE + key, null) }

  /** an island goes in the list, or its new state does. an empty ocean isn't an island */
  put(plan: Plan, picture?: string) {
    if (!plan.key || !plan.blocks.length) return
    const key = plan.key as string
    this.safe.list = this.set(ONE + key, plan, key)
    const old = this.list(), was = old.find((s) => s.key === key), all = [{ key, name: plan.name, when: this.clock(), picture: picture ?? was?.picture }, ...old.filter((s) => s.key !== key)]
    for (const s of all.slice(MOST)) this.shelf.removeItem(ONE + s.key)
    this.set(LIST, all.slice(0, MOST), key)
  }

  /** the picture of an island in the list */
  show(key: string, picture: string) {
    const all = this.list(), s = all.find((q) => q.key === key)
    if (s && s.picture !== picture) this.set(LIST, all.map((q) => (q === s ? { ...q, picture } : q)), key)
  }

  /** what is on the table right now, for the next time the page is opened */
  remember(plan: Plan, tab: string) {
    this.safe.now = this.set(NOW, { tab, plan }, plan.key)
    try {
      this.tab.setItem(NOW, JSON.stringify({ tab, plan }))
    } catch {
      this.tab.removeItem(NOW)
    }
  }

  last(): { tab: string; plan: Plan } | null { return this.get<{ tab: string; plan: Plan } | null>(NOW, null, this.tab) ?? this.get<{ tab: string; plan: Plan } | null>(NOW, null) }

  /** the first version of the page kept only one island, in another place. it moves to the list, every time there is a new one */
  takeOver(): Plan | null {
    const text = this.shelf.getItem(FIRST)
    if (!text || text === this.shelf.getItem(TAKEN)) return null
    const plan = this.get<Plan | null>(FIRST, null)
    if (!plan?.blocks?.length) return null
    const own = { ...plan, key: newKey() }
    this.put(own)
    try {
      this.shelf.setItem(TAKEN, text)
    } catch {
      this.shelf.removeItem(TAKEN)
    }
    return own
  }
}
