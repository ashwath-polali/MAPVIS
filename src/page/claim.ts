let free: (() => void) | null = null

/** one island belongs to one tab at a time. `taken` runs when another tab has it already */
export function claim(key: string, taken: () => void) {
  let mine = true, tries = 0
  free?.()
  free = () => (mine = false)
  const ask = () => mine && void navigator.locks?.request(`mapvis ${key}`, { ifAvailable: true }, (lock) => {
    // a page that is loaded again can be faster than the old one lets go
    if (!lock) return void (++tries < 6 ? setTimeout(ask, 250) : mine && taken())
    if (mine) return new Promise<void>((yes) => (free = yes))
  })
  ask()
}
