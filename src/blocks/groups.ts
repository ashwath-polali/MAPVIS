import type { Block, Plan } from './plan.ts'

/** several blocks that are one thing, like the eight shapes of a robot. a block says in `group` which one it's in, and a group can be in another one */
export interface Group { name: string; in?: string; /** the answer of the idea that this is */ answers?: string; /** a brush put all of it there */ brushed?: boolean }
/** one line of the list "On the island": a group with what's in it, or a block by its number */
export interface Node { id: string; name: string; group?: string; block?: number; inside: Node[]; blocks: number[] }

const WORDS: Record<string, string> = { model: 'Shape', stream: 'River', pool: 'Water', patch: 'Painted floor', line: 'Painted line', plaza: 'Stone floor', quay: 'Quay', ledge: 'Step', closed: 'Closed ground', lights: 'String of lamps', bunting: 'Little flags', board: 'Notice board', roof: 'Roof on posts' }
const SOLIDS: Record<string, string> = { box: 'Box', tube: 'Can', cone: 'Cone', dome: 'Half a ball', ball: 'Ball', wedge: 'Ramp', ring: 'Ring', drawn: 'Drawing', rope: 'Rope' }
/** what a block is called in a list, also when nobody gave it a name */
export function called(b: Block): string {
  if (b.kind === 'patch' && b.art && (!b.name || b.name === 'patch')) return 'Drawing'
  if (b.name) return b.name
  const shape = b.kind === 'model' && b.parts?.length === 1 ? b.parts[0].shape : undefined
  return (shape && SOLIDS[shape]) ?? WORDS[b.kind] ?? b.kind[0].toUpperCase() + b.kind.slice(1).replace(/_/g, ' ')
}

/** the groups a block is in, from the outermost to the closest one */
export function pathOf(plan: Plan, i: number): string[] {
  const out: string[] = []
  for (let g = plan.blocks[i]?.group; g && plan.groups?.[g] && !out.includes(g); g = plan.groups[g].in) out.unshift(g)
  return out
}
/** every block that is in a group, also in a group inside of it */
export const membersOf = (plan: Plan, id: string): number[] => plan.blocks.flatMap((_, i) => (pathOf(plan, i).includes(id) ? [i] : []))

/** the whole island as a list with groups, in the order of the blocks. the things of a plan are the outer lines of it: a group counts once, with everything in it */
export function treeOf(plan: Plan): Node[] {
  const top: Node[] = [], known = new Map<string, Node>()
  plan.blocks.forEach((b, i) => {
    let list = top
    for (const g of pathOf(plan, i)) {
      let node = known.get(g)
      if (!node) known.set(g, (node = { id: `g ${g}`, group: g, name: plan.groups![g].name, inside: [], blocks: [] })), list.push(node)
      node.blocks.push(i)
      list = node.inside
    }
    list.push({ id: `b ${i}`, block: i, name: called(b), inside: [], blocks: [i] })
  })
  return top
}

/** a plan where nothing is left of groups that have nothing in them */
export function tidyGroups(plan: Plan): Plan {
  if (!plan.groups) return plan
  const used = new Set(plan.blocks.flatMap((_, i) => pathOf(plan, i))), all = Object.entries(plan.groups).filter(([id]) => used.has(id))
  if (all.length === Object.keys(plan.groups).length) return plan
  const { groups: _g, ...rest } = plan
  return all.length ? { ...rest, groups: Object.fromEntries(all) } : rest
}

export function freshId(plan: Plan): string {
  let n = 1
  while (plan.groups?.[`g${n}`]) n++
  return `g${n}`
}
/** robot, robot 2, robot 3 */
export function freshName(plan: Plan, name: string): string {
  const taken = new Set([...Object.values(plan.groups ?? {}).map((g) => g.name), ...plan.blocks.map((b) => b.name)]), base = name.replace(/ \d+$/, '')
  if (!taken.has(name)) return name
  let n = 2
  while (taken.has(`${base} ${n}`)) n++
  return `${base} ${n}`
}

/** some blocks become one thing. groups that are in it with everything they have stay groups inside of it */
export function grouped(plan: Plan, which: number[], name: string, inside: string | null, answers?: string): { plan: Plan; id: string } {
  const id = freshId(plan), groups = { ...plan.groups }, mine = new Set(which), moved = new Set<string>()
  const blocks = plan.blocks.map((b, i) => {
    if (!mine.has(i)) return b
    const path = pathOf(plan, i), g = path[path.indexOf(inside ?? '') + 1]
    if (g && membersOf(plan, g).every((k) => mine.has(k))) return moved.add(g), b
    return { ...b, group: id }
  })
  for (const g of moved) groups[g] = { ...groups[g], in: id }
  groups[id] = { name: freshName(plan, name), ...(inside ? { in: inside } : {}), ...(answers ? { answers } : {}) }
  return { plan: tidyGroups({ ...plan, blocks, groups }), id }
}
/** a group goes away and what was in it stays */
export function ungrouped(plan: Plan, id: string): Plan {
  const up = plan.groups?.[id]?.in, { [id]: _gone, ...rest } = plan.groups ?? {}
  const groups = Object.fromEntries(Object.entries(rest).map(([k, g]) => [k, g.in === id ? { ...g, in: up } : g]))
  const { groups: _g, ...more } = plan
  return { ...more, blocks: plan.blocks.map((b) => (b.group === id ? { ...b, group: up } : b)), ...(Object.keys(groups).length ? { groups } : {}) }
}
/** blocks and whole groups go into another group, or out of all of them */
export function moved(plan: Plan, blocks: number[], ids: string[], to: string | null): Plan {
  const mine = new Set(blocks), up = (g: string | undefined): string[] => (g ? [g, ...up(plan.groups?.[g]?.in)] : []), fine = ids.filter((g) => !up(to ?? undefined).includes(g))
  const groups = Object.fromEntries(Object.entries(plan.groups ?? {}).map(([k, g]) => [k, fine.includes(k) ? { ...g, in: to ?? undefined } : g]))
  return tidyGroups({ ...plan, blocks: plan.blocks.map((b, i) => (mine.has(i) ? { ...b, group: to ?? undefined } : b)), ...(Object.keys(groups).length ? { groups } : {}) })
}
/** groups for blocks that were copied: a whole group comes as a new one, and a piece of one stays in it */
export function copiedGroups(old: Plan, which: number[], now: Block[], plan: Plan): { now: Block[]; plan: Plan } {
  const ids = [...new Set(which.flatMap((i) => pathOf(old, i)))].filter((g) => membersOf(old, g).every((k) => which.includes(k))), to = new Map<string, string>()
  let next = plan
  for (const g of ids) {
    const id = freshId(next), up = old.groups![g].in
    to.set(g, id)
    next = { ...next, groups: { ...next.groups, [id]: { name: freshName(next, old.groups![g].name), in: up ? to.get(up) ?? (plan.groups?.[up] ? up : undefined) : undefined } } }
  }
  return { now: now.map((b) => (b.group ? { ...b, group: to.get(b.group) ?? (plan.groups?.[b.group] ? b.group : undefined) } : b)), plan: next }
}
