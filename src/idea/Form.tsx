import { flushSync } from 'react-dom'
import type { KeyboardEvent, ReactNode } from 'react'
import { useState } from 'react'
import { Part, Yes } from '../ui/pro.tsx'
import type { Ask, Idea } from './idea.ts'
import { ASKS, MOST_TRUE, answered } from './idea.ts'
import { thin } from './thin.ts'
import { wordsOf } from './words.ts'

/** all five questions under each other. whatever is known already stands in its box, and nothing moves while somebody types */
export function Form({ idea, put, school, look, live }: { idea: Idea; put: (next: Idea) => void; school: boolean; look: (ask: Ask) => void; /** it's in the game, so nobody has to say yes to it or gets hints */ live?: boolean }) {
  const [now, setNow] = useState<Ask | null>(null), { host } = idea, set = (some: Partial<Idea>) => put({ ...idea, ...some }), setHost = (some: Partial<Idea['host']>) => set({ host: { ...host, ...some } })
  // a new box only comes when somebody leaves the last one, so nothing moves under his hands
  const full = idea.true.filter((t) => t.what.trim()).length, [filled, setFilled] = useState(full), rows_ = Math.min(MOST_TRUE, Math.max(filled + 1, idea.true.length))
  const next = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Enter' || e.shiftKey) return
    e.preventDefault()
    flushSync(() => setFilled(full))
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>('input, textarea')], to = all[all.indexOf(e.target as HTMLElement) + 1]
    if (to) to.focus()
    else (e.target as HTMLElement).blur()
  }
  const box = (key: string, value: string, change: (v: string) => void, hint: string, most: number, rows = 1): ReactNode => rows > 1
    ? <span key={key} className="p-room"><textarea className="p-field" rows={rows} value={value} maxLength={most} placeholder={hint} aria-label={hint} spellCheck={false} onChange={(e) => change(e.target.value.replace(/\n/g, ' '))} />{value.length > most * 0.7 && <i>{most > value.length ? `${most - value.length} letters left` : 'It\'s full'}</i>}</span>
    : <input key={key} className="p-field" value={value} maxLength={most} placeholder={hint} aria-label={hint} spellCheck={false} autoComplete="off" onChange={(e) => change(e.target.value)} />
  const truths = Array.from({ length: rows_ }, (_, i) => idea.true[i] ?? { what: '', who: '' }), truth = (i: number, some: Partial<Idea['true'][number]>) => { const all = [...idea.true]; all[i] = { ...(all[i] ?? { what: '', who: '' }), ...some }; set({ true: all.filter((t, k) => k === i || t.what.trim() || t.who.trim()) }) }
  const boxes: Record<Ask, ReactNode> = {
    about: box('about', idea.about, (about) => set({ about }), 'Pottery club', 60),
    big: box('big', idea.big, (big) => set({ big }), 'A teapot that pours a waterfall', 110, 2),
    game: box('game', idea.game, (game) => set({ game }), 'Keep the clay in the middle of the wheel', 160, 3),
    true: truths.map((t, i) => <div key={i} className="truth">{box('what', t.what, (what) => truth(i, { what }), school ? 'Something true' : 'Something to find', 110, 2)}{school && i < filled ? box('who', t.who, (who) => truth(i, { who }), 'Who told you?', 40) : null}</div>),
    host: <>
      {box('name', host.name, (name) => setHost({ name }), 'Name', 40)}
      {box('looks', host.looks, (looks) => setHost({ looks }), 'Red scarf, glasses, short gray hair', 90, 2)}
      {!live && <div className="sure"><Yes name="They said yes" on={host.yes && !host.made} set={(on) => setHost({ yes: on, made: undefined })} /><Yes name="I made them up" on={!!host.made} set={(on) => setHost({ yes: on, made: on ? true : undefined })} /></div>}
    </>,
  }
  return (
    <div className="idea-form" onKeyDown={next} onFocus={(e) => { const a = (e.target as HTMLElement).closest<HTMLElement>('[data-ask]')?.dataset.ask as Ask | undefined; if (a) { setNow(a); look(a) } }} onBlur={() => { setNow(null); setFilled(full) }}>
      {ASKS.map((ask) => {
        const [title, line] = wordsOf(ask, school), more = live || now === ask || !answered(idea, ask) ? null : thin(ask, idea, school)
        return <div key={ask} data-ask={ask} className={answered(idea, ask) ? 'done' : ''}><Part name={title}>{boxes[ask]}<p className={more ? 'told' : undefined}>{more?.says ?? line}</p></Part></div>
      })}
    </div>
  )
}
