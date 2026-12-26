import type { Hands } from '../blocks/hands.ts'
import type { Plan } from '../blocks/plan.ts'
import type { Store } from './store.ts'
import { newKey } from './store.ts'

export const EMPTY: Plan = { id: 'island', name: 'My island', blocks: [] }

/** the island on the table and all the others on this laptop. nothing here takes a drawing away without a way back */
export class Desk {
  hands: Hands
  store: Store
  tab: string
  /** the name and the id that every island on this table gets, when it's the table of one map */
  own: Partial<Plan> = {}
  /** the frame asks by itself what should happen when an island is open twice */
  asks = true
  /** a small picture of what is on the table */
  picture: () => string | undefined = () => undefined
  private seen: Plan
  private listed: Plan

  constructor(hands: Hands, store: Store, tab: string) {
    this.hands = hands
    this.store = store
    this.tab = tab
    this.seen = this.listed = hands.plan
  }

  /** another island on the table. the one that was there goes in the list first, and undo brings it back */
  private swap(plan: Plan) {
    if (this.hands.plan.blocks.length) this.store.put(this.hands.plan, this.picture())
    this.hands.open(plan)
  }

  /** an empty ocean */
  fresh() { this.swap({ ...EMPTY, ...this.own, key: newKey() }) }

  /** a copy of an island from somewhere else, like one of ours or a file */
  copy(plan: Plan) {
    const { about: _about, ...rest } = plan
    this.swap({ ...rest, ...this.own, key: newKey() })
  }

  /** what somebody else saved of this same island. the tool in his hand, the view and what's chosen stay the way they are */
  comes(plan: Plan) {
    const { hands } = this, { plan: was, chosen } = hands, { about: _about, ...rest } = plan, same = (i: number) => !!was.blocks[i] && JSON.stringify(was.blocks[i]) === JSON.stringify(plan.blocks[i])
    // somebody who only watched has nothing to undo, and never takes back what the other one did
    hands.open({ ...rest, ...this.own, key: was.key }, hands.canUndo)
    hands.choose(chosen.filter(same))
  }

  /** one of the islands in the list, to go on with it */
  mine(key: string) {
    const plan = this.store.load(key)
    if (plan && key !== this.hands.plan.key) this.swap(plan)
  }

  /** another tab has this island on its table already, so this one goes on with a copy. nothing on the screen changes */
  apart() {
    const { hands, store } = this
    hands.rekey(newKey())
    this.tab = newKey()
    this.seen = this.listed = hands.plan
    store.remember(hands.plan, this.tab)
    store.put(hands.plan, this.picture())
  }

  /** undo took something away. the list keeps the island that has more in it */
  private less(plan: Plan) {
    const old = this.listed.key === plan.key ? this.listed : this.store.load(plan.key!)
    return this.hands.wentBack && plan.blocks.length < (old?.blocks.length ?? 0)
  }

  /** after every change. gives true when another island is on the table now */
  told(): boolean {
    const { hands, store, seen } = this, { plan } = hands, other = plan.key !== seen.key
    if (plan !== seen) {
      this.seen = plan
      if (other && !store.has(seen.key)) store.put(seen)
      store.remember(plan, this.tab)
    }
    if (plan !== this.listed && !this.less(plan)) store.put((this.listed = plan))
    return other
  }
}
