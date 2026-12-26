import { later } from '../../paint/years.ts'
import { Btn, Part } from '../../ui/pro.tsx'
import { PLACES, type Kept } from './kept.ts'
import { Choice } from './Right.tsx'

interface Props {
  kept: Kept
  year: number
  /** the later years that have a place of their own */
  own: number[]
  painted: boolean
  /** what every year is in until it gets another one, or one that comes with the game */
  go: (to: { scene?: string; stage?: number }) => void
  copy: () => void
}
/** where the game of a year happens. a later one is in the place of year 1 until somebody gives it its own */
export function WhichPlace({ kept, year, own, painted, go, copy }: Props) {
  const now = kept.scene ?? String(kept.stage ?? 1), mine: [string, string][] = year === 1 ? [['1', 'Your own']] : [['1', 'Like Year 1'], ...own.filter((y) => y !== year).map((y): [string, string] => [String(y), `Like Year ${y}`]), [String(year), 'Its own place']]
  return <>
    <Part><Choice all={[...mine, ...Object.entries(PLACES).map(([id, p]): [string, string] => [id, p.name])]} now={now} set={(id) => id !== now && go(PLACES[id] ? { scene: id } : { stage: later(Number(id)) })} /></Part>
    {year > 1 && !kept.scene && (kept.stage === year ? !painted && <Part><Btn tip="Its wall, its ground and what stands in it" go={copy}>Copy the place of Year 1</Btn></Part>
      : <Part><span className="dim">Year {kept.stage ?? 1} changes with it</span></Part>)}
  </>
}
