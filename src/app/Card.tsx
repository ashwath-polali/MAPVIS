import { useState, type ComponentProps, type MouseEvent } from 'react'
import type { Card } from '../../server/client.ts'
import { usePicture } from './pictures.ts'
import { when } from './time.ts'
import { A } from './way.tsx'

/** the outline of an island that isn't there yet */
export const Shape = ({ className }: { className?: string }) => <svg className={className} viewBox="0 0 484 434"><path d="M96 214 C98 150 170 122 246 112 C322 100 392 130 398 190 C404 250 356 262 330 290 C300 322 236 318 190 308 C132 296 94 268 96 214 Z" fill="none" stroke="#fff0cd" strokeWidth="5" strokeDasharray="2 13" strokeLinecap="round" /></svg>

/** a picture with nothing behind the island lies on the sea, and one with a sea of its own fills the card. without one there's an outline, and while the picture is still coming only after a moment */
export function Look({ url, i = 0 }: { url: string | null | undefined; i?: number }) {
  const [clear, setClear] = useState<boolean>()
  const check = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const c = Object.assign(document.createElement('canvas'), { width: 2, height: 2 }), ctx = c.getContext('2d')!
    ctx.drawImage(e.currentTarget, 0, 0, 4, 4, 0, 0, 2, 2)
    setClear(ctx.getImageData(0, 0, 1, 1).data[3] < 128)
  }
  return <span className="look" style={{ backgroundPosition: `${[4, 62, 88, 30, 74, 14, 50][i % 7]}% ${[20, 66, 24, 90, 98, 88, 6][i % 7]}%` }}>{!url && <Shape className={url === null ? '' : 'slow'} />}{url && <img src={url} alt="" draggable={false} onLoad={check} className={clear === undefined ? 'later' : clear ? 'clear' : ''} />}</span>
}
/** the picture of a map in a list */
export const Pic = ({ map, i }: { map: Card; i?: number }) => <Look url={usePicture(map)} i={i} />

/** how far a map is, in one or two words */
export function state(m: Card): [says: string, how: '' | 'teal' | 'alarm' | 'a-live'] {
  const what = m.asks.game ?? m.asks.paint ?? m.asks.idea
  if (what === 'open') return ['Needs a yes', 'teal']
  if (m.live !== null) return [m.kit === 'ocean' ? 'In the game' : 'Live', 'a-live']
  return what === 'not yet' && !m.said?.since ? ['Sent back', 'alarm'] : ['Draft', '']
}

/** one map in a list of tiles: its picture, its name, how far it is, and when somebody changed it. a click opens it */
export function Tile({ map, i, menu, where, ...more }: { map: Card; i?: number; /** the three dots, and the right mouse button */ menu?: (at: { right: number; top: number }) => void; /** the folder it lies in, when that isn't the one that's open */ where?: string } & Omit<ComponentProps<typeof A>, 'to'>) {
  const [says, how] = state(map), on = map.hand && !map.hand.mine ? map.hand.nick : ''
  return (
    <div className="a-tile small">
      <A to={`/map/${map.slug}`} {...more} onContextMenu={menu && ((e) => (e.preventDefault(), menu(corner(e))))}>
        <span className="a-pic"><Pic map={map} i={i} /></span>
        <span className="a-foot"><b className="n">{map.title}</b><span className="a-says"><em className={how}>{says}</em><i className={on ? 'teal' : ''}>{on ? `${on} is on it` : where ?? when(map.changed.at)}</i></span></span>
      </A>
      {menu && <Dots name={map.title} menu={menu} />}
    </div>
  )
}

/** where the menu of a tile opens, and it never hangs out of the window */
export const corner = (e: MouseEvent) => { const r = e.currentTarget.closest('.a-tile, .a-fold, h1, div')!.getBoundingClientRect(); return { right: Math.max(8, innerWidth - r.right + 8), top: Math.min(r.top + 40, innerHeight - 250) } }
export const Dots = ({ name, menu }: { name: string; menu: (at: { right: number; top: number }) => void }) => <button type="button" className="a-dots" aria-label={`More about ${name}`} onClick={(e) => menu(corner(e))}><i /><i /><i /></button>
