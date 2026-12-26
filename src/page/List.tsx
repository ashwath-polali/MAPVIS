import { memo, useEffect, useRef, useState, type DragEvent, type MouseEvent } from 'react'
import type { Node } from '../blocks/groups.ts'
import { membersOf, pathOf, treeOf } from '../blocks/groups.ts'
import type { Block, Plan } from '../blocks/plan.ts'
import { Mini, Row } from '../ui/pro.tsx'
import { SIGNS } from './icons.tsx'
import type { Stage } from './stage.ts'
import { Pic } from './Pic.tsx'

const PLACES: Record<string, string> = { host: 'Host', game: 'Game', spawn: 'Start' }

/** is this one line for many of the same, like twenty crystals */
const many = (n: Node) => n.block === undefined && n.group === undefined
/** many of the same share a line, but only when they did already when the list was opened. nothing in it ever moves away under the mouse */
function packed(all: Node[], up: string | null, folds: Set<string>): Node[] {
  const same = new Map<string, Node[]>(), base = (n: Node) => n.name.replace(/ \d+$/, '')
  for (const n of all) if (n.block !== undefined) same.set(base(n), [...(same.get(base(n)) ?? []), n])
  return all.flatMap((n) => {
    const of = n.block === undefined ? undefined : same.get(base(n))
    if (!of || of.length < 2 || !folds.has(`${base(n)} ${up}`)) return [n]
    return of[of.length - 1] === n ? [{ id: `many ${base(n)} ${up}`, name: base(n), inside: of, blocks: of.flatMap((q) => q.blocks) }] : []
  })
}

/** the names that four things or more have, in every group */
function foldsOf(all: Node[], up: string | null, out = new Set<string>()): Set<string> {
  const many = new Map<string, number>()
  for (const n of all) {
    if (n.group) foldsOf(n.inside, n.group, out)
    else if (n.block !== undefined) { const k = `${n.name.replace(/ \d+$/, '')} ${up}`; many.set(k, (many.get(k) ?? 0) + 1); if (many.get(k) === 4) out.add(k) }
  }
  return out
}

/** everything that is on the island, one line each. what came last is on top. groups open and close, and a line dropped on another one goes in with it */
export function List({ stage }: { stage: Stage }) {
  const { hands } = stage, { plan, chosen, inside } = hands, tree = treeOf(plan), [open, setOpen] = useState<string[]>([]), [into, setInto] = useState<string | null>(null), pulled = useRef<Node | null>(null), box = useRef<HTMLDivElement>(null), last = useRef<string | null>(null), folds = useRef<Set<string> | null>(null)
  folds.current ??= foldsOf(tree, null)
  const seen = new Set([...open, ...(inside ? pathOfGroup(plan, inside) : [])]), lines: { n: Node; deep: number; up: string | null }[] = []
  const walk = (all: Node[], deep: number, up: string | null, packs = true) => { for (const n of [...(packs ? packed(all, up, folds.current!) : all)].reverse()) { lines.push({ n, deep, up }); if (n.group && seen.has(n.group)) walk(n.inside, deep + 1, n.group); if (many(n) && open.includes(n.id)) walk(n.inside, deep + 1, up, false) } }
  walk(tree, 0, null)
  const isOn = (n: Node) => n.blocks.length > 0 && n.blocks.every((i) => chosen.includes(i)) && (n.group !== undefined || many(n) || chosen.length === 1 || !hands.group || inside === (plan.blocks[n.block!].group ?? null))
  // whatever got chosen on the island can be seen in here
  const first = lines.find((l) => isOn(l.n))?.n.id
  useEffect(() => { box.current?.querySelector('.p-row.on')?.scrollIntoView({ block: 'nearest' }) }, [first])

  const choose = (e: MouseEvent, n: Node, up: string | null) => {
    const was = lines.findIndex((l) => l.n.id === last.current && isOn(l.n)), a = was >= 0 ? was : lines.findIndex((l) => isOn(l.n)), z = lines.findIndex((l) => l.n.id === n.id)
    if (e.ctrlKey || e.metaKey) hands.choose(isOn(n) ? chosen.filter((i) => !n.blocks.includes(i)) : [...new Set([...chosen, ...n.blocks])], up)
    else if (e.shiftKey && a >= 0) hands.choose([...new Set(lines.slice(Math.min(a, z), Math.max(a, z) + 1).flatMap((l) => l.n.blocks))], up)
    else hands.choose(n.blocks, up)
    if (!e.shiftKey) last.current = n.id
    stage.place = null
    if (stage.picked.tool !== 'move') stage.pick({ tool: 'move' }), hands.choose(n.blocks, up)
    stage.bring(n.blocks)
  }
  // a line that is part of what's chosen takes all of it along
  const taken = () => { const n = pulled.current!; return isOn(n) ? lines.filter((l) => isOn(l.n)).map((l) => l.n) : [n] }
  const drop = (to: Node | null) => {
    const all = taken().filter((n) => n.id !== to?.id), blocks = all.flatMap((n) => (n.block === undefined ? [] : [n.block])), ids = all.flatMap((n) => (n.group ? [n.group] : []))
    setInto(null)
    pulled.current = null
    if (!all.length) return
    if (!to) return hands.putInto(blocks, ids, null)
    if (many(to)) return
    const g = to.group ?? plan.blocks[to.block!].group
    if (g) return hands.putInto(blocks, ids, g)
    // two loose pieces on top of each other are a new thing
    hands.choose([to.block!, ...all.flatMap((n) => n.blocks)], null)
    hands.toGroup(to.name)
  }
  const over = (e: DragEvent, id: string) => { if (!pulled.current) return; e.preventDefault(); e.stopPropagation(); if (into !== id) setInto(id) }
  const does = useRef<Does>(null as never)
  does.current = {
    choose, over, drop, menu: (e, n, up) => { e.preventDefault(); if (!isOn(n)) hands.choose(n.blocks, up); stage.asked(e.clientX, e.clientY, n.blocks[0]) },
    pull: (e, n) => { pulled.current = n; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', n.name) }, end: () => { pulled.current = null; setInto(null) },
    call: (n, name) => hands.call(n.group ?? n.block!, name), flag: (n, key, on) => hands.flag(n.blocks, key, on), open: (n, wide, up) => { const id = n.group ?? n.id; setOpen(wide ? open.filter((g) => g !== id) : [...open, id]); if (!n.group) return; if (wide && inside && pathOfGroup(plan, inside).includes(n.group!)) hands.choose(n.blocks, up) },
  }
  if (!plan.blocks.length) return <p className="none">Nothing yet.</p>
  return (
    <div className="p-list" ref={box} role="listbox" aria-label="On the map" aria-multiselectable onDragOver={(e) => over(e, '')} onDrop={() => pulled.current && drop(null)} onClick={(e) => e.target === e.currentTarget && hands.choose([])}>
      {Object.keys(plan.spots ?? {}).filter((s) => PLACES[s]).map((s) => <Row key={s} pic={<img src="/icons/flag.png" alt="" draggable={false} />} name={PLACES[s]} on={stage.place === s && !chosen.length} go={() => stage.atPlace(s)} />)}
      {stage.view.trace && <Row pic={SIGNS.photo} name="Photo to trace" on={stage.view.tracing} go={() => stage.tracing(!stage.view.tracing)} />}
      {lines.map(({ n, deep, up }) => {
        const all = n.blocks.map((i) => plan.blocks[i])
        return <Item key={n.id} n={n} up={up} deep={deep} on={isOn(n) || (many(n) && !open.includes(n.id) && n.blocks.some((i) => chosen.includes(i)))} hid={all.every((b) => b.hidden)} held={all.every((b) => b.locked)} wide={n.group ? seen.has(n.group) : open.includes(n.id)} into={into === n.id} all={all} does={does} />
      })}
    </div>
  )
}

interface Does {
  choose: (e: MouseEvent, n: Node, up: string | null) => void; menu: (e: MouseEvent, n: Node, up: string | null) => void; pull: (e: DragEvent, n: Node) => void; end: () => void; over: (e: DragEvent, id: string) => void; drop: (to: Node | null) => void
  call: (n: Node, name: string) => void; flag: (n: Node, key: 'locked' | 'hidden', on: boolean) => void; open: (n: Node, wide: boolean, up: string | null) => void
}
interface One { n: Node; up: string | null; deep: number; on: boolean; hid: boolean; held: boolean; wide: boolean; into: boolean; all: Block[]; does: { current: Does } }

/** one line. there can be a hundred of them, so one that looks the same isn't made again */
const Item = memo(function Item({ n, up, deep, on, hid, held, wide, into, all, does }: One) {
  return (
    <Row deep={deep} name={many(n) ? `${n.name} x${n.blocks.length}` : n.name} on={on} off={hid} className={into ? 'into' : ''} rename={many(n) ? undefined : (name) => does.current.call(n, name)} go={(e) => does.current.choose(e, n, up)} draggable
      onDragStart={(e) => does.current.pull(e, n)} onDragEnd={() => does.current.end()} onDragOver={(e) => does.current.over(e, n.id)} onDrop={(e) => { e.stopPropagation(); does.current.drop(n) }} onContextMenu={(e) => does.current.menu(e, n, up)} pic={<Pic blocks={all} />}>
      {(n.group || many(n)) && <button type="button" className={wide ? 'caret wide' : 'caret'} aria-label={wide ? 'Close' : 'Open'} data-tip={wide ? 'Close' : `${n.inside.length} pieces`} onClick={(e) => { e.stopPropagation(); does.current.open(n, wide, up) }} />}
      <Mini pic={held ? SIGNS.lock : SIGNS.open} tip={held ? 'Unlock' : 'Lock'} on={held} go={() => does.current.flag(n, 'locked', !held)} />
      <Mini pic={hid ? SIGNS.shut : SIGNS.eye} tip={hid ? 'Show' : 'Hide'} on={hid} go={() => does.current.flag(n, 'hidden', !hid)} />
    </Row>
  )
}, (a, b) => a.n.id === b.n.id && a.n.name === b.n.name && a.n.inside.length === b.n.inside.length && a.up === b.up && a.deep === b.deep && a.on === b.on && a.hid === b.hid && a.held === b.held && a.wide === b.wide && a.into === b.into && a.all.length === b.all.length && a.all.every((q, i) => q === b.all[i]) && a.n.blocks.every((q, i) => q === b.n.blocks[i]))

const pathOfGroup = (plan: Plan, g: string): string[] => { const [i] = membersOf(plan, g), all = i === undefined ? [] : pathOf(plan, i); return all.slice(0, all.indexOf(g) + 1) }
