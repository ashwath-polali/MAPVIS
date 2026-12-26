import { mended } from './check.ts'
import type { Block, Plan } from './plan.ts'

/** json on one line, with the spaces python puts in */
function line(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(line).join(', ')}]`
  if (v && typeof v === 'object') return `{${Object.entries(v).filter(([, q]) => q !== undefined).map(([k, q]) => `${JSON.stringify(k)}: ${line(q)}`).join(', ')}}`
  return JSON.stringify(v)
}

const FIRST = ['kind', 'name', 'at', 'from', 'to', 'box', 'round', 'shape', 'along', 'size', 'h', 'z', 'on']

/** the same block with the things everybody looks for first */
function sorted(b: Block): Block {
  const has = Object.keys(b).filter((k) => b[k as keyof Block] !== undefined), rest = has.filter((k) => !FIRST.includes(k))
  return Object.fromEntries([...FIRST.filter((k) => has.includes(k)), ...rest].map((k) => [k, b[k as keyof Block]])) as unknown as Block
}

/** plan.json the way a person reads it: one block a line */
export function write(plan: Plan): string {
  const rows = Object.entries({ ...plan, key: undefined, blocks: plan.blocks.map(sorted) }).filter(([, v]) => v !== undefined).map(([k, v]) => {
    const many = Array.isArray(v) && v.length > 0 && typeof v[0] === 'object'
    return ` ${JSON.stringify(k)}: ${many ? `[\n${v.map((q) => `  ${line(q)}`).join(',\n')}\n ]` : line(v)}`
  })
  return `{\n${rows.join(',\n')}\n}\n`
}

/** reads a plan.json. what nobody could draw stays out, and its name goes into `lost` */
export function read(text: string, lost: string[] = []): Plan {
  let p: Plan
  try {
    p = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch (e) {
    throw new Error(`plan.json can't be read. ${(e as Error).message}`)
  }
  if (!p || !Array.isArray(p.blocks)) throw new Error('plan.json needs a list called blocks')
  const blocks = p.blocks.map((b) => {
    const good = mended(b)
    if (!good) lost.push(String(b?.name ?? b?.kind ?? 'thing').replace(/^(?:the|an?) /i, ''))
    return good
  }).filter((b) => !!b)
  const { key: _key, ...rest } = p
  return { ...rest, blocks, id: p.id ?? 'island', name: p.name ?? p.id ?? 'Island' }
}

/** what to say when something in a file was broken */
export function sorry(lost: string[]): string {
  const more = lost.length - 1
  if (more < 0) return ''
  return `The ${lost[0]} ${more ? `and ${more} more ${more > 1 ? 'things' : 'thing'} ` : ''}in this file ${more ? "are broken, so they aren't" : "is broken, so it isn't"} here.`
}
