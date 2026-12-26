import { useSyncExternalStore } from 'react'

// an island that's played in the evening or at night is dark, and whoever works on it can have it bright for a while. it's one switch for all pages, and only his own screen
export type Time = 'evening' | 'night'
let now = false
const ears = new Set<() => void>()
export const bright = {
  get on() { return now },
  set(on: boolean) { if (on === now) return; now = on; for (const f of [...ears]) f() },
  hears(f: () => void) { ears.add(f); return () => void ears.delete(f) },
}
export const useBright = () => useSyncExternalStore(bright.hears, () => now)
