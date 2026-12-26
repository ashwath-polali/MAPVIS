import { SHEET } from './tools.ts'
import { natureOf } from '../blocks/nature.ts'
import type { ReactNode } from 'react'
import { useEffect, useReducer, useRef, useState, startTransition } from 'react'
import { read, sorry } from '../blocks/file.ts'
import type { Found } from '../blocks/helper.ts'
import type { Block, Plan } from '../blocks/plan.ts'
import { stepOf } from './steps.ts'
import { Chosen, goneIs, Place, Photo, Whole, Lands, Natures, percent } from './Chosen.tsx'
import { DrawOn, Side, type Onto } from './Side.tsx'
import { sentTo } from './sent.ts'
import { sendTo, useErrand } from '../finish/wrong.ts'
import { Open, type Yours } from './Open.tsx'
import { Things } from './Things.tsx'
import { Tools, Ways } from './Tools.tsx'
import { List } from './List.tsx'
import { does } from './does.ts'
import type { Desk } from './desk.ts'
import { FirstWalk, useFirst } from './FirstWalk.tsx'
import { howTo } from './how.ts'
import { SIGNS } from './icons.tsx'
import type { Kept } from './kept.ts'
import { keep, kept } from './kept.ts'
import { Stage } from './stage.ts'
import type { Picked } from './tools.ts'
import { knows, useHint, useStill } from '../ui/hint.ts'
import { Btn, Frame, InBar, Line, Menu, Panel, Part, Pick, Undos, Used, useKeys, Zoom } from '../ui/pro.tsx'
import { ON_BUILD } from './shortcuts.ts'

interface Props {
  /** the island on the table. without one there's only the ocean */
  desk?: Desk
  /** how much of the window something else covers: left, top, right and bottom. without it, only the panels do */
  covered?: [number, number, number, number]
  /** somebody who may not build can still look and walk around */
  may?: boolean
  /** the island has its painting already, so whatever the hints say about it from the start doesn't matter */
  finished?: boolean
  /** idea.json, the way it's saved */
  idea?: string | null
  /** a sentence from the page around it, and what happens when somebody clicks it away */
  says?: string
  heard?: () => void
  /** the things he kept and how to keep another one. without them they stay in this browser */
  own?: Kept[]
  keeps?: (name: string, blocks: Block[]) => void
  /** the stage as soon as it's there */
  here?: (stage: Stage) => void
  /** what lies on the island, like notes on their spots */
  over?: (stage: Stage) => ReactNode
  /** after every change of the island */
  changed?: (plan: Plan) => void
  /** his other islands, for the box behind Open */
  yours?: () => Promise<Yours[]>
  /** the panel for a thing out of somebody's words. the page around it has it, because that one knows the painter */
  fromWords?: (stage: Stage, text: string, say: (text: string | null) => void) => ReactNode
  /** more buttons next to undo */
  children?: ReactNode
}

/** hints that can't wait: the island doesn't fit on one painting, or something on it doesn't work */
const NOW = ['big', 'broken']

/** something a painter could start with */

/** everything it takes to draw an island: the ocean, the tools, the shelf and what the hints say. a page only puts it in its place */
export function Build({ desk, covered, may = true, finished = false, idea = null, says = '', heard, own: given, keeps, here, over, changed, yours, fromWords, children }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null), sea = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null), photo = useRef<HTMLInputElement>(null), tell = useRef(changed), known = useRef<string[]>([]), done = useRef(finished), trick = useRef('')
  const about = useRef<Plan | null>(null)
  const [stage, setStage] = useState<Stage>(), [, again] = useReducer((n: number) => n + 1, 0), [found, setFound] = useState<Found>({ hints: [], goals: [] }), [own, setOwn] = useState(kept), [said, say] = useState(''), /** the name of a thing somebody draws on paper right now */ [sheet, setSheet] = useState<{ called: string; at: [number, number]; size: [number, number]; outline?: [number, number][] } | null>(null), /** the side the Paint page sent him to */ [flat, setFlat] = useState<Onto | null>(null), [took, setTook] = useState(false), [opened, setOpened] = useState(false), [put, putAway] = useState<string[]>([]), [keys, keysBox] = useKeys(ON_BUILD), [menu, setMenu] = useState<[number, number] | null>(null)
  /** what somebody wants from the painter. it's his until he closes it, also when he builds something else in between */
  const [typed, setTyped] = useState<string | null>(null), asking = !!stage && !!fromWords && typed !== null && !stage.hands.chosen.length && !stage.view.tracing && !stage.place
  const openWords = fromWords && ((called = '') => { stage!.hands.choose([]); stage!.pick({ tool: 'shape', shape: null, called: '' }); setTyped(called || typed || '') })
  tell.current = changed
  done.current = finished
  useEffect(() => {
    if (!desk) return
    const s = new Stage(canvas.current!, sea.current!, desk, covered)
    desk.hands.grows = true
    const first = desk.hands.plan, tells = quietly((plan: Plan) => tell.current?.(plan))
    let last = first
    s.changed = () => {
      const { plan } = desk.hands
      // the panels are made in between the frames, so the island never waits for them
      startTransition(again)
      if (plan === last) return
      // what just got deleted stays there to read, because it's about exactly this change
      if (about.current !== plan) say('')
      if (trick.current) knows(trick.current)
      tells.say(last = plan)
    }
    known.current = []
    s.found = (f) => {
      if (done.current && desk.hands.plan === first) known.current = f.hints.map((h) => h.id)
      setFound(f)
    }
    s.asked = (x, y, i) => {
      if (i !== null && !desk.hands.chosen.includes(i)) desk.hands.choose(desk.hands.unit(i))
      if (i === null) desk.hands.choose([])
      setMenu([x, y])
    }
    s.fixed = finished
    s.sheet = (at, size, called, outline) => setSheet({ at, size, called, outline })
    s.wet = () => say("That's water. Esc puts it away.")
    setStage(s)
    here?.(s)
    Object.assign(window, { mapvis: s })
    return () => (s.end(), tells.end())
  }, [desk])
  /** says what just got deleted, with Undo next to it */
  const gone = (what: string) => { about.current = desk!.hands.plan; say(what); setTook(true) }
  useEffect(() => stage?.allow(may), [stage, may])
  useEffect(() => { if (stage) stage.lost = (what) => gone(what.length > 1 ? 'All of that is gone.' : goneIs(what[0])) }, [stage])
  useEffect(() => stage?.cover(covered), [stage, covered?.join()])
  useEffect(() => stage?.idea(may ? idea : null), [stage, idea, may])

  const hands = stage?.hands, walking = !!stage?.view.thor, pick = (more: Partial<Picked>) => stage?.pick(more), some = !!hands?.plan.blocks.length
  const load = async (f?: File) => {
    if (!f) return
    const lost: string[] = []
    try {
      desk!.copy(read(await f.text(), lost))
      setOpened(false)
      say(sorry(lost))
    } catch (e) {
      console.warn(e)
      say('This file isn\'t a map.')
    }
  }
  // what's broken says so right away. what's only missing waits until he stands still for a moment
  const [way, how_] = stage?.fresh && may && !walking && some ? howTo(stage.picked) : ['', ''], [first, setFirst] = useFirst(stage, may && !finished), how = useHint(first === null ? way : '', how_), still = useStill(hands?.plan)
  trick.current = way
  // the hints come a moment later than the drawing, and the bar knows first that it fits again
  const used = some ? hands!.used() : null, hint = some && !walking && may ? found.hints.find((h) => !known.current.includes(h.id) && !(h.id === 'big' && used!.part < 0.99) && (NOW.includes(h.id) || still) && (h.must || !put.includes(h.id))) : undefined, fact = still && some && !walking && may && !finished ? stage?.facts.find((f) => !put.includes(f)) : undefined, full = desk?.store.full && 'This browser is full. Save your map as a file.'
  // what he just clicked on comes before any hint, so this button never turns into another one under the mouse
  const touch = stage && may && !walking && stage.picked.tool === 'move' ? hands!.touching().length : 0
  // whatever somebody has to read lies over the picture, and what helps him along is in the line at the bottom
  const note = said || says || full || '', text = hint?.id === 'big' ? 'Too big to paint.' : hint?.text, line = (hint && NOW.includes(hint.id) && text) || how || text || (fact && `${fact} What could show that?`) || '', tip = hint && line === text ? hint : undefined, looks = !!tip && !!stage?.view.hint, look = () => stage!.look(stage!.view.hint ? null : tip!), fit = (way: 'all' | 'land' = 'all') => say(`Now it's ${Math.max(1, Math.round(100 - 100 * hands!.fit(way)))} percent smaller.`), later = tip ? (tip.must ? undefined : tip.id) : !how && !hint ? fact : undefined
  useEffect(() => stage?.flash(tip ?? null), [stage, tip?.text])
  useEffect(() => {
    if (!said) return
    const t = setTimeout(() => say(''), 9000)
    return () => (clearTimeout(t), setTook(false))
  }, [said])

  useEffect(() => {
    const s = stage && may && some ? sentTo(stage.hands.plan) : null
    if (!s) return
    stage!.hands.choose([s.block])
    setFlat(s)
  }, [stage, may, some])
  // somebody clicked a line in the list of what's missing, so the right thing is in his hand already
  const errand = useErrand('build')
  useEffect(() => {
    if (!errand || !stage || !may) return
    if (errand.tool === 'land') stage.pick({ tool: 'land' })
    else if (errand.tool === 'host' || errand.tool === 'game') stage.pick({ tool: 'things', asks: '', called: '', thing: { id: errand.tool, blocks: [] } })
    else if (errand.tool === 'dock') stage.pick({ tool: 'things', asks: '', called: '', thing: { id: 'Dock', blocks: [{ kind: 'dock', from: [-3.5, 0], to: [3.5, 0] }] } })
    else if (errand.tool) stage.pick({ tool: 'things', asks: errand.tool, called: '', thing: null })
    sendTo(null)
  }, [errand, stage, may])
  const builds = !!stage && may, things = stage?.picked.tool === 'things' || stage?.picked.tool === 'brush'
  return (
    <Frame className={walking ? 'page plays' : 'page'} strip={may} rail={may} list={may} side={may}>
      {builds && (
        <>
          <Tools now={stage.picked} pick={pick} grabs={stage.grabs} hand={(on) => stage.hand(on)} />
          <Panel className={things ? 'things' : 'on-it'} tabs={[['list', 'On the map'], ['things', 'Things']]} now={things ? 'things' : 'list'} pick={(id) => pick({ tool: id === 'things' ? 'things' : 'move' })}>
            {things ? <Things now={stage.picked} own={given ?? own} pick={pick} put={(blocks, name) => stage.drop(blocks, name)} words={openWords} draw={(called) => pick({ tool: 'shape', shape: SHEET, called })} /> : <List stage={stage} />}
          </Panel>
          <Ways words={openWords && (() => openWords())} asking={asking} now={stage.picked} pick={pick} flows={natureOf(hands!.plan).flows} draw={() => pick({ tool: 'shape', shape: SHEET, called: '' })}>
            {stage.picked.tool === 'move' && <Pick pic={SIGNS.turn} tip="The whole map, a quarter further" off={!some} go={() => stage.turn()}>Turn the map</Pick>}
            {stage.picked.tool === 'move' && <Pick pic={SIGNS.photo} tip="A photo to draw after. Drop one on the sea." on={stage.view.tracing} go={() => (stage.view.trace ? stage.tracing(!stage.view.tracing) : photo.current?.click())}>Trace a picture</Pick>}
          </Ways>
          <Panel right className="chosen" title={hands!.chosen.length ? undefined : asking ? 'From words' : stage.view.tracing ? 'Photo to trace' : stage.place === 'host' ? 'Host' : stage.place === 'game' ? 'Game' : 'The map'}>
            {stage.view.tracing && <Photo stage={stage} />}
            {!walking && asking && fromWords!(stage, typed!, setTyped)}
            {!walking && !asking && !stage.view.tracing && hands!.chosen.length === 0 && !stage.place && (some ? <Whole stage={stage} fit={fit} /> : <><Part name="What kind of land?"><Lands stage={stage} /></Part><Part name="What is it made of?"><Natures stage={stage} /></Part></>)}
            {!walking && !stage.view.tracing && hands!.chosen.length === 0 && stage.place && <Place stage={stage} name={stage.place} />}
            {!walking && hands!.chosen.length > 0 && <Chosen stage={stage} gone={gone} keep={keeps ?? ((name: string, blocks: Block[]) => setOwn(keep(name, blocks)))}><DrawOn hands={hands!} /></Chosen>}
          </Panel>
        </>
      )}
      <div className="p-view">
        <div className="sea" ref={sea}><i /><i /></div>
        <canvas ref={canvas} />
        {stage && over?.(stage)}
        {note && (
          <div className={said && took ? 'p-note good' : 'p-note'}>
            {note}
            {said && took && <Btn go={() => stage!.back('undo')}>Undo</Btn>}
            <Btn quiet tip="Close" pic={SIGNS.close} go={() => (said ? say('') : heard?.())} />
          </div>
        )}
      </div>
      <Line
        left={touch > 1 ? (
          <button className="p-do" onPointerEnter={() => { stage!.view.offers = true; stage!.paintSoon() }} onPointerLeave={() => { stage!.view.offers = false; stage!.paintSoon() }} onClick={() => { stage!.view.offers = false; hands!.groupTouching() }}>Make these {touch} one thing?</button>
        ) : line ? (
          <>
            <span className={tip?.must ? 'p-alarm' : undefined} data-tip={line.length > 60 ? line : undefined}>{looks && tip.more ? tip.more : line}</span>
            {tip?.fit ? <button className="p-do" onClick={() => fit('all')}>Make it fit</button> : tip && / in the water\b/.test(tip.text) ? <button className="p-do" onClick={() => { const n = hands!.ashore(); say(n === 1 ? "It's on land now." : `${n} things are on land now.`) }}>Put it on land</button> : tip?.x !== undefined && <button className="p-do" onClick={look}>{looks ? 'Done' : 'Show me'}</button>}
            {later && <button aria-label="Not now" onClick={() => (tip && stage!.look(null), putAway([...put, later]))}>Not now</button>}
          </>
        ) : <span>{stage && (walking ? 'Click or use the arrow keys to walk. Red is where Thor never gets to.' : stage.naming ? 'Click the thing it is.' : may ? does(stage.picked, hands!) : 'You can only look at this one. Drag to look around.')}</span>}
        middle={used && <Used part={used.part} near={used.near}>{percent(used.part)}% of one painting</Used>}
        right={stage && <>{may && first === null && <button type="button" onClick={() => setFirst(0)}>Show me again</button>}<Looks stage={stage} /></>}
        help={keys}
      />
      {stage && (
        <InBar>
          {may && <Undos undo={hands!.canUndo && (() => stage.back('undo'))} redo={hands!.canRedo && (() => stage.back('redo'))} />}
          {may && <Steps stage={stage} />}
          {may && children}
          {may && <Btn quiet go={() => setOpened(!opened)}>Open</Btn>}
          <Btn off={!some} on={walking} keys={walking ? 'Esc' : undefined} tip={walking ? 'Stop' : 'Walk around as Thor'} go={() => stage.walk()}>{walking ? 'Stop' : 'Walk'}</Btn>
          <input ref={photo} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void stage.lay(f); e.target.value = '' }} />
          <input ref={file} type="file" accept=".json" hidden onChange={(e) => (void load(e.target.files?.[0]), (e.target.value = ''))} />
        </InBar>
      )}
      {stage && opened && <Open desk={stage.desk} yours={yours} file={() => file.current?.click()} close={() => setOpened(false)} fail={say} came={(name) => { say(`${name} is here now.`); setTook(true) }} take={(t) => pick({ tool: 'things', asks: '', called: '', thing: t })} />}
      {stage && flat && <Side hands={hands!} onto={flat} close={() => setFlat(null)} />}
      {stage && sheet !== null && <Side hands={hands!} onto={{ sheet: true, block: -1, ...sheet }} close={(again) => { setSheet(null); if (again) stage.pick({ tool: 'shape', shape: 'sheet' }) }} />}
      {menu && stage && <Menu at={menu} close={() => setMenu(null)} rows={menuOf(stage, gone)} />}
      {stage && first !== null && !opened && !menu && !flat && !sheet && <FirstWalk stage={stage} at={first} go={setFirst} />}
      {keysBox}
    </Frame>
  )
}

/** says the newest one as soon as there's a quiet moment, and right away when somebody leaves */
function quietly<T>(say: (v: T) => void) {
  let waits: { v: T } | null = null, id = 0
  const now = () => { const w = waits; cancelIdleCallback(id); waits = null; if (w) say(w.v) }, soon = requestIdleCallback, gone = () => { if (document.hidden) now() }
  addEventListener('pagehide', now, true)
  document.addEventListener('visibilitychange', gone, true)
  return { say(v: T) { waits = { v }; cancelIdleCallback(id); id = soon(now, { timeout: 400 }) }, end() { now(); removeEventListener('pagehide', now, true); document.removeEventListener('visibilitychange', gone, true) } }
}

/** everything he did, the last thing on top. a click goes back to right after it */
function Steps({ stage }: { stage: Stage }) {
  const [at, open] = useState<[number, number] | null>(null), box = useRef<HTMLSpanElement>(null), { hands } = stage, all = at ? [...hands.past.before.slice(-24), hands.plan] : []
  const rows = all.slice(1).map((p, i) => ({ name: stepOf(all[i], p), off: i === all.length - 2, go: () => { hands.goBack(all.length - 2 - i); stage.old_() } })).reverse()
  return (
    <span ref={box}>
      <Btn quiet tip="All my steps" pic={SIGNS.steps} off={!hands.canUndo} go={() => { const r = box.current!.getBoundingClientRect(); open([r.left, r.bottom + 4]) }} />
      {at && <Menu at={at} close={() => open(null)} rows={[...rows, { name: 'Before all of that', go: () => { hands.goBack(all.length - 1); stage.old_() } }]} />}
    </span>
  )
}

/** what the right button can do, the same things as the keys */
function menuOf(stage: Stage, gone: (what: string) => void): ({ name: string; keys?: string; off?: boolean; go: () => void } | null)[] {
  const { hands } = stage, { chosen, plan } = hands, held = chosen.every((i) => plan.blocks[i].locked), key = (k: string, keys = {}) => () => hands.key(k, keys)
  if (!chosen.length) return [
    { name: 'Paste', keys: 'Ctrl V', go: () => stage.paste() }, { name: 'Choose all', keys: 'Ctrl A', off: !plan.blocks.length, go: key('a', { ctrl: true }) }, null,
    { name: 'Whole map', keys: '0', go: () => stage.whole() }, { name: 'Turn the map', off: !plan.blocks.length, go: () => stage.turn() }, ...(plan.blocks.some((b) => b.hidden) ? [{ name: 'Show everything', go: () => hands.flag(plan.blocks.map((_, i) => i), 'hidden', false) }] : []),
  ]
  return [
    { name: 'Copy', keys: 'Ctrl C', go: key('c', { ctrl: true }) }, { name: 'Cut', keys: 'Ctrl X', off: held, go: key('x', { ctrl: true }) }, { name: 'Paste', keys: 'Ctrl V', go: () => stage.paste() }, { name: 'Duplicate', keys: 'Ctrl D', go: key('d', { ctrl: true }) }, null,
    hands.group ? { name: 'Ungroup', keys: 'Ctrl Shift G', go: () => hands.ungroup() } : { name: 'Group', keys: 'Ctrl G', off: chosen.length < 2, go: () => hands.toGroup() },
    { name: 'Mirror', keys: 'M', off: held, go: () => hands.flip() }, { name: 'Mirror a copy', keys: 'Shift M', off: held, go: () => hands.flip(true) }, { name: 'Turn', keys: 'R', off: held, go: () => hands.turn() }, null,
    { name: held ? 'Unlock' : 'Lock', go: () => hands.flag(chosen, 'locked', !held) }, { name: 'Hide', go: () => hands.flag(chosen, 'hidden', true) }, null,
    { name: 'Delete', keys: 'Del', off: held, go: () => { hands.remove(); gone(chosen.length > 1 ? 'All of that is gone.' : goneIs(plan.blocks[chosen[0]])) } },
  ]
}

/** how close he looks. only this moves while somebody zooms */
function Looks({ stage }: { stage: Stage }) {
  const [, again] = useReducer((n: number) => n + 1, 0)
  useEffect(() => { stage.zoomed = again; return () => { stage.zoomed = () => {} } }, [stage])
  return <Zoom name="Whole map" now={stage.view.zoom / stage.view.dots} by={(way) => stage.closer(way)} all={() => stage.whole()} time={stage.hands.plan.time} />
}
