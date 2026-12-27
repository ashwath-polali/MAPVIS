import { mapvis, type FileInfo, type Review, type Spot } from '../../server/client.ts'
import { gameAt, isPlace, LOCAL, ofGame } from './computer.ts'

/** the game may read an island from here. inside of a review nothing really goes to GitHub, because public/game-sw.js answers */
const CLUB = 'https://raw.githubusercontent.com/BLHS-CS-Club/BLHS-Island-Explorer/'
/** on somebody's own computer the code comes out of the islands folder, also when the page is a finished build */
const HERE = import.meta.env.DEV || LOCAL
type Row = Record<string, any>

const json = async (url: string): Promise<Row | null> => {
  const r = await fetch(url).catch(() => null)
  return r?.ok ? r.json().catch(() => null) : null
}
const text = async (url: string): Promise<string> => {
  const r = await fetch(url).catch(() => null)
  return r?.ok && !r.headers.get('content-type')?.includes('html') ? r.text() : ''
}

/** the spots the way the game reads them, the same as in server/spots.ts. what somebody drew gets a box around it too */
const forTheGame = (spots: Spot[]) => spots.map(({ rect, poly, ...s }) => {
  const want = s.meta?.shape
  if (!poly || want === 'circle' || (want === 'rect' && rect)) return rect && want !== 'circle' ? { ...s, rect } : s
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1])
  return { ...s, poly, rect: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }
})

/** all islands the game has right now */
const inGame = async (): Promise<Row[] | undefined> => (await json(ofGame('grapes/islands.json')))?.islands

/** where the code of an island is: on the branch somebody handed in, on main after a yes, or in the game already. play.py calls the folder like the place on the ocean and MAPVIS calls the map like its title,
 * so AP Literature is in ap-lit, and its island.json says which map it has */
export async function codeOf({ slug, spot }: { slug: string; spot?: string | null }): Promise<{ at: string; said: Row; folder: string } | null> {
  const there = (await inGame())?.find((i) => i.island.map === slug || i.folder === slug)
  const folders: string[] = there ? [there.folder] : [...new Set([slug, ...(spot ? [spot, `${spot}-island`] : [])])]
  const all = await Promise.all(folders.map(async (folder) => {
    for (const at of [HERE ? `/code/${folder}/` : `${CLUB}${folder}/islands/${folder}/`, there ? ofGame(`grapes/${folder}/`) : !HERE && `${CLUB}main/islands/${folder}/`]) {
      const said = at && await json(`${at}island.json`)
      if (said && (there || (said.map ?? folder) === slug)) return { at: new URL(at, location.href).href, said, folder }
    }
    return null
  }))
  return all.find((c) => c) ?? null
}

/** puts the island of a review and its code together, and says the address where the game plays it. null when nobody handed in the code yet, and when the game doesn't lie at /game/,
 * because only from there it takes an island that isn't in it. on the internet it doesn't */
export async function gameOf({ review, files, spots }: { review: Review; files: Record<string, FileInfo>; spots: Spot[] }): Promise<string | null> {
  const { slug, title } = review.map, code = await codeOf(review.map), map = files['map/map.json'] && await json(files['map/map.json'].url)
  if (!code || !map || !navigator.serviceWorker || !(await json('/game/grapes/islands.json'))) return null
  const said = async (n: string) => files[n] && json(files[n].url), { anchors: _, ...rest } = map, [own, cover, sizes] = await Promise.all([said('island.json'), said(files['cover.json'] ? 'cover.json' : 'pictures/cover.json'), said('pictures/sizes.json')])
  const island: Row = { ...code.said, map: slug, extras: { ...code.said.extras, ...own?.extras } }
  // a picture that isn't painted yet is a gray box in the game when there's a line about it, in MAPVIS or next to the code
  const words = await Promise.all([`${code.at}paint.txt`, ...(files['paint.txt'] ? [files['paint.txt'].url] : [])].map(text))
  if (island.art) island.art = [...new Set([...island.art, ...Object.keys(files).filter((n) => /^art\/[^/]+\.png$/.test(n)).map((n) => n.slice(4))])]
  const isle = {
    code: code.at,
    files: Object.fromEntries(Object.entries(files).map(([n, f]) => [n, f.url])),
    made: { 'island.json': island, 'paint.txt': words.join('\n\n'), 'map/map.json': { ...rest, id: slug, slug, title, anchors: forTheGame(spots), events: rest.events ?? [], contract: 2, version: `review-${review.id}` } },
    // what the list of the game says about an island. without it nothing on the painting moves, and the cover stays away
    row: {
      folder: code.folder, island, map: { w: map.w, h: map.h, base: map.base, person: map.character?.heightPx, spawn: map.spawn, pier: map.meta?.pier ?? map.meta?.berth, bearing: map.meta?.bearing },
      pictures: Object.keys(files).filter((n) => /^pictures\/[^/]+\.(png|webp)$/.test(n)).map((n) => n.slice(9)), sizes: sizes ?? {}, ...(cover && { cover }), ...(files['map/alive.json'] && files['map/alive.webp'] && { alive: files['map/alive.json'].sha.slice(0, 8) }),
    },
  }
  return ready(review.id, slug, code.folder, isle)
}

/** an island that's in the game is played the way it is in there. a new one comes out of its yes until the game has it too. null when neither works */
export async function playing({ slug, reviews, live }: { slug: string; reviews: Review[]; live: number | null }): Promise<string | null> {
  const all = await inGame(), row = all?.find((i) => i.island.map === slug || i.folder === slug), yes = reviews.find((r) => r.what === 'game' && r.answer === 'yes')
  // on the internet it's the public game, in a frame. when that one doesn't say which islands it has, a yes has to be enough
  if (!LOCAL) return live !== null && (row || !all || isPlace(slug)) ? gameAt(row?.folder ?? slug, isPlace(slug) ? undefined : 1) : null
  if (row && navigator.serviceWorker) return ready(`game-${slug}`, row.island.map ?? row.folder, row.folder, { code: new URL(`/game/grapes/${row.folder}/`, location.href).href, files: {}, made: {}, row })
  return yes ? gameOf(await mapvis.review(yes.id)) : null
}

/** the same for one that just got its yes. on a laptop it's played with exactly what somebody said yes to */
export const agreed = async (map: Parameters<typeof playing>[0], yes: string): Promise<string | null> => (LOCAL ? gameOf(await mapvis.review(yes)) : playing(map))

/** writes down what game-sw.js gives the game to read, and says the address */
async function ready(id: string, slug: string, folder: string, isle: Row): Promise<string> {
  await (await caches.open('game')).put(`/game/review/${id}.json`, new Response(JSON.stringify(isle)))
  const reg = await navigator.serviceWorker.register('/game-sw.js', { scope: '/game/' }), next = reg.installing ?? reg.waiting ?? reg.active!
  if (next.state !== 'activated') await new Promise<void>((ok) => next.addEventListener('statechange', () => next.state === 'activated' && ok()))
  return `/game/?${new URLSearchParams({ scene: 'pmap', map: slug, deep: '1', src: 'island', at: 'host', review: id, grape: `${CLUB}review/${id}/${folder}/` })}`
}
