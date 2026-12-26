import { beforeAll, describe, expect, it } from 'vitest'
import { addresses } from '../../server/app.ts'
import type { Row } from '../../server/db.ts'
import { finished, PASSWORD, people, SPOTS, world, type Somebody } from './helper.ts'

// every address, and everybody who isn't allowed to use it tries it anyway. an address that isn't in here makes the last test fail

const w = world()
type Who = 'owner' | 'helper' | 'member' | 'other' | 'viewer' | 'stranger' | 'foreign' | 'gone' | 'nobody'
const ALL: Who[] = ['owner', 'helper', 'member', 'other', 'viewer', 'stranger', 'foreign', 'gone', 'nobody']
const INSIDE = new Set<Who>(['owner', 'helper', 'member', 'other', 'viewer'])

let who: Record<Who, Somebody>, group: string, code: string

/** what the requests are about: a map of the group that member builds, one he has alone, and everything that hangs on them */
interface Things { map: string; solo: string; old: string; review: string; note: string; thing: string; own: string; job: string; rev: number; away: string }

async function make(): Promise<Things> {
  const { member, helper, owner } = who, say = async (p: Somebody, ...a: Parameters<Somebody['ask']>) => {
    const got = await p.ask(...a)
    if (got.status !== 200) throw new Error(`${a[0]} ${a[1]} said ${got.status} ${JSON.stringify(got.body)}`)
    return got.body
  }
  const map = (await say(member, 'POST', '/api/maps', { title: 'Lighthouse', group })).map.id, solo = (await say(member, 'POST', '/api/maps', { title: 'Mine' })).map.id
  const thing = (await say(member, 'POST', '/api/things', { name: 'Shed', what: '', kind: 'shapes', group, files: { 'thing.json': '{}' } })).thing.id
  const own = (await say(member, 'POST', '/api/things', { name: 'Own shed', what: '', kind: 'shapes', files: { 'thing.json': '{}' } })).thing.id
  await say(member, 'POST', `/api/maps/${map}/save`, { base: 1, files: finished({ 'idea.json': '{"about":"a lighthouse","big":"the lamp","game":"climbing"}' }), spots: SPOTS })
  await say(member, 'POST', `/api/maps/${solo}/save`, { base: 1, files: finished(), spots: SPOTS })
  const first = (await say(member, 'POST', `/api/maps/${map}/ask`, { what: 'paint', says: 'is it good?' })).review.id
  await say(helper, 'POST', `/api/reviews/${first}/answer`, { answer: 'yes', words: 'yes', tries: 5 })
  const job = (await say(member, 'POST', `/api/maps/${map}/paint`, { what: 'trophy' })).job.id
  const review = (await say(member, 'POST', `/api/maps/${map}/ask`, { what: 'game', says: 'done' })).review.id
  const note = (await say(owner, 'POST', `/api/reviews/${review}/notes`, { x: 1, y: 2, on: 'game', says: 'a tree is missing' })).note.id
  const old = (await say(member, 'GET', `/api/maps/${map}/versions`)).versions[0].id
  const away = (await say(member, 'POST', '/api/maps', { title: 'Thrown away', group })).map.id
  await say(member, 'DELETE', `/api/maps/${away}`, {})
  // asking put the picture for the painter in, so it's one more than what he saved
  const { rev } = (await say(member, 'GET', `/api/maps/${map}`)).map
  return { map, solo, old, review, note, thing, own, job, rev, away }
}

type Ask = (t: Things) => [string, unknown?]
interface Rule { way: string; ask: Ask; yes: Who[]; /** what has to be true first for the ones who may */ first?: (t: Things) => Promise<unknown>; /** other numbers than usual */ no?: Partial<Record<Who, number>>; name?: string }
/** everybody but a viewer can build on everything in the group, and MADE are the ones who may throw it away */
const BUILD: Who[] = ['owner', 'helper', 'member', 'other'], MADE: Who[] = ['owner', 'member'], CHECK: Who[] = ['owner', 'helper'], IN: Who[] = [...BUILD, 'viewer'], BOSS: Who[] = ['owner']
const live = (t: Things) => who.owner.ask('POST', `/api/reviews/${t.review}/answer`, { answer: 'yes', words: '' })
const mine = (t: Things) => `/api/maps/${t.solo}`

const RULES: Rule[] = [
  { way: 'GET /api/maps/:map', ask: (t) => [`/api/maps/${t.map}`], yes: IN },
  { way: 'PATCH /api/maps/:map', ask: (t) => [`/api/maps/${t.map}`, { title: 'Other name' }], yes: BUILD },
  { way: 'DELETE /api/maps/:map', ask: (t) => [`/api/maps/${t.map}`, {}], yes: MADE },
  { way: 'POST /api/maps/:map/save', ask: (t) => [`/api/maps/${t.map}/save`, { base: t.rev, files: { 'paint.txt': 'Something else.' } }], yes: BUILD, first: (t) => who.member.ask('POST', `/api/maps/${t.map}/hand`, { drop: true }) },
  { way: 'POST /api/maps/:map/save', name: 'aside', ask: (t) => [`/api/maps/${t.map}/save`, { aside: true, files: { 'paint.txt': 'Something else.' } }], yes: BUILD },
  { way: 'POST /api/maps/:map/hand', ask: (t) => [`/api/maps/${t.map}/hand`, { take: true }], yes: BUILD },
  { way: 'PUT /api/maps/:map/people/:person', ask: (t) => [`/api/maps/${t.map}/people/${who.other.id}`, {}], yes: BUILD },
  { way: 'DELETE /api/maps/:map/people/:person', ask: (t) => [`/api/maps/${t.map}/people/${who.member.id}`, {}], yes: BUILD },
  { way: 'GET /api/maps/:map/versions', ask: (t) => [`/api/maps/${t.map}/versions`], yes: IN },
  { way: 'GET /api/maps/:map/versions/:id', ask: (t) => [`/api/maps/${t.map}/versions/${t.old}`], yes: IN },
  { way: 'POST /api/maps/:map/versions/:id', ask: (t) => [`/api/maps/${t.map}/versions/${t.old}`, { base: t.rev }], yes: BUILD, first: (t) => who.member.ask('POST', `/api/maps/${t.map}/hand`, { drop: true }) },
  // it was never in the game, so there's nothing to go back to
  { way: 'DELETE /api/maps/:map/draft', ask: (t) => [`/api/maps/${t.map}/draft`, { base: t.rev }], yes: [], no: { owner: 409, helper: 409, member: 409, other: 409 } },
  { way: 'POST /api/maps/:map/copy', ask: (t) => [`/api/maps/${t.map}/copy`, {}], yes: BUILD },
  { way: 'POST /api/maps/:map/move', ask: (t) => [`/api/maps/${t.solo}/move`, { group }], yes: ['member'], no: { owner: 404, helper: 404, other: 404, viewer: 404 } },
  { way: 'POST /api/maps/:map/back', ask: (t) => [`/api/maps/${t.away}/back`, {}], yes: MADE },
  { way: 'POST /api/maps/:map/things', ask: (t) => [`/api/maps/${t.map}/things`, { thing: t.thing, base: t.rev }], yes: BUILD, first: (t) => who.member.ask('POST', `/api/maps/${t.map}/hand`, { drop: true }) },
  { way: 'GET /api/maps/:map/zip', ask: (t) => [`/api/maps/${t.map}/zip`], yes: BUILD },
  { way: 'POST /api/maps/:map/ask', ask: (t) => [`/api/maps/${t.map}/ask`, { what: 'idea', says: 'what do you think?' }], yes: BUILD },
  { way: 'POST /api/maps/:map/ask', name: 'a painting', ask: (t) => [`/api/maps/${t.map}/ask`, { what: 'paint', says: 'again' }], yes: BUILD },
  { way: 'POST /api/maps/:map/paint', ask: (t) => [`/api/maps/${t.map}/paint`, { what: 'cover' }], yes: BUILD },
  { way: 'DELETE /api/maps/:map/live', ask: (t) => [`/api/maps/${t.map}/live`, {}], yes: BOSS, first: live, no: { helper: 409, member: 409, other: 409, viewer: 409 } },
  { way: 'GET /api/reviews/:id', ask: (t) => [`/api/reviews/${t.review}`], yes: IN },
  { way: 'DELETE /api/reviews/:id', ask: (t) => [`/api/reviews/${t.review}`, {}], yes: BUILD },
  { way: 'POST /api/reviews/:id/answer', ask: (t) => [`/api/reviews/${t.review}/answer`, { answer: 'yes', words: '' }], yes: CHECK },
  { way: 'DELETE /api/reviews/:id/answer', first: (t) => who.owner.ask('POST', `/api/reviews/${t.review}/answer`, { answer: 'not yet', words: 'x' }), ask: (t) => [`/api/reviews/${t.review}/answer`], yes: CHECK },
  { way: 'POST /api/reviews/:id/notes', ask: (t) => [`/api/reviews/${t.review}/notes`, { x: 1, y: 1, on: 'game', says: 'here' }], yes: CHECK },
  { way: 'PATCH /api/notes/:id', ask: (t) => [`/api/notes/${t.note}`, { done: true }], yes: BUILD },
  { way: 'PATCH /api/notes/:id', name: 'other words', ask: (t) => [`/api/notes/${t.note}`, { says: 'nothing is missing' }], yes: BOSS },
  { way: 'DELETE /api/notes/:id', ask: (t) => [`/api/notes/${t.note}`, {}], yes: BOSS },
  { way: 'GET /api/paint/:job', ask: (t) => [`/api/paint/${t.job}`], yes: IN },
  { way: 'POST /api/paint/:job/look', ask: (t) => [`/api/paint/${t.job}/look`, {}], yes: BUILD },
  { way: 'DELETE /api/paint/:job', ask: (t) => [`/api/paint/${t.job}`, {}], yes: BOSS, first: (t) => w.site.db.run("update paintings set state = 'lost' where id = $1", [t.job]) },
  { way: 'PATCH /api/things/:id', ask: (t) => [`/api/things/${t.thing}`, { name: 'Other shed' }], yes: ['owner', 'helper', 'member'] },
  { way: 'PATCH /api/things/:id', name: 'into the game', ask: (t) => [`/api/things/${t.thing}`, { inGame: true }], yes: CHECK },
  { way: 'POST /api/things/:id/copy', ask: (t) => [`/api/things/${t.thing}/copy`, {}], yes: IN },
  { way: 'DELETE /api/things/:id', ask: (t) => [`/api/things/${t.thing}`, {}], yes: ['owner', 'helper', 'member'] },
  { way: 'POST /api/maps', ask: () => ['/api/maps', { title: 'New one', group }], yes: BUILD },
  { way: 'POST /api/things', ask: () => ['/api/things', { name: 'New', what: '', kind: 'shapes', group, files: { 'thing.json': '{}' } }], yes: BUILD },
  { way: 'GET /api/groups/:id', ask: () => [`/api/groups/${group}`], yes: IN },
  { way: 'GET /api/groups/:id/places', ask: () => [`/api/groups/${group}/places`], yes: IN },
  { way: 'PATCH /api/groups/:id', ask: () => [`/api/groups/${group}`, { most: 50_000 }], yes: BOSS },
  { way: 'PUT /api/groups/:id/key', ask: () => [`/api/groups/${group}/key`, { key: 'made-up-key-for-a-test-1234' }], yes: BOSS },
  { way: 'PATCH /api/groups/:id', name: 'kit', ask: () => [`/api/groups/${group}`, { kit: 'ocean' }], yes: BOSS },
  { way: 'PATCH /api/groups/:id', name: 'game', ask: () => [`/api/groups/${group}`, { game: { name: 'Our site', url: 'example.com', code: '' } }], yes: BOSS },
  { way: 'GET /api/groups/:id/painting', ask: () => [`/api/groups/${group}/painting`], yes: IN },
  { way: 'POST /api/groups/:id/program', ask: () => [`/api/groups/${group}/program`, {}], yes: BOSS },
  { way: 'PUT /api/groups/:id/link', ask: () => [`/api/groups/${group}/link`, { on: true }], yes: BOSS },
  { way: 'PUT /api/groups/:id/places', ask: () => [`/api/groups/${group}/places`, { waters: [], places: [] }], yes: BOSS },
  { way: 'PUT /api/groups/:id/people/:person', ask: () => [`/api/groups/${group}/people/${who.other.id}`, { role: 'member' }], yes: BOSS },
  { way: 'DELETE /api/groups/:id/people/:person', ask: () => [`/api/groups/${group}/people/${who.helper.id}`, {}], yes: [], no: { owner: 0, helper: 0 } },
  { way: 'POST /api/groups/:id/people/:person/password', ask: () => [`/api/groups/${group}/people/${who.other.id}/password`, { password: PASSWORD }], yes: [], no: { owner: 0 } },
  { way: 'POST /api/groups/:id/owner', ask: () => [`/api/groups/${group}/owner`, { person: who.other.id, password: PASSWORD }], yes: [], no: { owner: 0 } },
  { way: 'DELETE /api/groups/:id', ask: () => [`/api/groups/${group}`, { password: PASSWORD }], yes: [], no: { owner: 409 } },
  // what somebody has alone is nobody else's business, not even the owner's of his group
  { way: 'GET /api/maps/:map', name: 'his own', ask: (t) => [mine(t)], yes: ['member'], no: { owner: 404, helper: 404, other: 404, viewer: 404 } },
  { way: 'POST /api/maps/:map/save', name: 'his own', ask: (t) => [`${mine(t)}/save`, { base: 2, files: {} }], yes: ['member'], no: { owner: 404, helper: 404, other: 404, viewer: 404 } },
  { way: 'DELETE /api/maps/:map', name: 'his own', ask: (t) => [mine(t), {}], yes: ['member'], no: { owner: 404, helper: 404, other: 404, viewer: 404 } },
  { way: 'POST /api/maps/:map/live', name: 'his own', ask: (t) => [`${mine(t)}/live`, {}], yes: ['member'], no: { owner: 404, helper: 404, other: 404, viewer: 404 } },
  // in a group nobody gets around the yes, also not the owner
  { way: 'POST /api/maps/:map/live', ask: (t) => [`/api/maps/${t.map}/live`, {}], yes: [] },
  { way: 'GET /api/maps/:map/zip', name: 'his own', ask: (t) => [`${mine(t)}/zip`], yes: ['member'], no: { owner: 404, helper: 404, other: 404, viewer: 404 } },
  { way: 'POST /api/maps/:map/paint', name: 'his own', ask: (t) => [`${mine(t)}/paint`, { what: 'trophy' }], yes: ['member'], no: { owner: 404, helper: 404, other: 404, viewer: 404 } },
  { way: 'PATCH /api/things/:id', name: 'his own', ask: (t) => [`/api/things/${t.own}`, { name: 'x' }], yes: ['member'], no: { owner: 404, helper: 404, other: 404, viewer: 404 } },
  { way: 'POST /api/things/:id/copy', name: 'his own', ask: (t) => [`/api/things/${t.own}/copy`, {}], yes: ['member'], no: { owner: 404, helper: 404, other: 404, viewer: 404 } },
]

/** the next one can go on with the same map after these. the others change or delete too much */
const KEEPS = /^GET |\/copy$|\/hand$|\/notes|PATCH \/api\/(things|maps)|POST \/api\/(maps|things)$|\/api\/groups/

/** these are about the one who asks and nobody else, and they have their own tests. the backup is only for the host */
const OWN = ['/api/own', '/api/backup', '/api/own/program', '/api/signup', '/api/signin', '/api/signout', '/api/home', '/api/me', '/api/me/password', '/api/me/key', '/api/folders', '/api/folders/:id', '/api/folders/back', '/api/bin', '/api/waiting', '/api/groups', '/api/things', '/api/keys', '/api/keys/:id', '/api/join/:code', '/api/file/*', '/api/show/:name']

/** everything in the database but who's signed in and when somebody typed a password */
async function everything() {
  const out: Row = {}
  for (const t of ['groups', 'members', 'maps', 'builders', 'versions', 'published', 'reviews', 'notes', 'folders', 'things', 'paintings', 'keys']) out[t] = await w.site.db.many(`select * from ${t} order by 1, 2`)
  out.users = await w.site.db.many('select id, nick, pass, new_pass, home_id, paint_key from users order by 1')
  return JSON.stringify(out)
}

beforeAll(async () => {
  const p = await people(w, 'r')
  group = p.group
  code = p.code
  const viewer = await w.person('viewer-r')
  await w.site.db.run("insert into members (group_id, user_id, role) values ($1, $2, 'viewer')", [group, viewer.id])
  who = { owner: p.owner, helper: p.helper, member: p.member, other: p.other, viewer, stranger: p.stranger, foreign: p.foreign, gone: p.gone, nobody: w.nobody() }
  await p.owner.ask('PATCH', `/api/groups/${group}`, { most: 100_000 })
})

describe('who may do what', () => {
  it('everybody who may not tries it, and nothing changes', async () => {
    const t = await make()
    // gone built this one too, before he was taken out
    await who.gone.ask('POST', `/api/join/${code}`, {})
    await who.owner.ask('PUT', `/api/groups/${group}/people/${who.gone.id}`, { role: 'member' })
    expect((await who.owner.ask('PUT', `/api/maps/${t.map}/people/${who.gone.id}`, {})).body.people).toHaveLength(2)
    expect((await who.gone.ask('POST', `/api/maps/${t.map}/hand`, { take: true })).status).toBe(200)
    await who.owner.ask('DELETE', `/api/groups/${group}/people/${who.gone.id}`, {})
    const before = await everything(), wrong: string[] = []
    for (const r of RULES) {
      const [method] = r.way.split(' '), [path, body] = r.ask(t)
      for (const p of ALL) {
        if (r.yes.includes(p) || r.no?.[p] === 0) continue
        const got = await who[p].ask(method, path, method === 'GET' ? undefined : body ?? {}), want = r.no?.[p] ?? (p === 'nobody' ? 401 : INSIDE.has(p) ? 403 : 404)
        if (got.status !== want) wrong.push(`${r.way} ${r.name ?? ''} by ${p}: ${got.status} and not ${want}, ${JSON.stringify(got.body)}`)
        if (got.status >= 400 && !/[.?]$/.test(got.body.say ?? '')) wrong.push(`${r.way} by ${p} has no sentence: ${JSON.stringify(got.body)}`)
      }
    }
    expect(wrong).toEqual([])
    expect(await everything()).toBe(before)
  })

  it('everybody who may can', async () => {
    const wrong: string[] = []
    let n = 0
    for (const p of ALL) {
      let t: Things | undefined
      for (const r of RULES.filter((r) => r.yes.includes(p))) {
        t ??= await make()
        await r.first?.(t)
        const [method] = r.way.split(' '), [path, body] = r.ask(t), got = await who[p].ask(method, path, method === 'GET' ? undefined : body ?? {})
        if (got.status !== 200) wrong.push(`${r.way} ${r.name ?? ''} by ${p}: ${got.status} ${JSON.stringify(got.body)}`)
        if (r.first || !KEEPS.test(r.way)) t = undefined
        n++
      }
    }
    expect(wrong).toEqual([])
    expect(n).toBe(RULES.reduce((sum, r) => sum + r.yes.length, 0))
  })

  it('only the owner takes a map out of the game, and nobody throws away what others build too', async () => {
    const t = await make(), { slug } = (await who.member.ask('GET', `/api/maps/${t.map}`)).body.map, inGame = async () => (await who.nobody.ask('GET', `/api/v1/maps/${slug}`)).status
    const all = (path: string, by: Who[]) => Promise.all(by.map(async (p) => (await who[p].ask('DELETE', path, {})).status))
    await who.member.ask('PUT', `/api/maps/${t.map}/people/${who.other.id}`, {})
    expect(await all(`/api/maps/${t.map}`, ['member', 'other', 'helper'])).toEqual([403, 403, 403])
    await who.member.ask('DELETE', `/api/maps/${t.map}/people/${who.other.id}`, {})
    await live(t)
    // it's his alone again, but now it's in the game
    expect(await all(`/api/maps/${t.map}`, ['member'])).toEqual([403])
    expect(await all(`/api/maps/${t.map}/live`, ['helper', 'member', 'other', 'stranger', 'foreign', 'gone', 'nobody'])).toEqual([403, 403, 403, 404, 404, 404, 401])
    expect(await inGame()).toBe(200)
    expect(await all(`/api/maps/${t.map}/live`, ['owner'])).toEqual([200])
    expect(await inGame()).toBe(404)
  })

  it('no address is missing in here', () => {
    const had = new Set(RULES.map((r) => r.way)), own = new Set(OWN)
    const missing = addresses(w.site).names().filter((n) => !had.has(n) && !own.has(n.split(' ')[1]) && !n.includes('/api/v1/'))
    expect(missing).toEqual([])
  })
})
