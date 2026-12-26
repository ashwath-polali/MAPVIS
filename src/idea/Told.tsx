import { Part } from '../ui/pro.tsx'
import { answered, ASKS, asSentence, asThing, type Ask, type Idea } from './idea.ts'
import type { ReactNode } from 'react'
import { wordsOf } from './words.ts'

/** the idea for somebody who only looks: the same questions as in the form, with what got answered under them. a question nobody answered isn't there */
export function Told({ idea, school, live }: { idea: Idea; school: boolean; /** it's in the game, so nobody asks any more if the host said yes */ live?: boolean }) {
  const { host } = idea, big = asThing(idea.big), all = ASKS.filter((a) => answered(idea, a))
  const said: Record<Ask, ReactNode> = {
    about: <p>{idea.about.trim()}</p>,
    big: <p>{asSentence(big)}</p>,
    game: <p>{asSentence(idea.game)}</p>,
    true: idea.true.filter((t) => t.what.trim()).map((t, i) => <p key={i}>{asSentence(t.what)}{t.who.trim() && <small>From {t.who.trim()}</small>}</p>),
    host: <p>{host.name.trim()}{host.looks.trim() && <small>{asSentence(host.looks)}</small>}{!live && host.name.trim() && <small>{host.made ? 'Made up' : host.yes ? 'They said yes' : "Nobody asked them yet"}</small>}</p>,
  }
  return <div className="idea-told">{all.length ? all.map((a) => <Part key={a} name={wordsOf(a, school)[0]}>{said[a]}</Part>) : <Part name="Nothing here"><p>Nobody wrote an idea for this one.</p></Part>}</div>
}
