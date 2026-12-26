import { randomBytes } from 'node:crypto'
import { No } from './no.ts'
import { sha256 } from './vault.ts'

// slows somebody down who asks much too often. it's only in the memory, and nobody can tell from it who it was

const RULES = {
  /** a whole class behind one address signs up or in within a minute */
  account: { most: 60, each: 0.5 },
  /** opening one map can ask for hundreds of pictures */
  any: { most: 3000, each: 300 },
}
export type Rule = keyof typeof RULES

export function brakes(now = Date.now) {
  const salt = randomBytes(16).toString('hex'), had = new Map<string, { n: number; at: number }>()
  return (rule: Rule, address: string) => {
    const { most, each } = RULES[rule], key = rule + sha256(salt + address).slice(0, 16), t = now(), b = had.get(key) ?? { n: most, at: t }
    b.n = Math.min(most, b.n + ((t - b.at) / 1000) * each)
    b.at = t
    if (had.size > 20_000) had.clear()
    had.set(key, b)
    if (b.n < 1) {
      const wait = Math.ceil((1 - b.n) / each)
      throw new No(429, 'wait', 'That was too much at once. Wait a moment and try again.', { wait })
    }
    b.n--
  }
}
