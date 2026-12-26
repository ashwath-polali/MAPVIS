import { useCallback, useEffect, useRef, useState } from 'react'
import { mapvis } from '../../server/client.ts'
import { PAPER } from '../blocks/draw/space.ts'
import type { Drawing } from '../blocks/drawing.ts'
import { read, sorry, write } from '../blocks/file.ts'
import { Hands } from '../blocks/hands.ts'
import type { Plan } from '../blocks/plan.ts'
import { Build } from '../page/Build.tsx'
import { Desk, EMPTY } from '../page/desk.ts'
import { kept, type Kept } from '../page/kept.ts'
import css from '../page/page.css?inline'
import type { Yours } from '../page/Open.tsx'
import { loadPast } from '../page/past.ts'
import type { Stage } from '../page/stage.ts'
import { Store, type Shelf } from '../page/store.ts'
import { Over, plain } from '../ui/Say.tsx'
import { FromWords } from './FromWords.tsx'
import { fromHand } from './hand.ts'
import type { IslandPage } from './island.ts'
import { artOf, drawnOnGame } from './drawn.ts'
import { keepThing, ownThings } from './mine.ts'
import { Pins } from './Pins.tsx'
import { Safe } from '../page/Safe.tsx'
import { scoped } from './scoped.ts'
import { painted } from '../../server/gray.ts'

/** the drawing page has css of its own, and it only counts in here */
const STYLE = scoped(`${css}
.pins { position: absolute; left: 0; top: 0; pointer-events: none; }
.pins > * { position: absolute; left: 0; top: 0; width: 0; height: 0; }
.noted { position: absolute; bottom: 24px; left: 0; transform: translateX(-50%); margin: 0; display: flex; align-items: center; gap: 12px; width: max-content; max-width: 340px; padding: 4px 12px 6px; font: 16px/20px Deckhand, monospace; background: var(--ink); color: #2a1b0c; filter: drop-shadow(0 2px 0 #14212a) drop-shadow(0 -2px 0 #14212a) drop-shadow(2px 0 0 #14212a) drop-shadow(-2px 0 0 #14212a); }
.noted::after { content: ""; position: absolute; left: 50%; top: calc(100% - 1px); width: 26px; height: 25px; margin-left: -13px; background: var(--ink); clip-path: polygon(0 0, 100% 0, 50% 100%); }
.tick { flex: none; width: 24px; height: 24px; border: 3px solid #2a1b0c; pointer-events: auto; }
.tick:hover { background: #2a1b0c; box-shadow: inset 0 0 0 5px var(--ink); }
.drawing .noted, .holding .noted { opacity: .25; }`, '.build')

/** what somebody swaps out stays in the list behind Open until the page is closed. the server has the rest */
const shelf = (): Shelf => {
  const all = new Map<string, string>()
  return { getItem: (k) => all.get(k) ?? null, setItem: (k, v) => void all.set(k, v), removeItem: (k) => void all.delete(k) }
}

/** every other island of this account, and the ones in its groups */
async function othersOf(id: string): Promise<Yours[]> {
  const home = await mapvis.home(), groups = await Promise.all(home.groups.filter((g) => g.role !== 'asked').map((g) => mapvis.group(g.id).then((r) => r.group.maps, () => []))), seen = new Set([id])
  return [...home.maps, ...groups.flat()].flatMap((c) => {
    if (seen.has(c.id)) return []
    seen.add(c.id)
    const who = c.people.some((p) => p.id === home.me?.id) ? '' : c.people[0]?.nick ?? ''
    return [{ id: c.id, name: c.title, who, picture: c.picture, when: Date.parse(c.changed.at), plan: async () => { const { map } = await mapvis.map(c.id), f = map.files['plan.json']; return f ? read(await (await fetch(f.url)).text()) : { id: c.id, name: c.title, blocks: [] } } }]
  })
}

/** the plan on a table. undo goes on where it was before the page was closed */
function table(plan: Plan, id: string): Desk {
  const now = { ...plan, key: id }, hands = new Hands(now), desk = new Desk(hands, new Store(shelf()), `map ${id}`)
  hands.pencil = true
  // a picture that takes longer than this waits until the mouse rests, and a copy goes along until then
  desk.own = { id: plan.id, name: plan.name }
  desk.asks = false
  void loadPast(desk.tab).then((p) => p && (write(p.plan) === write(now) ? hands.addPast(p.before, p.after) : hands.addPast([...p.before, p.plan], [])))
  return desk
}

/** what the page Paint said the painter would get wrong. somebody comes here to change it, so it stands over that thing until it's another one */
type Look = { name: string; say: string; was?: string }
/** the yes somebody gave up on purpose, so he only gets asked once */
const KNOWS = 'mapvis.knows'
const looksOf = (id: string) => `mapvis.looks.${id}`, those = (plan: Plan, name: string) => JSON.stringify(plan.blocks.filter((b) => b.name === name))
function told(id: string): Look[] {
  try { return JSON.parse(sessionStorage.getItem(looksOf(id)) ?? '[]') as Look[] } catch { return [] }
}
/** the upper end of a thing in the middle, in pixels of the picture */
function over_({ sheet, bounds: b }: Drawing, who: number[]): [number, number] | null {
  let y0 = 0, n = 0, sum = 0
  for (let y = Math.max(0, b.y0); y < Math.min(PAPER.h, b.y1); y++) for (let x = Math.max(0, b.x0), p = y * PAPER.w + x; x < Math.min(PAPER.w, b.x1); x++, p++) if (sheet.part[p] && who.includes(sheet.who[p])) { if (!n) y0 = y; sum += x; n++ }
  return n ? [Math.round(sum / n), y0] : null
}

/** the drawing page on the plan.json of the open island */
export function BuildPage(props: IslandPage) {
  const yours = useCallback(() => othersOf(props.map.id), [props.map.id])
  const { map, file, change, may } = props, [desk, setDesk] = useState<Desk>(), [says, say] = useState(''), [idea, setIdea] = useState<string | null>(null), [own, setOwn] = useState(kept), [done, setDone] = useState<string[]>([]), mine = useRef<string | null>(null), named = useRef(map), [looks, setLooks] = useState<Look[]>(() => told(map.id))
  const sha = map.files['plan.json']?.sha, asked = map.files['idea.json']?.sha, builds = may.includes('build')
  named.current = map
  /** plan.json always has the name of this island, also when the drawing came from another one */
  const text = (p: Plan) => write({ ...p, id: named.current.slug, name: named.current.title })

  useEffect(() => {
    let gone = false
    const start = async () => {
      const got = await file('plan.json').then((b) => b?.text() ?? null)
      if (gone) return
      const lost: string[] = [], made = table({ ...(got ? read(got, lost) : EMPTY), id: map.slug, name: map.title }, map.id)
      if (lost.length) say(sorry(lost))
      mine.current = text(made.hands.plan)
      setDesk(made)
    }
    start().catch((e) => gone || say(plain(e, "Your drawing can't be opened. Load the page again.")))
    return () => { gone = true }
    // the table stays as long as this island is open
  }, [map.id])

  useEffect(() => { if (builds) void ownThings().then(setOwn, () => {}) }, [builds])
  // what he drew for his game can stand on the island too
  const [drew, setDrew] = useState<Kept[]>([]), art = artOf(map.files).map(([, f]) => f.sha).join()
  useEffect(() => { if (builds) void drawnOnGame(map.files, file).then(setDrew) }, [builds, art])
  useEffect(() => void file('idea.json').then((b) => b?.text() ?? null).then(setIdea).catch(() => {}), [map.id, asked])

  // somebody else saved, or he went back to an old version. what changed in here comes by too, and it's on the table already
  useEffect(() => {
    if (!desk || !sha || sha.startsWith('new')) return
    const was = desk.hands.plan
    let wait = 0
    void file('plan.json').then((b) => b?.text()).then((got) => {
      if (!got || got === mine.current) return
      const plan = read(got), now = text(plan), lands = () => {
        // after a change of his own the server asks him, and in the middle of something it waits a moment
        if (desk.hands.plan !== was || now === text(was)) return
        if (desk.hands.busy) return void (wait = window.setTimeout(lands, 300))
        mine.current = now
        desk.comes(plan)
      }
      lands()
    }).catch(() => {})
    return () => clearTimeout(wait)
  }, [sha, desk])

  // a yes for the paint is one for exactly this drawing. the first change waits until he said that he wants it anyway, and whoever says yes himself doesn't need to know
  const yes = map.reviews.find((r) => r.what === 'paint' && !r.thing), holds = !!yes && yes.answer === 'yes' && yes.still && !may.includes('answer') && !map.paintings.some((j) => j.what === 'island' && j.review === yes.id && j.state !== 'refused') && sessionStorage.getItem(KNOWS) !== yes.id
  const [waits, setWaits] = useState<string | null>(null), [asks, setAsks] = useState(false), pressed = useRef(false)
  useEffect(() => {
    const see = (e: PointerEvent) => { pressed.current = e.type === 'pointerdown'; if (!pressed.current) setAsks(true) }, all = ['pointerdown', 'pointerup', 'pointercancel'] as const
    for (const what of all) addEventListener(what, see, true)
    return () => { for (const what of all) removeEventListener(what, see, true) }
  }, [])
  const keepYes = () => {
    const { hands } = desk!
    while (hands.canUndo && text(hands.plan) !== mine.current) hands.undo()
    if (text(hands.plan) !== mine.current) desk!.comes(read(mine.current!))
    setWaits(null)
  }
  const changeIt = () => { sessionStorage.setItem(KNOWS, yes!.id); setWaits(null); change({ 'plan.json': (mine.current = waits!) }) }

  const keepLooks = (now: Look[]) => { setLooks(now); sessionStorage.setItem(looksOf(map.id), JSON.stringify(now)) }
  const changed = (plan: Plan) => {
    const now = text(plan), still = looks.filter((l) => !l.was || l.was === those(plan, l.name))
    if (still.length < looks.length) keepLooks(still)
    if (!builds) return
    if (now === mine.current) return setWaits(null)
    if (!holds) return change({ 'plan.json': (mine.current = now) })
    if (waits === null) setAsks(!pressed.current)
    setWaits(now)
  }
  /** a thing from the page Things hangs on the mouse here */
  const start = (s: Stage) => {
    const thing = builds && fromHand()
    if (thing) return s.pick({ tool: 'things', thing: { id: thing.id, blocks: thing.blocks } })
    const { hands } = s, now = builds ? looks.map((l) => ({ ...l, was: l.was ?? those(hands.plan, l.name) })).filter((l) => l.was === those(hands.plan, l.name) && l.was !== '[]') : []
    keepLooks(now)
    if (now.length) hands.choose(hands.plan.blocks.flatMap((b, i) => (b.name === now[0].name ? [i] : [])))
  }

  // what somebody wrote when it wasn't good enough yet. his notes lie on the island until they're ticked off
  const last = map.reviews.find((r) => r.answer && r.what !== 'game'), sent = last?.answer === 'not yet' ? last : null
  const notes = sent?.notes.filter((n) => n.on === 'blocks' && !n.done && !done.includes(n.id)) ?? [], words = sent?.words && !done.includes(sent.id) ? `${sent.answeredBy}: ${sent.words}` : ''
  const tick = (id: string) => {
    setDone([...done, id])
    mapvis.changeNote(id, { done: true }).catch((e) => (setDone(done), say(plain(e))))
  }
  const signs = ({ view, hands }: Stage) => (
    <Pins view={view}>
      {!view.thor && looks.map((l) => { const at = over_(hands.drawing, hands.plan.blocks.flatMap((b, i) => (b.name === l.name ? [hands.drawing.blocks[i]?.who ?? -1] : []))); return at && <div key={l.name} data-x={at[0]} data-y={at[1]}><p className="noted">{l.say}</p></div> })}
      {!view.thor && notes.map((n) => <div key={n.id} data-x={n.x} data-y={n.y}><p className="noted">{n.says}{builds && <button className="tick" aria-label="Done" data-tip="Done" onClick={() => tick(n.id)} />}</p></div>)}
    </Pins>
  )
  return (
    <div className="build">
      <style>{STYLE}</style>
      <Safe back={() => desk?.hands.undo()}><Build desk={desk} yours={yours} may={builds} finished={painted(map.files)} idea={map.live !== null ? null : idea} says={says || words} heard={() => (says ? say('') : setDone([...done, sent!.id]))} own={[...own, ...drew]} keeps={(name, blocks) => void keepThing(name, blocks).then(setOwn)} here={start} over={signs} changed={changed} fromWords={(stage, text, say) => <FromWords map={map} may={may} stage={stage} text={text} say={say} />} /></Safe>
      {waits !== null && asks && (
        <Over comes title="A change takes its yes away." close={keepYes}>
          <div className="many"><button type="button" className="button" onClick={keepYes}>Keep the yes</button><button type="button" className="button" onClick={changeIt}>Change it</button></div>
        </Over>
      )}
    </div>
  )
}
