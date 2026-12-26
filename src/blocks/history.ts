import type { Plan } from './plan.ts'

/** every step that undo and redo can go to */
export class History {
  before: Plan[] = []
  after: Plan[] = []
  private keys = new Map<string, string>()

  /** undo comes back to here */
  add(plan: Plan) {
    this.before.push(plan)
    if (this.before.length > 200) this.before.shift()
    this.after = []
  }

  /** the last few steps become one */
  asOne(many: number) { if (many > 1) this.before.length -= Math.min(many, this.before.length) - 1 }

  undo(now: Plan) { return this.go(this.before, this.after, now) }
  redo(now: Plan) { return this.go(this.after, this.before, now) }
  private go(from: Plan[], to: Plan[], now: Plan): Plan | null {
    const p = from.pop()
    if (p) to.push(now)
    return p ?? null
  }

  /** what was done before the page was opened comes in front of what was done since */
  addOld(before: Plan[], after: Plan[]) {
    if (!this.before.length && !this.after.length) this.after = after.map((p) => this.keyed(p))
    this.before = [...before.map((p) => this.keyed(p)), ...this.before].slice(-200)
  }

  /** the same island gets another key in all of its steps. what it gives back does that for one more plan */
  rekey(old: string, key: string): (p: Plan) => Plan {
    const done = new Map<Plan, Plan>(), now = (p: Plan) => done.get(p) ?? (done.set(p, this.keyed(p)), done.get(p)!)
    this.keys.set(old, key)
    this.before = this.before.map(now)
    this.after = this.after.map(now)
    return now
  }

  private keyed(p: Plan): Plan {
    let { key } = p
    while (this.keys.has(key!)) key = this.keys.get(key!)
    return key === p.key ? p : { ...p, key }
  }
}
