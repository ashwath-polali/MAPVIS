import { inNature } from '../blocks/nature.ts'
import { useEffect, useState } from 'react'
import { isHole } from '../blocks/holes.ts'
import { wholes } from '../blocks/whole.ts'
import { LANDS } from '../blocks/start/lands.ts'
import type { Block, Plan } from '../blocks/plan.ts'
import { isThing } from '../blocks/plan.ts'
import { shifted } from '../blocks/moved.ts'
import { middleOf } from '../blocks/turn.ts'
import { Box, Btn } from '../ui/pro.tsx'
import type { Desk } from './desk.ts'
import { Pic } from './Pic.tsx'
import { islandOf, useOurs } from './ours.ts'

const when = (t: number) => {
  const d = new Date(t), today = d.toDateString() === new Date().toDateString(), time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return today ? time : `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${time}`
}
const TABS = ['Your maps', 'From the game', 'Land to start with']
interface Look { name: string; about?: string; picture?: string; plan: () => Promise<Plan>; blocks?: Block[]; things: { id: string; name: string; blocks: Block[]; picture?: string }[] }

/** the ready lands in the colors of what they're made of */
const SHOWN = LANDS.map((p) => ({ p, blocks: p.nature ? p.blocks.map((b) => inNature(b, p)) : p.blocks }))

/** an island of his account or of one of his groups */
export interface Yours { id: string; name: string; who: string; picture: string | null; when: number; plan: () => Promise<Plan> }

/** everything with a name on an island, so somebody can take it along */
const named = (plan: Plan) => wholes(plan).filter((w) => w.name?.trim() && isThing(w.block) && !isHole(w.block)).slice(0, 40).map((w, i) => {
  const blocks = w.who.map((k) => plan.blocks[k]), m = middleOf(w.block)
  return { id: `${plan.id} ${i}`, name: w.name!, blocks: blocks.map((b) => ({ ...shifted(b, -m[0], -m[1]), group: undefined, on: undefined, answers: undefined })) }
})

/** the islands of his account, and ours. a click only looks at one: its parts can be taken, and it only comes in place of his own when he says so */
export function Open({ desk, file, close, fail, came, take, yours }: { desk: Desk; yours?: () => Promise<Yours[]>; file: () => void; close: () => void; fail: (text: string) => void; came: (name: string) => void; take: (thing: { id: string; name: string; blocks: Block[] }) => void }) {
  const mine = yours ? [] : desk.store.list(), ours = useOurs(), [all, setAll] = useState<Yours[] | null>(null), [tab, setTab] = useState(yours || mine.length ? TABS[0] : TABS[1]), [look, setLook] = useState<Look | null>(null), has = desk.hands.plan.blocks.length > 0
  useEffect(() => { if (yours) yours().then(setAll, () => setAll([])) }, [yours])
  const open = async (y: Yours) => { try { const p = await y.plan(); setLook({ name: y.name, picture: y.picture ?? undefined, blocks: p.blocks, plan: () => Promise.resolve(p), things: named(p) }) } catch { fail('This map didn\'t come. Is the internet there?') } }
  const use = (l: Look) => void l.plan().then((p) => { desk.copy(p); came(l.name); close() }).catch(() => fail('This map didn\'t come. Is the internet there?'))
  const see = (l: Look) => (has ? setLook(l) : use(l))
  if (look) return (
    <Box title={look.name} close={close}>
      <div className="p-looks">
        <div className="big">{look.picture ? <img src={look.picture} alt="" draggable={false} /> : look.blocks && <Pic blocks={look.blocks} />}</div>
        {look.things.length > 0 && <><h4>Take something from it</h4><div className="shelf">{look.things.map((t) => <button key={t.id} type="button" onClick={() => { take(t); close() }}>{t.picture ? <img src={t.picture} alt="" loading="lazy" draggable={false} /> : <Pic blocks={t.blocks} />}<span>{t.name}</span></button>)}</div></>}
        <div className="p-two"><Btn go={() => setLook(null)}>Back</Btn><Btn gold go={() => use(look)}>Use this instead of mine</Btn></div>
      </div>
    </Box>
  )
  return (
    <Box title="Open a map" close={close}>
      <div className="p-openers">
        <div className="p-top">
          {TABS.slice(yours || mine.length ? 0 : 1).map((t) => <Btn key={t} on={t === tab} go={() => setTab(t)}>{t}</Btn>)}
          <i />
          <Btn go={file}>Open a file</Btn>
        </div>
        <div className="p-cards" key={tab}>
          {tab === TABS[0] && mine.map((s) => (
            <button key={s.key} className={s.key === desk.hands.plan.key ? 'on' : ''} onClick={() => (desk.mine(s.key), close())}>
              {s.picture ? <img src={s.picture} alt="" draggable={false} /> : <b />}
              <span>{s.name}</span>
              <em>{when(s.when)}</em>
            </button>
          ))}
          {tab === TABS[0] && yours && (all?.length ? all.map((y) => (
            <button key={y.id} type="button" onClick={() => void open(y)}>
              {y.picture ? <img src={y.picture} alt="" loading="lazy" draggable={false} /> : <b />}
              <span>{y.name}</span>
              <em>{y.who || when(y.when)}</em>
            </button>
          )) : <p className="dim">{all ? 'Your other maps show up here.' : 'One moment.'}</p>)}
          {tab === TABS[1] && ours.map((o) => (
            <button key={o.id} onClick={() => see({ name: o.name, picture: `/ours/${o.id}.png`, plan: () => islandOf(o.id), things: o.things.map((t) => ({ id: t.id, name: t.name, blocks: t.blocks, picture: `/ours/${t.id}.png` })) })}>
              <img src={`/ours/${o.id}.png`} alt="" loading="lazy" draggable={false} />
              <span>{o.name}</span>
            </button>
          ))}
          {tab === TABS[2] && SHOWN.map(({ p, blocks }) => (
            <button key={p.id} onClick={() => see({ name: p.name, about: p.about, blocks, plan: () => Promise.resolve(p), things: [] })}>
              <Pic blocks={blocks} />
              <span>{p.name}</span>
            </button>
          ))}
        </div>
      </div>
    </Box>
  )
}
