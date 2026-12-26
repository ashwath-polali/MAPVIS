import type { KeyboardEvent, MouseEvent } from 'react'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Thumb } from './Thumb.tsx'
import type { Item } from './find.ts'
import { blockOf, found } from './find.ts'
import { SIGNS } from './icons.tsx'
import { Btn } from '../ui/pro.tsx'
import type { Kept } from './kept.ts'
import { useOurs } from './ours.ts'
import type { Tab } from './shelves.ts'
import { TABS } from './shelves.ts'
import type { Picked } from './tools.ts'

const file = (id: string) => `/icons/${id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`
// the mouse has it as soon as it goes down, so a thing can be dragged onto the island too
const mouse = (e: MouseEvent) => (e.nativeEvent as PointerEvent).pointerType === 'mouse'
const hold = (take: () => void) => ({ onPointerDown: (e: MouseEvent) => mouse(e) && e.button === 0 && take(), onClick: (e: MouseEvent) => mouse(e) || take() })

/** the drawer somebody left open, also when he comes back from another tool */
let left: string | null = null

const Card = ({ i, on, take, twice }: { i: Item; on: boolean; take: () => void; twice?: () => void }) => (
  <button data-tip={i.about ?? i.name} className={on ? 'on' : ''} {...hold(take)} onDoubleClick={twice}>
    {i.sign ? <b className="spot">{i.sign === 'host' ? '!' : '>'}</b> : i.own || i.made ? <Thumb blocks={i.blocks} /> : <img src={i.picture ?? file(i.id)} alt="" loading="lazy" draggable={false} />}
    <span>{i.name}</span>
  </button>
)

/** everything that is already there, and a way to anything that isn't. a click takes a thing in the hand, and a drag on the island makes a row of it */
export function Things({ now, own, pick, draw, words, put }: { now: Picked; /** the painter makes it out of what somebody typed */ words?: (name: string) => void; own: Kept[]; pick: (more: Partial<Picked>) => void; draw: (name: string) => void; /** a double click puts it in the middle of what he sees */ put: (blocks: Item['blocks'], name: string) => void }) {
  const ours = useOurs(), [tab, open] = useState(left ?? (own.length ? 'Mine' : 'Plants')), setTab = (name: string) => { left = name; open(name) }
  const tabs = useMemo((): Tab[] => [
    ...(own.length ? [{ name: 'Mine', parts: [{ items: own.map((k) => ({ ...k, own: true })) }] }] : []), ...TABS,
    ...(ours.length ? [{ name: 'From the game', parts: ours.map((o) => ({ name: o.name, items: o.things.map((t) => ({ ...t, from: o.name, picture: `/ours/${t.id}.png` })) })) }] : []),
  ], [own, ours])
  // the shelf opens where the thing in the brush is
  const brushes = now.tool === 'brush'
  useEffect(() => { const at = brushes && tabs.find((t) => t.parts.some((p) => p.items.some((i) => i.id === now.thing?.id))); if (at) setTab(at.name) }, [brushes])
  // the letters stay in the box itself, because the island may need a moment and somebody types faster than that
  const [text, write] = useState(now.asks)
  useEffect(() => { if (!now.asks || document.activeElement !== box.current) write(now.asks) }, [now.asks])
  const asks = useDeferredValue(now.asks.trim()), hits = useMemo(() => (asks ? found(asks, tabs.flatMap((t) => t.parts.flatMap((p) => p.items))).slice(0, 30) : []), [asks, tabs])
  const take = (i: { id: string; blocks: Item['blocks']; name?: string }) => pick({ thing: now.thing?.id === i.id ? null : { id: i.id, blocks: i.blocks, name: i.name } }), says = { id: 'says', blocks: [blockOf(asks)] }
  const card = (i: Item) => <Card key={i.id} i={i} on={now.thing?.id === i.id} take={() => take(i)} twice={i.blocks.length ? () => put(i.blocks, i.name) : undefined} />
  const box = useRef<HTMLInputElement>(null)
  // whoever takes this tool wants to look for something
  useEffect(() => { if (now.tool === 'things' && !now.thing) box.current?.focus() }, [now.tool])
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') pick({ asks: '', called: '' })
    if (e.key === 'Enter' && asks) take(hits[0] ?? says)
    if (e.key === 'Escape' || e.key === 'Enter') e.currentTarget.blur()
  }
  return (
    <>
      <div className="find">
        <input ref={box} className="p-field name" value={text} placeholder="Find or make anything" aria-label="What do you need?" spellCheck={false} onFocus={(e) => e.currentTarget.select()} onChange={(e) => { write(e.target.value); pick({ asks: e.target.value, called: '', thing: null }) }} onKeyDown={key} />
        {now.asks && <Btn quiet tip="Everything again" pic={SIGNS.close} go={() => pick({ asks: '', called: '' })} />}
      </div>
      {asks ? (
        <>
          <div className="make">
            {words && <button onClick={() => words(asks)}><img src={file('shape-words')} alt="" draggable={false} /><span>From words</span></button>}
            <button onClick={() => draw(asks)}><img src={file('shape-drawn')} alt="" draggable={false} /><span>Draw it</span></button>
            <button onClick={() => pick({ tool: 'shape', called: asks })}><img src={file('tool-shape')} alt="" draggable={false} /><span>Build it out of shapes</span></button>
          </div>
          <div className="shelf">{hits.map(card)}{asks && <button data-tip="Its name stands on it, and the painter knows what it is" className={now.thing?.id === 'says' ? 'on' : ''} {...hold(() => take(says))}><img src={file('shape-box')} alt="" draggable={false} /><span>A box called {asks}</span></button>}</div>
        </>
      ) : (
        <>
          <div className="kinds">{tabs.map(({ name }) => <button key={name} className={name === tab ? 'on' : ''} onClick={() => setTab(name)}>{name}</button>)}</div>
          <div className="shelf" key={tab}>{(tabs.find((t) => t.name === tab) ?? tabs[0]).parts.map((p) => [p.name && <h3 key={p.name}>{p.name}</h3>, ...p.items.map(card)])}</div>
        </>
      )}
    </>
  )
}
