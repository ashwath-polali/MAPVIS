import { Fragment, type ReactNode, useEffect, useState } from 'react'
import type { IslandPage, PageName } from '../app/island.ts'
import type { Spot } from '../../server/client.ts'
import { Btn, Panel, Rail, Row, Tool } from '../ui/pro.tsx'
import { isArea } from './Areas.tsx'
import { hereOf } from './Here.tsx'
import { json, type Way } from './kit.tsx'
import { shown } from './names.ts'
import { sendTo } from './wrong.ts'

// "Floor and people" is two pages, and nobody should have to know that. both have the same tools and the same list, the island lies at the same place, and a tool of the other page opens it

type Half = Extract<PageName, 'finish' | 'spots'>
/** W, A, S and D are Thor's */
export const TOOLS = [
  ['walk', 'Walk', 'V', 'finish', 'Click, and Thor goes there'],
  ['floor', 'Floor', 'F', 'finish', 'Where Thor walks, and what he walks behind'],
  ['ground', 'Ground', 'G', 'finish', 'What the ground is made of'],
  ['alive', 'Alive', 'L', 'finish', 'What moves and what glows'],
  ['spots', 'People', 'P', 'spots', 'Who stands there, and where Thor goes'],
  ['dock', 'Dock', 'K', 'spots', 'Where the ship stops'],
  ['walks', 'Paths', 'R', 'spots', 'The lines somebody walks along'],
  ['areas', 'Areas', 'E', 'spots', 'A piece of the ground with a name, for your code'],
] as const
type Id = (typeof TOOLS)[number][0]
const PICS: Partial<Record<Id, string>> = { floor: 'path', ground: 'patch', alive: 'fire', spots: 'notice-board', dock: 'ship', walks: 'line', areas: 'round-floor' }
export const TIPS = Object.fromEntries(TOOLS.map(([id, , , , tip]) => [id, tip])) as Record<Id, string>
export const TOOL_KEYS = TOOLS.map(([, name, keys]): [string, string] => [name, keys])

/** opens the other half with a tool in the hand, and with whoever got clicked */
export const across = (go: IslandPage['go'], id: Id, pick?: string) => { const page = TOOLS.find(([t]) => t === id)![3]; sendTo({ say: '', there: false, page, tool: id, ...(pick && { pick }) }); go(page) }
/** the tool for a key, on whichever half it is */
export const toolFor = (key: string) => TOOLS.find(([, , k]) => k.toLowerCase() === key.toLowerCase())

export function Tools({ half, now, pick, off, builds, go, kit }: { /** a dock is for the ship of a game */ kit: 'plain' | 'ocean'; half: Half; now: string; pick: (id: Id) => void; off: (id: Id) => boolean; builds: boolean; go: IslandPage['go'] }) {
  return <Rail>{TOOLS.filter(([id]) => id !== 'dock' || kit === 'ocean').map(([id, name, keys, page, tip], i) => (
    <Fragment key={id}>
      {i > 0 && TOOLS[i - 1][3] !== page && <hr />}
      <Tool name={name} tip={tip} keys={keys} on={page === half && id === now} off={page === half ? off(id) : !builds && id !== 'walk' && id !== 'spots'} go={() => (page === half ? pick(id) : across(go, id))}
        pic={id === 'walk' ? <span className="thor-pic" /> : <img className="pixels" src={`/icons/${PICS[id]}.png`} alt="" />} />
    </Fragment>
  ))}</Rail>
}

/** the host and the game stand on top of the list, like on Build */
export const first = (q: { name: string }) => (q.name === 'host' ? 2 : q.name === 'game' ? 1 : 0)
/** everybody and everything that has a place on the island */
export function OnIsland({ spots, walks, dock, is, open, add, rename, renameWalk }: { spots: Spot[]; walks: Way[]; dock: boolean; /** what's open: a spot, "walk name", or "dock" */ is?: string; open: (id: 'spots' | 'dock' | 'walks' | 'areas', name?: string) => void
  /** one click on the picture after this puts something new there */ add?: () => void; rename?: (q: Spot, said: string) => void; renameWalk?: (q: Way, said: string) => void }): ReactNode {
  return (
    <Panel title="On the map">
      {[...spots].sort((a, b) => first(b) - first(a)).map((q) => <Row key={q.name} pic={<i className={`mark ${q.placement || hereOf(q)?.who ? 'folk' : isArea(q) ? 'area' : ''}`} />} name={shown(q.name, q.label)} on={is === q.name} go={() => open(isArea(q) ? 'areas' : 'spots', q.name)} rename={rename && ((said) => rename(q, said))} />)}
      {dock && <Row pic={<img className="pixels" src="/icons/ship.png" alt="" />} name="Dock" on={is === 'dock'} go={() => open('dock')} />}
      {walks.map((q) => <Row key={`walk ${q.name}`} pic={<i className="mark way" />} name={shown(q.name)} on={is === `walk ${q.name}`} go={() => open('walks', q.name)} rename={renameWalk && ((said) => renameWalk(q, said))} />)}
      {add && <div className="adds-here"><Btn go={add}>Add somebody or something</Btn></div>}
      {!spots.length && !dock && <p className="p-none">Whoever and whatever you put on it shows up here.</p>}
    </Panel>
  )
}
/** the walks and the dock, for the half that doesn't have them in its hands */
export function useWays({ map, file }: Pick<IslandPage, 'map' | 'file'>) {
  const [all, set] = useState<{ walks: Way[]; dock: boolean }>({ walks: [], dock: false }), sum = map.files['map/map.json']?.sha
  useEffect(() => { let gone = false; void file('map/map.json').then((b) => json<{ paths?: Way[] }>(b)).then((d) => gone || set({ walks: d?.paths ?? [], dock: !!d }), () => {}); return () => { gone = true } }, [map.id, sum])
  return all
}
