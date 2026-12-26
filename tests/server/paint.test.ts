import { readFileSync } from 'node:fs'
import { createServer, type IncomingMessage } from 'node:http'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Row } from '../../server/db.ts'
import { alike } from '../../server/guide.ts'
import { read as readPlan } from '../../src/blocks/file.ts'
import { picture } from '../../src/blocks/picture.ts'
import { full } from '../../src/paint/full.ts'
import { pixelLab, pretend, type Came, type Painter, type Sent } from '../../server/painter.ts'
import { pixels, png, roughly } from '../../server/png.ts'
import { sha256 } from '../../server/vault.ts'
import { areas } from '../../src/paint/closeup.ts'
import { KINDS as ALL, OURS, ROUND, WAYS, type Kind, type Order } from '../../src/paint/orders.ts'
import { read } from '../../src/paint/words.ts'
import { b64, listening, open, people, plainPng, pngOf, world, type Somebody, type World } from './helper.ts'

/** the giant thing out of somebody's words needs those words first, so it has a test of its own */
const KINDS = ALL.filter((k) => k !== 'giant')

const KEY = 'made-up-key-for-the-tests-0123456789'
const real = (name: string) => readFileSync(path.join(import.meta.dirname, '../paint/real/culinary-arts', name))
const PLAN = real('plan.json').toString('utf8'), SAID = real('paint.txt').toString('utf8'), FULL = picture(full(readPlan(PLAN)).d), GUIDE = png({ ...FULL, rgba: new Uint8Array(FULL.rgba) })
/** everything a painter needs for all nine kinds, the way it is on a real island */
const FILES = { 'plan.json': PLAN, 'paint.txt': SAID, 'guide.png': b64(GUIDE), 'drafts/stage-guide.png': b64(real('stage-guide.png')), ...Object.fromEntries(WAYS.map((way, i) => [`drafts/host/${way}.png`, b64(plainPng(80, 80, 100 + i))])) }
/** how many pictures come back for one request of a kind */
const MANY: Record<Kind, number> = { island: 1, giant: 1, game: 1, things: 64, moves: 9, host: 8, breathing: 9, busy: 25, face: 1, cover: 1, trophy: 16 }

/** paints whatever the test says. it stands in for PixelLab, so no test ever goes online */
interface Hand extends Painter { real: boolean; sent: (Order & { key: string })[]; next(o: Order, n: number): Promise<Came>; looks(s: Sent): Promise<Came | null> }
const hand = (): Hand => {
  const h: Hand = {
    real: true, sent: [], next: async () => ({ state: 'refused', say: 'no' }), looks: async () => null,
    async send(key, order) { h.sent.push({ key, ...order }); return h.next(order, h.sent.length) },
    look: (_, s) => h.looks(s),
  }
  return h
}
const painter = hand(), w = world({ painter })
const some = (n: number, gray = 60) => Array.from({ length: n }, (_, i) => plainPng(16, 16, gray + i))
const styles = async (over: World) => { for (const n of new Set(Object.values(OURS).flat())) await over.site.files.put(`style/${n}.png`, plainPng(64, 64, 90)) }
beforeAll(() => styles(w))
beforeEach(() => {
  painter.real = true
  painter.sent.length = 0
  painter.next = async (o, n) => ({ state: 'painting', job: `job-${n}-${o.part}`, ...(o.route.startsWith('create-character') && { person: `person-${n}` }) })
  painter.looks = async () => ({ state: 'done', pictures: some(1) })
})

async function club(tag: string, most: number, over: World = w) {
  const p = await people(over, tag)
  const island = async (who: Somebody, files: object = {}, tries = 5) => {
    const { id } = (await who.ask('POST', '/api/maps', { title: 'Kitchen', group: p.group })).body.map
    expect((await who.ask('POST', `/api/maps/${id}/save`, { base: 1, files: { ...FILES, ...files } })).status).toBe(200)
    const r = (await who.ask('POST', `/api/maps/${id}/ask`, { what: 'paint' })).body.review
    // one that can't be painted never gets to the owner
    if (r) await p.owner.ask('POST', `/api/reviews/${r.id}/answer`, { answer: 'yes', words: '', tries })
    return id as string
  }
  await p.owner.ask('PATCH', `/api/groups/${p.group}`, { most })
  await p.owner.ask('PUT', `/api/groups/${p.group}/key`, { key: KEY })
  const money = async () => (await p.member.ask('GET', `/api/groups/${p.group}`)).body.group.painting
  return { ...p, island, money }
}
const paint = (p: Somebody, map: string, what: string, wish = '') => p.ask('POST', `/api/maps/${map}/paint`, { what, wish })
const look = async (p: Somebody, job: string) => (await p.ask('GET', `/api/paint/${job}`)).body.job
const ready = async (p: Somebody, job: string) => { for (;;) { const j = await look(p, job); if (j.state !== 'painting') return j } }
const save = async (p: Somebody, map: string, files: object) => p.ask('POST', `/api/maps/${map}/save`, { base: (await p.ask('GET', `/api/maps/${map}`)).body.map.rev, files })

describe('painting money', () => {
  it("is the owner's to give out, for a month, and everybody in the group sees what is left", async () => {
    const { owner, helper, member, group, island, money } = await club('money', 30), map = await island(member)
    expect((await helper.ask('PATCH', `/api/groups/${group}`, { most: 9999 })).status).toBe(403)
    for (const most of [-1, 1.5, '100', 1e9, null]) expect((await owner.ask('PATCH', `/api/groups/${group}`, { most })).status).toBe(422)
    const { job } = (await paint(member, map, 'island')).body
    expect(job).toMatchObject({ state: 'painting', cost: 25 })
    // it's put aside as soon as it's asked for
    expect(await money()).toMatchObject({ most: 30, used: 25, left: 5, maps: [{ id: map, title: 'Kitchen', used: 25 }] })
    expect(await look(member, job.id)).toMatchObject({ state: 'done', there: [1, 1] })
    expect((await paint(member, map, 'trophy')).body).toMatchObject({ error: 'money', cost: 10, left: 5, say: "That costs 10, and the group doesn't have that much left this month." })
    expect(painter.sent).toHaveLength(1)
    expect((await paint(member, map, 'busy')).status).toBe(200)
    const now = (await member.ask('GET', `/api/maps/${map}`)).body.map
    expect(now.painting).toEqual({ left: 4, most: 30 })
    // whoever opens the map on another computer finds them there, also the one that's on its way
    expect(now.paintings).toMatchObject([{ id: job.id, what: 'island', state: 'done', by: member.nick, wish: '', pictures: [{ w: 16, h: 16 }] }, { what: 'busy', state: 'painting', by: member.nick }])
    // next month it starts again
    await w.site.db.run("update paintings set at = at - interval '40 days' where group_id = $1", [group])
    expect(await money()).toMatchObject({ used: 0, left: 30 })
  })

  it('two people who want the last of it at the same moment: one gets it', async () => {
    const { member, other, island, money } = await club('last', 30), maps = [await island(member), await island(other)]
    const both = await Promise.all([paint(member, maps[0], 'game'), paint(other, maps[1], 'game')])
    expect(both.map((r) => r.status).sort()).toEqual([200, 402])
    expect(await money()).toMatchObject({ used: 25, left: 5 })
    expect(painter.sent).toHaveLength(1)
  })

  it('comes back when PixelLab said no, and counts when nobody knows', async () => {
    const { owner, helper, member, island, money } = await club('lost', 100), map = await island(member)
    painter.next = async () => ({ state: 'refused', say: 'PixelLab said no.' })
    expect((await paint(member, map, 'trophy')).body.job).toMatchObject({ state: 'refused', cost: 0, say: 'PixelLab said no.' })
    expect((await money()).used).toBe(0)
    painter.next = async () => ({ state: 'lost', say: 'Nobody knows.' })
    const { job } = (await paint(member, map, 'trophy')).body
    expect(job).toMatchObject({ state: 'lost', cost: 10 })
    expect((await money()).used).toBe(10)
    // it doesn't go out a second time before somebody looked
    expect((await paint(member, map, 'trophy')).body).toMatchObject({ error: 'lost', say: 'PixelLab never answered the last one. Look it up first, that costs nothing.' })
    // only the owner can say that it was never painted
    for (const p of [member, helper]) expect((await p.ask('DELETE', `/api/paint/${job.id}`, {})).status).toBe(403)
    expect((await owner.ask('DELETE', `/api/paint/${job.id}`, {})).body.job.state).toBe('refused')
    expect((await money()).used).toBe(0)
    expect((await owner.ask('DELETE', `/api/paint/${job.id}`, {})).status).toBe(409)
    painter.next = async () => ({ state: 'painting', job: 'job-2' })
    const second = (await paint(member, map, 'trophy')).body.job
    expect(second.state).toBe('painting')
    expect((await owner.ask('DELETE', `/api/paint/${second.id}`, {})).body).toMatchObject({ error: 'done', say: 'This one is still on its way.' })
  })

  it('a no stays there with its reason until somebody tries again', async () => {
    const { member, island } = await club('reason', 100), map = await island(member), list = async () => (await member.ask('GET', `/api/maps/${map}`)).body.map.paintings.map((j: Row) => `${j.what} ${j.state} ${j.say}`)
    painter.next = async () => ({ state: 'refused', say: 'There are no paintings left for this island.' })
    for (const what of ['trophy', 'cover']) await ready(member, (await paint(member, map, what)).body.job.id)
    expect(await list()).toEqual(['trophy refused There are no paintings left for this island.', 'cover refused There are no paintings left for this island.'])
    painter.next = async () => ({ state: 'painting', job: 'job-3' })
    await paint(member, map, 'trophy')
    expect(await list()).toEqual(['cover refused There are no paintings left for this island.', 'trophy painting '])
  })

  it('a lost one gets looked up for free, by anybody who may paint, and then it is there, on its way or can be pressed again', async () => {
    const { owner, member, stranger, island, money } = await club('look-up', 100), map = await island(member)
    painter.next = async () => ({ state: 'painting', job: `job-${painter.sent.length}` })
    const gone = async (what: string) => {
      painter.looks = async () => null
      const { id } = (await paint(member, map, what, `number ${painter.sent.length}`)).body.job
      await w.site.db.run("update paintings set parts = jsonb_set(parts, '{0,since}', to_jsonb($2::float8)) where id = $1", [id, Date.now() - 31 * 60_000])
      expect((await look(member, id)).state).toBe('lost')
      return id as string
    }
    const up = async (id: string, who = member) => (await who.ask('POST', `/api/paint/${id}/look`)).body.job, sent = () => painter.sent.length
    // PixelLab doesn't know it: it stays lost, and only the owner can give it back
    const a = await gone('trophy'), n = sent()
    expect(await up(a)).toMatchObject({ state: 'lost', cost: 10, say: "PixelLab doesn't know where this one is." })
    expect((await stranger.ask('POST', `/api/paint/${a}/look`)).status).toBe(404)
    // it's still on its way
    painter.looks = async () => ({ state: 'painting', job: 'job-1' })
    expect(await up(a)).toMatchObject({ state: 'painting', cost: 10 })
    painter.looks = async () => ({ state: 'done', pictures: some(16) })
    expect(await ready(member, a)).toMatchObject({ state: 'done', there: [1, 1], cost: 10 })
    // one that's there already isn't asked for again
    painter.looks = async () => { throw new Error('nobody has to ask') }
    expect(await up(a)).toMatchObject({ state: 'done' })
    // it was painted long ago and nobody had fetched it
    const b = await gone('trophy')
    painter.looks = async () => ({ state: 'done', pictures: some(16) })
    expect(await up(b)).toMatchObject({ state: 'done', cost: 10, say: '' })
    // it went wrong over there, so the button is back and it costs nothing
    const c = await gone('trophy')
    painter.looks = async () => ({ state: 'refused', say: 'PixelLab had trouble with it.' })
    expect(await up(c, owner)).toMatchObject({ state: 'refused', cost: 0, say: 'PixelLab had trouble with it.' })
    expect(sent()).toBe(n + 2)
    expect((await money()).used).toBe(20)
  })

  it('the server goes down in the middle of it: it counts, and nothing gets sent a second time', async () => {
    const { owner, member, island, money } = await club('down', 100), map = await island(member), older = (minutes: number) => w.site.db.run("update paintings set parts = jsonb_set(parts, '{0,since}', to_jsonb($2::float8)) where map_id = $1", [map, Date.now() - minutes * 60_000])
    painter.next = async () => { throw new Error('the power went out') }
    expect((await paint(member, map, 'trophy')).status).toBe(500)
    expect((await money()).used).toBe(10)
    expect((await paint(member, map, 'trophy')).body.error).toBe('painting')
    const { id } = (await member.ask('GET', `/api/maps/${map}`)).body.map.paintings[0]
    await older(7)
    expect(await look(member, id)).toMatchObject({ state: 'lost', cost: 10, say: 'The server stopped in the middle of it, so nobody knows if it got painted.' })
    expect(painter.sent).toHaveLength(1)
    await owner.ask('DELETE', `/api/paint/${id}`, {})
    // one that went out and never came back doesn't block this kind forever
    painter.next = async () => ({ state: 'painting', job: 'job-9' })
    painter.looks = async () => null
    const { job } = (await paint(member, map, 'trophy')).body
    await w.site.db.run("update paintings set parts = jsonb_set(parts, '{0,since}', to_jsonb($2::float8)) where id = $1", [job.id, Date.now() - 31 * 60_000])
    expect(await look(member, job.id)).toMatchObject({ state: 'lost', say: 'PixelLab never said how this one ended.' })
  })

  it('a finished one goes into the map, and only into this one', async () => {
    const { member, other, stranger, island } = await club('into', 100), map = await island(member), theirs = await island(other), picture = plainPng(64, 64, 77)
    painter.next = async () => ({ state: 'done', pictures: [picture] })
    const job = await ready(member, (await paint(member, map, 'cover')).body.job.id), { n, url } = job.pictures[0]
    expect((await member.ask('GET', url)).bytes.equals(picture)).toBe(true)
    expect((await stranger.ask('GET', `/api/paint/${job.id}`)).status).toBe(404)
    const revs = Object.fromEntries(await Promise.all([[member, map], [other, theirs]].map(async ([p, to]) => [to, (await (p as Somebody).ask('GET', `/api/maps/${to}`)).body.map.rev])))
    const put = (p: Somebody, to: string, which: unknown) => p.ask('POST', `/api/maps/${to}/save`, { base: revs[to], files: { 'drafts/1.png': { paint: job.id, n: which } } })
    expect((await put(other, theirs, n)).status).toBe(404)
    // 0 is the file with the words in it
    for (const which of [0, 99, -1, 'x']) expect((await put(member, map, which)).status).toBe(404)
    const got = await put(member, map, n)
    expect((await member.ask('GET', got.body.files['drafts/1.png'].url)).bytes.equals(picture)).toBe(true)
  })
})

describe('the nine kinds', () => {
  it('each one is made out of the map and costs what it says', async () => {
    const { member, island, group } = await club('nine', 1000), map = await island(member), sent: Record<string, (Order & { key: string })[]> = {}
    // the moves of a thing come one at a time, and they have their own tests
    for (const kind of KINDS.filter((k) => k !== 'moves')) {
      painter.sent.length = 0
      painter.looks = async () => ({ state: 'done', pictures: some(MANY[kind]) })
      const first = await paint(member, map, kind)
      expect([kind, first.status]).toEqual([kind, 200])
      const job = await ready(member, first.body.job.id)
      expect(job).toMatchObject({ what: kind, state: 'done', cost: ROUND[kind], say: '' })
      expect(job.pictures).toHaveLength(MANY[kind] * job.there[1])
      sent[kind] = [...painter.sent]
      if (kind === 'things') expect(job.pictures.slice(0, 3).map((p: Row) => p.part)).toEqual(['cutting_board', 'cutting_board', 'frying_pan'])
      if (kind === 'host') expect(job.pictures.map((p: Row) => p.part)).toEqual(WAYS)
      if (kind === 'breathing') expect(job.pictures.map((p: Row) => p.part)).toEqual(expect.arrayContaining(WAYS.flatMap((way) => [`${way}/0`, `${way}/8`])))
      if (kind === 'face' || kind === 'cover') expect(job.pictures.map((p: Row) => p.part)).toEqual(['1', '2'])
      if (kind === 'trophy') expect(job.pictures.map((p: Row) => p.part)).toEqual(Array.from({ length: 16 }, (_, i) => String(i)))
      expect(Object.keys(job.from)).toContain('paint.txt')
    }
    expect(Object.values(sent).flat().every((o) => o.key === KEY)).toBe(true)
    // the drawing that went out is the one in the map
    expect((sent.island[0].body as Row).reference_images[0].image.base64).toBe(Buffer.from(roughly(GUIDE)).toString('base64'))
    // our person goes first, and only once for every key
    expect(sent.host.map((o) => o.part)).toEqual(['style', '1'])
    expect(sent.host[1].body.style_character_id).toBe('person-1')
    expect(await w.site.db.one('select paint_style from groups where id = $1', [group])).toEqual({ paint_style: 'person-1' })
    painter.sent.length = 0
    painter.looks = async () => ({ state: 'done', pictures: some(8) })
    const more = await ready(member, (await paint(member, map, 'host', 'longer hair')).body.job.id)
    expect(more).toMatchObject({ cost: 10, wish: 'longer hair', there: [1, 1] })
    expect(painter.sent.map((o) => [o.part, o.body.style_character_id])).toEqual([['1', 'person-1']])
    expect(painter.sent[0].body.description).toContain('Very important')
  })

  it('four at once, and none of them twice when three pages look at the same moment', async () => {
    const { owner, member, helper, island } = await club('four', 100), map = await island(member), out = new Set<string>(), over: string[] = []
    painter.real = false
    let most = 0
    painter.next = async (o) => { out.add(o.part); most = Math.max(most, out.size); await new Promise((go) => setTimeout(go, 20)); return { state: 'painting', job: o.part } }
    painter.looks = async ({ job }) => {
      if (Math.random() < 0.6) return { state: 'painting', job }
      if (out.delete(job)) over.push(job)
      return { state: 'done', pictures: some(9, WAYS.indexOf(job as 'south') * 9) }
    }
    const { job } = (await paint(member, map, 'breathing')).body
    const all = await Promise.all([ready(member, job.id), ready(owner, job.id), ready(helper, job.id)])
    expect(all.map((j) => j.there)).toEqual([[8, 8], [8, 8], [8, 8]])
    expect(painter.sent.map((o) => o.part).sort()).toEqual([...WAYS].sort())
    expect(most).toBeLessThanOrEqual(4)
    expect(all[0]).toMatchObject({ state: 'done', cost: 8 })
    expect(new Set(all[0].pictures.map((p: Row) => p.part)).size).toBe(72)
  })

  it('whoever looks keeps it going, so it ends when the one who started it went home', async () => {
    const { helper, member, other, island } = await club('looks', 100), map = await island(member)
    painter.looks = async () => ({ state: 'done', pictures: some(9) })
    const { job } = (await paint(member, map, 'breathing')).body
    expect((await other.ask('GET', `/api/maps/${map}`)).body.map.paintings).toMatchObject([{ id: job.id, there: [0, 8] }])
    // the yes and the money were for all eight, so nobody decides anything here
    expect(await ready(helper, job.id)).toMatchObject({ state: 'done', there: [8, 8], cost: 8, by: 'member-looks' })
    expect(painter.sent.map((o) => o.part).sort()).toEqual([...WAYS].sort())
  })

  it('what came back stays, and only the rest goes out again', async () => {
    const { member, island, money } = await club('rest', 100), map = await island(member, {}, 1), bad = ['east', 'north']
    painter.next = async (o) => (bad.includes(o.part) ? { state: 'refused', say: 'That one was too hard.' } : { state: 'done', pictures: some(9) })
    const { job } = (await paint(member, map, 'breathing')).body
    expect(await ready(member, job.id)).toMatchObject({ state: 'done', there: [6, 8], cost: 6, say: 'That one was too hard.' })
    painter.sent.length = 0
    bad.length = 0
    // it's the same painting, so it doesn't need another yes
    const more = (await paint(member, map, 'breathing')).body.job
    expect(more.id).toBe(job.id)
    expect(await ready(member, job.id)).toMatchObject({ state: 'done', there: [8, 8], cost: 8, say: '' })
    expect(painter.sent.map((o) => o.part).sort()).toEqual(['east', 'north'])
    expect((await money()).used).toBe(8)
    expect((await paint(member, map, 'breathing')).body.error).toBe('same')
  })

  it('the same thing never goes out twice, and a wish makes it another one', async () => {
    const { member, island } = await club('same', 100), map = await island(member)
    painter.next = async () => ({ state: 'done', pictures: some(1) })
    await ready(member, (await paint(member, map, 'cover')).body.job.id)
    expect((await paint(member, map, 'cover')).body).toMatchObject({ error: 'same', say: "That's painted already. Say what should be different." })
    await ready(member, (await paint(member, map, 'cover', 'more carrots')).body.job.id)
    // also not when there was another one in between
    expect((await paint(member, map, 'cover')).body.error).toBe('same')
    expect(painter.sent).toHaveLength(4)
    const seeds = painter.sent.map((o) => o.body.seed)
    expect(new Set(seeds).size).toBe(4)
  })

  it('a painter who is busy gets asked again later', async () => {
    const { member, island, money } = await club('busy', 100), map = await island(member)
    painter.next = async () => ({ state: 'busy', say: 'Others are painting right now, so this one waits a little.' })
    const { job } = (await paint(member, map, 'trophy')).body
    expect(job).toMatchObject({ state: 'painting', say: 'Others are painting right now, so this one waits a little.', cost: 10 })
    expect((await money()).used).toBe(10)
    painter.next = async () => ({ state: 'done', pictures: some(16) })
    await w.site.db.run("update paintings set parts = jsonb_set(parts, '{0,since}', '0') where id = $1", [job.id])
    expect(await look(member, job.id)).toMatchObject({ state: 'done', say: '' })
    expect(painter.sent).toHaveLength(2)
    // but not all night
    painter.next = async () => ({ state: 'busy', say: 'Others are painting right now, so this one waits a little.' })
    const late = (await paint(member, map, 'trophy', 'more gold')).body.job
    await w.site.db.run("update paintings set at = now() - interval '31 minutes', parts = jsonb_set(parts, '{0,since}', '0') where id = $1", [late.id])
    expect(await look(member, late.id)).toMatchObject({ state: 'refused', cost: 0, say: 'PixelLab was too busy, so this one never went out.' })
    expect((await money()).used).toBe(10)
  })

  it('a second sheet has only the things that got new words', async () => {
    const { member, island } = await club('sheet', 1000), map = await island(member), only = (list: unknown) => member.ask('POST', `/api/maps/${map}/paint`, { what: 'things', wish: 'better', only: list })
    painter.next = async () => ({ state: 'done', pictures: some(64) })
    const all = await ready(member, (await paint(member, map, 'things')).body.job.id)
    expect(all.only).toBeUndefined()
    expect((await only('toaster')).status).toBe(400)
    const job = await ready(member, (await only(['toaster', 'griddle', 'whale'])).body.job.id)
    expect(job.only.sort()).toEqual(['griddle', 'toaster'])
    expect([...new Set(job.pictures.map((p: Row) => p.part))].sort()).toEqual(['griddle', 'toaster'])
    expect(painter.sent.at(-1)!.body.item_descriptions).not.toContainEqual(expect.stringContaining('frying pan'))
    expect((await only(['griddle', 'toaster'])).body.error).toBe('same')
  })

  it('a thing that is big in the game comes as big as it is there, next to the sheet', async () => {
    const thing = (id: string, name: string, w: number, h: number) => ({ id, name, kind: 'box', x: 50, y: 200, w, h }), scene = (...things: object[]) => JSON.stringify({ v: 2, floor: null, walls: [], things })
    const { member, island, money } = await club('big', 1000), map = await island(member, { 'tool/stage.json': scene(thing('t1', 'toaster', 200, 160), thing('t2', 'griddle', 640, 300), thing('t3', 'frying pan', 20, 20)) })
    painter.next = async (o) => {
      if (o.route !== 'create-image-pixen') return { state: 'done', pictures: some(64) }
      if (o.part === 'toaster/2') return { state: 'refused', say: 'Not that one.' }
      const { width, height } = o.body.image_size as { width: number; height: number }
      return { state: 'done', pictures: [plainPng(width, height, 77)] }
    }
    const first = (await paint(member, map, 'things')).body.job, job = await ready(member, first.id), of = (n: string) => job.pictures.filter((p: Row) => p.part === n).map((p: Row) => [p.w, p.h, !!p.whole])
    expect(painter.sent.map((o) => o.part)).toEqual(['1', 'griddle/1', 'griddle/2', 'toaster/1', 'toaster/2'])
    expect(new Set(painter.sent[0].body.item_descriptions as string[]).size).toBe(read(SAID).things.length - 2)
    // the one that was painted at half its size is as big as the other one when it's here
    expect([of('toaster'), of('griddle'), of('frying_pan').length > 0]).toEqual([[[200, 160, false]], [[640, 300, true], [640, 300, true]], true])
    // what never got painted isn't paid, and the same button paints only that
    expect([first.cost, job.cost, job.there, (await money()).used]).toEqual([19, 18, [4, 5], 18])
    painter.sent.length = 0
    painter.next = async () => ({ state: 'done', pictures: [plainPng(200, 160, 88)] })
    const rest = await ready(member, (await paint(member, map, 'things')).body.job.id)
    expect([rest.id, rest.cost, painter.sent.map((o) => o.part), rest.pictures.filter((p: Row) => p.part === 'toaster').length]).toEqual([job.id, 19, ['toaster/2'], 2])
  })

  it('somebody next to the host is painted out of his own words, and has his own tries', async () => {
    const LINE = 'team captain: A tall girl with long red braids, a blue jersey with a white stripe, black shorts and white shoes. While waiting, she bounces a ball on the floor.\n'
    const { member, island } = await club('folk', 1000), map = await island(member, { 'drafts/people.txt': LINE }, 1), who = (what: string, name = 'team-captain', wish = '') => member.ask('POST', `/api/maps/${map}/paint`, { what, who: name, wish })
    painter.next = async (o, n) => ({ state: 'done', pictures: some(o.route === 'create-character-pro' ? 8 : 1, 60 + n), ...(o.part === 'style' && { person: 'p' }) })
    const host = await ready(member, (await paint(member, map, 'host')).body.job.id), hers = await ready(member, (await who('host')).body.job.id)
    expect([host.who, hers.who, hers.state, hers.pictures.length]).toEqual([undefined, 'team-captain', 'done', 8])
    expect([String(painter.sent.at(-1)!.body.description).includes('long red braids'), painter.sent.filter((o) => String(o.body.description).includes('red braids')).length]).toEqual([true, 1])
    // she breathes from her own pictures, and those have the names the ones of the host have
    expect((await who('breathing')).body.error).toBe('words')
    const sides = Object.fromEntries(WAYS.map((way, i) => [`drafts/team-captain/${way}.png`, b64(plainPng(80, 80, 180 + i))]))
    expect((await save(member, map, sides)).status).toBe(200)
    const air = (await who('breathing')).body.job, all = (await member.ask('GET', `/api/maps/${map}`)).body.map
    expect(air.from['drafts/host/south.png'].sha).toBe(all.files['drafts/team-captain/south.png'].sha)
    expect([(await who('host', 'nobody')).status, (await who('cover')).status, (await who('host', 'team-captain', 'taller')).body.error]).toEqual([404, 400, 'yes'])
    // other words for her need another yes, and the host's are still fine
    await save(member, map, { 'drafts/people.txt': LINE.replace('red braids', 'black braids') })
    expect((await who('face')).body.error).toBe('changed')
    expect((await paint(member, map, 'face')).status).toBe(200)
  })

  it('what Finish writes into the file of the drawing takes no yes away', async () => {
    const { member, island } = await club('finish', 1000), map = await island(member), plan = JSON.stringify({ ...JSON.parse(PLAN), life: [{ kind: 'sway', at: [1, 2] }], fix: ['a.png'] })
    await save(member, map, { 'plan.json': plan, 'guide.json': JSON.stringify({ plan: sha256(plan) }) })
    expect((await paint(member, map, 'island')).status).toBe(200)
  })

  it('the picture that goes out is the drawing that got the yes', async () => {
    const { member, island } = await club('guide', 1000), other = pixels(GUIDE), little = pixels(GUIDE)
    other.rgba.fill(200, 200 * other.w * 4, 230 * other.w * 4)
    little.rgba.set([0, 0, 0], 40_000)
    const map = await island(member)
    // somebody puts another picture next to a plan that got the yes and changes the plan too
    await save(member, map, { 'guide.png': b64(GUIDE), 'plan.json': PLAN.replace(/"h": ?6/, '"h": 7') })
    expect((await paint(member, map, 'island')).body.error).toBe('changed')
    // the drawing of the place for the game is only a picture, so that one has to be the same
    const stage = pixels(real('stage-guide.png'))
    await save(member, map, { 'plan.json': PLAN, 'drafts/stage-guide.png': b64(png({ ...stage, rgba: stage.rgba.map((v) => 255 - v) })) })
    expect((await paint(member, map, 'game')).body.error).toBe('changed')
    expect(painter.sent).toHaveLength(0)
    // another browser rounds a pixel its own way and writes the file differently
    const again = png(stage), touched = Buffer.concat([again.subarray(0, 33), Buffer.from([0, 0, 0, 4]), Buffer.from('teXt'), Buffer.from('abcd'), Buffer.from([0, 0, 0, 0]), again.subarray(33)])
    await save(member, map, { 'guide.png': b64(png(little)), 'drafts/stage-guide.png': b64(touched) })
    for (const kind of ['island', 'game']) expect([kind, (await paint(member, map, kind)).status]).toEqual([kind, 200])
    // another picture alone changes nothing, and a missing one doesn't either. the painter gets the one that belongs to the plan
    for (const put of [{ 'guide.png': b64(png(other)) }, { 'guide.png': null, 'guide.json': null }]) {
      const next = await island(member)
      await save(member, next, put)
      const { job } = (await paint(member, next, 'island')).body
      const got = pixels((await member.ask('GET', job.from['guide.png'].url)).bytes)
      expect(alike(got, pixels(GUIDE))).toBe(true)
      // and it's the one with the plants at the edges, not the bare drawing
      expect(alike(got, pixels(real('guide.png')))).toBe(false)
    }
  })

  it("nobody gets asked about an island that can't be painted, and the picture for the painter is there from then on", async () => {
    const { member, island } = await club('asking', 1000), ask = (map: string) => member.ask('POST', `/api/maps/${map}/ask`, { what: 'paint' })
    const big = await island(member, { 'plan.json': '{"blocks":[{"kind":"land","round":[0,0,34],"h":6}]}' })
    expect((await ask(big)).body).toMatchObject({ error: 'guide', say: 'This island is too big for one painting. Make it a little smaller.' })
    const map = await island(member)
    await save(member, map, { 'guide.png': null, 'guide.json': null })
    expect((await ask(map)).status).toBe(200)
    const { files } = (await member.ask('GET', `/api/maps/${map}`)).body.map
    expect(alike(pixels((await member.ask('GET', files['guide.png'].url)).bytes), pixels(GUIDE))).toBe(true)
  })

  it('a plan nobody can draw gets a sentence, and one that would take forever does too', async () => {
    const { member, island } = await club('odd', 1000), land = '{"kind":"land","round":[0,0,12],"h":6}'
    for (const plan of ['{"blocks":[{"kind":"castle"}]}', `{"paper":[90000,90000],"origin":[0,0],"blocks":[${land}]}`]) {
      const got = await paint(member, await island(member, { 'plan.json': plan }), 'island')
      expect([got.status, got.body.say]).toEqual([422, "Something in the drawing is wrong, so it can't be painted like that."])
    }
    const big = await paint(member, await island(member, { 'plan.json': '{"blocks":[{"kind":"land","round":[0,0,34],"h":6}]}' }), 'island')
    expect([big.status, big.body.say]).toEqual([422, 'This island is too big for one painting. Make it a little smaller.'])
    expect(painter.sent).toHaveLength(0)
    // something that's turned nearly all the way around is as good as anything else, and one block that's wrong gets left out
    const book = '{"kind":"model","at":[2,2],"parts":[{"shape":"drawn","at":[0,0,0],"size":[7,5,9],"turn":315,"tilt":-300,"line":[[0,0],[0.5,1],[1,0]],"color":"cream"}]}'
    for (const more of [book, '{"kind":"path","along":[[0,0],[600,0]]}']) expect((await paint(member, await island(member, { 'plan.json': `{"blocks":[${land},${more}]}` }), 'island')).status).toBe(200)
  })

  it('an old drawing never goes out, also when somebody paints alone', async () => {
    const p = await w.person('old-drawing'), sha = sha256(PLAN)
    await p.ask('PUT', '/api/me/key', { key: KEY })
    for (const odd of ['{"plan":"another one"}', 'null', '[]']) {
      const { id } = (await p.ask('POST', '/api/maps', { title: 'Alone' })).body.map
      await save(p, id, { ...FILES, 'guide.json': odd })
      const { job } = (await paint(p, id, 'island')).body
      expect(job.from['plan.json'].sha).toBe(sha)
      expect(Object.keys(job.from).sort()).toEqual(['guide.json', 'guide.png', 'paint.txt', 'plan.json'])
      expect(JSON.parse((await p.ask('GET', job.from['guide.json'].url)).bytes.toString('utf8'))).toMatchObject({ plan: sha })
    }
  })

  it('says what is wrong with the words, and never tells the painter a real name', async () => {
    const p = await w.person('wordy')
    await p.ask('PUT', '/api/me/key', { key: KEY })
    const { id } = (await p.ask('POST', '/api/maps', { title: 'Words' })).body.map, say = async (files: object, kind: string) => { await save(p, id, files); const got = await paint(p, id, kind); return got.body.say ?? got.status }
    expect(await say({ 'plan.json': PLAN }, 'island')).toBe('Nobody wrote down yet what it should look like.')
    expect(await say({ 'paint.txt': 'TROPHY\ngold' }, 'trophy')).toBe('2 more words.')
    expect(await say({ 'paint.txt': 'TROPHY\na golden cup for Quigglesworth\n', 'island.json': '{"run_by":"Zebulon Quigglesworth"}' }, 'trophy')).toBe('No real names. Say what you see instead.')
    for (const odd of ['null', '[]', '7', '{"run_by":null}']) { expect(await say({ 'paint.txt': `TROPHY\na golden cup number ${odd.length} with two handles\n`, 'island.json': odd }, 'trophy')).toBe(200); await ready(p, (await p.ask('GET', `/api/maps/${id}`)).body.map.paintings.at(-1).id) }
    expect(await say({ 'paint.txt': SAID }, 'breathing')).toBe('There is nobody to breathe yet.')
    expect((await paint(p, id, 'trophy', 'x'.repeat(301))).status).toBe(422)
    for (const what of ['draft', '', null, 'constructor']) expect((await p.ask('POST', `/api/maps/${id}/paint`, { what })).status).toBe(400)
  })

  it('stops before it costs anything when the pictures of the game are missing', async () => {
    const bare = await open({ painter })
    try {
      const { member, island, money } = await club('bare', 100, bare), map = await island(member)
      for (const kind of ['game', 'host', 'trophy']) expect((await paint(member, map, kind)).body).toMatchObject({ error: 'style' })
      expect((await money()).used).toBe(0)
      expect(painter.sent).toHaveLength(0)
    } finally { await bare.close() }
  })
})

describe('one thing on a painting', () => {
  const BLUE = [60, 130, 250], ROOF = [160, 60, 80], box = [200, 180, 60, 50]
  // the words of the real one are as long as they can be, and a wish has to fit in there too
  const SHORT = SAID.replace(' Dark firs stand all around.', '').replace(' Two tall stacks of grey green chairs and white freezer bags stand at its left end.', '')
  const painting = (roof = ROOF) => { const p = new Uint8Array(512 * 512 * 4); for (let i = 0; i < 512 * 512; i++) { const x = i % 512, y = (i - x) / 512; p.set([...(x >= 200 && x < 260 && y >= 180 && y < 230 ? roof : x > 60 && x < 440 && y > 100 && y < 400 ? [120, 140, 60] : BLUE), 255], i * 4) } return pngOf(512, 512, p) }
  const small = (p: Somebody, map: string, of: string, wish = 'the roof is blue', more: object = {}) => p.ask('POST', `/api/maps/${map}/paint`, { what: 'island', of, box, wish, ...more })
  /** a painted island, and a painter who makes the middle of every piece green */
  const start = async (tag: string, most = 100, tries = 1) => {
    const c = await club(tag, most), map = await c.island(c.member, { 'paint.txt': SHORT }, tries)
    painter.next = async (o) => {
      if (o.route !== 'edit-image-pixen') return { state: 'done', pictures: [painting()] }
      const p = pixels(Buffer.from((o.body.image as { base64: string }).base64, 'base64')), green = [40, 160, 90, 255]
      for (let y = 45; y < 80; y++) for (let x = 40; x < 90; x++) p.rgba.set(green, (y * p.w + x) * 4)
      return { state: 'done', pictures: [png(p)] }
    }
    const first = await ready(c.member, (await paint(c.member, map, 'island')).body.job.id)
    painter.sent.length = 0
    return { ...c, map, first }
  }
  const CLOSER = /^Paint this piece of an island/
  /** a painter who gives every square another shade of green, and keeps the water */
  const close = (over: (n: number) => Came | null = () => null) => { let n = 0; painter.next = async (o) => {
    if (!CLOSER.test(String(o.body.description))) return { state: 'done', pictures: [painting()] }
    n++
    const say = over(n), p = pixels(Buffer.from((o.body.image as { base64: string }).base64, 'base64'))
    if (say) return say
    for (let i = 0; i < p.rgba.length; i += 4) if (p.rgba[i + 2] < 200) p.rgba.set([90 + ((i * 7) % 60), 100 + n * 12, 40, 255], i)
    return { state: 'done', pictures: [png(p)] }
  } }
  const richer = (p: Somebody, map: string, of: string, price?: number) => p.ask('POST', `/api/maps/${map}/paint`, { what: 'island', how: 'closer', of, price })
  const part = (p: Somebody, map: string, of: string, at: number[], wish = '', how = 'part') => p.ask('POST', `/api/maps/${map}/paint`, { what: 'island', how, of, box: at, wish })

  it('gets painted again from close up, one square after the other, for exactly what the page said', async () => {
    const { member, map, first, money } = await start('closer'), shown = areas(await see(member, first)).length
    close()
    expect((await richer(member, map, first.id, shown + 1)).body).toMatchObject({ error: 'price', cost: shown })
    expect(painter.sent).toHaveLength(0)
    const { job } = (await richer(member, map, first.id, shown)).body
    expect(job).toMatchObject({ state: 'painting', cost: shown, there: [0, shown], piece: { of: first.id, how: 'closer' }, root: job.id })
    // every new state of the island comes to the page, and it's always the only picture there is
    for (let n = 1; n <= shown; n++) {
      const j = await look(member, job.id)
      expect([j.there, j.pictures.length, j.state]).toEqual([[n, shown], 1, n < shown ? 'painting' : 'done'])
    }
    expect(painter.sent.map((o) => o.route)).toEqual(Array(shown).fill('edit-image-pixen'))
    for (const o of painter.sent) expect(String(o.body.description).length).toBeLessThanOrEqual(1000)
    expect((await money()).used).toBe(25 + shown)
    // nothing of the first painting is left on the island, and the water is still the same
    const now = await see(member, await look(member, job.id)), was = await see(member, first)
    let old = 0, wet = 0
    for (let i = 0; i < now.rgba.length; i += 4) { const blue = was.rgba[i + 2] > 200; if (blue) wet += now.rgba[i + 2] === was.rgba[i + 2] && now.rgba[i] === was.rgba[i] ? 0 : 1; else old += now.rgba[i] === was.rgba[i] && now.rgba[i + 1] === was.rgba[i + 1] && now.rgba[i + 2] === was.rgba[i + 2] ? 1 : 0 }
    expect([wet, old < 40]).toEqual([0, true])
    // and it can be kept like every other one
    const j = await look(member, job.id)
    expect((await save(member, map, { 'drafts/island.png': { paint: j.id, n: j.pictures[0].n } })).status).toBe(200)
  })

  it('goes on after a stop without paying twice, and a square that never comes does not end it', async () => {
    const { member, map, first, money } = await start('stops')
    close((n) => (n === 2 ? { state: 'refused', say: 'PixelLab said no.' } : null))
    const { job } = (await richer(member, map, first.id)).body, all = job.squares.length
    expect((await look(member, job.id)).there).toEqual([1, all])
    // the page is closed, the server starts again, and somebody else looks in the meantime
    expect((await paint(member, map, 'island', 'more trees')).body.error).toBe('painting')
    expect((await richer(member, map, first.id)).body.error).toBe('painting')
    const end = await ready(member, job.id)
    expect(end).toMatchObject({ state: 'done', cost: all - 1, there: [all - 1, all], say: "One part didn't come back, so it stayed like before." })
    expect(painter.sent).toHaveLength(all)
    await look(member, job.id)
    expect(painter.sent).toHaveLength(all)
    expect((await money()).used).toBe(25 + all - 1)
  })

  it('is lost when the server stopped in the middle of a square, and only that one', async () => {
    const { member, map, first } = await start('halfway')
    close()
    const { job } = (await richer(member, map, first.id)).body, all = job.squares.length
    await look(member, job.id)
    await w.site.db.run("update paintings set parts = jsonb_set(jsonb_set(parts, '{1,state}', '\"sending\"'), '{1,since}', '0') where id = $1", [job.id])
    const end = await ready(member, job.id)
    // nobody knows if that one was painted, so it counts, and it never goes out again
    expect(end).toMatchObject({ state: 'done', cost: all, there: [all - 1, all] })
    expect(painter.sent).toHaveLength(all - 1)
  })

  it('one square can be done again with words, and one click brings back how it was', async () => {
    const { member, map, first, money } = await start('parts')
    close()
    const round = await ready(member, (await richer(member, map, first.id)).body.job.id), at = round.squares[0], paid = (await money()).used
    painter.sent.length = 0
    const again = (await part(member, map, round.id, at, 'the grass has red flowers')).body.job, now = await ready(member, again.id)
    expect(now).toMatchObject({ state: 'done', cost: 1, root: round.id, squares: round.squares, piece: { of: round.id, box: at, how: 'part' } })
    expect(painter.sent).toHaveLength(1)
    expect(painter.sent[0].body.description).toContain('Very important')
    const [a, b] = [await see(member, round), await see(member, now)]
    // nothing outside of the square is different
    for (let i = 0; i < a.rgba.length; i += 4) { const x = (i / 4) % a.w, y = (i / 4 / a.w) | 0; if (x < at[0] || y < at[1] || x >= at[0] + at[2] || y >= at[1] + at[3]) if (a.rgba[i] !== b.rgba[i] || a.rgba[i + 1] !== b.rgba[i + 1]) throw new Error(`${x} ${y}`) }
    // back costs nothing, needs no painter and is the one from before dot for dot. once more is the new one again
    const back = (await part(member, map, now.id, at, '', 'back')).body.job
    expect(back).toMatchObject({ state: 'done', cost: 0, piece: { how: 'back' } })
    expect((await see(member, back)).rgba).toEqual(a.rgba)
    expect((await see(member, (await part(member, map, back.id, at, '', 'back')).body.job)).rgba).toEqual(b.rgba)
    // another part goes back to the first painting, and the rest of the island stays
    const other = round.squares.at(-1), far = (await part(member, map, now.id, other, '', 'back')).body.job, c = await see(member, far), was = await see(member, first), mid = ((other[1] + 128) * c.w + other[0] + 128) * 4
    expect([...c.rgba.subarray(mid, mid + 3)]).toEqual([...was.rgba.subarray(mid, mid + 3)])
    expect(painter.sent).toHaveLength(1)
    expect((await money()).used).toBe(paid + 1)
  })

  it('needs a yes, somebody who may paint, enough money and a painting that has parts', async () => {
    const { member, other, owner, map, first, group } = await start('mayclose', 27)
    close()
    await owner.ask('PUT', `/api/groups/${group}/people/${other.id}`, { role: 'viewer' })
    expect((await richer(other, map, first.id)).status).toBe(403)
    expect((await richer(member, map, first.id)).body).toMatchObject({ error: 'money' })
    expect((await part(member, map, first.id, [0, 0, 256, 256])).body.error).toBe('parts')
    await owner.ask('PATCH', `/api/groups/${group}`, { most: 200 })
    await w.site.db.run('update paintings set review_id = null where id = $1', [first.id])
    expect((await richer(member, map, first.id)).body).toMatchObject({ error: 'yes' })
    expect(painter.sent).toHaveLength(0)
  })

  const see = async (p: Somebody, job: Row) => pixels((await p.ask('GET', job.pictures.at(-1).url)).bytes)

  it('goes out as a small square for 1, and only what is new comes back into the painting', async () => {
    const { member, map, first, money } = await start('piece')
    const { job, ...no } = (await small(member, map, first.id)).body
    expect(no).toEqual({})
    expect(job).toMatchObject({ what: 'island', cost: 1, wish: 'the roof is blue', piece: { of: first.id, box } })
    const done = await ready(member, job.id), { route, body } = painter.sent[0]
    expect([painter.sent.length, route, body.no_background, body.description]).toEqual([1, 'edit-image-pixen', false, 'This is wrong: the roof is blue. Fix that. Keep everything else the way it is, with the same size, the same place, the same dark outline, the same colors and the same light.'])
    expect(pixels(Buffer.from((body.image as { base64: string }).base64, 'base64'))).toMatchObject({ w: 128, h: 128 })
    expect(done).toMatchObject({ state: 'done', there: [1, 1], pictures: [{ part: '1', w: 512, h: 512 }] })
    const now = await see(member, done), was = pixels(painting()), other = Array.from({ length: 512 * 512 }, (_, i) => i).filter((i) => now.rgba[i * 4] !== was.rgba[i * 4])
    expect(other).toHaveLength(50 * 35)
    // it was painted from the same drawing and the same words, and the painting before it lies next to them
    expect(Object.keys(done.from).sort()).toEqual([...Object.keys(first.from), 'of.png'].sort())
    expect(done.from['plan.json'].sha).toBe(first.from['plan.json'].sha)
    expect(done.from['of.png'].url).toContain(sha256(painting()))
    expect((await money()).used).toBe(26)
    expect((await member.ask('GET', `/api/maps/${map}`)).body.map.paintings.map((j: Row) => !!j.piece)).toEqual([false, true])
  })

  it('can be changed again on top of that, and the same change never goes out twice', async () => {
    const { member, map, first } = await start('again')
    const one = await ready(member, (await small(member, map, first.id)).body.job.id)
    expect((await small(member, map, first.id)).body).toMatchObject({ error: 'same', say: 'That was painted like this already. Say it in other words.' })
    const two = await ready(member, (await small(member, map, one.id, 'the roof needs a flag')).body.job.id)
    expect(two).toMatchObject({ state: 'done', piece: { of: one.id } })
    expect(two.from['of.png'].sha).not.toBe(one.from['of.png'].sha)
    expect(Object.keys(two.from).filter((n) => n === 'of.png')).toHaveLength(1)
    expect(painter.sent).toHaveLength(2)
  })

  it('stands on the yes of its painting, twenty times, and takes nothing away from the big ones', async () => {
    const { member, helper, owner, other, map, first, money } = await start('ten', 100, 2)
    for (let i = 0; i < 20; i++) expect((await small(member, map, first.id, `more flowers ${i}`)).status).toBe(200)
    expect((await small(member, map, first.id, 'more flowers 20')).body).toMatchObject({ error: 'yes', say: 'That yes was good for 20 small changes. Ask again for a new painting.' })
    // the yes was good for two whole ones, and the second one is still there
    expect((await paint(member, map, 'island', 'more trees')).status).toBe(200)
    expect((await paint(member, map, 'island', 'even more trees')).body.error).toBe('yes')
    expect((await money()).used).toBe(70)
    for (const p of [helper, owner]) expect((await small(p, map, first.id, 'the roof is green')).status).toBe(403)
    expect((await small(other, map, first.id)).status).toBeGreaterThan(400)
  })

  it('needs words, a thing that fits and a painting of this map', async () => {
    const { member, map, first, island } = await start('needs'), second = await island(member)
    expect((await small(member, map, first.id, ' ')).body).toMatchObject({ error: 'words', say: 'Say what should be different.' })
    expect((await small(member, map, first.id, 'x', { box: [100, 100, 257, 40] })).body).toMatchObject({ error: 'big', say: "That's too big for a small change." })
    for (const bad of [null, [1, 2, 3], [1, 2, 3, 0], [-1, 2, 3, 4], [1.5, 2, 3, 4], ['1', 2, 3, 4], {}]) expect([bad, (await small(member, map, first.id, 'x', { box: bad })).status]).toEqual([bad, 400])
    expect((await small(member, map, first.id, 'x', { what: 'cover' })).status).toBe(400)
    expect((await small(member, map, first.id, 'x', { what: 'game' })).status).toBe(404)
    expect((await small(member, second, first.id)).status).toBe(404)
    expect((await small(member, map, 'x')).status).toBe(404)
    expect(painter.sent).toHaveLength(0)
  })

  it('goes on when the server was started again, and comes back when PixelLab said no', async () => {
    const { member, map, first, money } = await start('back'), works = painter.next
    painter.next = async () => ({ state: 'refused', say: 'PixelLab said no.' })
    expect((await small(member, map, first.id)).body.job).toMatchObject({ state: 'refused', cost: 0 })
    expect((await money()).used).toBe(25)
    painter.next = async () => ({ state: 'busy', say: 'Others are painting right now, so this one waits a little.' })
    const { job } = (await small(member, map, first.id)).body
    expect(job).toMatchObject({ state: 'painting', cost: 1 })
    painter.next = works
    await w.site.db.run("update paintings set parts = jsonb_set(parts, '{0,since}', '0') where id = $1", [job.id])
    expect(await look(member, job.id)).toMatchObject({ state: 'done', cost: 1 })
    const [, a, b] = painter.sent
    expect(b.body).toEqual(a.body)
  })

  it('works on a map of his own without anybody saying yes, and with the pretend painter somebody sees where', async () => {
    painter.next = async () => ({ state: 'done', pictures: [painting()] })
    const p = await w.person('alone'), { id } = (await p.ask('POST', '/api/maps', { title: 'Mine' })).body.map
    await p.ask('PUT', '/api/me/key', { key: KEY })
    await p.ask('POST', `/api/maps/${id}/save`, { base: 1, files: FILES })
    const guide = (await p.ask('GET', `/api/maps/${id}`)).body.map
    const { job } = (await paint(p, id, 'game')).body
    expect([guide.group ?? null, job.state]).toEqual([null, 'done'])
    painter.next = async () => ({ state: 'painting', job: 'job-1' })
    expect((await p.ask('POST', `/api/maps/${id}/paint`, { what: 'game', of: job.id, box, wish: 'the door is too small' })).body.job).toMatchObject({ what: 'game', cost: 1, state: 'painting' })
  })
})

describe('what a thing does', () => {
  const LINES = 'MOVES\nsoup_pot, boil: boils over and puffs steam, again and again\nfrying pan, shake: shakes from side to side\ntoaster, pop: throws two slices of toast up into the air\n'
  /** a pot 30 wide and 26 high in the middle of its picture */
  const POT = (() => { const p = new Uint8Array(48 * 40 * 4); for (let y = 8; y < 34; y++) for (let x = 9; x < 39; x++) p.set([200, 120, 70, 255], (y * 48 + x) * 4); return pngOf(48, 40, p) })()
  const move = (p: Somebody, map: string, key: string, wish = '') => p.ask('POST', `/api/maps/${map}/paint`, { what: 'moves', move: key, wish })
  const start = async (tag: string, words = LINES, most = 100) => {
    const c = await club(tag, most), map = await c.island(c.member, { 'paint.txt': SAID.replace('HOST', `${words}\nHOST`), 'art/soup_pot.png': b64(POT), 'art/frying_pan.png': b64(POT) })
    painter.looks = async () => ({ state: 'done', pictures: some(17) })
    return { ...c, map }
  }

  it('gets painted out of its picture and its line for 1, and brings its feet along', async () => {
    const { member, map, money } = await start('pot'), { job, ...no } = (await move(member, map, 'soup_pot-boil')).body
    expect(no).toEqual({})
    expect(job).toMatchObject({ what: 'moves', cost: 1, state: 'painting', move: { key: 'soup_pot-boil', how: 'again', jump: false } })
    const { route, body, part } = painter.sent[0], first = pixels(Buffer.from((body.first_frame as { base64: string }).base64, 'base64'))
    // this kitchen is seen from the front and a little from above, and so is the pot
    expect([route, part, body.frame_count, body.last_frame, body.seed, body.direction, body.view]).toEqual(['animate-pixminimax', 'soup_pot-boil', 16, undefined, 6, 'south', 'low top-down'])
    expect(body.description).toContain('boils over and puffs steam, again and again in an even rhythm')
    expect(body.subject_description).toBe('a tall steel soup pot with two handles, open at the top, on a small round gas burner')
    // the pot stands at the bottom in the middle, with room all around it
    expect([first.w, first.h, first.rgba.filter((v, i) => i % 4 === 3 && v > 0).length]).toEqual([132, 132, 30 * 26])
    expect(job.move.feet).toEqual([66, 123])
    const done = await ready(member, job.id)
    expect(done.pictures.map((p: Row) => p.part)).toEqual(Array.from({ length: 17 }, (_, i) => `soup_pot-boil/${i}`))
    expect(Object.keys(done.from).sort()).toEqual(['art/soup_pot.png', 'paint.txt'])
    expect((await money()).used).toBe(1)
    expect((await member.ask('GET', `/api/maps/${map}`)).body.map.paintings.at(-1).move).toEqual(job.move)
  })

  it('goes out next to other moves, but never twice, and a second try is another one', async () => {
    const { member, map } = await start('two')
    painter.looks = async () => null
    const [a, b] = [(await move(member, map, 'soup_pot-boil')).body.job, (await move(member, map, 'frying_pan-shake')).body.job]
    expect([a.state, b.state, b.move.how]).toEqual(['painting', 'painting', 'once'])
    expect((await move(member, map, 'soup_pot-boil')).body.error).toBe('painting')
    painter.looks = async () => ({ state: 'done', pictures: some(17) })
    for (const j of [a, b]) await ready(member, j.id)
    expect((await move(member, map, 'soup_pot-boil')).body).toMatchObject({ error: 'same', say: "That's painted already. Say what should be different." })
    expect((await move(member, map, 'soup_pot-boil', 'the lid is missing')).body.job).toMatchObject({ state: 'painting', wish: 'the lid is missing' })
    // each move counts its own tries, so the pan is still at its first one
    expect(painter.sent.map((o) => [o.part, o.body.seed])).toEqual([['soup_pot-boil', 6], ['frying_pan-shake', 6], ['soup_pot-boil', 7]])
    expect(painter.sent[2].body.description).toContain('Very important: the lid was missing, so paint it this time.')
  })

  it('stands on the last yes of the map, ten times, and nobody has to say yes to its words', async () => {
    const lines = Array.from({ length: 11 }, (_, i) => `soup pot, boil${i}: boils over and gets ${i + 2} bubbles`).join('\n'), { member, other, owner, map, group } = await start('tenmoves', `MOVES\n${lines}`)
    // the words changed after the yes, and that's fine for these
    await save(member, map, { 'paint.txt': SAID.replace('HOST', `MOVES\n${lines.replaceAll('bubbles', 'big bubbles')}\n\nHOST`) })
    // somebody who only looks can't spend it
    await owner.ask('PUT', `/api/groups/${group}/people/${other.id}`, { role: 'viewer' })
    expect((await move(other, map, 'soup_pot-boil0')).status).toBeGreaterThan(400)
    for (let i = 0; i < 10; i++) expect((await move(member, map, `soup_pot-boil${i}`)).status).toBe(200)
    expect((await move(member, map, 'soup_pot-boil10')).body).toMatchObject({ error: 'yes', say: 'That yes was good for 10 moves. Ask again for more.' })
    // a question that's still open doesn't take the old yes away, and it doesn't bring a new one either
    const r = (await member.ask('POST', `/api/maps/${map}/ask`, { what: 'paint' })).body.review
    expect((await move(member, map, 'soup_pot-boil10')).body.error).toBe('yes')
    await owner.ask('POST', `/api/reviews/${r.id}/answer`, { answer: 'yes', words: '', tries: 1 })
    expect((await move(member, map, 'soup_pot-boil10')).status).toBe(200)
    // and the big paintings of that yes are all still there
    expect((await paint(member, map, 'cover')).status).toBe(200)
  })

  it('needs its line and a picture of the thing, and a line that is wrong only holds up itself', async () => {
    const { member, map } = await start('line', `${LINES}soup pot, sing: Mrs. Baker sings a song\nspoon, spin: spins on its handle\nsoup pot: boils`)
    expect((await move(member, map, 'toaster-pop')).body).toMatchObject({ error: 'words', say: 'Paint the toaster first.' })
    expect((await move(member, map, 'spoon-spin')).body).toMatchObject({ error: 'words' })
    expect((await move(member, map, 'soup_pot-sing')).body).toMatchObject({ error: 'words', say: 'No real names. Say what you see instead.' })
    expect((await member.ask('POST', `/api/maps/${map}/paint`, { what: 'moves' })).status).toBe(400)
    expect(painter.sent).toHaveLength(0)
    expect((await move(member, map, 'frying_pan-shake')).status).toBe(200)
  })

  it('works on a map of his own, and with the pretend painter somebody sees it move', async () => {
    const p = await w.person('mover'), { id } = (await p.ask('POST', '/api/maps', { title: 'Mine' })).body.map
    await p.ask('PUT', '/api/me/key', { key: KEY })
    // a picture somebody made themselves can move too, also when nothing about it stands under THINGS
    await p.ask('POST', `/api/maps/${id}/save`, { base: 1, files: { 'paint.txt': 'MOVES\nmy_bell, ring: swings to the left and to the right\n', 'art/my_bell.png': b64(POT) } })
    painter.next = async (o) => { const s = pretend(0); const sent = await s.send('', o); return (await s.look('', { job: (sent as { job: string }).job }))! }
    const { job } = (await move(p, id, 'my_bell-ring')).body, all = await Promise.all(job.pictures.map(async (x: Row) => (await p.ask('GET', x.url)).bytes.toString('base64')))
    expect([job.state, job.cost, job.pictures.length, job.move.how]).toEqual(['done', 1, 9, 'once'])
    expect(painter.sent[0].body.subject_description).toBe('a my bell')
    expect(new Set(all).size).toBeGreaterThan(3)
  })
})

describe('the key of a group', () => {
  it('goes to the painter and nowhere else', async () => {
    const { owner, helper, member, group, island } = await club('key', 100), map = await island(member)
    painter.next = async () => ({ state: 'refused', say: 'no' })
    await paint(member, map, 'trophy')
    expect(painter.sent.map((o) => o.key)).toEqual([KEY])
    const said = await Promise.all([owner, helper, member].flatMap((p) => [`/api/groups/${group}`, '/api/home', '/api/me', `/api/maps/${map}`, '/api/waiting'].map((way) => p.ask('GET', way))))
    expect(JSON.stringify(said.map((r) => r.body))).not.toContain(KEY)
    expect(said[0].body.group.painting.hasKey).toBe(true)
    const all = JSON.stringify(await Promise.all(['groups', 'users', 'paintings', 'maps'].map((t) => w.site.db.many(`select * from ${t}`))))
    expect(all).not.toContain(KEY)
    expect(w.log.join('\n')).not.toContain(KEY)
    // a key that gets moved to another group in the table doesn't open there
    const thief = await club('thief', 100), theirs = await thief.island(thief.member)
    await w.site.db.run('update groups set paint_key = (select paint_key from groups where id = $1) where id = $2', [group, thief.group])
    expect((await paint(thief.member, theirs, 'trophy')).status).toBe(500)
    expect(painter.sent).toHaveLength(1)
  })

  it('is missing, and somebody hears what to do', async () => {
    const { owner, member, group, island } = await club('nokey', 100), map = await island(member), solo = (await member.ask('POST', '/api/maps', { title: 'Mine' })).body.map.id
    await save(member, solo, FILES)
    // what we have at PixelLab under a key is gone with it
    await w.site.db.run("update groups set paint_style = 'person-1' where id = $1", [group])
    await owner.ask('PUT', `/api/groups/${group}/key`, { key: null })
    expect(await w.site.db.one('select paint_key, paint_style from groups where id = $1', [group])).toEqual({ paint_key: null, paint_style: null })
    expect((await paint(member, map, 'trophy')).body).toMatchObject({ error: 'key', say: 'This group has no key for PixelLab yet. The owner can put one in.' })
    expect((await paint(member, solo, 'trophy')).body).toMatchObject({ error: 'key', say: 'Painting needs your own key from PixelLab. Put it in on your page first.' })
    // his own key never pays for the group and the other way around
    await member.ask('PUT', '/api/me/key', { key: `${KEY}-own` })
    expect((await paint(member, map, 'trophy')).body.error).toBe('key')
    await paint(member, solo, 'trophy')
    expect(painter.sent.map((o) => o.key)).toEqual([`${KEY}-own`])
  })

  it('that gets taken away stops what was not sent yet, and what is on its way waits for the next key', async () => {
    const { owner, member, group, island, money } = await club('gone', 100), map = await island(member, {}, 1)
    const { job } = (await paint(member, map, 'host')).body
    expect(painter.sent.map((o) => o.part)).toEqual(['style'])
    await owner.ask('PUT', `/api/groups/${group}/key`, { key: null })
    // a page asks again as soon as it gets an answer, so this one has to take its time or it never stops
    expect(await Promise.race([look(member, job.id), new Promise((ok) => setTimeout(ok, 800, 'it waits'))])).toBe('it waits')
    expect((await member.ask('GET', `/api/maps/${map}`)).body.map.paintings).toMatchObject([{ state: 'painting', there: [0, 1] }])
    expect((await money()).used).toBe(0)
    expect(painter.sent).toHaveLength(1)
    await owner.ask('PUT', `/api/groups/${group}/key`, { key: `${KEY}-two` })
    painter.looks = async () => ({ state: 'done', pictures: some(8) })
    expect(await ready(member, job.id)).toMatchObject({ state: 'refused', say: "There was no key for PixelLab any more, so this one never went out." })
    // nothing got painted, so the yes is still good for it
    expect(await ready(member, (await paint(member, map, 'host')).body.job.id)).toMatchObject({ state: 'done' })
    expect(painter.sent.at(-1)).toMatchObject({ part: '1', key: `${KEY}-two` })
  })

  it('that gets taken away ends a painting with nothing on its way at once', async () => {
    const { owner, member, group, island, money } = await club('ends', 100), map = await island(member)
    painter.next = async () => ({ state: 'busy', say: 'Others are painting right now, so this one waits a little.' })
    const { job } = (await paint(member, map, 'trophy')).body
    await owner.ask('PUT', `/api/groups/${group}/key`, { key: null })
    expect(await look(member, job.id)).toMatchObject({ state: 'refused', cost: 0 })
    expect((await money()).used).toBe(0)
  })
})

describe('talking to PixelLab', () => {
  /** stands in for api.pixellab.ai and answers what the test wants */
  let at = '', say: (req: IncomingMessage, body: Row) => [number, unknown, Record<string, string>?] | null
  const got: { way: string; key: string | undefined; body: Row }[] = []
  const server = createServer(async (req, res) => {
    const parts: Buffer[] = []
    for await (const p of req) parts.push(p)
    const body = parts.length ? JSON.parse(Buffer.concat(parts).toString()) : {}
    got.push({ way: `${req.method} ${req.url}`, key: req.headers.authorization, body })
    const a = say(req, body)
    if (!a) return void req.socket.destroy()
    res.writeHead(a[0], { 'content-type': 'application/json', ...a[2] }).end(Buffer.isBuffer(a[1]) ? a[1] : JSON.stringify(a[1]))
  })
  beforeAll(async () => { at = `http://127.0.0.1:${await listening(server)}` })
  afterAll(() => { server.closeAllConnections(); server.close() })
  const order = (route = 'generate-image-v2'): Order => ({ part: '1', route, price: 1, body: { description: 'a lighthouse', image_size: { width: 64, height: 64 } } })
  const picture = (b: Buffer) => ({ type: 'base64', base64: b.toString('base64') })

  it('sends a request the way it is, with the key in its header', async () => {
    got.length = 0
    say = () => [200, { image: picture(plainPng()) }]
    expect(await pixelLab(at).send(KEY, order('create-image-pixen'))).toEqual({ state: 'done', pictures: [plainPng()] })
    say = () => [202, { background_job_id: 'abc', status: 'processing' }]
    expect(await pixelLab(at).send(KEY, order())).toEqual({ state: 'painting', job: 'abc' })
    say = () => [202, { background_job_id: 'abc', character_id: 'him' }]
    expect(await pixelLab(at).send(KEY, order('create-character-pro'))).toEqual({ state: 'painting', job: 'abc', person: 'him' })
    expect(got).toEqual(['create-image-pixen', 'generate-image-v2', 'create-character-pro'].map((route) => ({ way: `POST /v2/${route}`, key: `Bearer ${KEY}`, body: order().body })))
  })

  it('knows what was free, what was paid and what nobody knows', async () => {
    const send = () => pixelLab(at).send(KEY, order())
    for (const status of [429, 529]) { say = () => [status, { detail: 'too many' }]; expect(await send()).toMatchObject({ state: 'busy' }) }
    say = () => [401, { detail: `Invalid token ${KEY}` }]
    expect(await send()).toEqual({ state: 'refused', say: "PixelLab doesn't take this key." })
    say = () => [422, { detail: [{ msg: `String should have at most 2000 characters ${KEY}`, loc: ['body'] }] }]
    const wrong = await send()
    expect(wrong).toMatchObject({ state: 'refused' })
    // the key isn't in a sentence, not even when PixelLab sends it back
    expect(JSON.stringify(wrong)).not.toContain(KEY)
    for (const s of [() => null, () => [500, {}], () => [503, 'x'], () => [200, {}], () => [200, { image: { base64: 'bm90IGEgcGljdHVyZQ==' } }]] as (typeof say)[]) { say = s; expect((await send()).state).toBe('lost') }
    // a port where nobody listens any more, so nothing ever got sent
    const gone = createServer(), nobody = `http://127.0.0.1:${await listening(gone)}`
    await new Promise((go) => gone.close(go))
    expect(await pixelLab(nobody).send(KEY, order())).toMatchObject({ state: 'refused', say: expect.stringContaining("can't be reached") })
    expect((await pixelLab(at, 1).send(KEY, order())).state).toBe('lost')
  })

  it('never takes the key along to another website', async () => {
    got.length = 0
    say = (req) => (req.url === '/elsewhere' ? [200, { image: picture(plainPng()) }] : [307, {}, { location: `${at}/elsewhere` }])
    expect((await pixelLab(at).send(KEY, order())).state).toBe('lost')
    expect(got.map((g) => g.way).filter((g) => !g.includes('/v2/'))).toEqual([])
  })

  it('fetches a finished one, also when the pictures lie somewhere else', async () => {
    const see = (sent: Sent = { job: 'abc' }) => pixelLab(at).look(KEY, sent)
    say = () => [200, { status: 'processing' }]
    expect(await see()).toEqual({ state: 'painting', job: 'abc' })
    say = () => [200, { status: 'completed', last_response: { images: [picture(plainPng()), { type: 'rgba_bytes', width: 2, height: 1, base64: Buffer.from([1, 2, 3, 255, 4, 5, 6, 255]).toString('base64') }] } }]
    expect(await see()).toEqual({ state: 'done', pictures: [plainPng(), pngOf(2, 1, new Uint8Array([1, 2, 3, 255, 4, 5, 6, 255]))] })
    got.length = 0
    say = (req) => (req.url!.startsWith('/mcp/') ? [200, plainPng()] : [200, { status: 'completed', last_response: { images: [{ type: 'base64', base64: 'broken' }] } }])
    expect(await see()).toEqual({ state: 'done', pictures: [plainPng()] })
    // that address needs no key, so it gets none
    expect(got.map((g) => [g.way, g.key])).toEqual([['GET /v2/background-jobs/abc', `Bearer ${KEY}`], ['GET /mcp/images/abc/download?index=0', undefined]])
    // a sheet of things comes as addresses, and 10 comes after 9
    say = (req) => (req.url!.startsWith('/there/') ? [200, plainPng(16, 16, Number(req.url!.slice(7)))] : [200, { status: 'completed', last_response: { storage_urls: Object.fromEntries([10, 9, 0].map((n) => [`frame_${n}`, `${at}/there/${n}`])) } }])
    expect(await see()).toEqual({ state: 'done', pictures: [0, 9, 10].map((n) => plainPng(16, 16, n)) })
    // and a person as eight of them, in our order
    say = (req) => (req.url!.startsWith('/there/') ? [200, plainPng(16, 16, Number(req.url!.slice(7)))] : req.url!.startsWith('/v2/characters/') ? [200, { rotation_urls: Object.fromEntries(WAYS.map((way, i) => [way, `${at}/there/${i}`]).reverse()) }] : [200, { status: 'completed' }])
    expect(await see({ job: 'abc', person: 'him' })).toEqual({ state: 'done', pictures: WAYS.map((_, i) => plainPng(16, 16, i)) })
    say = () => [200, { status: 'failed' }]
    expect((await see())?.state).toBe('lost')
    for (const s of [() => null, () => [500, {}], () => [404, {}]] as (typeof say)[]) { say = s; expect(await see()).toBeNull() }
  })

  it('works from the page to the picture', async () => {
    const far = await open({ painter: pixelLab(at) })
    try {
      await styles(far)
      const { member, island, money } = await club('all', 100, far), map = await island(member)
      let asked = 0
      say = (req) => (req.method === 'POST' ? [202, { background_job_id: 'xyz' }] : ++asked < 2 ? [200, { status: 'processing' }] : [200, { status: 'completed', last_response: { images: [picture(plainPng(64, 64, 200))] } }])
      const { job } = (await paint(member, map, 'trophy')).body, before = far.site.db.asked()
      expect(await look(member, job.id)).toMatchObject({ state: 'done', pictures: [{ w: 64, h: 64 }] })
      expect((await money()).used).toBe(10)
      // waiting asks PixelLab and not the database
      expect(far.site.db.asked() - before).toBeLessThan(16)
      expect(far.log.join('\n')).not.toContain(KEY)
    } finally { await far.close() }
  })
})
