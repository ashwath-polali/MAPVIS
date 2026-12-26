import { useEffect, useState } from 'react'
import { mapvis, type Review } from '../../server/client.ts'
import { useInTheGame } from '../finish/NowWrite.tsx'
import type { IslandPage } from '../app/island.ts'
import { litUp } from '../app/told.ts'
import { NotYet } from '../app/WaitingPage.tsx'
import { Btn, InBar } from '../ui/pro.tsx'
import { useDo, Wrong } from '../ui/Say.tsx'
import { answered, FILE, MAIN, read, write, type Ask, type Idea } from './idea.ts'
import type { ReactNode } from 'react'

/** the whole idea, and in the bar what to do with it. to is only there for somebody who builds the island */
export function Read({ undos, idea, school, to, form, ...page }: IslandPage & { undos: ReactNode; idea: Idea; school: boolean; to?: (ask: Ask) => void; /** what's in it, to read or to write */ form: ReactNode }) {
  const { busy, wrong, setWrong, run } = useDo(), [fresh, setFresh] = useState<Review>(), [then, setThen] = useState<string>(), [back, setBack] = useState(false), { map, save, may } = page
  // fresh is what the server said right after he asked. as soon as the island knows more than that, the island is right
  const there = map.reviews.find((r) => r.what === 'idea'), last = fresh && (!there || (there.id === fresh.id ? !there.answer : there.at < fresh.at)) ? fresh : there
  const waits = !!last && !last.answer, checks = may.includes('answer')
  // nobody has to answer anything about an island that's in the game
  const missing = useInTheGame(map) ? undefined : MAIN.find((a) => !answered(idea, a))

  // what he asked with, to see if he changed something since then
  useEffect(() => {
    let gone = false
    setThen(undefined)
    if (last) void mapvis.review(last.id).then((r) => fetch(r.files[FILE].url)).then((r) => r.text()).then((t) => gone || setThen(write(read(t))), () => {})
    return () => { gone = true }
  }, [last?.id])
  const same = then === undefined ? !!last?.still : then === write(idea)

  const ask = () => run(async () => {
    // when this doesn't work, the bar on top says why already
    if (!(await save().then(() => true, () => false))) return
    if (waits) await mapvis.takeBack(last!.id)
    setFresh((await mapvis.ask(map.id, 'idea', '')).review)
  })
  // who may say yes doesn't have to ask somebody else for it
  const own = () => run(async () => {
    if (!(await save().then(() => true, () => false))) return
    setFresh((await mapvis.answer((await mapvis.ask(map.id, 'idea', '')).review.id, 'yes', '')).review)
  })
  const answer = (what: 'yes' | 'not yet', words = '') => run(async () => {
    setFresh((await mapvis.answer(last!.id, what, words)).review)
    setBack(false)
  })

  let say = '', buttons = null
  if (waits && checks) {
    say = `${[`${last.by} has an idea`, litUp(last.lighthouse)].filter(Boolean).join(', ')}.`
    buttons = <><Btn off={busy} go={() => setBack(true)}>Send it back</Btn><Btn gold off={busy} go={() => void answer('yes')}>Yes</Btn></>
  } else if (!to) buttons = null
  else if (missing) buttons = <Btn gold tip="To the next empty box" go={() => to(missing)}>Next question</Btn>
  else if (!school) buttons = null
  else if (last?.answer === 'yes' && same) [say, buttons] = [`${last.answeredBy} said yes.`, null]
  else if (checks) buttons = <Btn gold off={busy} go={() => void own()}>Say yes to it</Btn>
  else if (waits && same) [say, buttons] = [`${map.group!.owner} has it now, and you can already draw.`, null]
  else if (last?.answer === 'not yet' && same) [say, buttons] = ['Click the words you want to change.', null]
  else buttons = <Btn gold off={busy} go={() => void ask()}>{last ? 'Ask again' : 'Ask for a yes'}</Btn>

  return (
    <>
      {form}
      {last?.answer === 'not yet' && <div className="sent-back"><b className="n">{last.answeredBy}</b><p className="n">{last.words}</p></div>}
      {wrong && !back ? <button type="button" className="plate say idea-say" onClick={() => setWrong('')}><Wrong say={wrong} /></button> : say && <p className="plate say idea-say">{say}</p>}
      <InBar>{undos}{buttons}</InBar>
      {back && last && <NotYet title={map.title} ask="What should be different?" word="Send it back" close={() => setBack(false)} send={async (words) => void (await answer('not yet', words))} busy={busy} wrong={wrong} />}
    </>
  )
}
