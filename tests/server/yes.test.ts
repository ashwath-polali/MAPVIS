import { describe, expect, it } from 'vitest'
import { b64, finished, floorPng, mapJson, people, plainPng, SPOTS, WORDS, world, type Somebody } from './helper.ts'

const w = world()

async function island(p: Somebody, group?: string, files: object = finished(), spots: object[] = SPOTS, title = 'Lighthouse') {
  const { id, slug } = (await p.ask('POST', '/api/maps', { title, group })).body.map
  const got = await p.ask('POST', `/api/maps/${id}/save`, { base: 1, files, spots })
  expect(got.status).toBe(200)
  return { id: id as string, slug: slug as string }
}
const ask = (p: Somebody, map: string, what: string, says = '') => p.ask('POST', `/api/maps/${map}/ask`, { what, says })
const answer = (p: Somebody, review: string, say: string, words = '') => p.ask('POST', `/api/reviews/${review}/answer`, { answer: say, words })
const paint = (p: Somebody, map: string, what = 'trophy', wish = '') => p.ask('POST', `/api/maps/${map}/paint`, { what, wish })
const ready = async (p: Somebody, job: string) => { for (;;) { const got = await p.ask('GET', `/api/paint/${job}`); if (got.body.job.state !== 'painting') return got.body.job } }

describe('nothing gets painted before a yes', () => {
  it('not before anybody asked, not while nobody answered, and not after a no', async () => {
    const { owner, helper, member, group } = await people(w, 'big'), { id } = await island(member, group)
    await owner.ask('PATCH', `/api/groups/${group}`, { most: 1000 })
    for (const p of [member, owner]) for (const what of ['trophy', 'cover']) expect((await paint(p, id, what)).body).toMatchObject({ error: 'yes', say: 'Somebody has to say yes first.' })
    const first = (await ask(member, id, 'paint', 'the first try')).body.review
    expect(first).toMatchObject({ what: 'paint', says: 'the first try', by: 'member-big', answer: null, still: true, tries: 1, notes: [], map: { title: 'Lighthouse' } })
    expect((await ask(member, id, 'paint')).body.error).toBe('asked')
    expect((await paint(member, id)).body).toMatchObject({ error: 'yes', say: "There's no answer yet." })
    expect((await helper.ask('GET', '/api/waiting')).body.list).toMatchObject([{ kind: 'review', id: first.id }])
    expect((await answer(helper, first.id, 'maybe')).status).toBe(400)
    expect((await answer(helper, first.id, 'not yet', 'The middle is empty.')).body.review).toMatchObject({ answer: 'not yet', words: 'The middle is empty.', answeredBy: 'helper-big' })
    expect((await paint(member, id)).body.error).toBe('yes')
    expect((await answer(owner, first.id, 'yes')).body.error).toBe('answered')
    expect((await helper.ask('GET', '/api/waiting')).body.list).toEqual([])

    const second = (await ask(member, id, 'paint')).body.review
    await answer(owner, second.id, 'yes')
    const job = (await paint(member, id)).body.job
    expect(job).toMatchObject({ what: 'trophy', state: 'painting', cost: 10, review: second.id })
    expect((await paint(member, id)).body.error).toBe('painting')
    expect(await ready(member, job.id)).toMatchObject({ state: 'done', there: [1, 1] })
    // one yes is good for one of each kind
    expect((await paint(member, id, 'trophy', 'make the roof blue')).body).toMatchObject({ error: 'yes', say: 'That yes was good for one painting. Ask again for another one.' })
    const cover = (await paint(member, id, 'cover')).body.job
    expect(cover).toMatchObject({ cost: 2, there: [1, 2] })
    expect((await ready(member, cover.id)).there).toEqual([2, 2])
    expect((await paint(member, id, 'cover', 'more foam')).body.error).toBe('yes')
  })

  it('a yes is only good for the words that got it, for each kind on its own', async () => {
    const { owner, helper, member, group } = await people(w, 'words'), { id } = await island(member, group), save = (base: number, files: object) => member.ask('POST', `/api/maps/${id}/save`, { base, files })
    await owner.ask('PATCH', `/api/groups/${group}`, { most: 1000 })
    const r = (await ask(member, id, 'paint')).body.review, still = async () => (await member.ask('GET', `/api/reviews/${r.id}`)).body.review.still
    await helper.ask('POST', `/api/reviews/${r.id}/answer`, { answer: 'yes', words: '', tries: 2 })
    // another picture in the list doesn't matter
    await save(2, { 'drafts/1.png': b64(plainPng()) })
    expect(await still()).toBe(true)
    expect(await ready(member, (await paint(member, id)).body.job.id)).toMatchObject({ state: 'done' })
    await save(3, { 'paint.txt': WORDS.replace('red roof', 'green roof') })
    expect(await still()).toBe(false)
    expect((await paint(member, id)).body.error).toBe('changed')
    // nobody touched the words of this one
    expect((await paint(member, id, 'cover')).status).toBe(200)
    // back to what got the yes, and it counts again. more room between the words is no change
    await save(4, { 'paint.txt': WORDS.replace('red roof', 'red   roof').replace('COVER', 'TROPHY is at the bottom.\n\nCOVER') })
    expect((await paint(member, id, 'trophy', 'a bigger lamp')).status).toBe(200)
  })

  it('what somebody has alone needs no yes', async () => {
    const p = await w.person('alone'), { id } = await island(p)
    expect((await ask(p, id, 'paint')).body.error).toBe('alone')
    expect((await paint(p, id)).body.job.state).toBe('painting')
  })
})

describe('an idea', () => {
  const idea = (more: object = {}) => ({ 'idea.json': JSON.stringify({ about: 'The chess club.', big: 'A chess board as big as a square.', game: 'You move the pieces by walking.', true: [{ what: 'They meet on Fridays.', who: 'a member of the club' }], host: { name: 'Somebody', looks: 'a tall man', yes: true }, ...more }) })

  it('gets its own yes, and that one stays good as long as the idea is the same', async () => {
    const { owner, helper, member, other, stranger, group } = await people(w, 'idea'), { id } = await island(member, group, idea(), [])
    const r = (await ask(member, id, 'idea', 'what do you think?')).body.review
    expect(r).toMatchObject({ what: 'idea', answer: null, still: true, says: 'what do you think?' })
    expect((await ask(member, id, 'idea')).body.error).toBe('asked')
    for (const p of [owner, helper]) expect((await p.ask('GET', '/api/waiting')).body.list).toMatchObject([{ kind: 'review', id: r.id, what: 'idea' }])
    // whoever answers reads it out of the files he asked with
    const read = (await owner.ask('GET', `/api/reviews/${r.id}`)).body
    expect((await owner.ask('GET', read.files['idea.json'].url)).body.big).toBe('A chess board as big as a square.')
    for (const [p, status] of [[member, 403], [other, 403], [stranger, 404]] as const) expect((await answer(p, r.id, 'yes')).status).toBe(status)
    expect((await answer(helper, r.id, 'yes', 'Build it!')).body.review).toMatchObject({ answer: 'yes', words: 'Build it!', answeredBy: helper.nick })
    const now = async () => (await member.ask('GET', `/api/maps/${id}`)).body.map
    expect((await now()).asks).toEqual({ idea: 'yes', paint: null, game: null })
    // building goes on, and that's fine
    await member.ask('POST', `/api/maps/${id}/save`, { base: 2, files: { 'plan.json': '{"blocks":[{"kind":"land","round":[0,0,9],"h":4}]}' } })
    expect((await now()).reviews).toMatchObject([{ what: 'idea', still: true }])
    await member.ask('POST', `/api/maps/${id}/save`, { base: 3, files: idea({ big: 'A giant clock.' }) })
    expect((await now()).reviews).toMatchObject([{ what: 'idea', still: false }])
    // the three questions don't get in each other's way
    expect((await ask(member, id, 'idea')).status).toBe(200)
    expect((await ask(member, id, 'paint')).status).toBe(200)
    expect((await now()).asks).toEqual({ idea: 'open', paint: 'open', game: null })
  })

  it("isn't asked for before it's there, and nobody has to say yes before somebody builds", async () => {
    const { member, group } = await people(w, 'thin'), problems = async (files: object) => { const { id } = await island(member, group, files, []), got = await ask(member, id, 'idea'); return got.status === 422 ? got.body.problems : got.status }
    expect(await problems({ 'plan.json': '{}' })).toEqual(["There's no idea yet that somebody could read."])
    expect(await problems(idea({ big: ' ' }))).toEqual(["There's no giant thing yet."])
    for (const none of ['{}', '[]', 'null', '7']) expect(await problems({ 'idea.json': none })).toHaveLength(3)
    // short answers are fine, because a person reads them
    expect(await problems(idea({ about: 'x', big: 'y', game: 'z' }))).toBe(200)
  })

  it('never leaves MAPVIS, because it says who told somebody something', async () => {
    const { owner, member, stranger, group } = await people(w, 'told'), { id, slug } = await island(member, group, finished(idea())), r = (await ask(member, id, 'game')).body.review
    await answer(owner, r.id, 'yes')
    const got = await stranger.ask('GET', `/api/v1/maps/${slug}`)
    expect(got.status).toBe(200)
    expect(JSON.stringify(got.body)).not.toContain('idea')
    expect((await stranger.ask('GET', `/api/v1/maps/${slug}/file/1/idea.json`)).status).toBe(404)
    expect((await member.ask('GET', `/api/maps/${id}/zip`)).bytes.includes('idea.json')).toBe(false)
    const { go } = (await member.ask('POST', '/api/keys', { back: 'http://localhost:5555/', state: '' })).body
    expect(JSON.stringify((await w.nobody().ask('GET', `/api/v1/maps/${slug}?now=1`, undefined, { authorization: `Bearer ${new URL(go).searchParams.get('key')}` })).body)).not.toContain('idea')
  })
})

describe('nothing gets into the game before a second yes', () => {
  it('a yes for painting is no yes for the game, and the game gets exactly what got the yes', async () => {
    const { owner, helper, member, stranger, group } = await people(w, 'game'), { id, slug } = await island(member, group), old = () => stranger.ask('GET', `/api/v1/maps/${slug}`)
    await answer(owner, (await ask(member, id, 'paint')).body.review.id, 'yes')
    expect((await old()).status).toBe(404)
    const r = (await ask(member, id, 'game')).body.review
    expect((await old()).status).toBe(404)
    // he changes something after he asked
    const { rev } = (await member.ask('GET', `/api/maps/${id}`)).body.map
    await member.ask('POST', `/api/maps/${id}/save`, { base: rev, files: { 'map/scene.png': b64(plainPng(64, 64, 9)), 'paint.txt': 'something rude' }, spots: [] })
    const looked = (await helper.ask('GET', `/api/reviews/${r.id}`)).body
    expect(looked.review.still).toBe(false)
    expect((await helper.ask('GET', looked.files['paint.txt'].url)).bytes.toString()).toBe(WORDS)
    expect(looked.spots).toHaveLength(3)
    expect((await answer(helper, r.id, 'yes')).body.review.answer).toBe('yes')
    const got = (await old()).body
    expect(got).toMatchObject({ slug, version: 1, map: { slug, id: slug, version: 1, contract: 2, title: 'Lighthouse', anchors: SPOTS, provenance: { version: 1 } } })
    expect((await stranger.ask('GET', got.files['scene.png'].url)).bytes.equals(plainPng())).toBe(true)
    expect((await stranger.ask('GET', got.folder['paint.txt'].url)).bytes.toString()).toBe(WORDS)
    expect((await member.ask('GET', `/api/maps/${id}`)).body.map).toMatchObject({ live: 1, asks: { paint: 'yes', game: 'yes' } })
  })

  it("isn't asked for before Thor can walk around in it", async () => {
    const { member, group } = await people(w, 'ready')
    const problems = async (files: object, spots: object[] = SPOTS) => { const got = await ask(member, (await island(member, group, files, spots)).id, 'game'); expect([got.status, got.body.error]).toEqual([422, 'not ready']); return got.body.problems as string[] }
    expect(await problems({ 'paint.txt': 'x' })).toEqual(["There's no painting yet."])
    expect(await problems({ 'map/scene.png': b64(plainPng()) })).toEqual(["Nothing says where Thor can walk yet. That's on the page Finish."])
    expect(await problems(finished({ 'map/map.json': mapJson({ spawn: undefined }) }), [])).toEqual(['Nothing says where Thor starts.'])
    expect(await problems(finished(), [{ name: 'start', kind: 'spawn', x: 2, y: 2 }])).toEqual(["Thor can't stand where he starts, because there's no floor."])
    expect(await problems(finished({ 'map/scene.png': b64(plainPng(32, 32)) }))).toEqual(['The painting and the floor are not the same size. Save them again on the page Finish.'])
    expect(await problems(finished({ 'map/map.json': mapJson({ w: 512 }) }))).toEqual(["The floor isn't as big as the island. Save it again on Finish."])
    // a wall right through the middle: the host is on the other side
    expect(await problems(finished({ 'map/levels.png': b64(floorPng(64, 64, 8, (x) => x === 32)) }))).toEqual(["Thor can't walk to host from where he starts."])
    expect(await problems(finished(), [...SPOTS, { name: 'boat', kind: 'post', x: 2, y: 60, r: 3 }])).toEqual(["There's no floor at boat, so Thor can never use it."])
    // he stands in front of a piano, and the ring he can press E in is there too
    expect((await ask(member, (await island(member, group, finished(), [...SPOTS, { name: 'piano', kind: 'post', x: 2, y: 60, r: 14, stand: [20, 44], meta: { ring: [14, -12] } }])).id, 'game')).status).toBe(200)
    expect((await ask(member, (await island(member, group, { 'paint.txt': 'x' })).id, 'paint')).body.problems).toEqual(["There's nothing built yet that somebody could look at."])
  })

  it("a helper can't say yes to what he builds himself", async () => {
    const { owner, helper, group } = await people(w, 'own'), { id } = await island(helper, group), r = (await ask(helper, id, 'game')).body.review
    expect((await answer(helper, r.id, 'yes')).status).toBe(403)
    expect((await helper.ask('GET', '/api/waiting')).body.list).toEqual([])
    expect((await helper.ask('POST', `/api/reviews/${r.id}/notes`, { x: 1, y: 1, says: 'me' })).status).toBe(403)
    expect((await answer(owner, r.id, 'yes')).status).toBe(200)
  })

  it("a helper who takes himself off an island still can't say yes to what he asked for", async () => {
    const { owner, helper, member, group } = await people(w, 'trick'), { id } = await island(helper, group), r = (await ask(helper, id, 'game')).body.review
    await helper.ask('DELETE', `/api/maps/${id}/people/${helper.id}`, {})
    expect((await answer(helper, r.id, 'yes')).status).toBe(403)
    expect((await answer(owner, r.id, 'yes')).status).toBe(200)
    // the same when somebody else made it and he only helped and asked
    const theirs = await island(member, group)
    await member.ask('PUT', `/api/maps/${theirs.id}/people/${helper.id}`, {})
    const again = (await ask(helper, theirs.id, 'game')).body.review
    await helper.ask('DELETE', `/api/maps/${theirs.id}/people/${helper.id}`, {})
    expect((await helper.ask('GET', '/api/waiting')).body.list).toEqual([])
    expect((await answer(helper, again.id, 'yes')).status).toBe(403)
  })

  it("a helper can't say yes when he only builds along, and not when he only made it", async () => {
    const { owner, helper, member, group } = await people(w, 'along'), theirs = await island(member, group), his = await island(helper, group)
    await member.ask('PUT', `/api/maps/${theirs.id}/people/${helper.id}`, {})
    const along = (await ask(member, theirs.id, 'game')).body.review
    // he made this one, gave it to somebody else and left
    await helper.ask('PUT', `/api/maps/${his.id}/people/${member.id}`, {})
    await helper.ask('DELETE', `/api/maps/${his.id}/people/${helper.id}`, {})
    const made = (await ask(member, his.id, 'game')).body.review
    expect((await helper.ask('GET', '/api/waiting')).body.list).toEqual([])
    for (const r of [along, made]) expect((await answer(helper, r.id, 'yes')).status).toBe(403)
    for (const r of [along, made]) expect((await answer(owner, r.id, 'yes')).status).toBe(200)
  })

  it('two answers at once: one counts', async () => {
    const { owner, helper, member, stranger, group } = await people(w, 'race'), { id, slug } = await island(member, group), r = (await ask(member, id, 'game')).body.review
    const both = await Promise.all([answer(owner, r.id, 'not yet'), answer(helper, r.id, 'yes')])
    expect(both.map((x) => x.status).sort()).toEqual([200, 409])
    expect((await stranger.ask('GET', `/api/v1/maps/${slug}`)).status).toBe(both[1].status === 200 ? 200 : 404)
  })
})

describe('a not yet by accident', () => {
  const undo = (p: Somebody, review: string) => p.ask('DELETE', `/api/reviews/${review}/answer`)
  it('goes away again, and then it waits for the same answer', async () => {
    const { owner, helper, member, other, group } = await people(w, 'undo'), { id, slug } = await island(member, group), r = (await ask(member, id, 'game')).body.review
    await owner.ask('POST', `/api/reviews/${r.id}/notes`, { x: 1, y: 1, on: 'painting', says: 'a note' })
    await answer(owner, r.id, 'not yet', 'x')
    for (const p of [member, other]) expect((await undo(p, r.id)).status).toBe(403)
    expect((await undo(owner, r.id)).body.review).toMatchObject({ id: r.id, answer: null, words: '', answeredBy: null, notes: [{ says: 'a note' }] })
    expect((await undo(owner, r.id)).status).toBe(200)
    expect((await helper.ask('GET', '/api/waiting')).body.list).toMatchObject([{ kind: 'review', id: r.id }])
    expect((await answer(owner, r.id, 'yes')).status).toBe(200)
    expect((await undo(owner, r.id)).body).toMatchObject({ error: 'answered', say: 'owner-undo said yes already.' })
    expect((await member.ask('GET', `/api/v1/maps/${slug}`)).status).toBe(200)
  })

  it('stays when somebody asked again since then', async () => {
    const { owner, member, group } = await people(w, 'late'), { id } = await island(member, group), r = (await ask(member, id, 'paint')).body.review
    await answer(owner, r.id, 'not yet', 'x')
    const next = (await ask(member, id, 'paint')).body.review
    expect((await undo(owner, r.id)).body.error).toBe('asked')
    await answer(owner, next.id, 'not yet', 'x')
    expect((await undo(owner, r.id)).body.error).toBe('asked')
    expect((await undo(owner, next.id)).body.review.answer).toBeNull()
  })
})

describe('notes on a map', () => {
  it('are written by whoever may answer, and the ones who build it say when it is done', async () => {
    const { owner, helper, member, other, group } = await people(w, 'note'), { id } = await island(member, group), r = (await ask(member, id, 'paint')).body.review
    const note = (await helper.ask('POST', `/api/reviews/${r.id}/notes`, { x: 12.5, y: 40, on: 'blocks', says: '  The hill is too high.\u202e ' })).body.note
    expect(note).toMatchObject({ x: 12.5, y: 40, on: 'blocks', says: 'The hill is too high.', by: 'helper-note', done: false })
    for (const b of [{ x: 1, y: 1, says: '' }, { x: 'a', y: 1, says: 'x' }, { x: 1, says: 'x' }, { x: 1, y: 1, says: 'x'.repeat(1001) }]) expect((await helper.ask('POST', `/api/reviews/${r.id}/notes`, b)).status).toBeGreaterThanOrEqual(400)
    // everybody who can edit builds on it, so he can say that it's done. somebody who only looks can't
    await owner.ask('PUT', `/api/groups/${group}/people/${other.id}`, { role: 'viewer' })
    expect((await other.ask('PATCH', `/api/notes/${note.id}`, { done: true })).status).toBe(403)
    expect((await member.ask('PATCH', `/api/notes/${note.id}`, { says: 'The hill is great.' })).status).toBe(403)
    expect((await member.ask('PATCH', `/api/notes/${note.id}`, { done: true })).status).toBe(200)
    expect((await owner.ask('GET', `/api/maps/${id}`)).body.map.reviews[0].notes).toMatchObject([{ says: 'The hill is too high.', done: true }])
    expect((await helper.ask('DELETE', `/api/notes/${note.id}`, {})).status).toBe(200)
  })

  it('are on the card with the answer, until he works on the island again', async () => {
    const { helper, member, group } = await people(w, 'card'), { id } = await island(member, group), card = async () => (await member.ask('GET', '/api/home')).body.maps.find((m: { id: string }) => m.id === id).said
    expect(await card()).toBeNull()
    const r = (await ask(member, id, 'paint')).body.review
    expect(await card()).toBeNull()
    await helper.ask('POST', `/api/reviews/${r.id}/notes`, { x: 10, y: 20, says: 'more here' })
    await answer(helper, r.id, 'not yet', 'The left side is empty.')
    expect(await card()).toMatchObject({ id: r.id, what: 'paint', yes: false, by: 'helper-card', since: false })
    const { map } = (await member.ask('GET', `/api/maps/${id}`)).body
    expect((await member.ask('POST', `/api/maps/${id}/save`, { base: map.rev, files: { 'paint.txt': `${WORDS} More trees.` } })).status).toBe(200)
    expect(await card()).toMatchObject({ id: r.id, since: true })
  })

  it('go when he takes back what he asked, and an answered one stays', async () => {
    const { helper, member, group } = await people(w, 'back'), { id } = await island(member, group), r = (await ask(member, id, 'paint')).body.review
    await helper.ask('POST', `/api/reviews/${r.id}/notes`, { x: 1, y: 1, says: 'x' })
    expect((await member.ask('DELETE', `/api/reviews/${r.id}`, {})).status).toBe(200)
    expect((await member.ask('GET', `/api/reviews/${r.id}`)).status).toBe(404)
    const next = (await ask(member, id, 'paint')).body.review
    await answer(helper, next.id, 'yes')
    expect((await member.ask('DELETE', `/api/reviews/${next.id}`, {})).body.error).toBe('answered')
  })
})
