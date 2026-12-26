import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { png, sizeOf } from '../../server/png.ts'
import { squares } from '../../server/simple.ts'
import { b64, finished, people, plainPng, SPOTS, world } from './helper.ts'

const w = world()

describe('what a group makes and what it is connected to', () => {
  it('only the owner changes it, and everybody in it can see it', async () => {
    const { owner, helper, member, stranger, group } = await people(w, 'setup'), at = `/api/groups/${group}`, game = { name: 'Harbor Quest', url: 'https://harbor.example.com', code: 'https://github.com/harbor/quest' }
    expect((await owner.ask('GET', at)).body.group).toMatchObject({ kit: 'plain', game: null, program: false })
    for (const p of [helper, member]) for (const what of [{ kit: 'ocean' }, { game }, { game: null }]) expect((await p.ask('PATCH', at, what)).status).toBe(403)
    expect((await stranger.ask('PATCH', at, { kit: 'ocean' })).status).toBe(404)
    expect((await owner.ask('PATCH', at, { kit: 'ocean' })).body.group).toMatchObject({ kit: 'ocean', game: null })
    // one doesn't touch the other, and an address without https in front of it is one too
    expect((await owner.ask('PATCH', at, { game: { ...game, url: 'harbor.example.com' } })).body.group).toMatchObject({ kit: 'ocean', game })
    expect((await member.ask('GET', at)).body.group).toMatchObject({ kit: 'ocean', game })
    expect((await owner.ask('PATCH', at, { name: 'Harbor' })).body.group).toMatchObject({ name: 'Harbor', kit: 'ocean', game })
    expect((await owner.ask('PATCH', at, { game: null, kit: 'plain' })).body.group).toMatchObject({ kit: 'plain', game: null })
  })

  it('takes nothing that breaks, and no address that runs something', async () => {
    const { owner, group } = await people(w, 'odd'), at = `/api/groups/${group}`, say = async (what: object) => (await owner.ask('PATCH', at, what)).status
    for (const kit of ['island', '', null, 3]) expect(await say({ kit })).toBe(400)
    expect(await say({ game: { name: '' } })).toBe(422)
    for (const url of ['javascript:alert(1)', 'data:text/html,x', 'ftp://a.com/b', 'two words.com', 'nothing', 'file:///c:/x']) expect(await say({ game: { name: 'A', url } }), url).toBe(422)
    expect((await owner.ask('PATCH', at, { game: { name: 'A', url: 'localhost:5174/play', more: 'x' } })).body.group.game).toEqual({ name: 'A', url: 'http://localhost:5174/play', code: '' })
  })

  it('a program gets the maps with the key it was given last, and only the owner makes one', async () => {
    const { owner, helper, member, group } = await people(w, 'program'), at = `/api/groups/${group}/program`, told: (string | null)[] = []
    w.site.newKey = (was) => told.push(was)
    for (const p of [helper, member]) expect((await p.ask('POST', at, {})).status).toBe(403)
    const first = (await owner.ask('POST', at, {})).body.key, get = async (key: string) => (await fetch(`${w.url}/api/v1/game`, { headers: { Authorization: `Bearer ${key}` } })).status
    expect((await owner.ask('GET', `/api/groups/${group}`)).body.group.program).toBe(true)
    expect(await get(first)).toBe(200)
    const next = (await owner.ask('POST', at, {})).body.key
    expect([await get(first), await get(next)]).toEqual([401, 200])
    // the folder on a laptop hears which one it was, and the key itself is never in the database
    expect(told.map((t) => !!t)).toEqual([false, true])
    expect(JSON.stringify(await w.site.db.one('select * from groups where id = $1', [group]))).not.toContain(next)
  })
})

describe('his own maps', () => {
  const save = async (p: Awaited<ReturnType<typeof w.person>>, title: string, group?: string) => {
    const { map } = (await p.ask('POST', '/api/maps', { title, group })).body
    expect((await p.ask('POST', `/api/maps/${map.id}/save`, { base: map.rev, files: finished(), spots: SPOTS })).status).toBe(200)
    return map as { id: string; slug: string }
  }
  const get = async (key: string, way = '') => { const r = await fetch(`${w.url}/api/v1/game${way}`, { headers: { Authorization: `Bearer ${key}` } }); return { status: r.status, body: await r.json() } }

  it('are for a game too, without any group, and only he sees and changes that', async () => {
    const p = await w.person('solo1'), q = await w.person('solo2'), game = { name: 'Tiny Town', url: 'https://tiny.example.com', code: '' }
    expect((await p.ask('GET', '/api/home')).body.own).toEqual({ kit: 'plain', game: null, program: false, fetched: null })
    expect((await w.nobody().ask('PATCH', '/api/own', { kit: 'ocean' })).status).toBe(401)
    expect((await p.ask('PATCH', '/api/own', { kit: 'ocean', game: { name: 'Tiny Town', url: 'tiny.example.com' } })).body.own).toEqual({ kit: 'ocean', game, program: false, fetched: null })
    expect((await p.ask('PATCH', '/api/own', { kit: 'boat' })).status).toBe(400)
    expect((await p.ask('PATCH', '/api/own', { game: { name: 'x', url: 'javascript:alert(1)' } })).status).toBe(422)
    const map = await save(p, 'Tiny Harbor'), hers = await save(q, 'Her Harbor')
    // his maps say it themselves, in the list and when one is open
    expect((await p.ask('GET', '/api/home')).body.maps).toMatchObject([{ id: map.id, kit: 'ocean', game }])
    expect((await p.ask('GET', `/api/maps/${map.id}`)).body.map).toMatchObject({ kit: 'ocean', game })
    expect((await q.ask('GET', '/api/home')).body).toMatchObject({ own: { kit: 'plain', game: null }, maps: [{ id: hers.id, kit: 'plain', game: null }] })
    // a map of a group goes by its group, whoever made it
    const { member, group } = await people(w, 'solo')
    await member.ask('PATCH', '/api/own', { kit: 'ocean', game })
    const theirs = await save(member, 'Their Harbor', group)
    expect((await member.ask('GET', `/api/maps/${theirs.id}`)).body.map).toMatchObject({ kit: 'plain', game: null })
  })

  it('go live without a yes, and his key gets the live ones and nothing else', async () => {
    const p = await w.person('live1'), q = await w.person('live2'), map = await save(p, 'Pine Bay'), draft = await save(p, 'Not Yet'), hers = await save(q, 'Oak Bay')
    const { key } = (await p.ask('POST', '/api/own/program', {})).body
    expect((await p.ask('GET', '/api/home')).body.own.program).toBe(true)
    expect((await get(key)).body.maps.map((m: { live: number | null }) => m.live)).toEqual([null, null])
    expect((await q.ask('POST', `/api/maps/${map.id}/live`, {})).status).toBe(404)
    expect((await p.ask('POST', `/api/maps/${map.id}/live`, {})).body.map).toMatchObject({ live: 1, works: false })
    expect((await p.ask('POST', `/api/maps/${map.id}/live`, {})).status).toBe(409)
    await q.ask('POST', `/api/maps/${hers.id}/live`, {})
    const maps = (await get(key)).body.maps as { slug: string; live: number | null; picture?: string }[]
    expect(maps.map((m) => m.slug).sort()).toEqual([draft.slug, map.slug].sort())
    expect(maps.find((m) => m.slug === draft.slug)).not.toHaveProperty('picture')
    // it can't bring anything into a map of somebody else
    expect((await fetch(`${w.url}/api/v1/game/${hers.slug}/games`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: '{"files":{}}' })).status).toBe(409)
    // and down again, whenever he wants
    expect((await p.ask('DELETE', `/api/maps/${map.id}/live`, {})).body.map).toMatchObject({ live: null })
    const next = (await p.ask('POST', '/api/own/program', {})).body.key
    expect([(await get(key)).status, (await get(next)).status]).toEqual([401, 200])
  })

  it('an unfinished one stays where it is', async () => {
    const p = await w.person('early1'), { map } = (await p.ask('POST', '/api/maps', { title: 'Too Early' })).body
    expect((await p.ask('POST', `/api/maps/${map.id}/live`, {})).body).toMatchObject({ error: 'not ready' })
  })
})

describe('a game', () => {
  it('gets a live map of a plain group with its picture, its floor and what stands on it', async () => {
    const { owner, group } = await people(w, 'fetch'), { key } = (await owner.ask('POST', `/api/groups/${group}/program`, {})).body
    const { map } = (await owner.ask('POST', '/api/maps', { title: 'Cove', group })).body
    await owner.ask('POST', `/api/maps/${map.id}/save`, { base: map.rev, files: finished(), spots: SPOTS })
    const { review } = (await owner.ask('POST', `/api/maps/${map.id}/ask`, { what: 'game' })).body
    expect((await owner.ask('POST', `/api/reviews/${review.id}/answer`, { answer: 'yes', words: '' })).status).toBe(200)
    const { maps } = await fetch(`${w.url}/api/v1/game`, { headers: { Authorization: `Bearer ${key}` } }).then((r) => r.json())
    expect(maps).toMatchObject([{ slug: map.slug, title: 'Cove', live: 1, width: 64, height: 64, things: [{ name: 'start' }, { name: 'host', kind: 'post', x: 40, y: 40, label: 'the host' }, { name: 'dock' }] }])
    // and the addresses are real ones, for a picture tag too
    for (const at of [maps[0].picture, maps[0].floor]) { const r = await fetch(at); expect([r.status, r.headers.get('content-type')]).toEqual([200, 'image/png']) }
    expect(await fetch(maps[0].json).then((r) => r.json())).toMatchObject({ slug: map.slug, w: 64, h: 64 })
  })

  it('runs one small program, and has the live maps as a picture and a json', async () => {
    const { owner, group } = await people(w, 'download'), at = mkdtempSync(path.join(tmpdir(), 'mapvis-game-')), json = (n: string) => JSON.parse(readFileSync(path.join(at, n), 'utf8'))
    const run = (...more: string[]) => new Promise<{ code: number | null; said: string }>((done) => {
      const p = spawn(process.execPath, ['get-maps.mjs', ...more], { cwd: at })
      let said = ''
      for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { said += d })
      p.on('close', (code) => done({ code, said }))
    })
    try {
      writeFileSync(path.join(at, 'get-maps.mjs'), await fetch(`${w.url}/api/v1/get-maps.mjs`).then((r) => r.text()))
      expect(await run()).toMatchObject({ code: 1, said: expect.stringContaining('needs the key') })
      expect(await run('A'.repeat(43))).toMatchObject({ code: 1, said: expect.stringContaining('does not work any more') })
      const { key } = (await owner.ask('POST', `/api/groups/${group}/program`, {})).body, fetched = async () => (await owner.ask('GET', `/api/groups/${group}`)).body.group.fetched
      expect(await fetched()).toBe(null)
      expect(await run(key)).toMatchObject({ code: 0, said: expect.stringContaining('No map is live yet') })
      expect(Date.now() - +new Date(await fetched())).toBeLessThan(60_000)
      const { map } = (await owner.ask('POST', '/api/maps', { title: 'Bay', group })).body, live = async (files: object, base: number) => {
        const { rev } = (await owner.ask('POST', `/api/maps/${map.id}/save`, { base, files, spots: SPOTS })).body
        const { review } = (await owner.ask('POST', `/api/maps/${map.id}/ask`, { what: 'game' })).body
        expect((await owner.ask('POST', `/api/reviews/${review.id}/answer`, { answer: 'yes', words: '' })).status).toBe(200)
        return rev as number
      }
      const assets = { assets: [{ id: 'host', group: 'people', src: 'assets/host/south-0.png', x: 40, y: 40, facing: 'south', scaleX: 0.5, scaleY: 0.5, srcAt: [0, 0, 16, 16] }, { id: 'old crate', group: 'props', src: 'assets/crate.png', x: 30, y: 22 }] }
      const rev = await live({ ...finished(), 'map/assets.json': JSON.stringify(assets), 'map/assets/host/south-0.png': b64(plainPng(16, 16)), 'map/assets/crate.png': b64(plainPng(8, 8)) }, map.rev)
      // the key lies next to the game now, so nobody types it again
      expect(await run()).toMatchObject({ code: 0, said: expect.stringMatching(/new +Bay, version 1/) })
      expect(json('maps/bay/map.json')).toMatchObject({
        name: 'bay', title: 'Bay', version: 1, width: 64, height: 64, picture: 'picture.png', start: [20, 20],
        people: [{ name: 'host', label: 'the host', x: 40, y: 40, width: 8, height: 8, facing: 'south', image: 'things/host.png' }], things: [{ name: 'old crate', x: 30, y: 22, image: 'things/old-crate.png' }], places: [{ name: 'dock', x: 30, y: 50 }],
      })
      const { cell, rows } = json('maps/bay/map.json').floor
      expect([cell, rows.length, rows[0], rows[4]]).toEqual([8, 8, '########', '#......#'])
      for (const [n, size] of [['picture.png', 64], ['things/host.png', 16], ['things/old-crate.png', 8]] as const) expect(sizeOf(readFileSync(path.join(at, 'maps/bay', n)))?.w).toBe(size)
      expect(await run()).toMatchObject({ code: 0, said: expect.stringContaining('Nothing new') })
      await live({ 'map/scene.png': b64(plainPng(64, 64, 90)) }, rev)
      expect(await run()).toMatchObject({ code: 0, said: expect.stringMatching(/changed +Bay, version 2/) })
      expect(json('maps/bay/map.json').version).toBe(2)
    } finally { rmSync(at, { recursive: true, force: true }) }
  }, 60_000)

  it('has a floor that never leads up a wall', () => {
    // two floors next to each other, and stairs between them on the right
    const w = 40, h = 32, rgba = new Uint8Array(w * h * 4)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = y < 16 ? 60 : 40, stairs = x >= 32 && y >= 8 && y < 24; rgba.set([stairs ? 50 : v, stairs ? 50 : v, stairs ? 50 : v, 255], (y * w + x) * 4) }
    expect(squares(png({ w, h, rgba }), 10)).toEqual(['.....', '.....', '####.', '.....'])
  })

  it('is asked for with the group, and the group has it from the start', async () => {
    const p = await w.person('start1'), made = (await p.ask('POST', '/api/groups', { name: 'Reef', kit: 'ocean', game: { name: 'Reef Run', url: 'reef.example.com' } })).body.group
    expect(made).toMatchObject({ kit: 'ocean', game: { name: 'Reef Run', url: 'https://reef.example.com', code: '' } })
    expect((await p.ask('POST', '/api/groups', { name: 'Plain' })).body.group).toMatchObject({ kit: 'plain', game: null })
    expect((await p.ask('POST', '/api/groups', { name: 'Odd', game: { name: '' } })).status).toBe(422)
  })
})

describe('the page Painting', () => {
  it('says what waits with its price, and who may say yes to it', async () => {
    const { owner, helper, member, stranger, group } = await people(w, 'waits'), at = `/api/groups/${group}/painting`
    const map = (await member.ask('POST', '/api/maps', { title: 'Harbor', group })).body.map
    await member.ask('POST', `/api/maps/${map.id}/save`, { base: map.rev, files: finished() })
    expect((await owner.ask('GET', at)).body.painting).toEqual({ pretend: true, waits: [], lately: [] })
    const review = (await member.ask('POST', `/api/maps/${map.id}/ask`, { what: 'paint', says: 'is it good?' })).body.review
    const see = async (p: typeof owner) => (await p.ask('GET', at)).body.painting.waits
    expect(await see(owner)).toEqual([{ id: review.id, map: { slug: map.slug, title: 'Harbor' }, by: member.nick, says: 'is it good?', at: review.at, price: 25, may: true }])
    expect((await see(helper))[0].may).toBe(true)
    expect((await see(member))[0].may).toBe(false)
    expect((await stranger.ask('GET', at)).status).toBe(404)
    await owner.ask('PATCH', `/api/groups/${group}`, { most: 100 })
    await owner.ask('POST', `/api/reviews/${review.id}/answer`, { answer: 'yes', words: '' })
    expect(await see(owner)).toEqual([])
    const job = (await member.ask('POST', `/api/maps/${map.id}/paint`, { what: 'trophy' })).body.job
    expect((await member.ask('GET', at)).body.painting.lately).toMatchObject([{ id: job.id, map: { slug: map.slug, title: 'Harbor' }, what: 'trophy', by: member.nick, cost: job.cost }])
  })
})
