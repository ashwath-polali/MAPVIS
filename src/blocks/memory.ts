import type { Dice, DiceState } from './draw/dice.ts'

interface Known { on: unknown[]; roll: string; made: unknown }
type All = Map<unknown, Known[]>

/** remembers what was made last time, and gives it back when nothing it depends on is new */
export class Memory {
  /** while something is being dragged, a new roll of the dice alone changes nothing */
  hold = false
  /** on the page a new roll never changes anything that's there already, or the grass everywhere jumps after every line */
  calm = false
  private last: All = new Map()
  /** what the last exact picture was made of. quick ones after it don't make it go away */
  private exact: All = new Map()
  private now: All = new Map()

  private find(all: All, on: unknown[], roll?: string) {
    return all.get(on[0])?.find((k) => (roll === undefined || k.roll === roll) && k.on.length === on.length && k.on.every((v, i) => v === on[i]))
  }

  has(on: unknown[]) { return !!(this.find(this.last, on) ?? this.find(this.exact, on)) }

  keep<T>(on: unknown[], make: () => T, roll = ''): T {
    let got = this.find(this.now, on, roll)
    if (got) return got.made as T
    got = this.find(this.last, on, roll) ?? this.find(this.exact, on, roll) ?? (this.hold || this.calm ? this.find(this.last, on) ?? this.find(this.exact, on) : undefined) ?? { on, roll, made: make() }
    const here = this.now.get(on[0])
    if (here) here.push(got)
    else this.now.set(on[0], [got])
    return got.made as T
  }

  /** the same for things that roll dice. the dice go on as if they had been rolled again */
  rolled<T>(on: unknown[], dice: Dice, make: () => T): T {
    const got = this.keep(on, () => {
      const made = make()
      return { made, after: dice.state as DiceState }
    }, dice.state.join())
    dice.state = got.after
    return got.made
  }

  /** whatever isn't in this picture or the last exact one is forgotten */
  turn() {
    this.last = this.now
    if (!this.hold) this.exact = this.now
    this.now = new Map()
  }
}
