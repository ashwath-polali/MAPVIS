import { useEffect, useReducer } from 'react'
import type { IslandPage } from '../app/island.ts'

// python needs a minute or two for a painting on a school computer, and nobody has to watch it. its work belongs to the island and not to the page,
// so it goes on while somebody names his spots, writes his idea or goes home. nothing big gets imported here, because the bar on top uses it too

export type Busy = { step: number; part: number }
/** where the result goes. the keeper of an island is one, and so is what every page gets */
export type Held = Pick<IslandPage, 'map' | 'file' | 'change' | 'save'>
export interface Job { page: Held; busy: Busy | null; /** python or the walk is at it, also for a small change nobody has to wait for */ works: boolean; end(): void }

export const jobs = new Map<string, Job>()
const ears = new Set<() => void>()
/** something about a job is new */
export const rang = () => { for (const f of [...ears]) f() }

const open = new Map<string, number>()
/** this island is open somewhere on this page */
export const looksAt = (id: string) => (open.get(id) ?? 0) > 0

/** how far python is with this island, or null. whoever asks also says where the island is open now, so nothing gets saved over something newer */
export function useBusy(page: Held): Busy | null {
  const [, again] = useReducer((n: number) => n + 1, 0), { id } = page.map, job = jobs.get(id)
  useEffect(() => { const j = jobs.get(id); if (j) j.page = page })
  useEffect(() => {
    ears.add(again)
    open.set(id, (open.get(id) ?? 0) + 1)
    return () => { ears.delete(again); open.set(id, open.get(id)! - 1) }
  }, [id])
  return job?.busy ?? null
}

/** how much of it is done, from 0 to 1. nobody knows how long one step takes, so the line slowly goes to the end of it */
export const far = ({ step, part }: Busy) => (step === 0 ? 0.04 + part * 0.26 : [0, 0.62, 0.76, 0.96][step] ?? 1)
/** what it's looking for */
export const LOOKS = ['Looking for the floor', 'Looking for the floor', 'Looking for what hides Thor', 'Looking for what moves']
export const Far = ({ of }: { of: Busy }) => <span className="works" aria-hidden="true"><i style={{ width: `${far(of) * 100}%` }} /></span>
const CSS = `:has(> .works.tab) { position: relative; } .works { display: inline-block; width: 120px; height: 6px; background: #0b1a22; } .works i { display: block; height: 100%; background: #8fdcc6; transition: width 14s cubic-bezier(.05, .7, .2, 1); } .works.tab { position: absolute; left: 12px; right: 12px; bottom: 5px; width: auto; height: 3px; pointer-events: none; }`
/** a thin line in the tab of Finish, as long as python is at it. the tab stays as wide as it is. the bar on top gives its keeper */
export function Working({ of }: { of: Held }) {
  const busy = useBusy(of)
  return busy && <span className="works tab" role="status" aria-label={LOOKS[busy.step]}><style>{CSS}</style><i style={{ width: `${far(busy) * 100}%` }} /></span>
}
