import { useEffect, useRef, useState } from 'react'
import type { Plan } from '../blocks/plan.ts'
import type { Ask, Told } from './before.worker.ts'
import type { Idea } from './first.ts'

export type Row = NonNullable<Told['spots']>[number]
let worker: Worker | undefined, count = 0
const waits = new Map<number, (t: Told) => void>()
const ask = (what: Omit<Ask, 'n'>) => new Promise<Told>((done) => {
  if (!worker) {
    worker = new Worker(new URL('./before.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Told>) => { waits.get(data.n)?.(data); waits.delete(data.n) }
  }
  const n = ++count
  waits.set(n, done)
  worker.postMessage({ n, ...what })
})

/** one repair on a page that has no list. the whole island, or nothing when there was nothing to do */
export const repaired = (plan: Plan, id: string): Promise<Plan | undefined> => ask({ plan, idea: {}, fix: { id } }).then((t) => t.plan)

/** what the painter won't get right on this drawing. rows from before stay until the new ones are there, so the list doesn't jump */
export function useSpots(plan: Plan | null, idea: Idea, on: boolean): { rows: Row[]; looks: boolean; fix: (id: string, said?: string) => Promise<Plan | undefined> } {
  const [rows, setRows] = useState<Row[]>([]), [seen, setSeen] = useState<Plan | null>(null), last = useRef(plan)
  const last_ = useRef(idea)
  last.current = plan
  last_.current = idea
  useEffect(() => {
    if (!plan || !on) return
    const id = setTimeout(() => void ask({ plan, idea: last_.current }).then(({ spots }) => { if (last.current !== plan) return; setSeen(plan); if (spots) setRows(spots) }), 250)
    return () => clearTimeout(id)
  }, [plan, JSON.stringify([idea.big, idea.true]), on])
  return { rows: plan?.blocks.length ? rows : [], looks: on && !!plan && seen !== plan, fix: (id, said) => (last.current ? ask({ plan: last.current, idea: last_.current, fix: { id, said } }).then((t) => t.plan) : Promise.resolve(undefined)) }
}
