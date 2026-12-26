/* the game inside of a review. it lies at /game/, and everything it asks for comes through here: the island that waits
   for a yes comes out of MAPVIS, its code from where the code is, and all the rest from the website of the game */
const CLUB = 'https://raw.githubusercontent.com/BLHS-CS-Club/BLHS-Island-Explorer/review/'
const json = (v) => new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } })

addEventListener('install', () => skipWaiting())
addEventListener('activate', (e) => e.waitUntil(clients.claim()))
addEventListener('fetch', (e) => e.respondWith(answer(e.request, e.clientId)))

/** what the page of the review wrote down about its island */
const about = async (id) => (await (await caches.open('game')).match(`/game/review/${id}.json`)).json()

async function island(isle, name, method) {
  const made = isle.made[name]
  if (made !== undefined) return typeof made === 'string' ? new Response(made, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }) : json(made)
  // the game only asks if there is a picture like that
  if (method === 'HEAD') return isle.files[name] ? new Response(null, { headers: { 'Content-Type': 'image/png' } }) : fetch(isle.code + name, { method })
  return fetch(isle.files[name] ?? isle.code + name)
}

/** which review a page of the game is about. a worker of the game doesn't know its page, so it gets the review that was opened last */
const LAST = '/game/review/last'
async function review(client) {
  const from = client && (await clients.get(client))
  if (from?.type === 'window') return new URL(from.url).searchParams.get('review')
  return (await (await caches.open('game')).match(LAST))?.text()
}

/** the workers of the game have to lie under /game/ too, or what they ask for doesn't come through here */
const below = async (r, type) => new Response((await r.text()).replaceAll('"/assets/', '"/game/assets/'), { status: r.status, headers: { 'Content-Type': type } })

async function answer(request, client) {
  const url = new URL(request.url), path = url.pathname.replace(/^\/game\//, '/')
  if (request.mode === 'navigate') {
    const id = url.searchParams.get('review')
    if (id) await (await caches.open('game')).put(LAST, new Response(id))
    const page = await below(await fetch('/game/'), 'text/html; charset=utf-8')
    page.headers.set('Content-Security-Policy', "default-src 'none'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://raw.githubusercontent.com; font-src 'self'; connect-src 'self' https://raw.githubusercontent.com; worker-src 'self'; media-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'")
    return page
  }
  if (request.url.startsWith(CLUB)) {
    const [id, , ...name] = request.url.slice(CLUB.length).split('?')[0].split('/')
    return island(await about(id), name.join('/'), request.method)
  }
  // nothing gets out of here, and nothing somebody does while he plays gets written down anywhere
  if (url.origin !== location.origin) return Response.error()
  if (path.startsWith('/api/')) return new Response(null, { status: 204 })
  if (path.startsWith('/grapes/')) {
    const id = await review(client), isle = id && (await about(id).catch(() => null))
    if (isle && path === '/grapes/islands.json') {
      const { islands } = await (await fetch('/game/grapes/islands.json')).json()
      return json({ islands: [...islands.filter((i) => i.folder !== isle.row.folder), isle.row] })
    }
    if (isle && path.startsWith(`/grapes/${isle.row.folder}/`)) return island(isle, path.split('/').slice(3).join('/'), request.method)
  }
  const range = request.headers.get('Range'), got = await fetch('/game' + path + url.search, range ? { headers: { Range: range } } : undefined)
  return got.ok && path.endsWith('.js') ? below(got, 'text/javascript; charset=utf-8') : got
}
