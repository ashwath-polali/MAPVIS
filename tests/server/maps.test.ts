import { inflateRawSync } from 'node:zlib'
import { describe, expect, it, vi } from 'vitest'
import { b64, finished, floorPng, mapJson, open, people, plainPng, SPOTS, WORDS, world, type Somebody } from './helper.ts'

const w = world()

async function island(p: Somebody, group?: string, title = 'Island') {
  const got = await p.ask('POST', '/api/maps', { title, group })
  expect(got.status).toBe(200)
  return got.body.map.id as string
}
const text = (words: string) => ({ files: { 'paint.txt': words } })
const read = async (p: Somebody, map: string, name = 'paint.txt') => (await p.ask('GET', (await p.ask('GET', `/api/maps/${map}`)).body.map.files[name].url)).bytes.toString('utf8')
/** as if that much time went by */
const later = (map: string, minutes: number) => w.site.db.run(`update maps set hand_at = hand_at - make_interval(mins => $2), kept_at = kept_at - make_interval(mins => $2), changed_at = changed_at - make_interval(mins => $2) where id = $1`, [map, minutes])

describe('saving', () => {
  it('two at once: one gets in, and the other one hears who and when', async () => {
    const { owner, member, group } = await people(w, 'two'), map = await island(member, group)
    // both of them are on it, because the owner took it over while member still had it open
    const [a, b] = await Promise.all([owner.ask('POST', `/api/maps/${map}/save`, { base: 1, ...text('by the owner') }), member.ask('POST', `/api/maps/${map}/save`, { base: 1, ...text('by the member') })])
    expect([a.status, b.status].sort()).toEqual([200, 409])
    // the same person in two windows
    const own = await island(member), both = await Promise.all([1, 2, 3, 4].map((n) => member.ask('POST', `/api/maps/${own}/save`, { base: 1, ...text(`window ${n}`) })))
    expect(both.map((r) => r.status).sort()).toEqual([200, 409, 409, 409])
    const no = both.find((r) => r.status === 409)!.body
    expect(no).toMatchObject({ error: 'newer', say: 'You saved something newer somewhere else.', rev: 2, by: 'member-two' })
    // he puts this window on top of the other one, and what the other one had is still there
    expect((await member.ask('POST', `/api/maps/${own}/save`, { base: 2, over: true, ...text('on top') })).status).toBe(200)
    expect((await member.ask('GET', `/api/maps/${own}/versions`)).body.versions).toMatchObject([{ rev: 2, by: 'member-two' }])
    expect(await read(member, own)).toBe('on top')
  })

  it('something newer only gets written over when somebody says so, and it stays in the old versions', async () => {
    const { owner, member, group } = await people(w, 'over'), map = await island(member, group), say = (p: Somebody, body: object) => p.ask('POST', `/api/maps/${map}/save`, body)
    await say(member, { base: 1, ...text('the good one') })
    await owner.ask('POST', `/api/maps/${map}/hand`, { take: true })
    expect((await say(member, { base: 2, ...text('mine') })).body).toMatchObject({ error: 'hand', nick: 'owner-over' })
    await say(owner, { base: 2, ...text("the owner's") })
    await owner.ask('POST', `/api/maps/${map}/hand`, { drop: true })
    const no = await say(member, { base: 2, ...text('mine') })
    expect(no.body).toMatchObject({ error: 'newer', rev: 3, by: 'owner-over' })
    expect(await read(member, map)).toBe("the owner's")
    // put mine on top
    expect((await say(member, { base: no.body.rev, ...text('mine') })).body.rev).toBe(4)
    const old = (await member.ask('GET', `/api/maps/${map}/versions`)).body.versions
    expect(old.map((v: { by: string; why: string }) => [v.by, v.why])).toEqual([['owner-over', 'saved'], ['member-over', 'saved']])
    const { files } = (await member.ask('GET', `/api/maps/${map}/versions/${old[0].id}`)).body
    expect((await member.ask('GET', files['paint.txt'].url)).bytes.toString()).toBe("the owner's")
  })

  it('keeps what somebody was too slow with, next to the map', async () => {
    const p = await w.person('slow'), map = await island(p)
    await p.ask('POST', `/api/maps/${map}/save`, { base: 1, ...text('one') })
    const aside = await p.ask('POST', `/api/maps/${map}/save`, { aside: true, ...text('two') })
    expect(aside.body.rev).toBe(2)
    expect(await read(p, map)).toBe('one')
    expect((await p.ask('GET', `/api/maps/${map}/versions`)).body.versions).toMatchObject([{ why: 'aside', by: 'slow' }])
  })

  it('goes back to an old version, and forward again', async () => {
    const p = await w.person('timer'), map = await island(p), save = (base: number, body: object) => p.ask('POST', `/api/maps/${map}/save`, { base, ...body })
    await save(1, { ...text('morning'), spots: SPOTS })
    await save(2, text('five minutes later'))
    // not every save is a version of its own
    expect((await p.ask('GET', `/api/maps/${map}/versions`)).body.versions).toHaveLength(0)
    await later(map, 11)
    await save(3, { ...text('noon'), spots: [] })
    const [morning] = (await p.ask('GET', `/api/maps/${map}/versions`)).body.versions
    expect(morning).toMatchObject({ rev: 3, why: 'saved', by: 'timer' })
    expect((await p.ask('POST', `/api/maps/${map}/versions/${morning.id}`, { base: 3 })).body.error).toBe('newer')
    expect((await p.ask('POST', `/api/maps/${map}/versions/${morning.id}`, { base: 4 })).body.rev).toBe(5)
    expect(await read(p, map)).toBe('five minutes later')
    expect((await p.ask('GET', `/api/maps/${map}`)).body.map.spots).toHaveLength(3)
    const all = (await p.ask('GET', `/api/maps/${map}/versions`)).body.versions, noon = all.find((v: { rev: number }) => v.rev === 4)
    await p.ask('POST', `/api/maps/${map}/versions/${noon.id}`, { base: 5 })
    expect(await read(p, map)).toBe('noon')
    // a version of another map isn't one of this
    const other = await island(p)
    expect((await p.ask('POST', `/api/maps/${other}/versions/${noon.id}`, { base: 1 })).status).toBe(404)
  })

  it('keeps sixty old versions and throws away the files nobody needs any more', async () => {
    const p = await w.person('busy'), map = await island(p)
    let rev = 1
    for (let i = 0; i < 70; i++) {
      await later(map, 11)
      rev = (await p.ask('POST', `/api/maps/${map}/save`, { base: rev, ...text(`version ${i}`) })).body.rev
    }
    const all = (await p.ask('GET', `/api/maps/${map}/versions`)).body.versions
    expect(all).toHaveLength(60)
    // the last sixty and the one that's there now, and maybe one from before the last clean up
    expect((await w.site.files.list(`maps/${map}/`)).length).toBeLessThanOrEqual(62)
    for (const v of [all[0], all[59]]) {
      const { files } = (await p.ask('GET', `/api/maps/${map}/versions/${v.id}`)).body
      expect((await p.ask('GET', files['paint.txt'].url)).status).toBe(200)
    }
  })
})

describe('one person builds at a time', () => {
  it('says who it is, and somebody else can take it over', async () => {
    const { owner, member, other, group } = await people(w, 'pen'), map = await island(member, group), hand = (p: Somebody, body: object = {}) => p.ask('POST', `/api/maps/${map}/hand`, body)
    await member.ask('PUT', `/api/maps/${map}/people/${other.id}`, {})
    const all = await Promise.all([hand(member), hand(other), hand(owner)])
    expect(all.map((r) => r.status).sort()).toEqual([200, 409, 409])
    await hand(member, { take: true })
    expect((await hand(other)).body).toMatchObject({ error: 'hand', say: 'member-pen is building on it right now.', nick: 'member-pen' })
    expect((await other.ask('GET', `/api/maps/${map}`)).body.map.hand).toMatchObject({ nick: 'member-pen', mine: false })
    expect((await hand(other, { take: true })).body.hand).toEqual({ nick: 'other-pen', mine: true, quiet: 0 })
    // the one who had it can't put it down for the other one
    await hand(member, { drop: true })
    expect((await owner.ask('GET', `/api/maps/${map}`)).body.map.hand.nick).toBe('other-pen')
    expect((await member.ask('POST', `/api/maps/${map}/save`, { base: 1, ...text('mine') })).body.error).toBe('hand')
    // after ten quiet minutes it's free
    await later(map, 9)
    expect((await hand(member)).status).toBe(409)
    await later(map, 2)
    expect((await owner.ask('GET', `/api/maps/${map}`)).body.map.hand).toBeNull()
    expect((await member.ask('POST', `/api/maps/${map}/save`, { base: 1, ...text('mine') })).status).toBe(200)
    await hand(member, { drop: true })
    expect((await hand(other)).status).toBe(200)
  })
})

describe('files', () => {
  it('stop when somebody stores much more than a person can, and before the storage sends a bill', async () => {
    const p = await w.person('circle'), other = await w.person('circle2'), map = await island(p), theirs = await island(other), save = (who: Somebody, m: string, base: number) => who.ask('POST', `/api/maps/${m}/save`, { base, ...text(`${base}`) })
    const stored = (who: string, files: number) => w.site.db.run('update stored set files = $2 where who = $1', [who, files])
    expect((await save(p, map, 1)).status).toBe(200)
    await stored(p.id, 6000)
    const no = await save(p, map, 2)
    expect([no.status, no.body.error]).toEqual([429, 'full'])
    for (const [way, body] of [[`/api/maps/${map}/copy`, {}], ['/api/things', { name: 'a', what: '', kind: 'shapes', files: { 'a.json': '{}' } }]] as const) expect((await p.ask('POST', way, body)).status).toBe(429)
    expect((await save(other, theirs, 1)).status).toBe(200)
    await stored('all', 30_000)
    expect((await save(other, theirs, 2)).body.say).toMatch(/until tomorrow/)
    // looking works, and so does everything that stores nothing
    expect(await read(other, theirs)).toBe('1')
    expect((await other.ask('POST', `/api/maps/${theirs}/save`, { base: 2, spots: [] })).status).toBe(200)
    await w.site.db.run("update stored set day = day - 1")
    expect((await save(p, map, 2)).status).toBe(200)
    expect((await w.site.db.many('select who from stored where day < current_date - 1'))).toEqual([])
  })

  it('that are too big, or not what they say', async () => {
    const p = await w.person('files'), map = await island(p), put = (files: object, more: object = {}) => p.ask('POST', `/api/maps/${map}/save`, { base: 1, files, ...more })
    // the whole request, also when it's something nobody looks at
    for (const much of [`"files":{"paint.txt":"${'a'.repeat(4_600_000)}"}`, `"else":"${'a'.repeat(4_600_000)}"`]) expect((await p.ask('POST', `/api/maps/${map}/save`, `{"base":1,${much}}`)).body).toMatchObject({ error: 'big', say: "That's more than 4 MB. Send big pictures one at a time." })
    const cases: [object, number][] = [
      [{ 'paint.txt': 'a'.repeat(100_001) }, 413], [{ 'plan.json': JSON.stringify('a'.repeat(1_500_000)) }, 413], [{ 'map/scene.png': { b64: Buffer.alloc(3_100_001, 1).toString('base64') } }, 413],
      [{ 'map/scene.png': b64(plainPng(4098, 4)) }, 422], [{ 'map/scene.png': { b64: Buffer.from('<svg onload=alert(1)>').toString('base64') } }, 422], [{ 'small.webp': b64(plainPng()) }, 422], [{ 'plan.json': '{not json' }, 422], [{ 'paint.txt': '' }, 422], [{ 'paint.txt': 'a\0b' }, 422],
      [{ '../secret.txt': 'x' }, 422], [{ 'map/../../x.txt': 'x' }, 422], [{ '/etc/passwd.txt': 'x' }, 422], [{ 'page.html': 'x' }, 422], [{ 'run.js': 'x' }, 422], [{ 'A.txt': 'x' }, 422], [{ '': 'x' }, 422], [{ 'a\\b.txt': 'x' }, 422],
      [{ 'paint.txt': 7 }, 400], [{ 'paint.txt': { paint: 'not-an-id' } }, 404], [{ 'map/scene.png': { paint: map, n: 0 } }, 404], [Object.fromEntries(Array.from({ length: 5001 }, (_, i) => [`art/${i}.txt`, 'x'])), 413],
    ]
    for (const [files, status] of cases) expect([Object.keys(files)[0], (await put(files)).status]).toEqual([Object.keys(files)[0], status])
    for (const files of [[], 'x', 7]) expect((await put(files as object)).status).toBe(400)
    // none of that got in
    expect((await p.ask('GET', `/api/maps/${map}`)).body.map).toMatchObject({ rev: 1, files: {} })
    expect(await w.site.files.list(`maps/${map}/`)).toEqual([])
    expect((await p.ask('POST', `/api/maps/${map}/save`, text('no base'))).status).toBe(400)
    const got = await put({ 'paint.txt': 'fine', 'art/stove.png': b64(plainPng()) })
    expect(got.body.files['art/stove.png'].bytes).toBe(plainPng().length)
    // null takes one away
    expect(Object.keys((await put({ 'art/stove.png': null }, { base: 2 })).body.files)).toEqual(['paint.txt'])
  })

  it('all together are 40 MB at most', async () => {
    const p = await w.person('heavy'), map = await island(p)
    await w.site.db.run(`update maps set files = $2::jsonb where id = $1`, [map, JSON.stringify(Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`art/${i}.png`, ['0'.repeat(64), 2_990_000]])))])
    const got = await p.ask('POST', `/api/maps/${map}/save`, { base: 1, files: { 'paint.txt': 'a'.repeat(99_999), 'map/scene.png': b64(plainPng()) } })
    expect([got.status, got.body.error]).toEqual([413, 'big'])
  })

  it('have addresses that nobody can guess or change', async () => {
    const p = await w.person('address'), map = await island(p), stranger = w.nobody()
    const { files } = (await p.ask('POST', `/api/maps/${map}/save`, { base: 1, files: { 'map/scene.png': b64(plainPng()), 'paint.txt': 'secret words' } })).body
    const { url } = files['map/scene.png'], asked = w.site.db.asked()
    const got = await stranger.ask('GET', url)
    expect([got.status, got.headers.get('content-type'), got.headers.get('content-security-policy'), got.headers.get('x-content-type-options')]).toEqual([200, 'image/png', "default-src 'none'; sandbox", 'nosniff'])
    expect(got.bytes.equals(plainPng())).toBe(true)
    expect((await stranger.ask('GET', url, undefined, { 'if-none-match': got.headers.get('etag')! })).status).toBe(304)
    const day = Number(/d=(\d+)/.exec(url)![1])
    const bad = [url.replace(/k=.*/, ''), url.replace(/k=.*/, 'k=' + 'a'.repeat(27)), url.replace(/d=\d+/, `d=${day + 1}`), url.replace('.png', '.json'), url.replace(/[0-9a-f]{64}/, files['paint.txt'].sha), url.replace(/\?.*/, ''), url.replace('/maps/', '/things/'), '/api/file/', '/api/file/../../secret']
    for (const b of bad) expect([b, (await stranger.ask('GET', b)).status]).toEqual([b, 404])
    // none of it asked the database
    expect(w.site.db.asked()).toBe(asked)
  })

  it('keep their address for a month, and nobody keeps one of them longer than it works', async () => {
    const p = await w.person('month'), map = await island(p), DAY = 86_400_000, first = 30 * 690 * DAY
    await p.ask('POST', `/api/maps/${map}/save`, { base: 1, files: { 'map/scene.png': b64(plainPng()) } })
    const on = (day: number) => vi.setSystemTime(first + day * DAY + 1000), url = async () => (await p.ask('GET', `/api/maps/${map}`)).body.map.files['map/scene.png'].url as string
    const kept = async (way: string) => { const got = await w.nobody().ask('GET', way); return got.status === 200 ? got.headers.get('cache-control') : got.status }
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      on(0)
      const one = await url()
      expect(await kept(one)).toBe(`public, max-age=${60 * 86_400 - 1}, s-maxage=${60 * 86_400 - 1}, immutable`)
      on(29)
      expect(await url()).toBe(one)
      on(30)
      expect(await url()).not.toBe(one)
      // a page that's been open since then still gets its pictures
      expect(await kept(one)).toBe(`public, max-age=${30 * 86_400 - 1}, s-maxage=${30 * 86_400 - 1}, immutable`)
      on(60)
      expect(await kept(one)).toBe(404)
    } finally { vi.useRealTimers() }
  })
})

describe('spots', () => {
  it('keep the names python uses, and a name that python cannot use gets a better one', async () => {
    const p = await w.person('spots'), map = await island(p), put = (spots: unknown) => p.ask('POST', `/api/maps/${map}/save`, { base: 1, spots })
    const bad: [string, string][] = [['Shed Door', 'shed_door'], ['2nd tree', 'a2nd_tree'], ["Panther's Maw", 'panthers_maw'], ['Café', 'cafe'], ['class-room', 'class_room'], ['!!!', 'spot']]
    for (const [name, better] of bad) {
      const got = await put([{ name, kind: 'point', x: 1, y: 1 }])
      expect([got.status, got.body.error, got.body.try]).toEqual([422, 'name', better])
    }
    expect((await put([{ name: 'a', kind: 'point', x: 1, y: 1 }, { name: 'a', kind: 'post', x: 2, y: 2 }])).body).toMatchObject({ error: 'name', try: 'a_2' })
    for (const s of [{ name: 'a', kind: 'house', x: 1, y: 1 }, { name: 'a', kind: 'point', x: 'left', y: 1 }, { name: 'a', kind: 'point', x: 1, y: 1, rect: [1, 2] }, { name: 'a', kind: 'point', x: 1, y: 1, facing: 'up' }, { name: 'a', kind: 'door', x: 1, y: 1, to: 'Other Map!' }]) expect((await put([s])).status).toBe(422)
    expect((await put('none')).status).toBe(400)
    expect((await put(Array.from({ length: 301 }, (_, i) => ({ name: `s${i}`, kind: 'point', x: i, y: 1 })))).status).toBe(413)
    const all = [{ name: 'dock', kind: 'door', x: 10.4, y: 20, r: 14, to: 'hub', toAnchor: 'arrive', label: 'The dock' }, { name: 'lab', kind: 'region', x: 5, y: 5, rect: [9, 9, 1, 2], poly: [[1, 2], [9, 2], [9, 9]], meta: { shape: 'poly' } }, { name: 'host', kind: 'post', x: 3, y: 3, stand: [4, 4], facing: 'north-east', placement: 'a35', extra: 'gone' }]
    await put(all)
    expect((await p.ask('GET', `/api/maps/${map}`)).body.map.spots).toEqual([{ ...all[0], x: 10 }, { ...all[1], rect: [1, 2, 9, 9] }, { name: 'host', kind: 'post', x: 3, y: 3, stand: [4, 4], facing: 'north-east', placement: 'a35' }])
  })
})

describe('a map', () => {
  it('has a name of its own that python uses', async () => {
    const p = await w.person('namer')
    const slug = async (title: string) => (await p.ask('POST', '/api/maps', { title })).body.map.slug
    expect(await slug('Fish & Chips!')).toBe('fish-chips')
    expect(await slug('Fish & Chips!')).toBe('fish-chips-2')
    expect(await slug('123')).toMatch(/^island(-\d+)?$/)
    // the game has a map called hub already
    expect(await slug('Hub')).toBe('hub-2')
    expect((await p.ask('POST', '/api/maps', { title: ' ' })).status).toBe(422)
    expect((await p.ask('POST', '/api/maps', { title: 'a'.repeat(61) })).status).toBe(422)
    const change = (to: unknown) => p.ask('PATCH', '/api/maps/fish-chips-2', { slug: to })
    for (const [to, status] of [['fish-chips', 409], ['hub', 409], ['Big Name', 422], ['a', 422], ['-x', 422], [7, 422]] as const) expect([to, (await change(to)).status]).toEqual([to, status])
    expect((await change('fish-bar')).body.map.slug).toBe('fish-bar')
    expect((await p.ask('GET', '/api/maps/FISH-BAR')).status).toBe(200)
    expect((await p.ask('GET', '/api/maps/fish-chips-2')).status).toBe(404)
  })

  it('goes into the bin and comes back, and after thirty days it is really gone', async () => {
    const p = await w.person('binner'), map = await island(p, undefined, 'Binned')
    await p.ask('POST', `/api/maps/${map}/save`, { base: 1, ...text('still here') })
    await p.ask('DELETE', `/api/maps/${map}`, {})
    expect((await p.ask('GET', '/api/home')).body.maps).toEqual([])
    expect((await p.ask('GET', `/api/maps/${map}`)).status).toBe(404)
    expect((await p.ask('GET', '/api/bin')).body.maps).toMatchObject([{ title: 'Binned' }])
    expect((await w.nobody().ask('GET', '/api/bin')).status).toBe(401)
    await p.ask('POST', `/api/maps/${map}/back`, {})
    expect(await read(p, map)).toBe('still here')
    await p.ask('DELETE', `/api/maps/${map}`, {})
    await w.site.db.run("update maps set gone_at = now() - interval '31 days' where id = $1", [map])
    expect((await p.ask('GET', '/api/bin')).body.maps).toEqual([])
    // the next one that goes into the bin empties it
    await p.ask('DELETE', `/api/maps/${await island(p)}`, {})
    expect(await w.site.db.one('select 1 from maps where id = $1', [map])).toBeNull()
    expect(await w.site.files.list(`maps/${map}/`)).toEqual([])
  })

  it('can be copied and can move into a group, with everything in it', async () => {
    const { member, stranger, owner, group } = await people(w, 'copy'), map = await island(member, undefined, 'Walnut')
    await member.ask('POST', `/api/maps/${map}/save`, { base: 1, files: finished(), spots: SPOTS })
    const copy = (await member.ask('POST', `/api/maps/${map}/copy`, {})).body.map
    expect(copy).toMatchObject({ title: 'Walnut', slug: 'walnut-2', group: null, spots: [{ name: 'start' }, { name: 'host' }, { name: 'dock' }] })
    expect(Object.keys(copy.files)).toHaveLength(5)
    // it stays the way it is when the first one changes
    await member.ask('POST', `/api/maps/${map}/save`, { base: 2, ...text('changed') })
    expect(await read(member, copy.id)).toBe(WORDS)
    const { group: foreign } = await people(w, 'copy2')
    for (const g of [foreign, 'nothing', undefined]) expect((await member.ask('POST', `/api/maps/${map}/move`, { group: g })).status).toBe(404)
    expect((await owner.ask('GET', `/api/maps/${map}`)).status).toBe(404)
    expect((await member.ask('POST', `/api/maps/${map}/move`, { group })).body.map).toMatchObject({ group: { id: group }, people: [{ nick: 'member-copy' }] })
    expect((await owner.ask('GET', `/api/maps/${map}`)).status).toBe(200)
    expect((await stranger.ask('GET', `/api/maps/${map}`)).status).toBe(404)
    // it can't be taken out of the group again that way
    expect((await member.ask('POST', `/api/maps/${map}/move`, { group })).status).toBe(403)
  })

  it('never shows the blue sheet for the painter on a card', async () => {
    const p = await w.person('carder'), map = await island(p, undefined, 'Blue Sheet'), pic = async () => (await p.ask('GET', '/api/home')).body.maps.find((m: { id: string }) => m.id === map).picture
    await p.ask('POST', `/api/maps/${map}/save`, { base: 1, files: { 'guide.png': b64(plainPng()) } })
    expect(await pic()).toBeFalsy()
    await p.ask('POST', `/api/maps/${map}/save`, { base: 2, files: { 'small.png': b64(plainPng()) } })
    expect(await pic()).toBeTruthy()
  })

  it('comes as a zip that opens, with the folder the way the repo has it', async () => {
    const p = await w.person('zipper'), map = await island(p, undefined, 'Zip It')
    expect((await p.ask('GET', `/api/maps/${map}/zip`)).body.error).toBe('not ready')
    await p.ask('POST', `/api/maps/${map}/save`, { base: 1, files: finished({ 'drafts/1.png': b64(plainPng()), 'guide.png': b64(plainPng()), 'tool/colors.json': '{}', 'pictures/card.png': b64(plainPng()) }), spots: SPOTS })
    const got = await p.ask('GET', `/api/maps/${map}/zip`), all = unzip(got.bytes)
    expect(got.headers.get('content-disposition')).toBe('attachment; filename="zip-it.zip"')
    expect(Object.keys(all).sort()).toEqual(['zip-it/about.txt', 'zip-it/map/levels.png', 'zip-it/map/map.json', 'zip-it/map/scene.png', 'zip-it/paint.txt', 'zip-it/pictures/card.png', 'zip-it/plan.json'])
    expect(all['zip-it/map/levels.png'].equals(floorPng())).toBe(true)
    const json = JSON.parse(all['zip-it/map/map.json'].toString())
    expect(json).toMatchObject({ ...JSON.parse(mapJson()), id: 'zip-it', slug: 'zip-it', title: 'Zip It', anchors: SPOTS })
    expect(JSON.stringify(json)).not.toContain('zipper')
    expect(all['zip-it/about.txt'].toString()).not.toContain('extras.json')
    // what the page Finish found out goes into the island's own island.json, so in a folder that gets copied over it can't have that name
    await p.ask('POST', `/api/maps/${map}/save`, { base: 2, files: { 'island.json': '{"extras":{"ground":"grass"}}' } })
    const more = unzip((await p.ask('GET', `/api/maps/${map}/zip`)).bytes)
    expect(more['zip-it/island.json']).toBeUndefined()
    expect(more['zip-it/extras.json'].toString()).toBe('{"extras":{"ground":"grass"}}')
    expect(more['zip-it/about.txt'].toString()).toContain('extras.json')
  })
})

describe('folders', () => {
  it('are only his, and a map is in one of them', async () => {
    const p = await w.person('sorter'), other = await w.person('sorter2'), [a, b, c] = [await island(p), await island(p), await island(p)]
    const [one, two] = [(await p.ask('POST', '/api/folders', { name: 'One' })).body.folder, (await p.ask('POST', '/api/folders', { name: 'Two' })).body.folder], put = (id: string, body: object, who = p) => who.ask('PATCH', `/api/folders/${id}`, body)
    expect((await put(one.id, { maps: [b, a] })).body.folder.maps).toEqual([b, a])
    await put(two.id, { maps: [a, c], name: 'Zwei' })
    const folders = async () => (await p.ask('GET', '/api/home')).body.folders
    expect(await folders()).toEqual([{ id: one.id, name: 'One', maps: [b], parent: null }, { id: two.id, name: 'Zwei', maps: [a, c], parent: null }])
    await p.ask('PUT', '/api/folders', { order: [two.id, one.id] })
    expect((await folders()).map((f: { name: string }) => f.name)).toEqual(['Zwei', 'One'])
    expect((await put(one.id, { name: 'x' }, other)).status).toBe(404)
    expect((await other.ask('DELETE', `/api/folders/${one.id}`, {})).status).toBe(404)
    await other.ask('PUT', '/api/folders', { order: [one.id, two.id] })
    expect((await folders())[0].name).toBe('Zwei')
    // somebody else's map in his folder doesn't show him anything
    const theirs = await island(other)
    await put(one.id, { maps: [b, theirs] })
    expect((await folders())[1].maps).toEqual([b])
    await p.ask('DELETE', `/api/folders/${two.id}`, {})
    expect((await p.ask('GET', '/api/home')).body.maps).toHaveLength(3)
  })
})

describe('things to use again', () => {
  it('go from one person to the group and into a map', async () => {
    const { member, other, stranger, owner, group } = await people(w, 'thing')
    const thing = (await member.ask('POST', '/api/things', { name: 'Red Shed', what: 'for tools', kind: 'shapes', files: { 'thing.json': '{"blocks":[]}', 'look.png': b64(plainPng()) } })).body.thing
    expect((await other.ask('GET', '/api/things')).body.things).toEqual([])
    const shared = (await member.ask('POST', `/api/things/${thing.id}/copy`, { group })).body.thing
    expect((await other.ask('GET', '/api/things')).body.things).toMatchObject([{ id: shared.id, name: 'Red Shed', by: 'member-thing', group: { id: group }, may: ['use'] }])
    expect((await stranger.ask('POST', `/api/things/${thing.id}/copy`, { group })).status).toBe(404)
    const map = await island(other, group)
    const got = await other.ask('POST', `/api/maps/${map}/things`, { thing: shared.id, base: 1 })
    expect(Object.keys(got.body.files)).toEqual(['things/red-shed/look.png', 'things/red-shed/thing.json'])
    // the map keeps its own copy
    await owner.ask('DELETE', `/api/things/${shared.id}`, {})
    expect((await other.ask('GET', got.body.files['things/red-shed/thing.json'].url)).bytes.toString()).toBe('{"blocks":[]}')
    expect(await w.site.files.list(`things/${shared.id}/`)).toEqual([])
    // somebody's own thing can't be pulled into a map by somebody else
    expect((await other.ask('POST', `/api/maps/${map}/things`, { thing: thing.id, base: 2 })).status).toBe(404)
    for (const b of [{ name: '' }, { kind: 'music' }, { files: {} }, { files: { 'x.html': 'x' } }]) expect((await member.ask('POST', '/api/things', { name: 'a', what: '', kind: 'shapes', files: { 'a.json': '{}' }, ...b })).status).toBeGreaterThanOrEqual(400)
  })
})

describe('what the storage does when it is broken', () => {
  it('nothing half saved, and he can try again', async () => {
    let down = false
    const broken = await open()
    try {
      const files = broken.site.files
      broken.site.files = { ...files, put: async (k, b) => { if (down) throw new Error('the storage is away'); return files.put(k, b) }, drop: async (k) => { if (down) throw new Error('the storage is away'); return files.drop(k) } }
      const p = await broken.person('unlucky'), map = (await p.ask('POST', '/api/maps', { title: 'Island' })).body.map.id, save = () => p.ask('POST', `/api/maps/${map}/save`, { base: 1, ...text('hello') })
      down = true
      const no = await save()
      expect([no.status, no.body.error]).toEqual([500, 'server'])
      expect((await p.ask('GET', `/api/maps/${map}`)).body.map).toMatchObject({ rev: 1, files: {} })
      down = false
      expect((await save()).body.rev).toBe(2)
      down = true
      const { status } = await p.ask('DELETE', '/api/me', { password: 'correct-horse-7' })
      expect(status).toBe(500)
      expect((await p.ask('GET', `/api/maps/${map}`)).status).toBe(200)
      expect(broken.log.join('\n')).not.toContain('unlucky')
    } finally { await broken.close() }
  })
})

/** a very small unzip that believes the list at the end */
function unzip(b: Buffer): Record<string, Buffer> {
  const out: Record<string, Buffer> = {}, end = b.length - 22, n = b.readUInt16LE(end + 10)
  expect(b.readUInt32LE(end)).toBe(0x06054b50)
  for (let i = 0, at = b.readUInt32LE(end + 16); i < n; i++) {
    const how = b.readUInt16LE(at + 10), packed = b.readUInt32LE(at + 20), full = b.readUInt32LE(at + 24), title = b.readUInt16LE(at + 28), from = b.readUInt32LE(at + 42)
    const data = b.subarray(from + 30 + b.readUInt16LE(from + 26), from + 30 + b.readUInt16LE(from + 26) + packed), body = how ? inflateRawSync(data) : data
    expect(body.length).toBe(full)
    out[b.toString('utf8', at + 46, at + 46 + title)] = Buffer.from(body)
    at += 46 + title
  }
  return out
}
