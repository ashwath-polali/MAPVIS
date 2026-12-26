import { backOrOn, Frame, Line, Panel, Undos, useKeys } from '../ui/pro.tsx'
import { ON_IDEA } from '../page/shortcuts.ts'
import { Form } from './Form.tsx'
import { Readback } from './Readback.tsx'
import './pro.css'
import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { IslandPage } from '../app/island.ts'
import { plain } from '../ui/Say.tsx'
import { answered, ASKS, FILE, MAIN, read, write, type Ask, type Idea } from './idea.ts'
import './idea.css'
import { FAR, FIRST, ISLES, lookAt, OWN, PLACE, tipOf } from './isles.ts'
import { Read } from './Read.tsx'
import { Pin, Voyage } from './Voyage.tsx'

/** one of the five questions, or everything read back. it's in the address behind the #, so the arrow back of the browser goes one question back */
type Where = Ask | 'all'
const inAddress = () => [...ASKS, 'all' as const].find((w) => `#${w}` === location.hash)
const start = (i: Idea): Where => (MAIN.every((a) => answered(i, a)) ? 'all' : ASKS.find((a) => !answered(i, a))!)

/** what an island is for: five questions, and an ocean that shows how the finished islands answered them */
export function IdeaPage(page: IslandPage) {
  const { map, file, change, may } = page, builds = may.includes('build'), school = !!map.group
  /** the painting of one that's in the game. nobody has to come up with anything there, so it shows itself and not how the others did it */
  const mine = map.live !== null ? map.files['map/scene.png']?.url : undefined
  const [idea, setIdea] = useState<Idea>(), [where, setWhere] = useState<Where>(), [wrong, setWrong] = useState(''), [picks, setPicks] = useState(FIRST)
  /** what was written here last, and how often, to know when it was somebody else */
  const wrote = useRef({ text: '', times: 0 }), sha = map.files[FILE]?.sha

  useEffect(() => {
    let gone = false
    const { times } = wrote.current
    void file(FILE).then(async (b) => {
      const text = b ? await b.text() : null
      // somebody who typed on in the meantime keeps his own words
      if (gone || times !== wrote.current.times || (times && text === wrote.current.text)) return
      const got = read(text)
      // the name he gave the map is most likely what it's about
      if (text === null) got.about = map.title
      setIdea(got)
      setWrong('')
      setWhere((w) => {
        const to = w ?? (builds && !mine ? inAddress() ?? start(got) : 'all')
        if (!w) history.replaceState(null, '', `#${to}`)
        return to
      })
    }, (e) => gone || setWrong(plain(e)))
    return () => { gone = true }
  }, [sha])

  useEffect(() => {
    const back = () => setWhere((w) => inAddress() ?? w)
    addEventListener('popstate', back)
    return () => removeEventListener('popstate', back)
  }, [])

  // everything somebody types in one box without a break is one step
  const steps = useRef<{ undo: Idea[]; redo: Idea[]; ask: string; at: number }>({ undo: [], redo: [], ask: '', at: 0 }), [, again] = useReducer((n: number) => n + 1, 0), [keys, keysBox] = useKeys(ON_IDEA)
  const put = (next: Idea) => {
    const s = steps.current, ask = ASKS.find((a) => JSON.stringify(idea?.[a]) !== JSON.stringify(next[a])) ?? '', now = performance.now()
    if (idea && ask && (ask !== s.ask || now - s.at > 1200)) s.undo = [...s.undo.slice(-80), idea]
    Object.assign(s, { ask, at: now, redo: [] })
    keep(next)
  }
  const jump = (way: 'undo' | 'redo') => {
    const s = steps.current, was = builds && s[way].at(-1), other = way === 'undo' ? 'redo' : 'undo'
    if (!was || !idea) return
    Object.assign(s, { [way]: s[way].slice(0, -1), [other]: [...s[other], idea], ask: '' })
    keep(was)
    again()
  }
  const back = useRef(jump)
  back.current = jump
  useEffect(() => {
    // the browser only knows what was typed in the one box, and this knows all of them
    const key = (e: KeyboardEvent) => { const way = (e.target as Element).closest?.('.p-over, .over') ? null : backOrOn(e); if (way) { e.preventDefault(); back.current(way) } }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  }, [])
  const keep = (next: Idea) => {
    const text = write(next)
    setIdea(next)
    if (wrote.current.text === text) return
    wrote.current = { text, times: wrote.current.times + 1 }
    change({ [FILE]: text })
  }
  /** to the box of a question that has no answer yet */
  const to = (w: Where) => {
    setWhere(w)
    document.querySelector<HTMLElement>(`[data-ask="${w}"] :is(input, textarea)`)?.focus()
  }

  const example = !where || mine || where === 'about' || where === 'all' ? null : where === 'true' && !school ? 'found' : where, isle = example && ISLES.find((i) => i.id === picks[example])!
  const look = useMemo(() => (mine ? OWN : example && isle ? lookAt(isle, example) : where === 'all' ? PLACE : FAR), [mine, example, isle, where])
  const shot = example && isle?.shots[example], name = idea?.about.trim() || '?'
  const another = () => example && setPicks({ ...picks, [example]: ISLES[(ISLES.indexOf(isle!) + 1) % ISLES.length].id })

  return (
    <Frame className="idea-page" rail={false} list={false}>
    <div className="p-view"><div className={`idea on-${where ?? 'way'}`}>
      <Voyage look={look} mine={mine}>
        {where === 'about' && !mine && ISLES.map((i) => <Pin key={i.id} x={i.x} y={i.y + 236} className="isle-name"><b className="n">{i.name}</b></Pin>)}
        {where === 'about' && !mine && <Pin x={0} y={0} className="this-one"><b className={`n${/\S{9}|.{17}/.test(name) ? ' long' : ''}`}>{name}</b></Pin>}
        {where === 'all' && builds && !mine && <Pin x={231} y={62}><img className="pencil pixels" src="/look/pencil.webp" alt="" /></Pin>}
        {shot && <Pin key={`${isle.id} ${example}`} {...tipOf(isle, example)} className="says"><div><b className="n">{isle.name}</b><p>{shot.says}</p>{shot.by && <small>{shot.by}</small>}</div></Pin>}
      </Voyage>
      {shot && <p className="only-example">Only an example. This is how {isle.name} did it.</p>}
      {example && <button type="button" className="button another" onClick={another}>Another example</button>}
    </div></div>
    <Panel right className="idea-side" title={mine ? 'The idea' : 'Your idea'}>
      {idea && where && <Read {...page} undos={builds && <Undos undo={!!steps.current.undo.length && (() => jump('undo'))} redo={!!steps.current.redo.length && (() => jump('redo'))} />} idea={idea} school={school} to={builds ? to : undefined} form={builds ? <Form idea={idea} put={put} school={school} look={setWhere} live={!!mine} /> : <Readback idea={idea} school={school} edit={undefined} />} />}
    </Panel>
    <Line left={wrong ? <span className="p-alarm">{wrong}</span> : <span />} help={keys} />
    {keysBox}
    </Frame>
  )
}
