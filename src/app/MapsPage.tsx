import { useEffect, useState } from 'react'
import type { Card, Folder, Home } from '../../server/client.ts'
import './places.css'
import type { With } from './App.tsx'
import { corner, Dots, Pic, Tile } from './Card.tsx'
import { dropOn, useDrag, useDragged } from './drag.ts'
import { FolderMenu, NewFolder, type At } from './FolderMenu.tsx'
import { MapMenu } from './MapMenu.tsx'
import { NewMap } from './NewMap.tsx'
import { byName, folderOf, foldersIn, folderTo, howMany, mapsIn, placeTo, under, usePlace, wayTo } from './place.ts'
import { Empty, Lost, many, Shell, useTiles } from './Shell.tsx'
import { tidy } from './tidy.ts'
import { A, go } from './way.tsx'

/** the ones whose name starts with it come first, then the ones with it anywhere */
export function find<T>(all: T[], word: string, name: (one: T) => string): T[] {
  const w = word.trim().toLowerCase(), low = (t: T) => name(t).toLowerCase(), starts = (t: T) => low(t).split(/\W+/).some((q) => q.startsWith(w)) || low(t).startsWith(w), list = [...all].sort((a, b) => byName(name(a), name(b)))
  return w ? [...list.filter(starts), ...list.filter((t) => !starts(t) && low(t).includes(w))] : list
}

const SHOWS = [['all', 'All'], ['drafts', 'Drafts'], ['live', 'Live']] as const

/** a group or his own maps: the folders first and then the maps, and one folder of it looks the same. id is the group, and null is only his own */
export function MapsPage({ home, again, id, folder, fresh }: With & { id: string | null; folder: string | null; /** the window for a new map is open */ fresh: boolean }) {
  const { place, no, name, load } = usePlace(home, id, again), does = place && tidy(place, load), held = useDragged()
  const [word, setWord] = useState(''), [show, setShow] = useState<'all' | 'drafts' | 'live'>('all'), [menu, setMenu] = useState<{ map?: Card; folder?: Folder; at: At } | null>(null), [make, setMake] = useState<'map' | 'folder' | null>(fresh ? 'map' : null)
  const grab = useDrag(place, ({ map, folder: f }, to) => void (map ? does!.putMap(map, to) : does!.putFolder(f!, to)))
  useTiles()
  useEffect(() => { setWord(''); setShow('all') }, [folder])
  useEffect(() => { if (fresh) setMake('map') }, [fresh])
  const open = place?.folders.find((f) => f.id === folder), up = place && wayTo(place.folders, folder).at(-2)
  // somebody else can delete the folder he's in, and then he's one further up
  useEffect(() => { if (place && folder && !open) go(placeTo(id), true) }, [place, folder, open])
  if (no) return <Lost say={no} />

  const here = open?.id ?? null, inHere = !place ? [] : here ? under(place.folders, here).flatMap((f) => mapsIn(place, f.id)) : place.maps, isLive = (m: Card) => m.live !== null
  const seek = !!word.trim(), flat = seek || show !== 'all', counts = { all: inHere.length, drafts: inHere.filter((m) => !isLive(m)).length, live: inHere.filter(isLive).length }
  const folders = !place ? [] : seek ? find(place.folders, word, (f) => f.name) : show === 'all' ? foldersIn(place.folders, here) : []
  const maps = !place ? [] : find((seek ? place.maps : show === 'all' ? mapsIn(place, here) : inHere).filter((m) => show === 'all' || isLive(m) === (show === 'live')), word, (m) => m.title)
  const every = () => { setWord(''); setShow('all') }, shut = () => { setMake(null); if (fresh) go(folderTo(id, folder), true) }
  const newMap = <button type="button" className="a-btn gold" onClick={() => setMake('map')}>New map</button>

  return (
    <Shell home={home} again={again} here={id ? `maps ${id}` : 'maps'} folder={here} title={open?.name ?? name} count={place && many(inHere.length, 'map')} link={!here && <Goes home={home} id={id} />} say={!id && !here ? 'Only you see these.' : undefined}
      more={open && place?.edits && <Dots name={open.name} menu={(at) => setMenu({ folder: open, at })} />}
      tools={place && <>
        <input className="field a-find" type="search" value={word} placeholder={`Search ${name}`} aria-label={`Search ${name}`} spellCheck={false} onChange={(e) => setWord(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setWord('')} />
        {id && place.ocean && <A className="a-btn" to={`/group/${id}/ocean`}>Ocean</A>}
        {place.edits && <><button type="button" className="a-btn" onClick={() => setMake('folder')}>New folder</button>{newMap}</>}
      </>}>
      {folders.length > 0 && (
        <section>
          <header className="a-sub a-first"><h2>Folders</h2></header>
          <div className="a-folds">{folders.map((f) => (
            <div className={`a-fold${dropOn(held, f.id)}`} key={f.id} data-folder={f.id}>
              <A to={folderTo(id, f.id)} {...grab({ folder: f })} onContextMenu={(e) => { if (place!.edits) { e.preventDefault(); setMenu({ folder: f, at: corner(e) }) } }}><Peek maps={under(place!.folders, f.id).flatMap((q) => mapsIn(place!, q.id))} /><span className="f-foot"><b className="n">{f.name}</b><em>{many(howMany(place!.folders, f.id), 'map')}</em></span></A>
              {place!.edits && <Dots name={f.name} menu={(at) => setMenu({ folder: f, at })} />}
            </div>
          ))}</div>
        </section>
      )}
      {place && (inHere.length > 0 || seek) && (
        <section>
          <header className={`a-sub${folders.length ? '' : ' a-first'}`}><h2>Maps</h2>{seek && <span className="a-many">{maps.length} of {place.maps.length}</span>}
            <div className="a-switch" role="group" aria-label="Which maps">{SHOWS.map(([on, says]) => <button type="button" key={on} className={show === on ? 'on' : ''} aria-pressed={show === on} onClick={() => setShow(on)}>{says}{!seek && <i>{counts[on]}</i>}</button>)}</div>
          </header>
          {maps.length > 0 ? <div className="a-tiles small">{maps.map((m, i) => <Tile key={m.id} map={m} i={i} menu={(at) => setMenu({ map: m, at })} where={flat && folderOf(place, m.id)?.id !== here ? folderOf(place, m.id)?.name ?? name : undefined} {...grab({ map: m })} />)}</div>
            : seek ? (folders.length ? null : <Empty say={`Nothing in ${name} is called "${word.trim()}".`}><button type="button" className="a-btn" onClick={every}>Show everything</button></Empty>)
            : show !== 'all' ? <Empty say={show === 'live' ? 'No map in here is live yet.' : 'No drafts in here.'}><button type="button" className="a-btn" onClick={every}>Show all maps</button></Empty>
            : <p className="a-in">All of them are in the folders.</p>}
        </section>
      )}
      {place && !inHere.length && !seek && (
        <Empty say={here ? 'No map in this folder yet. Drag one onto it, or make a new one.' : place.edits ? 'No maps yet. Everything you make lands here, and it saves by itself.' : 'No maps yet. They show up here when somebody makes one.'}>{place.edits && newMap}</Empty>
      )}
      {held && <Dragged map={held.map} folder={held.folder} x={held.x} y={held.y} />}
      {menu?.map && <MapMenu list map={menu.map} home={home} at={menu.at} close={() => setMenu(null)} done={again} />}
      {menu?.folder && place && does && <FolderMenu folder={menu.folder} place={place} at={menu.at} close={() => setMenu(null)} again={load} tidy={{ ...does, dropFolder: async (f) => { if (f.id === here) go(folderTo(id, up?.id ?? null), true); await does.dropFolder(f) } }} />}
      {make === 'folder' && place && <NewFolder place={place} into={here} again={load} close={shut} />}
      {make === 'map' && place && <NewMap group={place.id} ocean={place.ocean} folder={here} again={again} close={shut} />}
    </Shell>
  )
}

/** what lies in a folder: one big picture and two small ones, and how many more there are */
function Peek({ maps }: { maps: Card[] }) {
  const some = [...maps].sort((a, b) => byName(a.title, b.title)).slice(0, 3), more = maps.length - some.length
  return <span className={`f-pics f-${some.length}`}>{some.map((m, i) => <span key={m.id}><Pic map={m} i={i} />{more > 0 && i === 2 && <u>+{more}</u>}</span>)}</span>
}

/** what the maps are for, so everybody knows where they go. whoever can change it gets there from here when it's nothing yet */
function Goes({ home, id }: { home: Home; id: string | null }) {
  const at = id ? home.groups.find((g) => g.id === id) : home.own, to = at?.game?.url || at?.game?.code, boss = !id || home.groups.some((g) => g.id === id && g.role === 'owner')
  if (at?.game) return <span className="a-many">Connected to {to ? <a className="a-word n" href={to} target="_blank" rel="noreferrer">{at.game.name}</a> : <span className="n">{at.game.name}</span>}</span>
  return at && boss ? <A className="a-word" to={`${placeTo(id)}/settings`}>Not connected to a game yet</A> : null
}

/** a folder looks like one */
const FolderShape = () => <svg className="a-shape" viewBox="0 0 44 36" aria-hidden><path d="M2 4h14l4 5h22v25H2z" fill="#b98a4e" /><path d="M2 13h40v21H2z" fill="#f0bd5c" /><path d="M2 13h40v2H2z" fill="#fbd486" /></svg>

/** what hangs on the mouse while he drags it */
const Dragged = ({ map, folder, x, y }: { map?: Card; folder?: Folder; x: number; y: number }) => map
  ? <div className="a-tile held" style={{ left: x, top: y, width: 200 }}><span className="a-pic"><Pic map={map} /></span><span className="a-foot"><b className="n">{map.title}</b></span></div>
  : <div className="a-fold held" style={{ left: x, top: y }}><span className="a-carry"><FolderShape /><b className="n">{folder!.name}</b></span></div>

