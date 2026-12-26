import { b64, mapvis, Nope, type FileInfo, type Full, type Me, type Put, type Spot } from '../../server/client.ts'
import { GRAY } from '../../server/gray.ts'
import { held, words } from './held.ts'
import { leaves } from './leaving.ts'
import type { MapData } from './island.ts'
import { BOTH, both, bothSpots } from './both.ts'
import { fits, spotsOf, was, type Was } from './parts.ts'
import { smallOf } from './small.ts'
import { forgetUnsaved, keepUnsaved, unsaved, type Sums, type Unsaved } from './unsaved.ts'

type What = string | Blob | null

/** why something isn't saved. the bar says it, and asks when somebody has to decide */
export type Trouble = { kind: 'newer'; rev: number; /** who saved it. without a name it was himself, somewhere else */ nick?: string; /** and that person still builds */ hand?: boolean; say: string } | { kind: 'hand'; nick: string; say: string } | { kind: 'offline' | 'no'; say: string }

/** a save goes out this long after the last change, and never closer together than that */
const QUIET = 3_000, APART = 15_000
/** how old a map may be before the next move of his mouse asks for it again: while he watches somebody else build, on an island of two people or one that waits for a yes, and when he's alone.
 * never on a clock, or a page that just lies open somewhere would keep the database awake all night */
const WATCH = 10_000, TOGETHER = 20_000, ALONE = 300_000
/** bytes in one save. as text they get a third bigger, and the server takes 4 MB */
const ROOM = 2_800_000
/** the spots don't have a file, so they have this name in the sums */
const SPOTS = ' spots'

const blob = (w: string | Blob) => (typeof w === 'string' ? words(w) : w)
const sum = async (w: What) => (w === null ? '' : [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob(w).arrayBuffer()))].map((n) => n.toString(16).padStart(2, '0')).join(''))
const big = (w: What) => (w === null ? 0 : typeof w === 'string' ? w.length : w.size)

/** what nobody may do to a map while he only looks at the version that's live */
const CHANGES = ['build', 'paint', 'ask', 'take down']

/** one open island: what the server has, what changed since then, and everything that gets it there */
export class Keeper {
  map: MapData
  trouble: Trouble | null = null
  saving = false
  /** runs when the page has something new to show */
  told: () => void = () => {}

  private server: Full
  private key: string
  private base: number
  private was: Was
  private files = new Map<string, What>()
  private spots: Spot[] | null = null
  /** files this browser sent or made, so nothing gets loaded twice */
  private known = new Map<string, { sha: string; blob: Blob }>()
  private links = new Map<string, { what: What; info: FileInfo }>()
  /** somebody else's work is in these now, and the open page hasn't seen it yet */
  private mixed = new Map<string, { from: string; to: string }>()
  private pencil = false
  private timer = 0
  private touched = Date.now()
  /** when the server was asked for this map the last time */
  private looked = Date.now()
  private pressed = false
  /** somebody did something here that isn't saved yet. what a page only makes by itself never asks anybody whose work counts */
  private hands = true
  private last = 0
  private going: Promise<void> | null = null
  private keeps: Promise<void> | null = null
  private more = false
  /** the next save goes on top of somebody's work, so the server puts that one with the old versions */
  private over = false
  /** what went out and never got an answer, because the page was closed or the wifi died. it can be on the server anyway */
  private sent: Sums[] = []
  private nick: string
  private ended = new AbortController()
  /** he said that he wants to change what's live. and if there was a draft, so it's only looking again when that one is gone */
  private begun = false
  /** goes up when all of it is another one now, so the open page starts over */
  turn = 0
  private drafted = false

  constructor(server: Full, me: Me) {
    this.server = server
    this.map = server
    this.nick = me.nick
    this.key = `${me.id} ${server.id}`
    this.base = server.rev
    this.was = was(server)
    const { signal } = this.ended
    addEventListener('online', () => this.trouble?.kind === 'offline' && this.now(), { signal })
    addEventListener('pagehide', () => this.down(), { signal })
    document.addEventListener('visibilitychange', () => void this.look(), { signal })
    for (const what of ['pointermove', 'pointerdown', 'pointerup', 'pointercancel', 'keydown']) addEventListener(what, (e) => this.touch(what, e.target), { signal, capture: true, passive: true })
  }

  static async open(which: string, me: Me) {
    const { map } = await mapvis.map(which), k = new Keeper(map, me), old = await unsaved(k.key)
    if (old && map.may.includes('build')) await k.again(old)
    else k.hands = false
    k.fresh()
    return k
  }

  private touch(what: string, on: EventTarget | null) {
    // the bar on top only leads to another page
    if ((what === 'pointerdown' || what === 'keydown') && !(on instanceof Element && on.closest('.p-bar'))) this.hands = true
    this.touched = Date.now()
    if (what !== 'pointermove' && what !== 'keydown') this.pressed = what === 'pointerdown'
    const { hand, people, reviews } = this.server, old = hand && !hand.mine ? WATCH : people.length > 1 || reviews.some((r) => !r.answer) ? TOGETHER : ALONE
    // nothing changes under his hand while he draws a line
    if (!this.pressed && Date.now() - this.looked > old) void this.look()
  }

  /** what's live is open, and nobody said that he wants to change it. so nothing in it moves, and nothing gets saved */
  get looks() { return !this.begun && !this.waiting && this.server.live !== null && !this.server.works }
  /** somebody changes it: it was never live, or it's different from what is */
  get draft() { return !this.looks }
  /** there's something the draft can go back to */
  get backs() { return this.server.live !== null && (this.server.works || this.begun || this.waiting) }
  /** what he may do with the whole map, also while he only looks */
  get may() { return this.server.may }

  /** Make changes. from now on it's a draft, and what's live stays the way it is */
  begin = () => {
    if (!this.server.may.includes('build')) return
    this.begun = true
    this.fresh()
    void this.take()
  }

  /** the draft goes away, and what's live is open again. the server keeps the draft with the old versions */
  throwAway = async () => {
    if (this.waiting) await this.save()
    if (this.server.works) await mapvis.throwAway(this.server.id, this.server.rev)
    this.begun = false
    await this.reload()
    this.turn++
    this.told()
  }

  /** something here isn't on the server yet */
  get waiting() { return this.files.size > 0 || this.spots !== null }

  /** work that was left in this browser the last time */
  private async again(old: Unsaved) {
    this.base = old.base
    this.was = old.was ?? { files: {}, spots: '' }
    this.sent = old.sent ?? []
    // a picture the browser can't read any more would shut the whole island, so that one stays out
    const got = async (b: Blob, use: (h: Blob) => void) => { try { use(await held(b)) } catch (e) { console.error(e) } }
    for (const [name, what] of Object.entries(old.files)) if (what instanceof Blob) await got(what, (h) => this.files.set(name, h)); else this.files.set(name, what)
    for (const [name, b] of Object.entries(old.old ?? {})) if (this.was.files[name]) await got(b, (h) => this.known.set(name, { sha: this.was.files[name], blob: h }))
    this.spots = old.spots
    await this.under(this.server)
    this.soon()
  }

  /** the newer version on the server is the one that went out from here */
  private own(map: Full) {
    const now = was(map)
    return this.sent.some((s) => Object.entries(s).every(([name, sha]) => (name === SPOTS ? now.spots : now.files[name] ?? '') === sha))
  }

  /** puts what isn't saved yet on top of what's on the server now. false says that somebody else changed the same part, so he has to choose */
  private async under(map: Full, always = false): Promise<boolean> {
    if (map.rev !== this.base && !this.own(map)) {
      // something that is there already doesn't have to go there again
      for (const [name, what] of [...this.files]) if (await sum(what) === (map.files[name]?.sha ?? '') && this.files.get(name) === what) this.files.delete(name)
      const now = was(map), two = BOTH.filter((name) => this.files.get(name) && map.files[name] && map.files[name].sha !== this.was.files[name])
      if (!always && !fits([...this.files.keys()].filter((name) => !two.includes(name)), this.was, now)) return false
      for (const name of two) if (!(await this.mix(name, map.files[name])) && !always) return false
      if (this.spots && now.spots !== this.was.spots) this.spots = bothSpots(spotsOf(this.was), map.spots, this.spots)
    }
    this.server = map
    this.base = map.rev
    this.was = was(map)
    this.pencil = !!map.hand?.mine
    return true
  }

  /** the work of both in one file. false when nobody knows how it was before the two of them started */
  private async mix(name: string, theirs: FileInfo): Promise<boolean> {
    const sha = this.was.files[name], known = this.known.get(name)
    if (sha && known?.sha !== sha) return false
    const before = sha ? await known!.blob.text() : '{}', there = await fetch(theirs.url).then((r) => (r.ok ? held(r) : null)).catch(() => null), to = (await there?.text()) ?? ''
    for (;;) {
      const mine = this.files.get(name), from = mine && (await blob(mine).text()), all = from && both(before, to, from)
      if (!all) return false
      // he drew on while this was reading
      if (this.files.get(name) !== mine) continue
      this.known.set(name, { sha: theirs.sha, blob: there! })
      this.mixed.set(name, { from, to: all })
      this.files.set(name, all)
      return true
    }
  }

  file = (name: string) => {
    this.mixed.delete(name)
    return this.get(name)
  }

  private get = async (name: string): Promise<Blob | null> => {
    const own = this.files.get(name)
    if (own !== undefined) return own === null ? null : blob(own)
    const there = this.server.files[name], known = this.known.get(name)
    if (!there) return null
    if (known?.sha === there.sha) return known.blob
    const r = await fetch(there.url).catch(() => null), got = r?.ok && (await held(r).catch(() => null))
    if (!got) throw new Nope(r?.status ?? 0, 'offline', "MAPVIS can't be reached right now. Check the internet.")
    this.known.set(name, { sha: there.sha, blob: got })
    return got
  }

  change = (files: Record<string, What> = {}, spots?: Spot[]) => {
    if (!this.server.may.includes('build') || this.looks) return
    for (const [name, what] of Object.entries(files)) {
      const m = this.mixed.get(name)
      this.files.set(name, (m && typeof what === 'string' && both(m.from, m.to, what)) || what)
    }
    if (spots) this.spots = spots
    this.fresh()
    void this.keep()
    void this.take()
    this.soon()
  }

  /** the name goes to the server by itself, because the lists show it */
  async rename(title: string) {
    const { map } = await mapvis.changeMap(this.server.id, { title })
    this.server = { ...this.server, title: map.title, slug: map.slug }
    this.fresh()
  }

  /** only one write into the browser is on its way at a time, and whatever changed meanwhile goes with the next one */
  private keep = (): Promise<void> => {
    this.more = true
    return (this.keeps ??= (async () => {
      while (this.more && this.waiting) {
        this.more = false
        await keepUnsaved(this.key, { base: this.base, files: Object.fromEntries(this.files), spots: this.spots, sent: this.sent, was: this.was, old: Object.fromEntries(BOTH.flatMap((n) => { const k = this.known.get(n); return k && k.sha === this.was.files[n] ? [[n, k.blob]] : [] })) })
      }
    })().finally(() => (this.keeps = null)))
  }

  /** the map with everything in it that isn't saved yet */
  private fresh() {
    const files = { ...this.server.files }
    for (const [name, what] of this.files) {
      if (what === null) delete files[name]
      else files[name] = this.link(name, what)
    }
    if (this.server.live !== null && this.server.works) this.drafted = true
    else if (this.drafted) this.begun = this.drafted = false
    this.map = { ...this.server, files, spots: this.spots ?? this.server.spots, may: this.looks ? this.server.may.filter((w) => !CHANGES.includes(w)) : this.server.may }
    this.told()
  }

  private link(name: string, what: string | Blob): FileInfo {
    const old = this.links.get(name)
    if (old?.what === what) return old.info
    if (old) setTimeout(() => URL.revokeObjectURL(old.info.url), 20_000)
    // a page knows its own changes by the word new, and this one isn't its own
    const info = { sha: `${this.mixed.has(name) ? 'both' : 'new'} ${Math.random().toString(36).slice(2)}`, bytes: big(what), url: URL.createObjectURL(blob(what)) }
    this.links.set(name, { what, info })
    return info
  }

  /** says that he's the one who builds now */
  private async take(over = false) {
    if ((this.pencil || this.trouble) && !over) return
    this.pencil = true
    try {
      const { hand } = await mapvis.takePencil(this.server.id, over)
      this.server = { ...this.server, hand }
      if (!over) return this.fresh()
      // he wants his own on top, also of what the other one saved since he got asked
      const { map } = await mapvis.map(this.server.id)
      this.trouble = (await this.under(map, this.over)) ? null : this.newer(map.rev, map.changed.by)
      this.fresh()
      if (!this.trouble) void this.now()
    } catch (e) {
      this.pencil = false
      await this.stop(e)
    }
  }

  private down() {
    if (this.pencil) mapvis.dropPencilNow(this.server.id)
    this.pencil = false
  }

  private soon() {
    if (this.trouble && this.trouble.kind !== 'offline') return
    clearTimeout(this.timer)
    this.timer = window.setTimeout(() => this.now(), Math.max(QUIET, this.last + APART - Date.now()))
  }

  /** only one save is on its way at a time, and whoever asks meanwhile waits for the same one */
  now = (): Promise<void> => (this.going ??= this.send().finally(() => (this.going = null)))

  /** everything gets to the server, or this throws the sentence that says why not */
  save = async () => {
    while (this.waiting) {
      if (this.trouble && this.trouble.kind !== 'offline') throw new Nope(409, this.trouble.kind, this.trouble.say)
      await this.now()
      if (this.trouble) throw new Nope(0, this.trouble.kind, this.trouble.say)
    }
  }

  private async send(): Promise<void> {
    clearTimeout(this.timer)
    if (!this.waiting) return
    this.saving = true
    this.told()
    try {
      for (let tries = 0; ; tries++) {
        try {
          await this.out()
          break
        } catch (e) {
          // somebody saved in the meantime. when his work fits on top of it, it goes out once more
          if (!(e instanceof Nope) || e.code !== 'newer' || tries > 2 || !(await this.under((await mapvis.map(this.server.id)).map, this.over))) throw e
        }
      }
      this.pencil = true
      this.trouble = null
      if (!this.waiting && Date.now() - this.touched > 20000) this.hands = false
    } catch (e) {
      await this.stop(e)
    }
    this.last = Date.now()
    this.saving = false
    await (this.waiting ? this.keep() : forgetUnsaved(this.key))
    this.fresh()
    if (this.waiting) this.soon()
  }

  /** everything that isn't on the server yet goes there, in as many saves as it needs */
  private async out() {
    if (!this.waiting) return
    await this.picture()
    const names = [...this.files.keys()], spots = this.spots
    do {
      const some: [string, What][] = []
      for (let room = ROOM; names.length; names.shift()) {
        const what = this.files.get(names[0])
        if (what === undefined) continue
        if (some.length && big(what) > room) break
        some.push([names[0], what])
        room -= big(what)
      }
      const files: Record<string, Put> = {}, last = !!spots && !names.length
      for (const [name, what] of some) files[name] = what instanceof Blob ? await b64(what) : what
      this.sent = [Object.fromEntries([...(await Promise.all(some.map(async ([name, w]) => [name, await sum(w)]))), ...(last ? [[SPOTS, was({ files: {}, spots }).spots]] : [])]), ...this.sent.slice(0, 3)]
      await this.keep()
      const got = await mapvis.save(this.server.id, { base: this.base, ...(this.over && { over: true }), ...(some.length && { files }), ...(last && { spots }) })
      this.sent = []
      this.base = got.rev
      this.over = false
      this.server = { ...this.server, works: this.server.works || got.rev > this.server.rev, rev: got.rev, files: got.files, changed: { by: this.nick, at: got.at }, ...(last && { spots }) }
      this.was = was(this.server)
      for (const [name, what] of some) {
        const has = what !== null && got.files[name] && (await held(blob(what)).catch(() => null))
        if (has) this.known.set(name, { sha: got.files[name].sha, blob: has })
        // what changed again in the meantime stays on the list
        if (this.files.get(name) === what) this.files.delete(name)
      }
    } while (names.length)
    if (this.spots === spots) this.spots = null
  }

  private async picture() {
    if (!this.files.has('map/scene.png') && !this.files.has('plan.json')) return
    try {
      const small = await smallOf(this.files.has('map/scene.png') && !this.files.has(GRAY) ? await this.get('map/scene.png') : null, (await (await this.get('plan.json'))?.text()) ?? null, 5000)
      if (small) this.files.set('small.webp', small)
    } catch (e) {
      // a list without a new picture is better than work that isn't saved
      console.error(e)
    }
  }

  private async stop(e: unknown) {
    const n = e instanceof Nope ? e : new Nope(500, 'page', 'Something broke. Your work is safe in this browser.')
    if (!(e instanceof Nope)) console.error(e)
    // somebody who only looks doesn't have to choose between two islands. he sees the new one
    if ((n.code === 'newer' || n.code === 'hand') && !this.hands) try { this.pencil = false; return await this.reload() } catch (x) { console.error(x) }
    if (n.code === 'newer') this.trouble = this.newer(Number(n.more.rev), n.more.by as string | null)
    else if (n.code === 'hand') {
      const nick = String(n.more.nick), there = await mapvis.map(this.server.id).then((r) => r.map, () => null)
      // whoever builds right now most likely saved something too, and that's one question and not two in a row
      this.trouble = there && !(await this.under(there)) ? this.newer(there.rev, nick, true) : { kind: 'hand', nick, say: `${nick} is building on it right now.` }
      if (!this.waiting) { this.trouble = null; await forgetUnsaved(this.key) }
    } else this.trouble = { kind: n.status === 0 ? 'offline' : 'no', say: n.status === 0 ? "MAPVIS can't be reached. Your work is safe in this browser." : n.message }
    this.fresh()
  }

  private newer = (rev: number, by: string | null, hand = false): Trouble => ({ kind: 'newer', rev, hand, ...(by !== this.nick && { nick: by ?? 'Somebody' }), say: `${by === this.nick ? 'You' : by ?? 'Somebody'} changed it in the meantime.` })

  /** his work on top of what somebody else saved, or over the shoulder of somebody who has the pencil */
  mine = () => {
    const t = this.trouble
    this.trouble = null
    if (t?.kind === 'newer') [this.base, this.over] = [t.rev, true]
    if (t?.kind === 'hand' || (t?.kind === 'newer' && t.hand)) return void this.take(true)
    void this.now()
  }

  /** the other one's work. his own goes to the old versions, so it isn't gone */
  theirs = async () => {
    const files: Record<string, Put> = {}
    let room = ROOM
    for (const [name, what] of this.files) {
      if (big(what) > room) continue
      room -= big(what)
      files[name] = what instanceof Blob ? await b64(what) : what
    }
    try {
      if (Object.keys(files).length || this.spots) await mapvis.save(this.server.id, { base: this.base, files, ...(this.spots && { spots: this.spots }), aside: true })
      await this.reload()
    } catch (e) {
      await this.stop(e)
    }
  }

  /** takes over what the server has */
  reload = async () => {
    const { map } = await mapvis.map(this.server.id)
    this.files.clear()
    this.spots = null
    this.trouble = null
    this.sent = []
    await this.under(map, true)
    await forgetUnsaved(this.key)
    this.fresh()
  }

  /** he comes back to the page, or he does something on it and the map in it got old */
  look = async () => {
    if (document.visibilityState !== 'visible') return void (this.waiting && !this.trouble && this.now())
    this.looked = Date.now()
    if (this.trouble?.kind === 'offline') return this.now()
    if (this.waiting || this.saving) return
    const map = await mapvis.map(this.server.id).then((r) => r.map, () => null)
    if (!map || this.waiting || this.saving) return
    await this.under(map, true)
    this.fresh()
  }

  end() {
    const work = this.close()
    leaves(work)
    return work
  }
  private async close() {
    if (this.waiting && !this.trouble) await this.now()
    this.told = () => {}
    clearTimeout(this.timer)
    this.down()
    this.ended.abort()
  }
}
