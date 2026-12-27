// the python the page makes: what's there, where it is, how big, and what it does. it has to look like somebody in the club typed it, so it's the lines of the starter and examples/ and no others.
// Play it does the same in playing.ts, and what's different there is a mistake. nothing in here knows a browser
import { nameFor } from '../names.ts'
import type { Stage } from '../../paint/stage.ts'
import type { Size } from './edit.ts'
import { cuts, isFar, tall } from './far.ts'
import { allThens, GOES, HARM, jobOf, KEYS, noteOf, rulesOf, type Then } from './jobs.ts'
import { barOf, base, floorOf, lookOf, offOf, wideOf, type Area, type Kept, type Thing } from './kept.ts'
import { W } from '../../paint/stage.ts'
import { inYear } from '../../paint/years.ts'
import { lifted } from './order.ts'
import { heartsOf, hops, jumps, pointsIn, starsOf } from './playing.ts'

/** a line of the code, and whose it is, so a click on it finds the thing. at is the part of the file it's in */
export type Row = { text: string; of?: string[]; at?: string }

/** what every game has already. self.clock = Actor(...) would break the clock */
const HAS = new Set(('after aim arrows at backs bad banner best bounds burst call called camera cancel cheer click clicked clock colors controls darkness demo drum dt earn every fade finish float follow freeze goal goals good harder held hold holding how '
  + 'instruments level lives me mouse mouse_down mouse_moved moves music name no_spot note over own_start painted play player point power press quit records run says scene school score settings shake show_key sides sign slow sound spot stars start streak swipe '
  + 'tap theirs time time_up times title until update voice walls windows add again asks blinks carries close down falls gives goes hearts here hidden hiding hurts leans length lands off puts_down safe takes touches up was with_thor '
  + 'along bar dragged empty fills follows full grip hangs hops rains shuffled squares').split(' '))
const PYTHON = new Set('false none true and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' '))

const q = (s: string) => JSON.stringify(s)
const plus = (d: number) => (d ? ` ${d < 0 ? '-' : '+'} ${n(Math.abs(d))}` : '')
const n = (v: number) => String(Math.round(v * 100) / 100)
const many = (name: string) => (/(s|x|z|ch|sh)$/.test(name) ? `${name}es` : /[^aeiou]y$/.test(name) ? `${name.slice(0, -1)}ies` : `${name}s`)

/** what python calls every thing */
export function names(things: Thing[]): Map<string, string> {
  const out = new Map<string, string>(), had: string[] = []
  for (const t of things) {
    let name = nameFor(t.name)
    if (HAS.has(name) || PYTHON.has(name)) name = `the_${name}`
    name = nameFor(name, had)
    had.push(name)
    out.set(t.id, name)
  }
  return out
}

type Art = Record<string, unknown>
const SIZE: Size = (t) => ({ w: t.w, h: t.h })
/** everything one game needs to know while its lines get written */
type Book = { k: Kept; art: Art; size: Size; lift: Map<string, number>; carried: Set<string>; wide: Set<string>; /** a box that waits for its picture is somebody with a name already: a gray box in the game, and the painting as soon as there is one */ byName?: true }
function book(k: Kept, art: Art, size: Size): Book {
  const same = (id: string | undefined) => { const t = k.things.find((o) => o.id === id); return t ? k.things.filter((o) => base(o.name) === base(t.name)).map((o) => o.id) : [] }
  return {
    k, art, size, lift: lifted(k.things),
    /** what gets carried or wanted has to say what it is */
    carried: new Set([...k.things.filter((t) => allThens(t).some((a) => a.do === 'take')).map((t) => t.id), ...k.things.flatMap((t) => [...(jobOf(t, 'wants')?.all ?? []), ...rulesOf(t, 'gets').map((r) => r.of)]).flatMap(same)]),
    wide: new Set([...k.things.filter((t) => rulesOf(t, 'touch').length || rulesOf(t, 'meets').length || jobOf(t, 'stops') || jobOf(t, 'hides')).map((t) => t.id), ...k.things.flatMap((t) => rulesOf(t, 'meets').flatMap((r) => same(r.of)))]),
  }
}

/** a call that makes one of them, with x and y left to whoever asks */
function made(t: Thing, b: Book, x: string, y: string): string {
  const look = lookOf(t, b.art), more: string[] = [], up = b.lift.get(t.id) ?? 0, turns = !!t.angle || !!jobOf(t, 'spins'), { w, h } = b.size(t)
  // a flat one turns round its feet in the real game, so it says where its middle is
  const mid = turns && !look && t.kind !== 'thor' ? h / 2 : 0
  const turned = [...(t.angle ? [`angle=${n(t.angle)}`] : []), ...(mid ? ['joint="middle"'] : []), ...(t.depth ? [`layer="${t.depth}"`] : []), ...(up + mid ? [`z=${n(up + mid)}`] : [])]
  const does = [...(b.carried.has(t.id) ? [`kind="${base(t.name)}"`] : []), ...((rulesOf(t, 'click').length || jobOf(t, 'drag')) && t.kind !== 'button' ? ['clicks=True'] : []), ...(t.later ? ['alpha=0'] : [])]
  const shines = t.shines && b.k.dark ? [`shines=${n(t.shines)}`] : []
  if (t.kind === 'light') return `Actor(None, ${x}, ${/^[\d.-]+$/.test(y) ? n(Number(y) - t.h / 2) : `${y} - ${n(t.h / 2)}`}, shines=${n(t.shines ?? 0)})`
  if (t.kind === 'thor') {
    if (hops(b.k)) more.push('speed=0')
    else if (t.speed && t.speed !== 150) more.push(`speed=${n(t.speed)}`)
    if (t.scale && t.scale !== 1) more.push(`scale=${n(t.scale)}`)
    return `self.player(${[x, y, ...more, ...shines].join(', ')})`
  }
  if (up) y = /^[\d.-]+$/.test(y) ? n(Number(y) + up) : `${y} + ${n(up)}`
  if (t.kind === 'words') return `Words(${[q(t.text ?? t.name), x, y, ...(t.size && t.size !== 1 ? [`size=${t.size}`] : []), ...(t.color && t.color !== '#ffffff' ? [`color="${t.color}"`] : []), ...(t.plate ? ['plate=True'] : []), ...turned, ...does].join(', ')})`
  if (t.kind === 'bar') return `self.bar(${[x, y, n(t.w), n(t.h), `"${t.color ?? '#8fdcc6'}"`, n(jobOf(t, 'holds')?.start ?? 50)].join(', ')})`
  if (t.kind === 'rope') { const far = (v: string, d: number) => (/^-?[\d.]+$/.test(v) ? n(Number(v) + d) : d ? `${v} ${d < 0 ? '-' : '+'} ${n(Math.abs(d))}` : v); return `Line(${[`self.hangs(${[x, y, far(x, t.to?.[0] ?? 0), far(y, t.to?.[1] ?? 0), n(t.sag ?? 0)].join(', ')})`, `"${t.color ?? '#ffffff'}"`, n(t.w), ...(t.depth === 'floor' ? ['layer="floor"'] : []), ...(t.later ? ['alpha=0'] : [])].join(', ')})` }
  if (t.kind === 'button') return `Button(${[q(t.text ?? t.name), x, y, ...turned, ...does].join(', ')})`
  if (!look && b.byName && t.kind === 'box' && !t.plain) return `Actor(${[q(nameFor(base(t.name))), x, y, ...(t.angle ? [`angle=${n(t.angle)}`] : []), ...(t.depth ? [`layer="${t.depth}"`] : []), ...(up ? [`z=${n(up)}`] : []), ...does, ...shines].join(', ')})`
  if (!look) return `Box(${[x, y, n(t.w), n(t.h), `"${t.color ?? '#9aa0aa'}"`, ...turned, ...does, ...shines].join(', ')})`
  if (t.scale && t.scale !== 1) more.push(`scale=${n(t.scale)}`)
  if (t.flip) more.push('flip=True')
  if (b.wide.has(t.id)) more.push(`wide=${Math.round(w)}`)
  return `Actor(${[q(look), x, y, ...more, ...turned, ...does, ...shines].join(', ')})`
}
const plays = (t: Thing, art: Art) => (t.move && lookOf(t, art) ? t.move : null)
/** what it does, no matter where it stands */
const work = (t: Thing) => (t.does ? JSON.stringify(t.does.map((j) => (j.how === 'line' ? { ...j, to: j.to.map(([x, y]) => [x - t.x, y - t.y]) } : j))) : '')

/** some of the same, or one alone. one is what python calls it: self.gem, or gem inside of for gem in self.gems */
type Band = { all: Thing[]; one: string; bare: string; list: string | null; /** so many of the same one */ many?: number }
function bands(b: Book, name: Map<string, string>): Band[] {
  const out: Band[] = [], done = new Set<string>(), taken = new Set(name.values()), { k, art } = b
  /** the ones that only stand somewhere else, like five lamps in a row */
  const twins = (t: Thing) => `${base(t.name)} ${made({ ...t }, { ...b, lift: new Map([...b.lift].filter(([id]) => id === t.id)) }, '', '')} ${plays(t, art)} ${work(t)}`
  for (const t of k.things) {
    if (done.has(t.id)) continue
    const same = t.kind === 'thor' ? [t] : k.things.filter((o) => twins(o) === twins(t)), own = name.get(t.id)!
    const times = jobOf(t, 'falls')?.many
    if (times) { const all = nameFor(many(base(t.name)), [...taken, ...HAS, ...PYTHON]); taken.add(all); out.push({ all: [t], one: own, bare: own, list: `self.${all}`, many: Math.min(times, k.grid ? k.grid.across * k.grid.down : 60) }); continue }
    if (same.length < (t.does?.length ? 2 : 3)) { out.push({ all: [t], one: `self.${own}`, bare: own, list: null }); continue }
    same.forEach((o) => done.add(o.id))
    const all = nameFor(many(base(t.name)), [...taken, ...HAS, ...PYTHON]), bare = PYTHON.has(base(t.name)) ? `the_${base(t.name)}` : base(t.name)
    taken.add(all)
    out.push({ all: same, one: bare, bare, list: `self.${all}` })
  }
  return out
}

/** the lines that set off what it does all the time */
function sets(t: Thing, v: string, bare: string, at: (x: number, y: number) => string, b: Book): string[] {
  const line = jobOf(t, 'line'), falls = jobOf(t, 'falls'), blinks = jobOf(t, 'blinks'), wants = jobOf(t, 'wants'), out: string[] = []
  if (t.kind === 'thor' && line) out.push(`${v}.solid = False`, 'self.me = None')
  if (line && !line.by) out.push(`self.run(self.goes(${v}, [${line.to.map(([x, y]) => at(x, y)).join(', ')}], ${n(line.fast)}${line.end ? `, "${line.end}"` : ''}))`)
  if (falls && !falls.many) out.push(`self.run(self.falls(${v}, ${n(falls.secs)}${falls.any ? ', True' : ''}))`)
  if (blinks) out.push(`self.run(self.blinks(${v}, ${n(blinks.on)}, ${n(blinks.off)}))`)
  if (rulesOf(t, 'space').length || rulesOf(t, 'gets').length || wants) { const far = Math.round(b.size(t).w / 2 + 30); out.push(`self.spot(${v}, self.use_${bare}${far > 46 ? `, ${far}` : ''})`) }
  if (wants && wants.all.length) out.push(`${v}.wants = [${[...new Set(wants.all.flatMap((id) => { const o = b.k.things.find((x) => x.id === id); return o ? [q(base(o.name))] : [] }))].join(', ')}]`, `self.asks(${v})`)
  rulesOf(t, 'every').forEach((r, i) => out.push(`self.every(${n(r.secs ?? 3)}, self.every_${bare}${i ? `_${i + 1}` : ''}, ${v})`))
  return out
}

/** what's in start, one line for each. three or more of the same are a loop, because nobody types the same line five times */
export function starts(k: Kept, art: Art, name = names(k.things), size: Size = SIZE): Row[] {
  const out: Row[] = [], b = book(k, art, size)
  for (const { all: same, one, bare, list, many: times } of bands(b, name)) {
    const [t] = same, move = plays(t, art), of = same.map((o) => o.id), at = (x: number, y: number) => `(${n(x)}, ${n(y)})`
    if (times) {
      const more = [...(move ? [`${bare}.play("${move}", again=True)`] : []), ...sets(t, bare, bare, at, b)], it = made(t, b, n(t.x), n(t.y))
      out.push({ text: `${list} = []`, of }, { text: `for i in range(${times}):`, of }, ...(more.length ? [`${bare} = ${it}`, ...more, `${list}.append(${bare})`] : [`${list}.append(${it})`]).map((m) => ({ text: `    ${m}`, of })), { text: `self.run(self.rains(${list}, ${n(jobOf(t, 'falls')!.secs)}))`, of })
      continue
    }
    if (!list) {
      out.push({ text: `${one} = ${made(t, b, n(t.x), n(t.y))}`, of })
      if (move) out.push({ text: `${one}.play("${move}", again=True)`, of })
      out.push(...sets(t, one, bare, at, b).map((text) => ({ text, of })))
      continue
    }
    const row = same.every((o) => o.y === t.y), off = (v: number, name: string) => (v ? `${name} ${v < 0 ? '-' : '+'} ${n(Math.abs(v))}` : name)
    out.push({ text: `${list} = []`, of }, { text: `for ${row ? 'x' : 'x, y'} in [${same.map((o) => (row ? n(o.x) : `(${n(o.x)}, ${n(o.y)})`)).join(', ')}]:`, of })
    const it = made(t, b, 'x', row ? n(t.y) : 'y'), more = [...(move ? [`${bare}.play("${move}", again=True)`] : []), ...sets(t, bare, bare, (x, y) => `(${off(x - t.x, 'x')}, ${row ? n(y) : off(y - t.y, 'y')})`, b)]
    if (more.length) out.push({ text: `    ${bare} = ${it}`, of }, ...more.map((m) => ({ text: `    ${m}`, of })), { text: `    ${list}.append(${bare})`, of })
    else out.push({ text: `    ${list}.append(${it})`, of })
  }
  return out
}

/** everybody and everything on the Scene by the name python has for it, and the one line that brings it into the game. five of the same are one name */
export type Named = { name: string; line: string; of: string[] }
export function named(k: Kept, art: Art, size: Size = SIZE): Named[] {
  const name = names(k.things), b: Book = { ...book(k, art, size), byName: true }
  return bands(b, name).map(({ all: same, one, list, many: times }) => {
    const [t] = same, of = same.map((o) => o.id)
    if (!list) return { name: one.replace(/^self\./, ''), line: `${one} = ${made(t, b, n(t.x), n(t.y))}`, of }
    if (times) return { name: list.slice(5), line: `${list} = [${made(t, b, n(t.x), n(t.y))} for i in range(${times})]`, of }
    const row = same.every((o) => o.y === t.y)
    return { name: list.slice(5), line: `${list} = [${made(t, b, 'x', row ? n(t.y) : 'y')} for ${row ? 'x' : 'x, y'} in [${same.map((o) => (row ? n(o.x) : `(${n(o.x)}, ${n(o.y)})`)).join(', ')}]]`, of }
  })
}

/** a list in brackets, on one line when it fits and with a line for each when it doesn't */
function list(name: string, all: { say: string; of: string }[]): Row[] {
  const one = `${name} = [${all.map((a) => a.say).join(', ')}]`
  return one.length <= 88 ? [{ text: one, of: all.map((a) => a.of) }] : [{ text: `${name} = [`, of: all.map((a) => a.of) }, ...all.map((a) => ({ text: `    ${a.say},`, of: [a.of] })), { text: ']', of: all.map((a) => a.of) }]
}
const four = (a: Area) => `${n(a.x)}, ${n(a.y)}, ${n(a.w)}, ${n(a.h)}`
/** something that stops Thor and never changes is a wall like the others */
const foot = (t: Thing, size: Size) => { const { w } = size(t); return { x: Math.round(t.x - w / 2), y: t.y - 14, w: Math.round(w), h: 14 } }
function firm(k: Kept): (t: Thing) => boolean {
  const others = new Set(k.things.flatMap((t) => allThens(t).filter((a) => a.do === 'show' || a.do === 'hide').map((a) => base(k.things.find((o) => o.id === a.to)?.name ?? ''))))
  return (t) => !t.later && !t.does?.some((j) => GOES.includes(j.how) || j.how === 'blinks') && !allThens(t).some((a) => ['gone', 'again', 'else', 'take', 'fly'].includes(a.do)) && !others.has(base(t.name))
}

/** a place with something far away is a few pictures, each with how fast it goes along. they get cut out of the painting, so before there is one only the rows in between are there */
function backs(k: Kept, place: Stage, isPainted: boolean): Row[] {
  const rows = (k.layers ?? []).map((l) => `(${q(l.look)}, ${l.y}, ${n(l.slow)})`), [far, ...near] = cuts(place), of = ['place']
  if (!isPainted) return [{ text: `scene = ${q(inYear('stage', k.stage))}`, of }, ...(rows.length ? list('backs', rows.map((say) => ({ say, of: 'place' }))) : [])]
  return list('backs', [`("${far.name}", ${far.y}, ${n(k.far ?? 1)})`, ...rows, ...near.map((c) => `("${c.name}", ${c.y}, 1)`)].map((say) => ({ say, of: 'place' })))
}
/** the line over the class that cuts the painting along its ground */
const sheets = (k: Kept, place: Stage, isPainted: boolean): Row[] => (isFar(k) && isPainted ? [{ text: `pictures("${inYear('stage', k.stage)}.png", ${W}, ${tall(place)}, "${cuts(place).map((c) => c.name).join(' ')}", whole=True)`, of: ['place'] }] : [])

/** the lines on top of the class: the place, the floor and the walls. the pieces of the place are only for the gray room, and a painting has them in it */
export function tops(k: Kept, place: Stage, isPainted: boolean, size: Size = SIZE): Row[] {
  const f = floorOf(k, place), own = !k.scene, where = k.scene ?? inYear('stage', k.stage), off = offOf(k), long = (k.long ?? 1) > 1, tiles = long ? Math.ceil(wideOf(k) / W) : 1
  // a long place is the same one again and again, and every other one is turned over
  const named = own && !isPainted ? Array.from({ length: tiles }, (_, j) => place.shapes.flatMap((s, i) => (s.name ? [{ say: `(${q(s.name)}, ${four({ x: j * W + (j % 2 ? W - s.x - s.w : s.x) - off.x, y: s.y - off.y, w: s.w, h: s.h })})`, of: `p${i}` }] : []))).flat() : []
  const is = firm(k), stops = k.things.filter((t) => jobOf(t, 'stops')), walls = [...k.walls.map((w) => ({ say: `(${four(w)})`, of: w.id })), ...stops.filter(is).map((t) => ({ say: `(${four(foot(t, size))})`, of: t.id }))], r = k.rules ?? {}, lives = heartsOf(k)
  const count = pointsIn(k), played = [...new Set(k.things.flatMap((t) => allThens(t).flatMap((a) => (a.do === 'sound' ? noteOf(a.say)?.who ?? [] : []))))]
  return [
    ...(isFar(k) ? backs(k, place, isPainted) : [{ text: long && (isPainted || k.scene) ? `backs = [(${q(where)}, ${-off.y}, 1)]` : `scene = ${q(where)}`, of: ['place'] }]),
    ...(k.dark ? [{ text: `darkness = ${n(k.dark)}`, of: ['place'] }] : []),
    ...(named.length ? list('painted', named) : []),
    ...(own || long || k.floor ? [{ text: `bounds = (${n(f.x)}, ${n(f.y)}, ${n(f.x + f.w)}, ${n(f.y + f.h)})`, of: ['floor'] }] : []),
    ...(walls.length ? list('walls', walls) : stops.length ? [{ text: 'walls = []', of: stops.map((t) => t.id) }] : []),
    ...(r.clock ? [{ text: `clock = ${n(r.clock)}`, of: ['place'] }] : []), ...(lives !== null ? [{ text: `lives = ${lives}`, of: ['place'] }] : []), ...(count ? [{ text: `goals = (${starsOf(k).join(', ')})`, of: ['place'] }] : []), ...(played.length ? [{ text: `instruments = ${q(played.join(' '))}`, of: ['place'] }] : []),
  ]
}

// ---- what happens in it ----

/** all the parts of the class after the lines on top */
function parts(k: Kept, art: Art, size: Size, isPainted = false): { at: string; rows: Row[] }[] {
  const b = book(k, art, size), /** a painted place has its board in the painting */ board = !isPainted || !!k.scene, name = names(k.things), all = bands(b, name), hero = k.things.find((t) => t.kind === 'thor'), rides = !!hero && !!jobOf(hero, 'line'), thor = hero ? `self.${name.get(hero.id)}` : 'self.me', used = new Set<string>()
  const bandOf = (id: string | undefined) => { const t = k.things.find((o) => o.id === id); return t ? all.filter((o) => o.all[0].kind !== 'thor' && base(o.all[0].name) === base(t.name)) : [] }
  const need = (what: string) => { used.add(what); return what }, hides = k.things.some((t) => jobOf(t, 'hides')), deep = (rows: string[], by = '    ') => rows.map((r) => by + r)
  /** lines for one of them, or for each one in its list */
  const each = (o: Band, make: (v: string) => string[]): string[] => { const lines = make(o.one); return !lines.length ? [] : o.list ? [`for ${o.bare} in ${o.list}:`, ...deep(lines)] : lines }
  const act = (a: Then, v: string, t: Thing): string[] => {
    const to = bandOf(a.to), mover = !!(jobOf(t, 'line') || jobOf(t, 'falls'))
    switch (a.do) {
      case 'point': return [`self.good(${v}, ${n(a.n ?? 1)})`]
      case 'heart': return [`self.${need('hurts')}(${v})`]
      case 'sound': { const note = noteOf(a.say); return [note ? `self.note(${q(note.note)}, 0.5, ${q(note.who)})` : `self.sound(${q(a.say || 'cork_pop')})`] }
      case 'fill': return bandOf(barOf(k, t, a)).flatMap((o) => (o.all[0].kind === 'bar' ? each(o, (w) => [`self.fills(${w}, ${n(a.n ?? 10)})`]) : []))
      case 'door': { const w = to[0] && (to[0].list ? `${to[0].list}[0]` : to[0].one); need('touches'); return hero && w ? [`${thor}.x, ${thor}.y = ${w}.x, ${w}.y`, `self.close.add((${thor}, ${w}))`] : [] }
      case 'into': { const o = to[0]; if (!o) return []; const w = o.list ? 'other' : o.one; return [...(o.list ? [`other = next((t for t in ${o.list} if t.alpha == 0), ${o.list}[0])`] : []), `${w}.x, ${w}.y, ${w}.alpha = ${v}.x, ${v}.y, 1`, `${v}.alpha = 0`] }
      case 'home': return hero ? [`${thor}.x, ${thor}.y = ${n(hero.x)}, ${n(hero.y)}`] : []
      case 'gone': return [`${v}.remove()`]
      case 'again': if (jobOf(t, 'falls')?.many) return [`${v}.stop()`, `${v}.alpha = 0`]; return mover ? [`self.${need('again')}(${v})`] : [`${v}.stop()`, `${v}.x, ${v}.y, ${v}.z = ${v}.home`]
      case 'else': return [...(allThens(t).some((o) => o.do === 'fly') ? [`${v}.stop()`] : []), ...(k.grid ? [`${v}.x, ${v}.y = random.choice(self.${need('squares')}())`] : [`${v}.x = random.randint(int(self.bounds[0]) + 20, int(self.bounds[2]) - 20)`, `${v}.y = random.randint(int(self.bounds[1]) + 8, int(self.bounds[3]) - 4)`])]
      case 'take': return [`self.${need('takes')}(${a.more ? made({ ...t, does: undefined }, b, `${v}.x`, `${v}.y`) : v})`]
      case 'say': return [`${v}.say(${q(a.say || '...')})`]
      case 'show': case 'hide': return to.flatMap((o) => each(o, (w) => [`${w}.alpha = ${a.do === 'show' ? 1 : 0}`]))
      case 'fly': return to[0] ? [`${v}.toss(${to[0].list ? `${to[0].list}[0]` : to[0].one}.x, ${to[0].list ? `${to[0].list}[0]` : to[0].one}.y, 0.5, 60)`] : []
      case 'jump': return hero ? [`${thor}.jump()`] : []
      case 'win': return [`self.finish("You did it!"${stars})`]
      case 'lose': return ['self.finish("Game over!", stars=0)']
    }
    return []
  }
  // stars are for points, and a game without any counts the hearts that are left
  const lives = heartsOf(k), stars = pointsIn(k) ? '' : lives === null ? ', stars=3' : lives === 3 ? ', stars=self.lives' : `, stars=max(1, 3 * self.lives // ${lives})`
  // what comes after it's gone would be about nothing, so that goes last
  const acts = (then: Then[], v: string, t: Thing) => [...then.filter((a) => a.do !== 'gone'), ...then.filter((a) => a.do === 'gone')].flatMap((a) => act(a, v, t)), harm = (then: Then[]) => hides && then.some((a) => HARM.includes(a.do))
  const block = (o: Band, make: (v: string, t: Thing) => string[]): Row[] => each(o, (v) => make(v, o.all[0])).map((text) => ({ text, of: o.all.map((t) => t.id) }))
  const own = (o: Band, def: string, lines: string[]): Row[] => (lines.length ? [{ text: `def ${def}(self, ${o.bare}):`, of: o.all.map((t) => t.id) }, ...deep(lines).map((text) => ({ text, of: o.all.map((t) => t.id) }))] : [])

  // every step
  const steps: Row[] = [], is = firm(k), loose = all.filter((o) => jobOf(o.all[0], 'stops') && !is(o.all[0]))
  if (rides && hero) steps.push({ text: `self.${need('leans')}(${thor})`, of: [hero.id] })
  for (const o of all) steps.push(...block(o, (v, t) => {
    const after = jobOf(t, 'after'), away = jobOf(t, 'away'), spins = jobOf(t, 'spins'), holds = jobOf(t, 'holds'), line = jobOf(t, 'line'), bar = line?.by ? bandOf(line.by)[0] : undefined
    const key = holds?.key === 'mouse' ? 'self.mouse_down' : holds?.key ? `self.held(${q(KEYS.find((o) => o.id === holds.key)?.py ?? 'space')})` : ''
    const at = (x: number, y: number) => (o.list ? `(${v}.home[0]${plus(x - t.x)}, ${v}.home[1]${plus(y - t.y)})` : `(${n(x)}, ${n(y)})`), tied = (t.tied ?? ['', '']).map((id) => { const e = bandOf(id)[0] ?? (hero?.id === id ? all.find((h) => h.all[0] === hero) : undefined), i = e ? e.all.findIndex((s) => s.id === id) : -1; return e && i >= 0 ? { say: e.list ? `${e.list}[${i}]` : e.one, x: e.all[i].x, y: e.all[i].y } : null })
    const tie = (e: { say: string; x: number; y: number } | null, x: number, y: number) => (e ? `${e.say}.x${plus(x - e.x)}, ${e.say}.y - ${e.say}.z${plus(y - e.y)}` : `${n(x)}, ${n(y)}`)
    return [...(holds ? [`self.${need('fills')}(${v}, ${key ? `(${n(holds.up)} if ${key} else ${n(holds.down)})` : n(holds.down)} * dt)`] : []), ...(line && bar ? [`${v}.x, ${v}.y = self.${need('along')}([${[[t.x, t.y] as [number, number], ...line.to].map(([x, y]) => at(x, y)).join(', ')}], ${bar.list ? `${bar.list}[0]` : bar.one}.value / 100)`] : []), ...(t.kind === 'rope' && tied.some(Boolean) ? [`${v}.points = self.hangs(${tie(tied[0], t.x, t.y)}, ${tie(tied[1], t.x + (t.to?.[0] ?? 0), t.y + (t.to?.[1] ?? 0))}, ${n(t.sag ?? 0)})`] : []), ...(spins ? [`${v}.angle += ${n(360 / spins.secs)} * dt`] : []), ...(after && hero ? [`if self.${need('here')}(${v}):`, `    ${v}.toward(${thor}.x, ${thor}.y, ${n(after.fast)} * dt)`] : []), ...(away && hero ? [`self.${need('off')}(${v}, ${n(away.fast)} * dt)`] : []), ...(jobOf(t, 'with') && hero ? [`self.${need('with_thor')}(${v}${o.list ? `, ${v}.home[0] - ${n(hero.x)}, ${v}.home[1] - ${n(hero.y)}` : `, ${n(t.x - hero.x)}, ${n(t.y - hero.y)}`})`] : [])]
  }))
  const drags = all.filter((o) => jobOf(o.all[0], 'drag'))
  if (drags.length) for (const text of ['if self.dragged and self.mouse_down and self.mouse:', '    self.dragged.x, self.dragged.y = self.mouse[0] + self.grip[0], self.mouse[1] + self.grip[1]', 'else:', '    self.dragged = None']) steps.push({ text, of: drags.flatMap((o) => o.all.map((t) => t.id)) })
  if (loose.length) steps.push({ text: `self.walls = MyGame.walls + [self.${need('foot')}(t) for t in [${loose.map((o) => (o.list ? `*${o.list}` : o.one)).join(', ')}] if self.${need('here')}(t)]`, of: loose.flatMap((o) => o.all.map((t) => t.id)) })
  for (const o of all) {
    if (o.all[0].kind === 'thor') continue
    const touch = rulesOf(o.all[0], 'touch')
    if (touch.length && hero) steps.push(...block(o, (v, t) => {
      const soft = touch.filter((r) => !harm(r.then)).flatMap((r) => r.then), hard = touch.filter((r) => harm(r.then)).flatMap((r) => r.then), a = acts(soft, v, t), h = acts(hard, v, t)
      return !a.length && !h.length ? [] : !a.length ? [`if self.${need('touches')}(${v}) and not self.${need('hidden')}():`, ...deep(h)] : [`if self.${need('touches')}(${v}):`, ...(h.length ? [`    if not self.${need('hidden')}():`, ...deep(h, '        ')] : []), ...deep(a)]
    }))
    for (const r of rulesOf(o.all[0], 'meets')) steps.push(...block(o, (v, t) => { const a = acts(r.then, v, t); return a.length ? bandOf(r.of).flatMap((x) => { const w = x.list && x === o ? 'other' : x.one, lines = [`if ${x === o ? `${w} is not ${v} and ` : ''}self.${need('touches')}(${w}, ${v}):`, ...deep(a)]; return x.list ? [`for ${w} in ${x.list}:`, ...deep(lines)] : x === o ? [] : lines }) : [] }))
  }
  const { done } = k.rules ?? {}
  if (done) steps.push({ text: `self.goal(min(self.score, ${n(done)}), ${n(done)})`, of: ['place'] }, { text: `if self.score >= ${n(done)}:`, of: ['place'] }, { text: '    self.finish("You did it!")', of: ['place'] })

  // the keys and the mouse
  const takes = k.things.some((t) => allThens(t).some((a) => a.do === 'take')), jump = jumps(k), of = hero && [hero.id]
  const pressed = KEYS.flatMap(({ id, py }) => { const rows = all.flatMap((o) => { const a = rulesOf(o.all[0], 'key').filter((r) => (r.key ?? ' ') === id).flatMap((r) => r.then); return a.length ? block(o, (v, t) => { const x = acts(a, v, t); return !x.length ? [] : o.all[0].kind === 'thor' ? x : [`if self.${need('here')}(${v}):`, ...deep(x)] }) : [] }); return rows.length ? [{ text: `if key == ${q(py)}:`, of: rows.flatMap((r) => r.of ?? []) }, ...rows.map((r) => ({ ...r, text: `    ${r.text}` }))] : [] })
  const press: Row[] = [...pressed, ...(hops(k) && hero ? [{ text: 'if key in ("left", "right", "up", "down"):', of }, { text: `    self.${need('hops')}(key)`, of }] : []), ...(!hero || (!jump && !takes) ? [] : [{ text: 'if key == "space":', of }, ...(takes ? [{ text: `    if ${thor}.carrying:`, of }, { text: `        self.${need('puts_down')}()`, of }, ...(jump ? [{ text: '    else:', of }, { text: `        ${thor}.jump()`, of }] : [])] : [{ text: `    ${thor}.jump()`, of }])])]
  const clicks: Row[] = all.flatMap((o) => { const rules = rulesOf(o.all[0], 'click'), a = acts(rules.flatMap((r) => r.then), o.list ? 'thing' : o.one, o.all[0]); return a.length ? [{ text: `if thing ${o.list ? 'in' : '=='} ${o.list ?? o.one}:`, of: o.all.map((t) => t.id) }, ...deep(a).map((text) => ({ text, of: o.all.map((t) => t.id) }))] : [] })

  if (drags.length) clicks.push({ text: `if thing in [${drags.map((o) => (o.list ? `*${o.list}` : o.one)).join(', ')}]:`, of: drags.flatMap((o) => o.all.map((t) => t.id)) }, ...['    self.dragged = thing', '    self.grip = (thing.x - x, thing.y - y)'].map((text) => ({ text, of: drags.flatMap((o) => o.all.map((t) => t.id)) })))
  const told = (is: 'full' | 'empty'): Row[] => all.flatMap((o) => { const a = o.all[0].kind === 'bar' ? acts(rulesOf(o.all[0], is).flatMap((r) => r.then), o.list ? 'thing' : o.one, o.all[0]) : [], whose = o.all.map((t) => t.id); return a.length ? [{ text: `if thing ${o.list ? 'in' : '=='} ${o.list ?? o.one}:`, of: whose }, ...deep(a).map((text) => ({ text, of: whose }))] : [] }), fulls = told('full'), empties = told('empty')

  // what space does next to somebody
  const uses: Row[][] = all.flatMap((o) => {
    const [t] = o.all, v = o.bare, wants = jobOf(t, 'wants'), gets = rulesOf(t, 'gets'), space = rulesOf(t, 'space'), out: string[] = [], els = () => (out.length ? 'elif' : 'if')
    if (wants && hero) out.push(`if ${thor}.carrying and ${v}.wish:`, `    thing = ${thor}.carrying[0]`, `    self.run(self.${need('gives')}(${v}))`, `    if thing.kind == ${v}.wish:`, ...deep([`${v}.hush()`, `${v}.wish = None`, ...acts(wants.then, v, t), `self.after(1, self.${need('asks')}, ${v})`], '        '), '    else:', ...deep([`self.bad(${v})`, ...acts(wants.wrong, v, t)], '        '))
    for (const r of gets) { const x = k.things.find((o) => o.id === r.of); if (x && hero) out.push(`${els()} self.${need('carries')}(${q(base(x.name))}):`, `    self.run(self.${need('gives')}(${v}))`, ...deep(acts(r.then, v, t))) }
    const a = acts(space.flatMap((r) => r.then), v, t)
    if (a.length) out.push(...(out.length ? ['else:', ...deep(a)] : a))
    else if ((wants || gets.length) && hero) out.push(`${els() === 'elif' ? `elif ${thor}.carrying` : `if ${thor}.carrying`}:`, `    self.bad(${v})`)
    const each_ = rulesOf(t, 'every').map((r, i) => own(o, `every_${o.bare}${i ? `_${i + 1}` : ''}`, ((x) => (x.length ? [`if self.${need('here')}(${v}):`, ...deep(x)] : ['pass']))(acts(r.then, v, t))))
    return [own(o, `use_${o.bare}`, out), ...each_].filter((r) => r.length)
  })
  const lands: Row[] = all.flatMap((o) => { const rules = rulesOf(o.all[0], 'lands'), a = jobOf(o.all[0], 'line') || jobOf(o.all[0], 'falls') ? acts(rules.flatMap((r) => r.then), o.list ? 'thing' : o.one, o.all[0]) : []; return a.length ? [{ text: `if thing ${o.list ? 'in' : '=='} ${o.list ?? o.one}:`, of: o.all.map((t) => t.id) }, ...deep(a).map((text) => ({ text, of: o.all.map((t) => t.id) }))] : [] })

  // the ones that do it for more than one thing
  const lines = k.things.filter((t) => jobOf(t, 'line') && !jobOf(t, 'line')!.by), drops = k.things.filter((t) => jobOf(t, 'falls') && !jobOf(t, 'falls')!.many), rains = k.things.some((t) => jobOf(t, 'falls')?.many), bars = k.things.some((t) => t.kind === 'bar'), g = k.grid, back = used.has('again'), ended = new Set(lines.map((t) => jobOf(t, 'line')!.end ?? 'back')), wants = k.things.filter((t) => jobOf(t, 'wants')?.all.length)
  if (g && (rains || drops.some((t) => jobOf(t, 'falls')!.any) || (g.colors && board) || hops(k))) need('squares')
  if (used.has('off')) need('here')
  if (used.has('hidden')) need('here')
  if (used.has('touches')) need('here')
  const looks = new Map(wants.flatMap((t) => jobOf(t, 'wants')!.all.flatMap((id) => { const o = k.things.find((x) => x.id === id); return o ? [[base(o.name), lookOf(o, art)] as const] : [] }))), pics = [...looks], every = pics.every(([w, l]) => l === w), none = pics.every(([, l]) => !l)
  const HELP: Record<string, string[]> = {
    ...(lines.length && { goes: ['def goes(self, thing, way, fast, end="back"):', '    """Goes along its line. At the end it comes back, starts again or stays there."""', '    thing.speed = fast', '    home = (thing.x, thing.y)', '    while not thing.gone:', ...(back ? ['        thing.back = False'] : []), '        for x, y in way:', '            yield thing.go_to(x, y)', ...(back ? ['            if thing.back:', '                break'] : []),
      ...(lands.length ? [back ? '        if not thing.back:' : '', `${back ? '            ' : '        '}self.lands(thing)`].filter(Boolean) : []), ...(ended.has('stay') ? ['        if end == "stay":', '            return'] : []), ...(ended.has('back') ? [`        if end == "back"${back ? ' and not thing.back' : ''}:`, '            for x, y in list(reversed(way[:-1])) + [home]:', '                yield thing.go_to(x, y)', ...(back ? ['                if thing.back:', '                    break'] : [])] : []), '        thing.x, thing.y = home'] }),
    ...(drops.length && { falls: ['def falls(self, thing, seconds, anywhere=False):', '    """Falls down from the top, again and again."""', '    left, top, right, bottom = self.bounds', '    while not thing.gone:', ...(back ? ['        thing.back = False'] : []), '        if anywhere:', g ? '            thing.x, thing.y = random.choice(self.squares())' : '            thing.x = random.randint(int(left) + 20, int(right) - 20)', '        thing.z = 320', '        yield thing.toss(thing.x, thing.y, seconds, 0)', ...(lands.length ? [back ? '        if not thing.back:' : '', `${back ? '            ' : '        '}self.lands(thing)`].filter(Boolean) : [])] }),
    ...(rains && { rains: ['def rains(self, things, seconds):', `    """All of them come down at the same moment${g ? ', each one on a square of its own' : ''}."""`, ...(g ? [] : ['    left, top, right, bottom = self.bounds', '    y = things[0].y']), '    while True:', g ? '        spots = shuffled(self.squares())' : '        spots = [(random.randint(int(left) + 20, int(right) - 20), y) for thing in things]', '        for thing, (x, y) in zip(things, spots):', '            if not thing.gone:', '                thing.stop()', '                thing.x, thing.y, thing.z, thing.alpha = x, y, 320, 1', '                thing.toss(x, y, seconds, 0)', '        yield seconds', ...(lands.length ? ['        for thing in things:', '            if self.here(thing):', '                self.lands(thing)'] : [])] }),
    ...(used.has('squares') && g && { squares: ['def squares(self):', '    """The middle of every square on the floor."""', '    left, top, right, bottom = self.bounds', `    wide, deep = (right - left) / ${g.across}, (bottom - top) / ${g.down}`, `    return [(left + (x + 0.5) * wide, top + (y + 0.7) * deep) for y in range(${g.down}) for x in range(${g.across})]`] }),
    ...(used.has('hops') && g && { hops: ['def hops(self, key):', '    """One square further."""', '    dx, dy = {"left": (-1, 0), "right": (1, 0), "up": (0, -1), "down": (0, 1)}[key]', '    left, top, right, bottom = self.bounds', `    x, y = ${thor}.to[0] + dx * (right - left) / ${g.across}, ${thor}.to[1] + dy * (bottom - top) / ${g.down}`, '    wall = any([l < x < l + w and t < y < t + h for l, t, w, h in self.walls])', '    if left < x < right and top < y < bottom and not wall:', `        ${thor}.to = (x, y)`, `        ${thor}.glide(x, y, 0.12)`] }),
    ...(bars && { bar: ['def bar(self, x, y, wide, tall, color, value):', '    """A bar with something in it. value goes from 0 to 100."""', '    bar = Box(x, y, wide, tall, "#20232b", layer="air")', '    bar.inside = Box(x, y + 1, wide - 4, tall - 4, color, z=3, layer="air")', '    bar.value = value', '    self.fills(bar, 0)', '    return bar'],
      fills: ['def fills(self, bar, much):', `    """More or less in a bar.${fulls.length || empties.length ? " It says so when it's full or empty." : ''}"""`, ...(fulls.length || empties.length ? ['    was = bar.value'] : []), '    bar.value = clamp(bar.value + much, 0, 100)', '    bar.inside.alpha = bar.alpha', '    bar.inside.wide = max(1, (bar.wide - 4) * bar.value / 100)', '    bar.inside.x = bar.x - bar.wide / 2 + 2 + bar.inside.wide / 2', ...(fulls.length ? ['    if bar.value == 100 and was < 100:', '        self.full(bar)'] : []), ...(empties.length ? ['    if bar.value == 0 and was > 0:', '        self.empty(bar)'] : [])] }),
    ...(used.has('along') && { along: ['def along(self, way, part):', '    """A spot on a line. 0 is its start and 1 its end."""', '    far = [math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) for a, b in zip(way, way[1:])]', '    left = part * sum(far)', '    for (x, y), (to_x, to_y), long in zip(way, way[1:], far):', '        if left <= long:', '            k = left / (long or 1)', '            return x + (to_x - x) * k, y + (to_y - y) * k', '        left -= long', '    return way[-1]'] }),
    ...(k.things.some((t) => t.kind === 'rope') && { hangs: ['def hangs(self, x, y, to_x, to_y, down):', '    """The points of a line that hangs between two spots."""', '    parts = [i / 16 for i in range(17)]', '    return [(x + (to_x - x) * k, y + (to_y - y) * k + down * 4 * k * (1 - k)) for k in parts]'] }),
    ...(k.things.some((t) => jobOf(t, 'blinks')) && { blinks: ['def blinks(self, thing, there, away):', '    """It comes and goes."""', '    while not thing.gone:', '        yield there', '        thing.alpha = 0', '        yield away', '        thing.alpha = 1'] }),
    ...(wants.length && { asks: ['def asks(self, who):', '    """Somebody wants something new."""', '    who.wish = random.choice(who.wants)', ...(every ? ['    who.say(None, None, who.wish)'] : none ? ['    who.say(who.wish.replace("_", " "), None)'] : [`    pictures = {${pics.map(([w, l]) => `${q(w)}: ${l ? q(l) : 'None'}`).join(', ')}}`, '    who.say(None if pictures[who.wish] else who.wish, None, pictures[who.wish])'])] }),
    ...(used.has('touches') && { touches: ['def touches(self, thing, who=None):', '    """True in the moment they come together. Somebody high enough jumps over it."""', `    who = who or ${thor}`, '    up = who.y - who.z - thing.y + thing.z', '    wide = abs(who.x - thing.x) * 2 < who.wide + thing.wide', '    deep = abs(who.y - thing.y) < 22 or min(who.y, thing.y) < self.bounds[1]', '    now = self.here(thing) and self.here(who) and wide and deep and -30 < up < 60', '    new = now and (who, thing) not in self.close', '    if now:', '        self.close.add((who, thing))', '    else:', '        self.close.discard((who, thing))', '    return new'] }),
    ...(used.has('here') && { here: ['def here(self, thing):', '    return not thing.gone and thing.alpha > 0 and thing.on is None'] }),
    ...(used.has('hidden') && { hidden: ['def hidden(self):', '    """Nothing can hurt him next to one of these."""', `    return any([self.here(t) and ${thor}.near(t, t.wide / 2 + 20) for t in self.hiding])`] }),
    ...(used.has('hurts') && { hurts: ['def hurts(self, thing):', '    """A heart is gone, and the next one is safe for a second."""', ...(used.has('touches') ? [`    self.close.discard((${thor}, thing))`] : []), '    if self.time >= self.safe and not self.over:', '        self.safe = self.time + 1', '        self.lives -= 1', '        self.bad(thing)'] }),
    ...(used.has('again') && { again: ['def again(self, thing):', '    """It begins from the start."""', '    thing.back = True', '    thing.stop()'] }),
    ...(used.has('takes') && { takes: ['def takes(self, thing):', '    """He puts it on his head, if there is nothing yet."""', `    if ${thor}.carrying:`, '        if not hasattr(thing, "action"):', '            thing.remove()', '    else:', `        ${thor}.lift(thing)`] }),
    ...(used.has('puts_down') && { puts_down: ['def puts_down(self):', '    """On the ground, where he can take it again. One out of a pile is gone."""', `    thing = ${thor}.drop()[0]`, '    thing.z = 0', '    if hasattr(thing, "action"):', '        self.spot(thing, thing.action, thing.reach)', '    else:', '        thing.remove()'] }),
    ...(used.has('carries') && { carries: ['def carries(self, kind):', `    return bool(${thor}.carrying) and ${thor}.carrying[0].kind == kind`] }),
    ...(used.has('gives') && { gives: ['def gives(self, to):', '    """What he carries flies over there and is gone."""', `    thing = ${thor}.drop()[0]`, '    yield thing.toss(to.x, to.y, 0.3)', '    thing.remove()'] }),
    ...(used.has('off') && { off: ['def off(self, thing, step):', '    """Away from him, when he comes close."""', `    if self.here(thing) and thing.near(${thor}, 110):`, `        dx, dy = thing.x - ${thor}.x, thing.y - ${thor}.y`, '        far = math.sqrt(dx * dx + dy * dy) or 1', '        left, top, right, bottom = self.bounds', '        thing.x = clamp(thing.x + dx / far * step, left + 10, right - 10)', '        thing.y = clamp(thing.y + dy / far * step, top, bottom)'] }),
    ...(used.has('with_thor') && { with_thor: ['def with_thor(self, thing, dx, dy):', `    thing.x, thing.y, thing.z = ${thor}.x + dx, ${thor}.y + dy, ${thor}.z`, `    thing.angle = ${thor}.angle`] }),
    ...(used.has('foot') && { foot: ['def foot(self, thing):', '    return (thing.x - thing.wide / 2, thing.y - 14, thing.wide, 14)'] }),
    ...(used.has('leans') && { leans: ['def leans(self, who):', '    """He leans the way the ground goes."""', '    dx, dy = who.x - self.was[0], who.y - self.was[1]', '    self.was = (who.x, who.y)', '    if dx:', '        who.angle = math.degrees(math.atan2(dy if dx > 0 else -dy, abs(dx)))'] }),
  }
  // what start has to have ready before the first step
  const first: string[] = [...(used.has('hurts') ? ['self.safe = 0'] : []), ...(used.has('touches') ? ['self.close = set()'] : []), ...(used.has('leans') && hero ? [`self.was = (${n(hero.x)}, ${n(hero.y)})`] : []), ...(drags.length ? ['self.dragged = None'] : []),
    ...(g?.colors && board ? ['left, top, right, bottom = self.bounds', `wide, deep = (right - left) / ${g.across}, (bottom - top) / ${g.down}`, 'for i, (x, y) in enumerate(self.squares()):', `    light = (i + i // ${g.across}) % 2 == 0`, `    Box(x, y + deep * 0.3, wide, deep, "${g.colors[0]}" if light else "${g.colors[1]}", layer="floor")`] : [])]
  const late: Row[] = [...(used.has('hidden') ? [{ text: `self.hiding = [${all.filter((o) => jobOf(o.all[0], 'hides')).map((o) => (o.list ? `*${o.list}` : o.one)).join(', ')}]`, of: all.filter((o) => jobOf(o.all[0], 'hides')).flatMap((o) => o.all.map((t) => t.id)) }] : []),
    ...all.filter((o) => allThens(o.all[0]).some((a) => a.do === 'again') && !jobOf(o.all[0], 'line') && !jobOf(o.all[0], 'falls') || (o.list && (jobOf(o.all[0], 'with') || jobOf(o.all[0], 'line')?.by))).flatMap((o) => block(o, (v) => [`${v}.home = (${v}.x, ${v}.y, ${v}.z)`])),
    ...(hops(k) && hero ? [{ text: `${thor}.to = min(self.${need('squares')}(), key=lambda s: abs(s[0] - ${thor}.x) + abs(s[1] - ${thor}.y))`, of: [hero.id] }, { text: `${thor}.x, ${thor}.y = ${thor}.to`, of: [hero.id] }] : []), ...((k.long ?? 1) > 1 && hero ? [{ text: `self.follow(${thor})`, of: ['place'] }] : [])]
  const def = (at: string, head: string, rows: Row[]) => (rows.length ? [{ at, rows: [{ text: head }, ...rows.map((r) => ({ ...r, text: `    ${r.text}` }))] }] : [])
  const start = [...first.map((text): Row => ({ text })), ...starts(k, art, name, size), ...late]
  return [
    ...def('start', 'def start(self):', start.length ? start : [{ text: 'pass' }]), ...def('press', 'def press(self, key):', press), ...def('click', 'def click(self, x, y, thing):', clicks), ...def('update', 'def update(self, dt):', steps),
    ...uses.map((rows) => ({ at: rows[0].text.slice(4, rows[0].text.indexOf('(')), rows })), ...def('lands', 'def lands(self, thing):', lands), ...def('full', 'def full(self, thing):', fulls), ...def('empty', 'def empty(self, thing):', empties),
    ...(k.rules?.clock && !pointsIn(k) && !k.things.some((t) => allThens(t).some((a) => a.do === 'win')) ? def('time_up', 'def time_up(self):', [{ text: `self.finish("Time!"${stars})`, of: ['place'] }]) : []),
    ...Object.entries(HELP).map(([at, rows]) => ({ at: 'help', rows: rows.map((text): Row => ({ text, at })) })),
  ]
}

/** a file somebody can put into the folder of his island the way it is */
export function whole(k: Kept, place: Stage, art: Art, isPainted: boolean, title: string, size: Size = SIZE): Row[] {
  const all = parts(k, art, size, isPainted), text = all.flatMap((p) => p.rows.map((r) => r.text)).join('\n'), uses = ['Actor', 'Box', 'Button', 'Line', 'Words', 'clamp', 'shuffled'].filter((w) => new RegExp(`\\b${w}\\(`).test(text)), hero = k.things.find((t) => t.kind === 'thor')
  const keys = [...(hero && !jobOf(hero, 'line') ? ['("arrows", "walk")'] : []), ...(/held\("space"\)/.test(text) ? ['("space", "hold")'] : /\bjump\(\)/.test(text) && !hero?.still ? ['("space", "jump")'] : /self\.spot\(/.test(text) ? ['("space", "use")'] : []), ...(/def click/.test(text) ? ['("mouse", "click")'] : [])], alive = k.things.some((t) => t.does?.length) || !!k.rules
  const cut = sheets(k, place, isPainted)
  return [
    ...(/\bmath\./.test(text) ? [{ text: 'import math' }] : []), ...(/\brandom\./.test(text) ? [{ text: 'import random' }] : []), ...(/\b(math|random)\./.test(text) ? [{ text: '' }] : []),
    { text: `from minigame import ${[...uses, 'Game', ...(cut.length ? ['pictures'] : [])].sort().join(', ')}` }, ...(cut.length ? [{ text: '' }, ...cut] : []), { text: '' }, { text: '' },
    { text: 'class MyGame(Game):' }, { text: `    title = ${q(title)}` }, ...(k.rules?.how ? [{ text: `    how = ${q(k.rules.how)}`, of: ['place'] }] : []), ...(alive && keys.length ? [{ text: `    controls = [${keys.join(', ')}]` }] : []),
    ...tops(k, place, isPainted, size).map((r) => ({ ...r, text: `    ${r.text}`, at: 'top' })),
    ...all.flatMap((p) => [{ text: '' }, ...p.rows.map((r) => ({ ...r, text: r.text ? `    ${r.text}` : '', at: p.at }))]),
  ]
}

/** only what's chosen, and where it belongs */
export function only(k: Kept, place: Stage, art: Art, isPainted: boolean, picked: string[], size: Size = SIZE): { where: string; rows: Row[] } {
  const has = (r: Row) => r.of?.some((id) => picked.includes(id) || (picked.includes('walls') && id.startsWith('w'))) ?? false, top = tops(k, place, isPainted, size)
  // half a list is no python, so a wall brings all of them
  const lists = top.filter((r, i) => has(r) || (r.of && r.of.length > 1 && r.of.some((id) => picked.includes(id))) || (/^ {4}|^\]/.test(r.text) && owner(top, i).some((id) => picked.includes(id))))
  const all = parts(k, art, size, isPainted), inn = all.filter((p) => p.at !== 'help').map((p) => ({ at: p.at, rows: /^(use|every)_/.test(p.at) ? p.rows.filter(has) : p.rows.slice(1).filter(has).map((r) => ({ ...r, text: r.text.slice(4) })) })).filter((p) => p.rows.length), cut = picked.includes('place') ? sheets(k, place, isPainted) : [], some = [...(cut.length ? [{ at: 'file', rows: cut }] : []), ...(lists.length ? [{ at: '', rows: lists }] : []), ...inn]
  if (some.length < 2) return { where: some[0]?.at === '' ? 'at the top of your game' : `in ${some[0]?.at ?? 'start'}`, rows: some[0]?.rows ?? [] }
  // some of it goes on top and some of it into start, so it says which is which
  return { where: `in ${['', '', 'two', 'three', 'four', 'five', 'six'][some.length] ?? 'many'} places`, rows: some.flatMap((p, i) => [...(i ? [{ text: '' }] : []), { text: `# ${p.at === 'file' ? 'over the class' : p.at ? (/_/.test(p.at) ? 'its own function' : `in ${p.at}`) : 'at the top of your game'}` }, ...p.rows]) }
}
/** everybody in the list a line belongs to */
function owner(rows: Row[], at: number): string[] {
  let i = at
  while (i > 0 && /^ {4}|^\]/.test(rows[i].text)) i--
  return rows[i].of ?? []
}

