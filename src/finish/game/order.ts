// who is in front of whom. the list on the left says it from the front to the back, the stage draws it the other way round, and the python makes the real game do the same
import type { Kept, Thing } from './kept.ts'

/** words and buttons hang over everything, and between front and back whoever is further down is in front */
export const row = (t: Thing) => (t.kind === 'words' || t.kind === 'button' || t.kind === 'bar' ? 3 : t.kind === 'rope' ? (t.depth === 'floor' ? 0 : 2) : t.kind === 'thor' ? 1 : t.depth === 'air' ? 2 : t.depth === 'floor' ? 0 : 1)
/** from the back to the front */
export const order = (things: Thing[]): Thing[] => things.map((t, i) => ({ t, i })).sort((a, b) => row(a.t) - row(b.t) || (row(a.t) === 1 ? a.t.y - b.t.y : 0) || a.i - b.i).map((o) => o.t)

const flag = (t: Thing, depth: Thing['depth']): Thing => { if (t.depth === depth) return t; const { depth: _, ...rest } = t; return depth ? { ...rest, depth } : rest }

/** the list on the left, from the top to the bottom. nothing in it moves by itself, so what came in last is on top until somebody drags it */
export const listed = (things: Thing[]): Thing[] => [...things].reverse()
/** one of them goes to another line of the list, right under over, or to the top. next to Thor and the ones around it, it's in front of what's below and behind what's above */
export function moved(k: Kept, id: string, over: string | null): Kept {
  const list = listed(k.things), it = list.find((t) => t.id === id)
  if (!it || over === id) return k
  const rest = list.filter((t) => t !== it), at = over ? rest.findIndex((t) => t.id === over) + 1 : 0, want = [...rest.slice(0, at), it, ...rest.slice(at)], things = (t: Thing) => want.map((o) => (o === it ? t : o)).reverse()
  if (row(it) === 3 || it.kind === 'thor') return { ...k, things: things(it) }
  const near = [rest[at - 1], rest[at], rest.find((t) => t.kind === 'thor')].filter((t): t is Thing => !!t && row(t) !== 3)
  /** how many of them would be on the wrong side */
  const wrong = (t: Thing) => { const all = order(things(t)).map((o) => o.id); return near.filter((o) => (all.indexOf(o.id) > all.indexOf(id)) !== want.findIndex((w) => w.id === o.id) < want.indexOf(it)).length }
  const best = [it, flag(it, undefined), flag(it, 'floor'), flag(it, 'air')].reduce((a, b) => (wrong(b) < wrong(a) ? b : a))
  return { ...k, things: things(best) }
}

/** one of them goes right behind another one, or in front of everybody. what has to change so it's really drawn like that changes too: scenery goes behind for good, and things before Thor in front */
export function placed(k: Kept, id: string, behind: string | null): Kept {
  const was = order(k.things), it = was.find((t) => t.id === id)
  if (!it || behind === id) return k
  const rest = was.filter((t) => t !== it), at = behind ? rest.findIndex((t) => t.id === behind) : rest.length, want = [...rest.slice(0, at < 0 ? rest.length : at), it, ...rest.slice(at < 0 ? rest.length : at)]
  const says = (all: Thing[]) => order(all).map((t) => t.id).join() === want.map((t) => t.id).join(), back = (all: Thing[]) => ({ ...k, things: all })
  // by feet is best, because then Thor walks around it
  const plain = want.map((t) => (t === it ? flag(t, undefined) : t))
  if (says(plain)) return back(plain)
  if (says(want)) return back(want)
  const thor = want.findIndex((t) => t.kind === 'thor'), i = want.indexOf(it), low = it.kind === 'thor' ? want.reduce((n, t, j) => (j < i && row(t) === 1 && t.y > it.y ? j : n), -1) : i < thor ? i : -1
  const all = want.map((t, j) => (row(t) === 3 || t.kind === 'thor' ? t : j <= low ? flag(t, 'floor') : it.kind !== 'thor' && i > thor && j >= i ? flag(t, 'air') : t))
  if (says(all)) return back(all)
  // somebody by his feet is still in the way of it, so everybody gets his place from the list
  return back(want.map((t, j) => (row(t) === 3 || t.kind === 'thor' ? t : flag(t, j < thor ? 'floor' : 'air'))))
}

/** the real game looks at how far down everything stands, in front and behind too. so a thing that has to be in front of a lower one stands as low as that one and is lifted up */
export function lifted(things: Thing[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const r of [0, 2]) {
    let low = -Infinity
    for (const t of things.filter((o) => row(o) === r)) { if (t.y < low) out.set(t.id, low - t.y); else low = t.y }
  }
  return out
}
