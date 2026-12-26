import { useCallback, useEffect, useRef, useState } from 'react'
import { mapvis, type Review } from '../../server/client.ts'
import type { IslandPage } from '../app/island.ts'

// the last yes puts an island into the game. the Ocean page asks for it, and what somebody wrote on the island lies there on Finish and Spots

/** the last time somebody asked to put this island into the game. still is only true when nothing changed since then */
export function useLast({ map }: IslandPage) {
  const [last, setLast] = useState(() => map.reviews.find((r) => r.what === 'game')), gone = useRef(false), group = !!map.group, asked = map.reviews.some((r) => r.what === 'game')
  const look = useCallback(async () => {
    if (!group) return
    const { map: m } = await mapvis.map(map.id)
    if (!gone.current) setLast(m.reviews.find((r) => r.what === 'game'))
  }, [map.id, group])
  useEffect(() => {
    gone.current = false
    // nobody has to look for the answer when he never asked
    const back = () => { if (document.visibilityState === 'visible' && asked) void look().catch(() => {}) }
    back()
    document.addEventListener('visibilitychange', back)
    return () => { gone.current = true; document.removeEventListener('visibilitychange', back) }
  }, [look, map.rev, asked])
  return { last, setLast, look }
}

/** what somebody wrote on the island when he said not yet, right where he meant it. a tick, and it's done */
export function Notes({ last, may, at }: { last?: Review; may: string[]; at: (x: number, y: number) => [number, number] }) {
  const [done, setDone] = useState<string[]>([])
  if (last?.answer !== 'not yet') return null
  const tick = (id: string) => {
    setDone([...done, id])
    void mapvis.changeNote(id, { done: true }).catch(() => setDone((all) => all.filter((i) => i !== id)))
  }
  return last.notes.filter((n) => n.on === 'painting' && !n.done && !done.includes(n.id)).map((n) => {
    const [left, top] = at(n.x, n.y)
    return <div key={n.id} className="note-at" style={{ left, top }}><p className="noted n">{n.says}{may.includes('build') && <button className="tick" aria-label="Done" data-tip="Done" onClick={() => tick(n.id)} />}</p></div>
  })
}
