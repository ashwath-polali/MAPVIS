import { useEffect, useState, type ReactNode } from 'react'
import { mapvis, type Home, type Kit } from '../../server/client.ts'
import { Field, Over, useDo, Wrong } from '../ui/Say.tsx'
import type { With } from './App.tsx'
import { dropOn, TOP, useDragged } from './drag.ts'
import { NewFolder } from './FolderMenu.tsx'
import { folderTo, howMany, placeTo, tree, usePlace } from './place.ts'
import { Choice, KITS } from './roles.tsx'
import { A, go } from './way.tsx'

/** what somebody may do in a group, in the words of the page */
export const MAY = { owner: 'owner', helper: 'admin', member: 'can edit', viewer: 'can only look' } as const
/** the groups he's in. somebody who only asked isn't yet */
export const inside = (home: Home) => home.groups.filter((g) => g.role !== 'asked')
/** the groups he can make a map in */
export const canMake = (home: Home) => inside(home).filter((g) => g.role !== 'viewer')

/** a number and what it counts */
export const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`

/** the painted picture on top of a page. the ocean is only there in a group that makes islands on one, and everybody else has the map maker's room */
export const Band = ({ sea }: { sea?: boolean }) => <div className="a-band"><img src={sea ? '/look/sea.webp' : '/look/study.webp'} alt="" /></div>

/** what lies behind a page: plain paper. the ocean is only there where somebody makes islands on one. own is his own maps, without a group */
export const Under = ({ home, id, own }: { home?: Home; id?: string | null; own?: boolean }) => ((own ? home?.own : home?.groups.find((g) => g.id === id))?.kit === 'ocean' ? <div className="sea"><img src="/look/sea.webp" alt="" className="calm" /></div> : <div className="a-paper" />)

/** every page around the maps: the list at the left, a heading that says what's in here, and what's in here.
    here is the page: 'maps', 'yes', 'members', 'painting', 'settings' or 'bin' with the id of the group behind it, and 'maps', 'setup' and 'bin' alone are his own. link is what the maps are for, next to how many there are */
export function Shell({ home, again, here, folder, title, more, count, link, say, tools, children }: With & { here: string; /** the open folder */ folder?: string | null; title: string; /** right behind the title */ more?: ReactNode; count?: string; link?: ReactNode; say?: ReactNode; tools?: ReactNode; children: ReactNode }) {
  const [what, id = null] = here.split(' '), own = !id && (what === 'maps' || what === 'setup' || what === 'bin')
  return (
    <>
      <div className="a-back" />
      <nav className="a-side" aria-label="Pages">{id || own ? <Inside home={home} again={again} what={what} id={id} folder={folder ?? null} /> : <Places home={home} here={what} />}</nav>
      <main className="a-main">
        <Band sea={(own ? home.own : home.groups.find((g) => g.id === id))?.kit === 'ocean'} />
        <header className="a-head">
          <div><h1 className="n">{title}</h1>{more}{count !== undefined && <span className="a-many">{count}</span>}{link}{say && <p>{say}</p>}</div>
          {tools && <div className="a-tools">{tools}</div>}
        </header>
        {children}
      </main>
    </>
  )
}

const Item = ({ to, name, n, here, deep = -1, folder, drop = '' }: { to: string; name: string; n?: number; here?: boolean; /** how deep a folder lies */ deep?: number; folder?: string; drop?: string }) => (
  <A to={to} className={`a-item${here ? ' here' : ''}${drop}`} style={deep < 0 ? undefined : { paddingLeft: 32 + Math.min(deep, 5) * 14 }} aria-current={here ? 'page' : undefined} data-folder={folder}><span className="n">{name}</span>{n !== undefined && <i>{n}</i>}</A>
)

/** the list at the left inside a group or his own maps: all maps with the folders under them, and the pages of the group */
function Inside({ home, again, what, id, folder }: With & { what: string; id: string | null; folder: string | null }) {
  const { place, name } = usePlace(home, id, again), group = home.groups.find((g) => g.id === id), held = useDragged(), [naming, setNaming] = useState(false), maps = what === 'maps'
  const page = (on: string, says: string, n?: number) => <Item to={on === 'bin' && !id ? '/maps/bin' : `${placeTo(id)}/${on}`} name={says} n={n} here={what === on || (what === 'setup' && on === 'settings')} />
  return (
    <>
      <section><Item to="/" name="Your groups" /></section>
      <section>
        <h2 className="n">{name}</h2>
        <Item to={placeTo(id)} name="Folders and maps" n={place?.maps.length ?? group?.maps} here={maps && !folder} folder={TOP} drop={dropOn(held, TOP)} />
        {place && tree(place.folders).map(({ folder: f, deep }) => <Item key={f.id} to={folderTo(id, f.id)} name={f.name} n={howMany(place.folders, f.id)} here={maps && folder === f.id} deep={deep} folder={f.id} drop={dropOn(held, f.id)} />)}
        {place?.edits && <button type="button" className="a-item in later" onClick={() => setNaming(true)}>New folder</button>}
      </section>
      <section>
        {(group?.role === 'owner' || group?.role === 'helper') && <div className={group.waiting ? 'wants' : undefined}>{page('yes', 'Needs a yes', group.waiting)}</div>}
        {id && <>{page('members', 'Members', group?.people)}{page('painting', 'Painting')}</>}
        {page('settings', group && group.role !== 'owner' ? 'About this group' : 'Settings')}
        {page('bin', 'Deleted maps')}
      </section>
      {naming && place && <NewFolder place={place} into={maps ? folder : null} again={again} close={() => setNaming(false)} />}
    </>
  )
}

/** the list at the left on the pages that are only about him */
const Places = ({ home, here }: { home: Home; here: string }) => (
  <>
    <section>
      <Item to="/" name="Your groups" />
      {inside(home).map((g) => <Item key={g.id} to={placeTo(g.id)} name={g.name} n={g.maps} deep={0} />)}
      <Item to="/maps" name="My maps" n={home.maps.filter((m) => !m.group).length} />
    </section>
    <section>
      <Item to="/things" name="Things you made" here={here === 'things'} />
      <Item to="/settings" name="Your account" here={here === 'settings'} />
    </section>
  </>
)

/** an empty place says what goes there, and has the button for it */
export const Empty = ({ say, children }: { say: string; children?: ReactNode }) => <div className="a-empty"><p>{say}</p>{children}</div>

/** a page that can't be shown says why, and there's always a way on */
export const Lost = ({ say, to = '/', name = 'Go to your groups' }: { say: string; to?: string; name?: string }) => <><Under /><div className="a-lost"><Empty say={say}><A className="a-btn gold" to={to}>{name}</A></Empty></div></>

/** the arrow keys go from one tile to the one next to it */
export function useTiles() {
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], from = e.target as HTMLElement
      if (!way || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.over, .menu, .a-menu') || from.closest('.a-side, .a-you')) return
      // in a field the arrows belong to the words, but down leaves it
      if (from.closest('input, select, textarea') && e.key !== 'ArrowDown') return
      const all = [...document.querySelectorAll<HTMLElement>(':is(.a-tile, .a-fold) > a:first-child')], now = from.closest('.a-tile, .a-fold')?.querySelector<HTMLElement>('a:first-child'), mid = (q: HTMLElement) => { const r = q.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }
      if (!all.length) return
      e.preventDefault()
      if (!now) return all[0].focus()
      const [x, y] = mid(now), far = (q: HTMLElement) => { const [a, b] = mid(q), on = (a - x) * way[0] + (b - y) * way[1], off = Math.abs((a - x) * way[1]) + Math.abs((b - y) * way[0]); return on < 20 ? Infinity : on + off * 3 }
      const next = all.filter((q) => q !== now).sort((a, b) => far(a) - far(b))[0]
      if (next && far(next) < Infinity) next.focus()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
}

const TO = [['', 'Nothing yet', 'You can do that later in its settings'], ['game', 'A game or a website', 'Everybody in the group sees where its maps go']] as const

/** a new group: its name, what it makes and what that's for. the first thing in it is asking people in */
export function StartGroup({ again, close }: { again: () => Promise<void>; close: () => void }) {
  const [name, setName] = useState(''), [kit, setKit] = useState<Kit>('plain'), [to, setTo] = useState<'' | 'game'>(''), [game, setGame] = useState(''), [url, setUrl] = useState(''), { busy, wrong, run } = useDo()
  return (
    <Over title="New group" close={close} onSubmit={async () => { const r = await run(() => mapvis.makeGroup({ name: name.trim(), kit, game: to ? { name: game.trim(), url: url.trim(), code: '' } : null })); if (r) { await again(); go(`/group/${r.group.id}/members?invite`) } }}>
      <Field label="Its name" value={name} maxLength={60} autoFocus onChange={(e) => setName(e.target.value)} />
      <Choice name="What it makes" all={KITS} now={kit} pick={setKit} two />
      <Choice name="Connected to" all={TO} now={to} pick={setTo} two />
      {to && <div className="pair wide"><Field label="Name of the game or website" value={game} maxLength={60} onChange={(e) => setGame(e.target.value)} /><Field label="Its address" placeholder="example.com" value={url} maxLength={300} onChange={(e) => setUrl(e.target.value)} /></div>}
      <Wrong say={wrong} />
      <div className="many"><button className="button go" disabled={busy || !name.trim() || (!!to && !game.trim())}>Make the group</button><button type="button" className="button" onClick={close}>Not now</button></div>
    </Over>
  )
}
