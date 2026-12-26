// what the things in a game do: go along a line, fall, hurt Thor, get carried, want something. Play it does it and the python says it, and both read this list.
// nothing in here knows a browser

/** when something happens to a thing */
export type When = 'touch' | 'space' | 'key' | 'click' | 'gets' | 'meets' | 'lands' | 'every' | 'full' | 'empty'
/** what happens then */
export type Do = 'point' | 'heart' | 'sound' | 'fill' | 'home' | 'door' | 'gone' | 'again' | 'else' | 'into' | 'take' | 'say' | 'show' | 'hide' | 'fly' | 'jump' | 'win' | 'lose'
export type Then = { do: Do; /** how many points, or how much more is in a bar */ n?: number; /** the thing it's about */ to?: string; /** the words, or the name of the sound */ say?: string; /** it stays there and he gets one like it */ more?: true }
export type Job =
  /** there along its points, and back, or from the start again, or it stays there */
  | { how: 'line'; to: [number, number][]; fast: number; end?: 'again' | 'stay'; /** a bar: it's as far along as that one is full */ by?: string }
  | { how: 'falls'; secs: number; /** somewhere else every time */ any?: true; /** so many of them at the same moment */ many?: number }
  | { how: 'after'; fast: number }
  | { how: 'away'; fast: number }
  | { how: 'blinks'; on: number; off: number }
  | { how: 'spins'; secs: number }
  | { how: 'with' }
  /** somebody holds it with the mouse */
  | { how: 'drag' }
  /** what's in a bar, 0 to 100. up is how much comes in a second while the key is down, and down while it isn't. without a key only down counts */
  | { how: 'holds'; start: number; key?: string; up: number; down: number }
  | { how: 'stops' }
  | { how: 'hides' }
  | { how: 'wants'; all: string[]; then: Then[]; wrong: Then[] }
  | { how: 'when'; is: When; of?: string; secs?: number; key?: string; then: Then[] }
export type How = Job['how']
export type Rule = Extract<Job, { how: 'when' }>
/** what counts for the whole game */
export type Rules = { clock?: number; lives?: number; /** so many points and it's over */ done?: number; stars?: [number, number, number]; how?: string }

/** only one of these at a time, because nobody goes two ways */
export const GOES: How[] = ['line', 'falls', 'after', 'away', 'with', 'drag']
export const WHENS: When[] = ['touch', 'space', 'key', 'click', 'gets', 'meets', 'lands', 'every', 'full', 'empty']
export const DOES: Do[] = ['point', 'heart', 'sound', 'fill', 'gone', 'again', 'else', 'into', 'take', 'fly', 'say', 'show', 'hide', 'home', 'door', 'jump', 'win', 'lose']
/** these need another thing */
export const NEEDS: Do[] = ['show', 'hide', 'fly', 'door', 'into']
/** nothing of it happens to somebody who's hidden */
export const HARM: Do[] = ['heart', 'home', 'lose']

const num = (v: unknown, a: number, b: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, Math.round(v * 100) / 100)) : or)
const thens = (v: unknown): Then[] => (Array.isArray(v) ? v : []).slice(0, 8).flatMap((t: any): Then[] => (DOES.includes(t?.do)
  ? [{ do: t.do, ...(t.do === 'point' && { n: num(t.n, 1, 999, 1) }), ...(t.do === 'fill' && { n: num(t.n, -100, 100, 10) }), ...(typeof t.to === 'string' && { to: t.to }), ...(typeof t.say === 'string' && { say: t.say.slice(0, 80) }), ...(t.more === true && { more: true as const }) }] : []))
/** the jobs in a file, and what makes no sense is left out */
const KEY = /^( |mouse|Arrow(Left|Right|Up|Down)|[a-z0-9])$/
export function readJobs(v: unknown): Job[] {
  return (Array.isArray(v) ? v : []).slice(0, 12).flatMap((j: any): Job[] => {
    const how = j?.how as How
    if (how === 'line') { const to = (Array.isArray(j.to) ? j.to : []).slice(0, 40).filter((p: unknown) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)).map((p: [number, number]): [number, number] => [num(p[0], -640, 4480, 0), num(p[1], -300, 600, 0)]); return to.length ? [{ how, to, fast: num(j.fast, 5, 900, 100), ...((j.end === 'again' || j.end === 'stay') && { end: j.end }), ...(typeof j.by === 'string' && { by: j.by }) }] : [] }
    if (how === 'falls') return [{ how, secs: num(j.secs, 0.2, 30, 2), ...(j.any === true && { any: true as const }), ...(j.many > 1 && { many: Math.round(num(j.many, 2, 60, 2)) }) }]
    if (how === 'holds') return [{ how, start: num(j.start, 0, 100, 50), ...(KEY.test(j.key) && { key: j.key }), up: num(j.up, -400, 400, 40), down: num(j.down, -400, 400, -25) }]
    if (how === 'after' || how === 'away') return [{ how, fast: num(j.fast, 5, 900, 60) }]
    if (how === 'blinks') return [{ how, on: num(j.on, 0.1, 60, 1.5), off: num(j.off, 0.1, 60, 1.5) }]
    if (how === 'spins') return [{ how, secs: num(j.secs, -60, 60, 3) || 3 }]
    if (how === 'with' || how === 'drag' || how === 'stops' || how === 'hides') return [{ how }]
    if (how === 'wants') return [{ how, all: (Array.isArray(j.all) ? j.all : []).filter((s: unknown) => typeof s === 'string').slice(0, 12), then: thens(j.then), wrong: thens(j.wrong) }]
    if (how === 'when' && WHENS.includes(j.is)) return [{ how, is: j.is, ...(typeof j.of === 'string' && { of: j.of }), ...(j.is === 'every' && { secs: num(j.secs, 0.2, 120, 3) }), ...(j.is === 'key' && { key: KEY.test(j.key) ? j.key : ' ' }), then: thens(j.then) }]
    return []
  })
}
export function readRules(v: any): Rules | undefined {
  if (!v || typeof v !== 'object') return undefined
  const stars = Array.isArray(v.stars) && v.stars.length === 3 && v.stars.every(Number.isFinite) ? (v.stars.map((n: number) => num(n, 1, 9999, 1)) as [number, number, number]) : undefined
  const out: Rules = { ...(Number.isFinite(v.clock) && { clock: num(v.clock, 5, 600, 45) }), ...(Number.isFinite(v.lives) && { lives: num(v.lives, 1, 9, 3) }), ...(Number.isFinite(v.done) && { done: num(v.done, 1, 9999, 10) }), ...(stars && { stars }), ...(typeof v.how === 'string' && v.how.trim() && { how: v.how.trim().slice(0, 120) }) }
  return Object.keys(out).length ? out : undefined
}

export const jobOf = <H extends How>(t: { does?: Job[] }, how: H): Extract<Job, { how: H }> | undefined => t.does?.find((j): j is Extract<Job, { how: H }> => j.how === how)
export const rulesOf = (t: { does?: Job[] }, is?: When): Rule[] => (t.does ?? []).filter((j): j is Rule => j.how === 'when' && (!is || j.is === is))
/** everything that can happen because of one thing */
export const allThens = (t: { does?: Job[] }): Then[] => (t.does ?? []).flatMap((j) => (j.how === 'when' ? j.then : j.how === 'wants' ? [...j.then, ...j.wrong] : []))
/** one more thing it does. where only one can be, the new one takes its place */
export const withJob = (does: Job[] | undefined, job: Job): Job[] => [...(does ?? []).filter((j) => (job.how === 'when' ? true : GOES.includes(job.how) ? !GOES.includes(j.how) : j.how !== job.how)), job]
/** the points of its line go along when it gets moved */
export const movedJobs = (does: Job[] | undefined, dx: number, dy: number): Job[] | undefined => does?.map((j) => (j.how === 'line' ? { ...j, to: j.to.map(([x, y]): [number, number] => [x + dx, y + dy]) } : j))
/** all the things somebody's jobs are about */
export const about = (does: Job[] | undefined): string[] => (does ?? []).flatMap((j) => [...(j.how === 'when' && j.of ? [j.of] : []), ...(j.how === 'line' && j.by ? [j.by] : []), ...(j.how === 'wants' ? j.all : []), ...(j.how === 'when' ? j.then : j.how === 'wants' ? [...j.then, ...j.wrong] : []).flatMap((t) => (t.to ? [t.to] : []))])
/** the same jobs about other things. a thing that's gone leaves its place empty */
export function toOthers(does: Job[], now: (id: string) => string | undefined): Job[] {
  const one = (t: Then): Then => { if (!t.to) return t; const { to, ...rest } = t, n = now(to); return n ? { ...rest, to: n } : rest }
  return does.map((j): Job => {
    if (j.how === 'wants') return { ...j, all: j.all.flatMap((id) => now(id) ?? []), then: j.then.map(one), wrong: j.wrong.map(one) }
    if (j.how === 'line' && j.by) { const { by, ...rest } = j, n = now(by); return n ? { ...rest, by: n } : rest }
    if (j.how !== 'when') return j
    const { of, ...rest } = j, n = of && now(of)
    return { ...rest, ...(n && { of: n }), then: j.then.map(one) }
  })
}

// ---- how people say it ----

export const JOBS: Record<Exclude<How, 'when'>, string> = { line: 'Goes along a line', falls: 'Falls', after: 'Goes after Thor', away: 'Runs from Thor', blinks: 'Comes and goes', spins: 'Turns round', with: 'Goes with Thor', drag: 'The mouse moves it', holds: 'Fills up', stops: 'Stops Thor', hides: 'Hides Thor', wants: 'Wants something' }
export const SAYS: Record<When, string> = { touch: 'Thor touches it', space: 'Space next to it', key: 'Somebody presses', click: 'Somebody clicks it', gets: 'Thor brings it', meets: 'It runs into', lands: 'It gets there', every: 'Every', full: "It's full", empty: "It's empty" }
export const DO: Record<Do, string> = { point: 'Points', heart: 'A heart is gone', sound: 'A sound', fill: 'Into a bar', door: 'Thor goes to', into: 'It turns into', home: 'Thor starts over', gone: "It's gone", again: 'It starts again', else: 'It goes somewhere else', take: 'Thor takes it', say: 'It says', show: 'Shows', hide: 'Hides', fly: 'It flies to', jump: 'Thor jumps', win: 'Thor wins', lose: 'Thor loses' }

/** the keys a game can use, and what they're called in python */
export const KEYS: { id: string; name: string; py: string }[] = [{ id: ' ', name: 'Space', py: 'space' }, ...(['Left', 'Right', 'Up', 'Down'] as const).map((n) => ({ id: `Arrow${n}`, name: n, py: n.toLowerCase() })), ...'abcdefghijklmnopqrstuvwxyz0123456789'.split('').map((k) => ({ id: k, name: k.toUpperCase(), py: k }))]
export const keyName = (id: string | undefined) => (id === 'mouse' ? 'The mouse' : KEYS.find((k) => k.id === (id ?? ' '))?.name ?? 'Space')
/** somebody needs Space for something else, so Thor doesn't jump with it */
export const usesSpace = (things: { does?: Job[] }[]): boolean => things.some((t) => t.does?.some((j) => (j.how === 'holds' && j.key === ' ') || (j.how === 'when' && j.is === 'key' && (j.key ?? ' ') === ' ')))
/** the sounds of the game somebody can pick: its name in python, and what people call it */
export const SOUNDS: [string, string][] = [['cork_pop', 'Pop'], ['digit', 'Beep'], ['bell', 'Bell'], ['breaker', 'Zap'], ['catch', 'Catch'], ['kick', 'Kick'], ['knock', 'Knock'], ['splash', 'Splash'], ['plop', 'Plop'], ['glass', 'Glass'], ['metal', 'Metal'], ['rope', 'Rope'], ['wheel', 'Wheel'], ['motor', 'Motor'], ['door_open', 'Door'], ['page', 'Page'], ['whistle', 'Whistle'], ['firework', 'Firework'], ['crowd', 'Crowd'], ['laugh', 'Laugh'], ['aww', 'Aww'], ['gasp', 'Gasp'], ['bark', 'Dog'], ['purr', 'Cat']]
export const PLAYERS = ['xylophone', 'trumpet', 'flute', 'tuba'] as const
export const NOTES = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C+'] as const
/** "note xylophone E" is one note, everything else is a recording */
export const noteOf = (say: string | undefined): { who: string; note: string; midi: number } | null => {
  const m = /^note ([a-z]+) ([A-G])(\+?)$/.exec(say ?? '')
  if (!m || !(PLAYERS as readonly string[]).includes(m[1])) return null
  const low = { xylophone: 5, trumpet: 4, flute: 5, tuba: 2 }[m[1]]! + (m[3] ? 1 : 0)
  return { who: m[1], note: `${m[2]}${low}`, midi: 12 * (low + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[2]]! }
}
export const soundName = (say: string | undefined) => { const n = noteOf(say); return n ? `${/ (.+)$/.exec(say!.slice(5))![1]} ${n.who}` : SOUNDS.find(([id]) => id === say)?.[1] ?? 'Pick one' }

/** what the plus offers: whole jobs people know, and at the end a bare one for everything else. icon is a picture in /icons */
export const READY: { id: string; name: string; make: (t: { x: number; y: number; does?: Job[] }) => Job }[] = [
  { id: 'collect', name: 'Thor collects it', make: (t) => ({ how: 'when', is: 'touch', then: [{ do: 'point', n: 1 }, { do: jobOf(t, 'falls') || jobOf(t, 'line') ? 'again' : 'gone' }] }) },
  { id: 'hurt', name: 'Hurts Thor', make: () => ({ how: 'when', is: 'touch', then: [{ do: 'heart' }] }) },
  { id: 'stops', name: JOBS.stops, make: () => ({ how: 'stops' }) },
  { id: 'hides', name: JOBS.hides, make: () => ({ how: 'hides' }) },
  { id: 'carry', name: 'Thor carries it', make: () => ({ how: 'when', is: 'space', then: [{ do: 'take' }] }) },
  { id: 'wants', name: JOBS.wants, make: () => ({ how: 'wants', all: [], then: [{ do: 'point', n: 1 }], wrong: [] }) },
  { id: 'win', name: 'Thor wins here', make: () => ({ how: 'when', is: 'touch', then: [{ do: 'win' }] }) },
  { id: 'sound', name: 'Makes a sound', make: () => ({ how: 'when', is: 'touch', then: [{ do: 'sound', say: 'bell' }] }) },
  { id: 'line', name: JOBS.line, make: (t) => ({ how: 'line', to: [[t.x + (t.x > 440 ? -160 : 160), t.y]], fast: 100 }) },
  { id: 'falls', name: JOBS.falls, make: () => ({ how: 'falls', secs: 2, any: true }) },
  { id: 'blinks', name: JOBS.blinks, make: () => ({ how: 'blinks', on: 1.5, off: 1.5 }) },
  { id: 'after', name: JOBS.after, make: () => ({ how: 'after', fast: 60 }) },
  { id: 'away', name: JOBS.away, make: () => ({ how: 'away', fast: 90 }) },
  { id: 'drag', name: JOBS.drag, make: () => ({ how: 'drag' }) },
  { id: 'spins', name: JOBS.spins, make: () => ({ how: 'spins', secs: 3 }) },
  { id: 'with', name: JOBS.with, make: () => ({ how: 'with' }) },
  { id: 'when', name: 'When something happens', make: () => ({ how: 'when', is: 'space', then: [{ do: 'say', say: 'Hi' }] }) },
]
