import type { Found, Small } from './helper.ts'
import type { Plan } from './plan.ts'

const helper = () => new Worker(new URL('./helper.ts', import.meta.url), { type: 'module' })

/** asks what there is to say about a plan. only the newest question counts */
export function watcher(answer: (found: Found) => void) {
  const w = helper()
  let busy = false, next: Plan | null = null
  const ask = (plan: Plan) => {
    if (busy) return void (next = plan)
    busy = true
    w.postMessage({ plan })
  }
  w.onmessage = ({ data }: MessageEvent<Found>) => {
    busy = false
    answer(data)
    const p = next
    next = null
    if (p) ask(p)
  }
  return { ask, end: () => w.terminate() }
}

/** draws small pictures one after the other, and stops when all are done */
export function pictures(plans: Plan[], done: (picture: Small) => void) {
  const w = helper()
  let left = plans.length
  w.onmessage = ({ data }: MessageEvent<Small>) => {
    done(data)
    if (!--left) w.terminate()
  }
  for (const plan of plans) w.postMessage({ id: plan.id, plan })
  return () => w.terminate()
}
