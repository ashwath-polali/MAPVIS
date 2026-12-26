import { Btn } from '../ui/pro.tsx'
import type { Here } from './Here.tsx'
import { NORMAL, SPEEDS } from './plays.ts'

/** a thing that got a move on Paint: if it does that on the island too, which one, and how fast. without one there's only the way to Paint */
export function Plays({ here, set, moves, paint }: { here: Here; set: (h: Here) => void; moves: string[]; paint?: () => void }) {
  if (!moves.length) return paint ? <Btn tip="Paint makes it move, and then it can do that here" go={paint}>Give it a move</Btn> : null
  const plays = here.plays && moves.includes(here.plays) ? here.plays : undefined, { plays: _, fps, rests, ...still } = here
  const choice = (say: string, on: boolean, h: Here, tip?: string) => <button key={say} className={`plate choice ${on ? 'on' : ''}`} aria-pressed={on} data-tip={tip} onClick={() => set(h)}><b>{say}</b></button>
  const moving: Here = { ...still, rolls: undefined, plays: plays ?? moves[0], ...(fps && { fps }) }
  return <>
    <div className="ask-row one">
      {choice('Stands still', !plays, still)}
      {choice('Moves all the time', !!plays && !rests, moving)}
      {choice('Now and then', !!plays && !!rests, { ...moving, rests: true }, 'It takes a break in between')}
    </div>
    {plays && moves.length > 1 && <><h4>What it does</h4><div className="ask-row">{moves.map((m) => choice(m.replace(/[-_]/g, ' '), m === plays, { ...here, plays: m }))}</div></>}
    {plays && <><h4>How fast</h4><div className="ask-row three">{SPEEDS.map(([say, n]) => choice(say, (fps ?? NORMAL) === n, { ...here, fps: n }))}</div></>}
  </>
}
