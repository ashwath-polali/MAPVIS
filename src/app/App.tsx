import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { mapvis, Nope, type Group, type Home } from '../../server/client.ts'
import '../ui/around.css'
import { Bar, type Way } from './Bar.tsx'
import { BinPage } from './BinPage.tsx'
import { GroupPage } from './GroupPage.tsx'
import { HomePage, type Door } from './HomePage.tsx'
import { Broke } from './Broke.tsx'
import { Island, Sorry } from './Island.tsx'
import { PAGES, type PageName } from './island.ts'
import { GroupSettings, OwnSettings } from './GroupSettings.tsx'
import { GroupsPage } from './GroupsPage.tsx'
import { JoinPage } from './JoinPage.tsx'
import { useKnown } from './group.ts'
import { MapPage } from './MapPage.tsx'
import { MapsPage } from './MapsPage.tsx'
import { MembersPage } from './MembersPage.tsx'
import { OldPage } from './OldPage.tsx'
import { PaintingPage } from './PaintingPage.tsx'
import { folderTo, placeTo, wayTo } from './place.ts'
import { PlayPage } from './PlayPage.tsx'
import { ReviewPage } from './ReviewPage.tsx'
import { PickPage, SettingsPage } from './SettingsPage.tsx'
import { ThingsPage } from './ThingsPage.tsx'
import { TOP } from './drag.ts'
import { Told } from './Told.tsx'
import { WaitingPage } from './WaitingPage.tsx'
import { Tip } from '../ui/pro.tsx'
import { go, useWay } from './way.tsx'
import '../ui/fine.css'

/** what every page that isn't an island gets */
export interface With { home: Home; again: () => Promise<void> }

/** the pages around an island look like the frame on it, and this is how their css knows */
const Around = ({ children }: { children: ReactNode }) => <div className="around">{children}</div>

/** the pages with maps on them. the arrow on a map goes back to the last one somebody was on */
const LISTS = /^\/(maps|group\/[^/]+(\/ocean|\/yes)?)(\?|$)/
let last = ''

/** the pages of a group, by the last word of their address */
const IN_GROUP: Record<string, string> = { yes: 'Needs a yes', members: 'Members', painting: 'Painting', settings: 'Settings', bin: 'Deleted maps' }

/** what the bar says about where somebody is, and null for a page that fills the window and says it itself */
function whereIs([what = '', which, page]: string[], home: Home, folder: string | null, known: Group | undefined): Way | null {
  if (!home.me || home.me.newPassword || !what || what === 'home' || what === 'join' || what === 'play') return []
  if (what === 'map' || (what === 'waiting' && which) || (what === 'group' && page === 'ocean')) return null
  const top: Way = [['Your groups', '/']], id = what === 'group' ? which : null
  if (what !== 'group' && what !== 'maps') return [...top, [{ things: 'Things you made', settings: 'Your account' }[what] ?? 'Your groups']]
  const inside = id && page === 'settings' && home.groups.find((g) => g.id === id)?.role !== 'owner' ? 'About this group' : IN_GROUP[id ? page : which]
  return [...top, [id ? home.groups.find((g) => g.id === id)?.name ?? known?.name ?? 'Group' : 'My maps', placeTo(id), TOP], ...(inside ? [[inside]] as Way : wayTo(id ? known?.folders ?? [] : home.folders, folder).map((f): Way[number] => [f.name, folderTo(id, f.id), f.id]))]
}

/** where an old address is now, and nothing when it's still the same */
function moved([what, which, page]: string[], home: Home): string | undefined {
  if (what === 'bin') return '/maps/bin'
  // everything that waits for him is in one of his groups
  if (what === 'waiting' && !which) return ((id?: string) => (id ? `/group/${id}/yes` : '/'))(home.groups.find((g) => g.waiting)?.id)
  // only a group that makes islands has an ocean
  if (what === 'group' && page && !(page in IN_GROUP) && (page !== 'ocean' || home.groups.find((g) => g.id === which)?.kit === 'plain')) return `/group/${which}`
}

export function App() {
  const way = useWay(), [home, setHome] = useState<Home>(), [wrong, setWrong] = useState<Nope>()
  const again = useCallback(async () => {
    try {
      setHome(await mapvis.home())
      setWrong(undefined)
    } catch (e) {
      setWrong(e as Nope)
    }
  }, [])
  // asked again when somebody comes back to the page, and never on a clock. the map or the group he opens comes along the first time
  useEffect(() => {
    const [what, which] = location.pathname.split('/').filter(Boolean).map(decodeURIComponent)
    if (which && (what === 'map' || what === 'group')) mapvis.soon(`${what}s`, which)
    void again()
    const look = () => document.visibilityState === 'visible' && void again()
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [again])

  const [path, search = ''] = way.split('?'), parts = path.split('/').filter(Boolean).map(decodeURIComponent), known = useKnown(parts[0] === 'group' ? parts[1] ?? null : null)
  const from = useRef('')
  useLayoutEffect(() => {
    const was = from.current
    from.current = way
    // a map in no group only knows the way to My maps, and he may have come out of a folder
    if (way === '/maps' && was.startsWith('/map/') && last.startsWith('/maps?')) go(last, true)
    else if (LISTS.test(way) && !/[?&](see|new|invite)\b/.test(way)) last = way
  }, [way])
  return <div className="app"><Tip />{home && <Bar home={home} again={again} at={whereIs(parts, home, new URLSearchParams(search).get('folder'), known)} />}<Told />{home ? <Broke at={way}><Where parts={parts} ask={new URLSearchParams(search)} home={home} again={again} /></Broke> : wrong ? <Sorry say={wrong.message} again={again} /> : <div className="sea"><img src="/look/sea.webp" alt="" /></div>}</div>
}

function Where({ parts, ask, home, again }: With & { parts: string[]; ask: URLSearchParams }) {
  const [what = '', which, page] = parts, me = home.me, known = PAGES.some(([id]) => id === page)
  useEffect(() => {
    if (me && (what === 'start' || what === 'signin')) go(ask.get('then') ?? '/', true)
    // the arrow on a map. it goes back to the page he came from
    if (me && what === 'group' && !page && ask.has('see')) go(last.startsWith(`/group/${which}`) ? last : `/group/${which}`, true)
    const now = me && moved(parts, home)
    if (now) go(now, true)
  }, [parts.join('/'), home])

  // somebody who got a new password from the owner picks his own one first
  if (me?.newPassword) return <PickPage again={again} />
  if (what === 'join' && which) return <JoinPage code={which} home={home} again={again} />
  if (me && !what) return <Around><GroupsPage home={home} again={again} /></Around>
  if (!me || what === 'home') {
    const door: Door = what === 'start' || what === 'signin' ? what : what === '' || what === 'home' ? 'home' : 'signin'
    return <HomePage me={me} door={door} then={ask.get('then') ?? (door === 'signin' && what !== 'signin' ? location.pathname + location.search : '/')} again={again} />
  }
  if (what === 'map' && which && page === 'old') return <Around><OldPage key={which} slug={which} /></Around>
  // a tab with only the game in it
  if (what === 'map' && which && page === 'play') return <Around><MapPage key={which} slug={which} home={home} again={again} year={Number(ask.get('year')) || 1} /></Around>
  if (what === 'map' && which && !page) return <Around><MapPage key={which} slug={which} home={home} again={again} /></Around>
  if (what === 'map' && which) return <Island key={which} slug={which} page={known ? page as PageName : undefined} home={home} again={again} />
  if (what === 'group' && which && page === 'ocean') return <Around><GroupPage key={which} id={which} home={home} again={again} see={ask.get('see')} /></Around>
  if (what === 'group' && which) {
    const at = { id: which, home, again }
    return <Around>{page === 'members' ? <MembersPage key={which} {...at} invite={ask.has('invite')} /> : page === 'painting' ? <PaintingPage key={which} {...at} /> : page === 'settings' ? <GroupSettings key={which} {...at} /> : page === 'yes' ? <WaitingPage key={which} {...at} /> : page === 'bin' ? <BinPage key={which} {...at} />
      : <MapsPage key={which} {...at} fresh={ask.has('new')} folder={ask.get('folder')} />}</Around>
  }
  if (what === 'waiting') return which ? <Around><ReviewPage key={which} id={which} home={home} again={again} /></Around> : null
  if (what === 'things') return <Around><ThingsPage home={home} again={again} on={ask.get('on')} /></Around>
  if (what === 'maps' && which === 'settings') return <Around><OwnSettings home={home} again={again} /></Around>
  if (what === 'maps' && which === 'bin') return <Around><BinPage key="mine" id={null} home={home} again={again} /></Around>
  if (what === 'settings') return <Around><SettingsPage home={home} again={again} group={ask.has('group')} /></Around>
  if (what === 'play') return <PlayPage me={me} ask={ask} />
  return <Around><MapsPage key="mine" id={null} home={home} again={again} fresh={ask.has('new')} folder={ask.get('folder')} /></Around>
}
