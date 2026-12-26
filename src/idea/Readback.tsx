import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { answered, asSentence, asThing, type Ask, type Idea } from './idea.ts'
import { settle } from './settle.ts'
import { wordsOf } from './words.ts'

/** as many steps as idea.css has for data-size */
const SIZES = 7

/** the whole idea in words. with edit every answer is a button that leads to its question, and what nobody knows yet is the question itself */
export function Readback({ idea, school = true, edit }: { idea: Idea; school?: boolean; edit?: (ask: Ask) => void }) {
  const box = useRef<HTMLDivElement>(null), { host } = idea, big = asThing(idea.big)
  // somebody who wrote a lot gets smaller letters, until all of it lies inside of the dotted line
  const fit = () => {
    const e = box.current
    if (!e) return
    const room = e.parentElement!
    e.style.translate = ''
    delete room.dataset.long
    for (let n = 0; n < SIZES; n++) {
      e.dataset.size = String(n)
      const by = settle(e, innerHeight / (n < SIZES - 1 ? 24 : 80))
      if (by !== undefined) return void (e.style.translate = `0 ${by}px`)
    }
    // all six boxes full to the last letter in a small window. that one scrolls
    room.dataset.long = ''
  }
  // every time, because the notes and the buttons around it come and go
  useLayoutEffect(fit)
  useLayoutEffect(() => {
    void document.fonts.ready.then(fit)
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [])

  const part = (ask: Ask, className: string, children: ReactNode) => {
    const all = `${className}${answered(idea, ask) ? '' : ' open'}`
    return edit ? <button type="button" className={all} onClick={() => edit(ask)}>{children}</button> : <div className={all}>{children}</div>
  }
  const asks = (ask: Ask) => wordsOf(ask, school)[0], ring = <i className="ring" />, gap = <i className="gap">&ensp; </i>
  return (
    <div className="room">
      <div className="readback" ref={box}>
        {part('about', 'r-about', <b className="n">{idea.about.trim() || asks('about')}</b>)}
        {big && <p className="r-see">From far away you see</p>}
        {part('big', 'r-big', <h1>{big || asks('big')}</h1>)}
        {part('game', 'r-game', idea.game.trim() ? asSentence(idea.game) : asks('game'))}
        <ul>
          {idea.true.map((t, i) => <li key={i}>{part('true', 'r-true', <>{ring}<span>{asSentence(t.what)}{t.who.trim() && <>{gap}<small>{t.who}</small></>}</span></>)}</li>)}
          {!idea.true.length && <li>{part('true', 'r-true', <>{ring}<span>{asks('true')}</span></>)}</li>}
          <li>{part('host', 'r-true', <>{ring}<span>{host.name.trim() || asks('host')}{host.looks.trim() && <>{gap}<small className="looks">{host.looks}</small></>}{host.name.trim() && !host.yes && <>{gap}<small className="asked">Did they say yes?</small></>}</span></>)}</li>
        </ul>
      </div>
    </div>
  )
}
