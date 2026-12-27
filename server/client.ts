import type { Card, Hand, Person } from './cards.ts'
import type { Group, Link, Place } from './groups.ts'
import type { Dropped, Folder, Game, Home, Kit, Own } from './home.ts'
import type { Lighthouse } from './lighthouse.ts'
import type { Full } from './maps.ts'
import type { FileInfo } from './names.ts'
import type { Job, Painting } from './paint.ts'
import type { Kind } from '../src/paint/orders.ts'
import type { Box } from '../src/paint/piece.ts'
import type { Note, Review, Waiting, What } from './reviews.ts'
import type { Saved } from './save.ts'
import type { Me } from './site.ts'
import type { Spot } from './spots.ts'
import type { Thing } from './things.ts'

// what the pages use to talk to the server. only types come from the other files, so nothing of the server gets into a page

export type { Card, Dropped, FileInfo, Folder, Full, Game, Group, Hand, Home, Job, Kind, Kit, Lighthouse, Link, Me, Note, Own, Painting, Person, Place, Review, Saved, Spot, Thing, Waiting, What }

/** something the server didn't do. message is a sentence the page can show the way it is */
export class Nope extends Error {
  /** 0 when the server can't be reached */
  status: number
  /** 'newer', 'hand', 'spot', 'money', 'yes', 'wait', 'password' ... */
  code: string
  /** what else came with it: { rev, by, at }, { nick, quiet }, { try }, { problems }, { wait } */
  more: Record<string, unknown>
  constructor(status: number, code: string, say: string, more: Record<string, unknown> = {}) {
    super(say)
    this.status = status
    this.code = code
    this.more = more
  }
}

/** what's in a file: text, a picture, a painting that came back for this map, or null to take it away */
export type Put = string | { b64: string } | { paint: string; n: number } | null

/** whoever waits longer than this for an answer has no internet. without an end a page would say Saving for five minutes when the wifi dies in the middle */
const LONGEST = 90_000
const lost = () => new Nope(0, 'offline', "MAPVIS can't be reached right now. Check the internet.")

/** when a lot of people come out of the same internet at once, like a class at school, Vercel wants to check every browser. only a page that opens can pass that, so this one opens again. what isn't saved yet lies in this browser.
 *  once in five minutes at most, so a browser that doesn't pass isn't stuck in a circle */
function again() {
  if (typeof location === 'undefined' || Date.now() - Number(sessionStorage.getItem('checked') ?? 0) < 300_000) return
  sessionStorage.setItem('checked', String(Date.now()))
  location.reload()
}

async function ask<T>(method: string, way: string, body?: object, /** it still gets there when somebody closes the page right now */ keepalive = false): Promise<T> {
  let r: Response
  try {
    r = await fetch(way, { method, keepalive, signal: AbortSignal.timeout(LONGEST), ...(body && { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }) })
  } catch {
    throw lost()
  }
  if (r.headers.get('x-vercel-mitigated')) { again(); throw lost() }
  const said = await r.json().catch(() => null)
  if (r.ok && said) return said as T
  // the answer broke off, or the wifi of a school answers everything with its own page until somebody signs in there
  if (r.ok) throw lost()
  throw nope(r.status, said)
}

/** how the server says no */
const nope = (status: number, said: Record<string, unknown> | null) => {
  const { error, say, ...more } = (said ?? {}) as { error?: string; say?: string }
  return new Nope(status, error ?? 'server', say ?? 'Something broke on the server. Try it again in a minute.', more)
}

interface Want { answer: Promise<any>; ok(said: any): void; no(e: unknown): void }
/** what the page wants to know right now. all of it goes out as one call, because the internet counts every single one, and who wants the same thing as somebody else gets the same answer */
let wants = new Map<string, Want>()
/** what the page is going to want in a moment. whoever wants it first gets it */
const early = new Map<string, Promise<any>>()
const TOGETHER = 8

function get<T>(way: string): Promise<T> {
  const came = early.get(way), had = wants.get(way)
  if (came) { early.delete(way); return came }
  if (had) return had.answer.then((said) => structuredClone(said))
  if (!wants.size) setTimeout(send)
  let ok!: Want['ok'], no!: Want['no']
  const answer = new Promise<T>((yes, wrong) => { ok = yes; no = wrong })
  wants.set(way, { answer, ok, no })
  return answer
}

function send() {
  const all = [...wants]
  wants = new Map()
  for (let i = 0; i < all.length; i += TOGETHER) void together(all.slice(i, i + TOGETHER))
}

async function together(some: [string, Want][]) {
  const alone = ([way, { ok, no }]: [string, Want]) => void ask('GET', way).then(ok, no)
  if (some.length === 1) return alone(some[0])
  let all: { status: number; said: any }[]
  try { all = (await ask<{ all: typeof all }>('GET', `/api/all?${new URLSearchParams(some.map(([way]) => ['of', way]))}`)).all } catch (e) { return some.forEach(([, { no }]) => no(e)) }
  some.forEach((one, i) => {
    const { status, said } = all[i] ?? { status: 0 }
    // the answers were too much for one call
    if (!status) alone(one)
    else if (status === 200) one[1].ok(said)
    else one[1].no(nope(status, said))
  })
}

const post = <T>(way: string, body: object = {}) => ask<T>('POST', way, body)
const put = <T>(way: string, body: object = {}) => ask<T>('PUT', way, body)
const patch = <T>(way: string, body: object) => ask<T>('PATCH', way, body)
const drop = <T = { ok: true }>(way: string, body?: object) => ask<T>('DELETE', way, body ?? {})
const p = encodeURIComponent
type Ok = { ok: true }

export const mapvis = {
  // ---- you ----
  signUp: (nick: string, password: string) => post<{ me: Me }>('/api/signup', { nick, password }),
  signIn: (nick: string, password: string) => post<{ me: Me }>('/api/signin', { nick, password }),
  /** everywhere means on every computer, and play.py too */
  signOut: (everywhere = false) => ask<Ok>('POST', '/api/signout', { everywhere }, true),
  /** the page that opens right now needs this map or this group in a moment, so it comes along with home */
  soon: (what: 'maps' | 'groups', which: string) => {
    const way = `/api/${what}/${p(which)}`, answer = get(way)
    answer.catch(() => {})
    early.set(way, answer)
    setTimeout(() => early.delete(way), 10_000)
  },
  /** everything on "Your maps". me is null when nobody is signed in */
  home: () => get<Home>('/api/home'),
  me: () => get<{ me: Me | null }>('/api/me'),
  newPassword: (now: string, next: string) => post<{ me: Me }>('/api/me/password', { now, next }),
  newNick: (nick: string) => patch<{ me: Me }>('/api/me', { nick }),
  ownKey: (key: string | null) => put<{ me: Me }>('/api/me/key', { key }),
  deleteMe: (password: string) => drop('/api/me', { password }),

  // ---- your maps ----
  /** with a group it's one of the group, and without one only he sees it. parent is the folder it goes into */
  makeFolder: (what: { name: string; parent?: string | null; group?: string }) => post<{ folder: Folder }>('/api/folders', what),
  /** put and out are for one map more or less. maps are all that lie in it from now on, and parent null is the top */
  changeFolder: (id: string, what: { name?: string; maps?: string[]; put?: string[]; out?: string[]; parent?: string | null }) => patch<{ folder: Folder }>(`/api/folders/${id}`, what),
  sortFolders: (order: string[]) => put<Ok>('/api/folders', { order }),
  /** what was in it moves up, and with the answer bringFolder puts it all back */
  dropFolder: (id: string) => drop<{ was: Dropped }>(`/api/folders/${id}`),
  bringFolder: (was: Dropped) => post<{ folder: Folder }>('/api/folders/back', was),
  makeMap: (what: { title: string; group?: string; spot?: string; folder?: string }) => post<{ map: Full }>('/api/maps', what),
  bin: () => get<{ maps: Card[] }>('/api/bin'),

  // ---- a map ----
  map: (map: string) => get<{ map: Full }>(`/api/maps/${p(map)}`),
  save: (map: string, what: { base: number; files?: Record<string, Put>; spots?: Spot[]; aside?: boolean; over?: boolean }) => post<Saved>(`/api/maps/${p(map)}/save`, what),
  /** take the pencil. over takes it away from somebody who has it */
  takePencil: (map: string, over = false) => post<{ hand: Hand }>(`/api/maps/${p(map)}/hand`, over ? { take: true } : {}),
  dropPencil: (map: string) => post<{ hand: Hand | null }>(`/api/maps/${p(map)}/hand`, { drop: true }),
  /** the same when the page closes, because a normal request wouldn't get there any more */
  dropPencilNow: (map: string) => navigator.sendBeacon(`/api/maps/${p(map)}/hand`, JSON.stringify({ drop: true })),
  changeMap: (map: string, what: { title?: string; slug?: string; spot?: string | null }) => patch<{ map: Full }>(`/api/maps/${p(map)}`, what),
  addBuilder: (map: string, person: string) => put<{ people: Person[] }>(`/api/maps/${p(map)}/people/${person}`),
  dropBuilder: (map: string, person: string) => drop<{ people: Person[] }>(`/api/maps/${p(map)}/people/${person}`),
  versions: (map: string) => get<{ versions: { id: string; rev: number; by: string | null; at: string; why: 'saved' | 'aside' | 'asked' | 'live' | 'thrown'; /** which version of the game it was */ number: number | null }[] }>(`/api/maps/${p(map)}/versions`),
  oldVersion: (map: string, id: string) => get<{ files: Record<string, FileInfo>; spots: Spot[] }>(`/api/maps/${p(map)}/versions/${id}`),
  goBack: (map: string, id: string, base: number) => post<Saved>(`/api/maps/${p(map)}/versions/${id}`, { base }),
  /** the draft goes away and the map is what's live again */
  throwAway: (map: string, base: number) => drop<Saved>(`/api/maps/${p(map)}/draft`, { base }),
  /** in the same group it lies next to the first one */
  copyMap: (map: string, group?: string, title?: string) => post<{ map: Full }>(`/api/maps/${p(map)}/copy`, { group, title }),
  moveMap: (map: string, group: string, spot?: string, folder?: string) => post<{ map: Full }>(`/api/maps/${p(map)}/move`, { group, spot, folder }),
  deleteMap: (map: string) => drop(`/api/maps/${p(map)}`),
  bringBack: (map: string) => post<{ map: Full }>(`/api/maps/${p(map)}/back`),
  /** for a link that says "Take it as a zip" */
  zip: (map: string) => `/api/maps/${p(map)}/zip`,

  // ---- the yes ----
  ask: (map: string, what: What, says: string) => post<{ review: Review }>(`/api/maps/${p(map)}/ask`, { what, says }),
  review: (id: string) => get<{ review: Review; files: Record<string, FileInfo>; spots: Spot[] }>(`/api/reviews/${id}`),
  /** tries is how many paintings of each kind a yes is good for, and it's 1 when nobody says anything */
  answer: (id: string, answer: 'yes' | 'not yet', words: string, tries?: number) => post<{ review: Review }>(`/api/reviews/${id}/answer`, { answer, words, tries }),
  takeBack: (id: string) => drop(`/api/reviews/${id}`),
  /** takes a "not yet" back that somebody sent by accident */
  unsay: (id: string) => drop<{ review: Review }>(`/api/reviews/${id}/answer`),
  addNote: (review: string, note: { x: number; y: number; on: 'blocks' | 'painting' | 'game'; says: string }) => post<{ note: Note }>(`/api/reviews/${review}/notes`, note),
  changeNote: (id: string, what: { says?: string; done?: boolean }) => patch<Ok>(`/api/notes/${id}`, what),
  dropNote: (id: string) => drop(`/api/notes/${id}`),
  waiting: () => get<{ list: Waiting[] }>('/api/waiting'),
  /** only his own map goes live without a yes */
  goLive: (map: string) => post<{ map: Full }>(`/api/maps/${p(map)}/live`, {}),
  takeOutOfTheGame: (map: string) => drop<{ map: Full }>(`/api/maps/${p(map)}/live`),

  // ---- groups ----
  group: (id: string) => get<{ group: Group }>(`/api/groups/${id}`),
  makeGroup: (what: { name: string; about?: string; kit?: Kit; game?: Game | null }) => post<{ group: Group }>('/api/groups', what),
  changeGroup: (id: string, what: { name?: string; about?: string; most?: number; kit?: Kit; game?: Game | null }) => patch<{ group: Group }>(`/api/groups/${id}`, what),
  /** what waits for a yes to paint it, and what got painted last */
  groupPainting: (id: string) => get<{ painting: Painting }>(`/api/groups/${id}/painting`),
  /** a new key for the program that gets the maps. nobody can look at it again later, and the old one is off */
  programKey: (id: string) => post<{ key: string }>(`/api/groups/${id}/program`, {}),
  /** what his own maps are for, and the key a program gets them with. it's the same as in a group */
  changeOwn: (what: { kit?: Kit; game?: Game | null }) => patch<{ own: Own }>('/api/own', what),
  ownProgramKey: () => post<{ key: string }>('/api/own/program', {}),
  groupKey: (id: string, key: string | null) => put<{ group: Group }>(`/api/groups/${id}/key`, { key }),
  /** days is how long it works from now on, and 0 is until he turns it off. role is what somebody may do who comes in with it */
  groupLink: (id: string, what: { on?: boolean; fresh?: boolean; days?: 0 | 1 | 7 | 30; role?: 'member' | 'viewer' }) => put<{ link: Link }>(`/api/groups/${id}/link`, what),
  invited: (code: string) => get<{ group: { id: string; name: string; about: string; owner: string }; role: 'owner' | 'helper' | 'member' | 'viewer' | 'asked' | null; as: Link['role'] }>(`/api/join/${p(code)}`),
  join: (code: string) => post<{ role: string }>(`/api/join/${p(code)}`),
  /** helper is an admin, member can edit, viewer can only look */
  setRole: (group: string, person: string, role: 'helper' | 'member' | 'viewer') => put<{ group: Group }>(`/api/groups/${group}/people/${person}`, { role }),
  /** a no, taking somebody out, or leaving. group is null when he left himself */
  takeOut: (group: string, person: string) => drop<{ group: Group | null }>(`/api/groups/${group}/people/${person}`),
  passwordFor: (group: string, person: string, mine: string) => post<{ password: string }>(`/api/groups/${group}/people/${person}/password`, { password: mine }),
  handOver: (group: string, person: string, mine: string) => post<{ group: Group }>(`/api/groups/${group}/owner`, { person, password: mine }),
  deleteGroup: (id: string, mine: string) => drop(`/api/groups/${id}`, { password: mine }),
  /** first is there when everybody builds the lighthouse before his first own island, and lighthouse is how far he is with it */
  places: (group: string) => get<{ first?: 'lighthouse'; lighthouse?: Lighthouse | null; waters: { id: string; name: string; x: number; y: number }[]; places: Place[] }>(`/api/groups/${group}/places`),
  setPlaces: (group: string, places: object) => put<{ places: number }>(`/api/groups/${group}/places`, places),

  // ---- things ----
  things: () => get<{ things: Thing[] }>('/api/things'),
  makeThing: (what: { name: string; what: string; kind: 'shapes' | 'picture'; group?: string; files: Record<string, Put> }) => post<{ thing: Thing }>('/api/things', what),
  changeThing: (id: string, what: { name?: string; what?: string; files?: Record<string, Put>; inGame?: boolean }) => patch<{ thing: Thing }>(`/api/things/${id}`, what),
  copyThing: (id: string, group?: string) => post<{ thing: Thing }>(`/api/things/${id}/copy`, { group }),
  useThing: (map: string, thing: string, base: number) => post<Saved>(`/api/maps/${p(map)}/things`, { thing, base }),
  dropThing: (id: string) => drop(`/api/things/${id}`),

  // ---- painting ----
  /** the words, the drawing and the pictures come out of the map. wish is what should be different from the last one, year is for the place or the things of a later one, and who for somebody next to the host */
  paint: (map: string, what: Kind, wish = '', only?: string[], year?: number, who?: string) => post<{ job: Job }>(`/api/maps/${p(map)}/paint`, { what, wish, ...(only && { only }), ...(year && { year }), ...(who && { who }) }),
  /** one move of one thing, like 'soup_pot-boil', for 1 or 2 */
  /** the giant thing somebody typed. round counts how often the same words get painted, so a double click pays once */
  paintGiant: (map: string, words: string, round = 1) => post<{ job: Job }>(`/api/maps/${p(map)}/paint`, { what: 'giant', wish: words, round }),
  askGiant: (map: string, words: string) => post<{ review: Review }>(`/api/maps/${p(map)}/ask`, { what: 'paint', says: `From words: ${words}`, thing: words }),
  paintMove: (map: string, move: string, wish = '') => post<{ job: Job }>(`/api/maps/${p(map)}/paint`, { what: 'moves', move, wish }),
  /** one thing on a painting that's there already, for 1. box is where it is on that painting, and what comes back is the whole painting again */
  paintPiece: (map: string, what: 'island' | 'game', of: string, box: Box, wish: string, year?: number) => post<{ job: Job }>(`/api/maps/${p(map)}/paint`, { what, of, box, wish, ...(year && { year }) }),
  /** all of an island once more from close up. price is what the page said it costs */
  paintCloser: (map: string, of: string, price: number) => post<{ job: Job }>(`/api/maps/${p(map)}/paint`, { what: 'island', how: 'closer', of, price }),
  /** one of its squares again, for 1, or the way it was before, for nothing */
  paintPart: (map: string, of: string, box: Box, wish = '') => post<{ job: Job }>(`/api/maps/${p(map)}/paint`, { what: 'island', how: 'part', of, box, wish, price: 1 }),
  partBack: (map: string, of: string, box: Box) => post<{ job: Job }>(`/api/maps/${p(map)}/paint`, { what: 'island', how: 'back', of, box }),
  /** answers when another picture is there, or after 25 seconds. ask again as long as state is 'painting', because that sends the next ones too */
  painting: (id: string) => ask<{ job: Job }>('GET', `/api/paint/${id}`),
  /** the owner looked at PixelLab, and a lost one was never painted. so the group gets it back */
  lookUp: (id: string) => post<{ job: Job }>(`/api/paint/${id}/look`, {}),
  neverPainted: (id: string) => drop<{ job: Job }>(`/api/paint/${id}`),

  // ---- play.py ----
  playKey: (back: string, state: string) => post<{ go: string }>('/api/keys', { back, state }),
  playKeys: () => get<{ keys: { id: string; at: string }[] }>('/api/keys'),
  dropPlayKey: (id: string) => drop(`/api/keys/${id}`),
}

/** a picture the way save wants it */
export async function b64(picture: Blob): Promise<{ b64: string }> {
  const bytes = new Uint8Array(await picture.arrayBuffer()), parts: string[] = []
  for (let i = 0; i < bytes.length; i += 32_768) parts.push(String.fromCharCode(...bytes.subarray(i, i + 32_768)))
  return { b64: btoa(parts.join('')) }
}
