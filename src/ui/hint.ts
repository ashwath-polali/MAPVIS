import { useEffect, useState } from 'react'

const KEY = 'mapvis.knows', WAIT = 15000, heard = new Set<() => void>()
const known = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[] } catch { return [] } }

export const knowsHow = (trick: string) => known().includes(trick)

/** somebody did it, so nobody has to tell him how again */
export function knows(trick: string) {
  const all = known()
  if (!all.includes(trick)) try { localStorage.setItem(KEY, JSON.stringify([...all, trick])) } catch { /* then he reads it once more next time */ }
  heard.forEach((f) => f())
}

/** a few words for somebody who stands still for a while and has never done it. they're gone for good the moment he does it, which is `did` or a call of knows() */
export function useHint(trick: string, say: string, did = false): string {
  const [late, setLate] = useState('')
  useEffect(() => {
    if (did && trick) knows(trick)
    if (did || !trick || known().includes(trick)) return setLate('')
    const t = setTimeout(() => setLate(trick), WAIT), gone = () => { if (known().includes(trick)) { clearTimeout(t); setLate('') } }
    heard.add(gone)
    return () => { clearTimeout(t); heard.delete(gone) }
  }, [trick, did])
  return !did && trick && late === trick ? say : ''
}

/** true after nothing has changed for a while */
export function useStill(change: unknown): boolean {
  const [still, setStill] = useState(false)
  useEffect(() => {
    setStill(false)
    const t = setTimeout(() => setStill(true), WAIT)
    return () => clearTimeout(t)
  }, [change])
  return still
}
