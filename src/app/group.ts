import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { mapvis, type Group } from '../../server/client.ts'
import { plain } from '../ui/Say.tsx'
import { everyNow } from './awake.ts'

/** the groups somebody looked at already, so going from one of its pages to the next one shows it at once. the page, the list at the left and the way on top all show the same one */
const had = new Map<string, Group>(), no = new Map<string, string>(), asks = new Map<string, Promise<void>>(), told = new Set<() => void>()
const tell = () => told.forEach((f) => f())
const hear = (f: () => void) => (told.add(f), () => void told.delete(f))
export const forgetGroups = () => { had.clear(); no.clear(); asks.clear(); tell() }

/** how old the page may be before the next move of a mouse looks if somebody else did something */
const AGAIN = 20_000

/** an answer that was on its way before this doesn't count any more */
const set = (g: Group) => { had.set(g.id, g); asks.delete(g.id); tell() }
function ask(id: string, fresh = false): Promise<void> {
  const going = asks.get(id)
  if (going && !fresh) return going
  const mine: Promise<void> = mapvis.group(id).then((r) => {
    if (asks.get(id) !== mine) return
    asks.delete(id)
    no.delete(id)
    had.set(id, r.group)
    tell()
  }, (e) => {
    if (asks.get(id) !== mine) return
    asks.delete(id)
    if (!had.has(id)) no.set(id, plain(e))
    tell()
  })
  asks.set(id, mine)
  return mine
}

/** a group somebody has seen already, without asking for it */
export const useKnown = (id: string | null) => useSyncExternalStore(hear, () => (id ? had.get(id) : undefined))

/** a group with its people, maps and folders. it's there at once when he saw it before, and gets asked again when he comes back or does something, because the others go on in the meantime. null is nobody's group */
export function useGroup(id: string | null) {
  const group = useKnown(id), wrong = useSyncExternalStore(hear, () => (id ? no.get(id) ?? '' : '')), load = useCallback(async () => { if (id) await ask(id, true) }, [id])
  useEffect(() => {
    if (!id) return
    void ask(id)
    return everyNow(() => void ask(id, true), AGAIN)
  }, [id])
  return { group, no: group ? '' : wrong, load, set }
}
