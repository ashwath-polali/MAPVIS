import { useEffect, useState } from 'react'
import type { IslandPage } from '../app/island.ts'
import { codeOf } from '../app/play.ts'
import { Over } from '../ui/Say.tsx'
import { rests } from './news.ts'

// the game of an island gets written in VS Code and not in here, and somebody has to say so

const LINES = [['.\\play first', 'your lighthouse'], ['.\\play new', 'your island'], ['.\\play hand in', "when it's good"]] as const

export const NowWrite = ({ close, go }: { close: () => void; go: IslandPage['go'] }) => (
  <Over title="Now write your game" close={close}>
    <p>In the terminal of VS Code:</p>
    <div className="types">{LINES.map(([line, does]) => <Line key={line} line={line} does={does} />)}</div>
    <p className="types-more">More to copy is on <button type="button" onClick={() => { close(); go('spots') }}>Spots</button></p>
  </Over>
)

function Line({ line, does }: { line: string; does: string }) {
  const [done, setDone] = useState(false)
  return <>
    <pre>{line}</pre>
    <button type="button" className="button" onClick={() => void navigator.clipboard.writeText(line).then(() => { setDone(true); setTimeout(() => setDone(false), 1600) }, () => {})}>{done ? 'Copied' : 'Copy'}</button>
    <span className="dim">{does}</span>
  </>
}

const had = new Map<string, { at: number; is: Promise<boolean> }>()
/** if somebody handed in the code of this island already. nobody has to know that more than once a minute */
export function hasCode({ slug, spot }: { slug: string; spot: string | null }): Promise<boolean> {
  const was = had.get(slug)
  if (was && performance.now() - was.at < 60_000) return was.is
  const is = codeOf({ slug, spot }).then((c) => !!c, () => false)
  had.set(slug, { at: performance.now(), is })
  return is
}

/** somebody can play it in the game right now. one that got its yes in here still needs its code for that */
export function useInTheGame(map: IslandPage['map']): boolean | undefined {
  const code = useCode(map)
  // the list of its games only ever comes out of the game itself
  return rests(map) && (map.reviews.some((r) => r.what === 'game') && !map.files['games.json'] ? code : true)
}

/** undefined as long as nobody knows */
export function useCode({ slug, spot }: { slug: string; spot: string | null }): boolean | undefined {
  const [is, setIs] = useState<boolean>()
  useEffect(() => { let gone = false; void hasCode({ slug, spot }).then((c) => gone || setIs(c)); return () => { gone = true } }, [slug, spot])
  return is
}
