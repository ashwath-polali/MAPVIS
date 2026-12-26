import { useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { answered, ASKS, MOST_TRUE, type Ask, type Idea } from './idea.ts'
import { thin, type Thin } from './thin.ts'
import { wordsOf } from './words.ts'

type To = (where: Ask | 'all') => void

/** answers somebody kept the way they were after he saw the sentence about them. nobody gets asked the same thing twice */
const kept = new Set<string>()

/** a box to write one sentence in. it grows with the sentence, and Enter means done */
function Line({ field, say, value, set, most, hint }: { field: string; say: string; value: string; set: (v: string) => void; most: number; hint?: boolean }) {
  const box = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const fit = () => {
      const e = box.current!
      e.style.height = 'auto'
      e.style.height = `${e.scrollHeight + e.offsetHeight - e.clientHeight}px`
    }
    fit()
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [value])
  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    e.preventDefault()
    e.currentTarget.form!.requestSubmit()
  }
  return <>
    <textarea ref={box} className="line" data-field={field} rows={1} aria-label={say} placeholder={hint ? say : undefined} autoComplete="off" value={value} maxLength={most} onKeyDown={key} onChange={(e) => set(e.target.value.replace(/\s*\n\s*/g, ' '))} />
    {value.length >= most && <p className="nudge" role="status">It’s full, so say it a little shorter.</p>}
  </>
}

export function Asking({ ask, idea, put, school, visit, to }: { ask: Ask; idea: Idea; put: (i: Idea) => void; school: boolean; visit: boolean; to: To }) {
  const [title, help] = wordsOf(ask, school), form = useRef<HTMLFormElement>(null), [told, setTold] = useState(false)
  /** the true thing that's open. the others are lines of text until somebody clicks them */
  const [row, setRow] = useState(() => (idea.true.length < MOST_TRUE ? idea.true.length : -1))
  const rows = ask === 'true' ? idea.true : [], entry = rows[row] ?? { what: '', who: '' }
  const before = ASKS.indexOf(ask) - 1, after = ASKS[ASKS.indexOf(ask) + 1] ?? 'all'

  const mark = (t: Thin) => `${ask} ${t.says} ${JSON.stringify(ask === 'true' ? rows[Number(t.field.split('-')[1])] : idea[ask])}`
  /** what's thin right now. a list says it about the first line that nobody wanted to keep that way */
  const poor = (() => {
    if (ask !== 'true') return thin(ask, idea, school)
    for (let i = 0; i < rows.length; i++) {
      const t = thin('true', { ...idea, true: rows.map((r, n) => (n === i ? r : { what: '', who: '' })) }, school)
      if (t && !kept.has(mark(t))) return t
    }
    return null
  })()
  const open = poor && !kept.has(mark(poor)) ? poor : null, shown = told ? open : null
  const nothing = !answered(idea, ask) && !(ask === 'host' && idea.host.looks.trim())

  /** the cursor goes into this field. without one it's the next button's turn, so Enter always leads on.
      one that isn't on the page yet gets it as soon as it is, or somebody who types fast loses a letter */
  const want = useRef<string | null>('first')
  const focus = (field = 'next') => {
    const e = field === 'next' ? document.querySelector<HTMLElement>('.idea .next') : form.current?.querySelector<HTMLElement>(field === 'first' ? '[data-field]' : `[data-field="${field}"]`)
    want.current = e ? null : field
    e?.focus({ preventScroll: true })
    if (e instanceof HTMLTextAreaElement) e.setSelectionRange(e.value.length, e.value.length)
    return !!e
  }
  useLayoutEffect(() => { if (want.current && !focus(want.current)) focus() })

  /** opens another line of the list. one without any words in it goes away */
  const turn = (i: number) => {
    const left = idea.true.filter((t) => t.what.trim() || t.who.trim()), want = idea.true[i], at = want && left.includes(want) ? left.indexOf(want) : left.length
    put({ ...idea, true: left })
    setTold(false)
    setRow(at < MOST_TRUE ? at : -1)
    focus(at < MOST_TRUE ? `what-${at}` : 'next')
  }
  const setEntry = (some: Partial<typeof entry>) => {
    const list = [...idea.true]
    list[row] = { ...entry, ...some }
    put({ ...idea, true: list })
  }

  const next = (e?: FormEvent) => {
    e?.preventDefault()
    const at = (document.activeElement as HTMLElement | null)?.dataset.field ?? '', typing = e && at.endsWith(`-${row}`)
    // enter in the list goes from what to who and then to a new line, and an empty line means there's nothing more to say
    if (ask === 'true' && typing && entry.what.trim()) {
      if (at.startsWith('what') && school && !entry.who.trim() && !shown) return focus(`who-${row}`)
      if (open && !shown) return (setTold(true), focus(open.field))
      if (shown) kept.add(mark(shown))
      return turn(rows.length)
    }
    if (ask === 'host' && at === 'name' && idea.host.name.trim() && !idea.host.looks.trim() && !shown) return focus('looks')
    if (open && !shown) {
      setTold(true)
      const line = Number(open.field.split('-')[1])
      if (ask === 'true') setRow(line)
      return focus(open.field)
    }
    if (shown) kept.add(mark(shown))
    if (ask === 'true') put({ ...idea, true: idea.true.filter((t) => t.what.trim() || t.who.trim()) })
    to(visit ? 'all' : after)
  }
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    if (before >= 0 || visit) to(visit ? 'all' : ASKS[before])
  }
  const { host } = idea, setHost = (some: Partial<Idea['host']>) => put({ ...idea, host: { ...host, ...some } })
  const sentence = (field: string) => shown?.field === field && <p className="nudge" role="alert">{shown.says}</p>
  const check = (says: string, on: boolean, set: () => void) => <button type="button" role="checkbox" aria-checked={on} data-field="yes" className="check" onClick={set}><i />{says}</button>

  return (
    <>
      <form className={`asking${rows.length > 2 ? ' many-rows' : ''}`} id="asking" ref={form} onSubmit={next} onKeyDown={key}>
        <nav className="beads" aria-label="The five questions">
          <button type="button" className="chevron" aria-label="Back" disabled={before < 0 && !visit} onClick={() => to(visit ? 'all' : ASKS[before])} />
          {ASKS.map((a) => <button key={a} type="button" className={`bead${answered(idea, a) ? ' full' : ''}`} aria-current={a === ask ? 'step' : undefined} aria-label={wordsOf(a, school)[0]} data-tip={wordsOf(a, school)[0]} onClick={() => to(a)}><i /></button>)}
        </nav>
        <h1>{title}</h1>
        <p className="help">{help}</p>
        {(ask === 'about' || ask === 'big' || ask === 'game') && <>
          <Line field={ask} say={title} value={idea[ask]} most={ask === 'about' ? 40 : ask === 'big' ? 90 : 130} set={(v) => put({ ...idea, [ask]: v })} />
          {sentence(ask)}
        </>}
        {ask === 'true' && <ul>
          {[...rows, ...(row === rows.length ? [entry] : [])].map((t, i) => (i === row
            ? <li key="open" className="open">
                <Line field={`what-${i}`} say={school ? 'Something true' : 'Something to find'} hint value={entry.what} most={110} set={(what) => setEntry({ what })} />
                {sentence(`what-${i}`)}
                {school && <Line field={`who-${i}`} say="Who told you?" hint value={entry.who} most={80} set={(who) => setEntry({ who })} />}
                {sentence(`who-${i}`)}
              </li>
            : <li key={i}><button type="button" className="told" onClick={() => turn(i)}><span>{t.what}</span>{t.who.trim() && <small>{t.who}</small>}</button></li>))}
        </ul>}
        {ask === 'host' && <>
          <Line field="name" say="Name" hint value={host.name} most={40} set={(name) => setHost({ name })} />
          {sentence('name')}
          <Line field="looks" say="What do they look like?" hint value={host.looks} most={90} set={(looks) => setHost({ looks })} />
          {sentence('looks')}
          {host.name.trim() && <div className="checks">
            {check('They said yes', host.yes && !host.made, () => setHost({ yes: !(host.yes && !host.made), made: undefined }))}
            {check('I made them up', !!host.made, () => setHost({ yes: !host.made, made: host.made ? undefined : true }))}
          </div>}
          {sentence('yes')}
        </>}
      </form>
      <button type="submit" form="asking" className={`button corner next${nothing || shown ? '' : ' go'}`}>{shown ? 'Go on anyway' : nothing ? 'Later' : visit ? 'Done' : 'Next'}</button>
    </>
  )
}
